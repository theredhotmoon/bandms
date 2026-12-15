<?php

use App\Models\Album;
use App\Models\Photo;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Laravel\Passport\Passport;

beforeEach(fn () => Storage::fake('public'));

// ── GET /api/albums ───────────────────────────────────────────────────────────

describe('GET /api/albums', function () {
    it('is publicly accessible', function () {
        $this->getJson('/api/albums')->assertSuccessful();
    });

    it('returns albums ordered by taken_at desc', function () {
        Album::create(['title' => 'Old', 'slug' => ['en' => 'old'], 'taken_at' => '2024-01-01']);
        Album::create(['title' => 'New', 'slug' => ['en' => 'new'], 'taken_at' => '2025-01-01']);

        $this->getJson('/api/albums')
            ->assertSuccessful()
            ->assertJsonPath('data.0.title', 'New');
    });
});

// ── GET /api/albums/{album} ───────────────────────────────────────────────────

describe('GET /api/albums/{album}', function () {
    it('returns the album', function () {
        $album = Album::create(['title' => 'Summer Gig', 'slug' => ['en' => 'summer-gig']]);

        $this->getJson("/api/albums/{$album->id}")
            ->assertSuccessful()
            ->assertJsonPath('data.title', 'Summer Gig');
    });

    it('returns 404 for a non-existent album', function () {
        $this->getJson('/api/albums/9999')->assertNotFound();
    });
});

// ── POST /api/albums/batch ────────────────────────────────────────────────────

describe('POST /api/albums/batch', function () {
    it('returns 401 without authentication', function () {
        $this->postJson('/api/albums/batch', ['title' => 'Test'])->assertUnauthorized();
    });

    it('returns 403 for non-admin roles', function () {
        Passport::actingAs(User::factory()->create(['role' => 'member']));

        $this->postJson('/api/albums/batch', ['title' => 'Test'])->assertForbidden();
    });

    it('creates an album with uploaded photos', function () {
        $this->actingAsAdmin();
        $file = UploadedFile::fake()->create('photo.jpg', 100, 'image/jpeg');

        $this->postJson('/api/albums/batch', [
            'title' => 'Summer 2025',
            'files' => [$file],
        ])->assertCreated()
          ->assertJsonPath('data.title', 'Summer 2025');

        // A plain string is still taken, as the default locale.
        expect(Album::sole()->getTranslation('title', 'en', false))->toBe('Summer 2025');
        $this->assertDatabaseCount('photos', 1);
    });

    it('validates title is required', function () {
        $this->actingAsAdmin();
        $file = UploadedFile::fake()->create('photo.jpg', 100, 'image/jpeg');

        $this->postJson('/api/albums/batch', ['files' => [$file]])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['title']);
    });

    it('validates files are required', function () {
        $this->actingAsAdmin();

        $this->postJson('/api/albums/batch', ['title' => 'Test'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['files']);
    });
});

// ── PUT /api/albums/{album} ───────────────────────────────────────────────────

describe('PUT /api/albums/{album}', function () {
    it('returns 401 without authentication', function () {
        $album = Album::create(['title' => 'A', 'slug' => ['en' => 'a']]);

        $this->putJson("/api/albums/{$album->id}", ['title' => 'B'])->assertUnauthorized();
    });

    it('returns 403 for non-admin roles', function () {
        $album = Album::create(['title' => 'A', 'slug' => ['en' => 'a']]);
        Passport::actingAs(User::factory()->create(['role' => 'member']));

        $this->putJson("/api/albums/{$album->id}", ['title' => 'B'])->assertForbidden();
    });

    it('updates an album', function () {
        $this->actingAsAdmin();
        $album = Album::create(['title' => 'Old Title', 'slug' => ['en' => 'old-title']]);

        $this->putJson("/api/albums/{$album->id}", [
            'title'       => 'New Title',
            'description' => 'Updated description',
        ])->assertSuccessful()
          ->assertJsonPath('data.title', 'New Title')
          ->assertJsonPath('data.description', 'Updated description');
    });

    it('returns 404 for a non-existent album', function () {
        $this->actingAsAdmin();

        $this->putJson('/api/albums/9999', ['title' => 'X'])->assertNotFound();
    });
});

// ── DELETE /api/albums/{album} ────────────────────────────────────────────────

describe('DELETE /api/albums/{album}', function () {
    it('returns 401 without authentication', function () {
        $album = Album::create(['title' => 'A', 'slug' => ['en' => 'a']]);

        $this->deleteJson("/api/albums/{$album->id}")->assertUnauthorized();
    });

    it('deletes an album', function () {
        $this->actingAsAdmin();
        $album = Album::create(['title' => 'Gone', 'slug' => ['en' => 'gone']]);
        Storage::disk('public')->put('photos/gone-test.jpg', 'fake-content');
        $photo = Photo::create(['album_id' => $album->id, 'image' => 'photos/gone-test.jpg', 'sort_order' => 0]);

        $this->deleteJson("/api/albums/{$album->id}")->assertNoContent();

        $this->assertDatabaseMissing('albums', ['id' => $album->id]);
        $this->assertDatabaseMissing('photos', ['id' => $photo->id]);
        Storage::disk('public')->assertMissing('photos/gone-test.jpg');
    });

    it('returns 404 for a non-existent album', function () {
        $this->actingAsAdmin();

        $this->deleteJson('/api/albums/9999')->assertNotFound();
    });
});

// ── POST /api/albums/{album}/photos ──────────────────────────────────────────

describe('POST /api/albums/{album}/photos', function () {
    it('returns 401 without authentication', function () {
        $album = Album::create(['title' => 'A', 'slug' => ['en' => 'a']]);

        $this->postJson("/api/albums/{$album->id}/photos", [])->assertUnauthorized();
    });

    it('returns 403 for non-admin roles', function () {
        $album = Album::create(['title' => 'A', 'slug' => ['en' => 'a']]);
        Passport::actingAs(User::factory()->create(['role' => 'member']));

        $this->postJson("/api/albums/{$album->id}/photos", [])->assertForbidden();
    });

    it('adds photos to an album', function () {
        $this->actingAsAdmin();
        $album = Album::create(['title' => 'A', 'slug' => ['en' => 'a']]);
        $file  = UploadedFile::fake()->create('shot.jpg', 100, 'image/jpeg');

        $this->postJson("/api/albums/{$album->id}/photos", ['files' => [$file]])
            ->assertSuccessful();

        $this->assertDatabaseCount('photos', 1);
        expect(Photo::first()->album_id)->toBe($album->id);
    });

    it('validates files are required', function () {
        $this->actingAsAdmin();
        $album = Album::create(['title' => 'A', 'slug' => ['en' => 'a']]);

        $this->postJson("/api/albums/{$album->id}/photos", [])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['files']);
    });

    it('returns 404 for a non-existent album', function () {
        $this->actingAsAdmin();
        $file = UploadedFile::fake()->create('x.jpg', 100, 'image/jpeg');

        $this->postJson('/api/albums/9999/photos', ['files' => [$file]])->assertNotFound();
    });
});

// ── PUT /api/albums/{album}/photos/reorder ────────────────────────────────────

describe('PUT /api/albums/{album}/photos/reorder', function () {
    it('returns 401 without authentication', function () {
        $album = Album::create(['title' => 'A', 'slug' => ['en' => 'a']]);

        $this->putJson("/api/albums/{$album->id}/photos/reorder", ['order' => []])->assertUnauthorized();
    });

    it('returns 403 for non-admin roles', function () {
        $album = Album::create(['title' => 'A', 'slug' => ['en' => 'a']]);
        Passport::actingAs(User::factory()->create(['role' => 'member']));

        $this->putJson("/api/albums/{$album->id}/photos/reorder", ['order' => []])->assertForbidden();
    });

    it('reorders photos', function () {
        $this->actingAsAdmin();
        $album  = Album::create(['title' => 'A', 'slug' => ['en' => 'a']]);
        $photo1 = Photo::create(['album_id' => $album->id, 'image' => 'p1.jpg', 'sort_order' => 0]);
        $photo2 = Photo::create(['album_id' => $album->id, 'image' => 'p2.jpg', 'sort_order' => 1]);

        $this->putJson("/api/albums/{$album->id}/photos/reorder", [
            'order' => [$photo2->id, $photo1->id],
        ])->assertSuccessful();

        expect(Photo::find($photo2->id)->sort_order)->toBe(0);
        expect(Photo::find($photo1->id)->sort_order)->toBe(1);
    });
});

// ── DELETE /api/albums/{album}/photos/{photo} ─────────────────────────────────

describe('DELETE /api/albums/{album}/photos/{photo}', function () {
    it('returns 401 without authentication', function () {
        $album = Album::create(['title' => 'A', 'slug' => ['en' => 'a']]);
        $photo = Photo::create(['album_id' => $album->id, 'image' => 'photos/test.jpg', 'sort_order' => 0]);

        $this->deleteJson("/api/albums/{$album->id}/photos/{$photo->id}")->assertUnauthorized();
    });

    it('returns 403 for non-admin roles', function () {
        $album = Album::create(['title' => 'A', 'slug' => ['en' => 'a']]);
        $photo = Photo::create(['album_id' => $album->id, 'image' => 'photos/test.jpg', 'sort_order' => 0]);
        Passport::actingAs(User::factory()->create(['role' => 'member']));

        $this->deleteJson("/api/albums/{$album->id}/photos/{$photo->id}")->assertForbidden();
    });

    it('removes a photo from an album', function () {
        $this->actingAsAdmin();
        $album = Album::create(['title' => 'A', 'slug' => ['en' => 'a']]);
        $photo = Photo::create(['album_id' => $album->id, 'image' => 'photos/test.jpg', 'sort_order' => 0]);

        $this->deleteJson("/api/albums/{$album->id}/photos/{$photo->id}")->assertNoContent();

        $this->assertDatabaseMissing('photos', ['id' => $photo->id]);
    });

    it('returns 404 if photo belongs to a different album', function () {
        $this->actingAsAdmin();
        $albumA = Album::create(['title' => 'A', 'slug' => ['en' => 'a']]);
        $albumB = Album::create(['title' => 'B', 'slug' => ['en' => 'b']]);
        $photo  = Photo::create(['album_id' => $albumB->id, 'image' => 'photos/x.jpg', 'sort_order' => 0]);

        $this->deleteJson("/api/albums/{$albumA->id}/photos/{$photo->id}")->assertNotFound();
    });
});

// ── Translated titles ─────────────────────────────────────────────────────────

describe('album titles per language', function () {
    it('creates an album with a title in each language, slugged per language', function () {
        $this->actingAsAdmin();

        $this->post('/api/albums/batch', [
            'title' => ['en' => 'Summer tour', 'pl' => 'Trasa letnia'],
            'files' => [UploadedFile::fake()->image('a.jpg')],
        ], ['Accept' => 'application/json'])->assertCreated()
          ->assertJsonPath('data.translations.title.en', 'Summer tour')
          ->assertJsonPath('data.translations.title.pl', 'Trasa letnia')
          ->assertJsonPath('data.translations.slug.en', 'summer-tour')
          ->assertJsonPath('data.translations.slug.pl', 'trasa-letnia');
    });

    it('takes a Polish-only title and serves it on the English site by fallback', function () {
        $this->actingAsAdmin();

        $this->post('/api/albums/batch', [
            'title' => ['en' => null, 'pl' => 'Koncert w Stodole'],
            'files' => [UploadedFile::fake()->image('a.jpg')],
        ], ['Accept' => 'application/json'])->assertCreated()
          ->assertJsonPath('data.translations.title.en', null);

        $this->getJson('/api/albums?lang=en')->assertJsonPath('data.0.title', 'Koncert w Stodole');
    });

    it('serves each language its own title', function () {
        Album::create(['title' => ['en' => 'Summer tour', 'pl' => 'Trasa letnia'], 'slug' => ['en' => 'summer-tour']]);

        $this->getJson('/api/albums?lang=pl')->assertJsonPath('data.0.title', 'Trasa letnia');
        $this->getJson('/api/albums?lang=en')->assertJsonPath('data.0.title', 'Summer tour');
    });

    it('rejects a bag with every language blank', function () {
        $this->actingAsAdmin();

        $this->post('/api/albums/batch', [
            'title' => ['en' => null, 'pl' => null],
            'files' => [UploadedFile::fake()->image('a.jpg')],
        ], ['Accept' => 'application/json'])->assertUnprocessable()->assertJsonValidationErrors(['title']);
    });

    it('rejects an unregistered locale', function () {
        $this->actingAsAdmin();
        $album = Album::create(['title' => 'A', 'slug' => ['en' => 'a']]);

        $this->putJson("/api/albums/{$album->id}", ['title' => ['xx' => 'Hallo']])
            ->assertUnprocessable()->assertJsonValidationErrors(['title']);
    });

    it('clears one language on update without touching the other', function () {
        $this->actingAsAdmin();
        $album = Album::create(['title' => ['en' => 'Summer tour', 'pl' => 'Trasa letnia'], 'slug' => ['en' => 'summer-tour']]);

        $this->putJson("/api/albums/{$album->id}", ['title' => ['en' => null, 'pl' => 'Trasa letnia 2']])
            ->assertSuccessful()
            ->assertJsonPath('data.translations.title.en', null)
            ->assertJsonPath('data.translations.title.pl', 'Trasa letnia 2');

        // A retitle never moves the page.
        expect($album->fresh()->slugIn('en'))->toBe('summer-tour');
    });
});

// ── Show in public gallery ────────────────────────────────────────────────────

describe('show_in_gallery', function () {
    it('defaults to on', function () {
        $this->actingAsAdmin();

        $this->post('/api/albums/batch', [
            'title' => ['en' => 'A'],
            'files' => [UploadedFile::fake()->image('a.jpg')],
        ], ['Accept' => 'application/json'])->assertCreated()
          ->assertJsonPath('data.show_in_gallery', true);
    });

    it('can be switched off on create, as multipart sends it', function () {
        $this->actingAsAdmin();

        $this->post('/api/albums/batch', [
            'title'           => ['en' => 'A'],
            'show_in_gallery' => '0',
            'files'           => [UploadedFile::fake()->image('a.jpg')],
        ], ['Accept' => 'application/json'])->assertCreated()
          ->assertJsonPath('data.show_in_gallery', false);
    });

    it('is toggled on update and marks the gallery for a rebuild', function () {
        $this->actingAsAdmin();
        $album = Album::create(['title' => 'A', 'slug' => ['en' => 'a']]);
        \App\Models\SiteDirtyArea::query()->delete();

        $this->putJson("/api/albums/{$album->id}", ['show_in_gallery' => false])
            ->assertSuccessful()
            ->assertJsonPath('data.show_in_gallery', false);

        expect($album->fresh()->show_in_gallery)->toBeFalse();
        $this->assertDatabaseHas('site_dirty_areas', ['area' => 'photos']);
    });

    it('rejects a non-boolean', function () {
        $this->actingAsAdmin();
        $album = Album::create(['title' => 'A', 'slug' => ['en' => 'a']]);

        $this->putJson("/api/albums/{$album->id}", ['show_in_gallery' => 'maybe'])
            ->assertUnprocessable()->assertJsonValidationErrors(['show_in_gallery']);
    });
});

// ── Gallery order ─────────────────────────────────────────────────────────────

describe('PUT /api/albums/reorder', function () {
    it('returns 401 without authentication', function () {
        $this->putJson('/api/albums/reorder', ['ids' => [1]])->assertUnauthorized();
    });

    it('returns 403 for non-admin roles', function () {
        Passport::actingAs(User::factory()->create(['role' => 'member']));

        $this->putJson('/api/albums/reorder', ['ids' => [1]])->assertForbidden();
    });

    it('lists albums in the saved order, whatever their dates', function () {
        $this->actingAsAdmin();
        $old = Album::create(['title' => 'Old', 'slug' => ['en' => 'old'], 'taken_at' => '2024-01-01']);
        $new = Album::create(['title' => 'New', 'slug' => ['en' => 'new'], 'taken_at' => '2025-01-01']);
        \App\Models\SiteDirtyArea::query()->delete();

        $this->putJson('/api/albums/reorder', ['ids' => [$old->id, $new->id]])
            ->assertSuccessful()
            ->assertJsonPath('data.0.id', $old->id);

        $this->getJson('/api/albums')
            ->assertJsonPath('data.0.title', 'Old')
            ->assertJsonPath('data.1.title', 'New');
        $this->assertDatabaseHas('site_dirty_areas', ['area' => 'photos']);
    });

    it('keeps an album missing from the list after the ones given', function () {
        $this->actingAsAdmin();
        $a = Album::create(['title' => 'A', 'slug' => ['en' => 'a'], 'sort_order' => 0]);
        $b = Album::create(['title' => 'B', 'slug' => ['en' => 'b'], 'sort_order' => 1]);
        $c = Album::create(['title' => 'C', 'slug' => ['en' => 'c'], 'sort_order' => 2]);

        $this->putJson('/api/albums/reorder', ['ids' => [$c->id, $a->id]])->assertSuccessful();

        expect(Album::inGalleryOrder()->pluck('id')->all())->toBe([$c->id, $a->id, $b->id]);
    });

    it('puts a new album first', function () {
        $this->actingAsAdmin();
        Album::create(['title' => 'A', 'slug' => ['en' => 'a'], 'sort_order' => 0, 'taken_at' => '2030-01-01']);

        $this->post('/api/albums/batch', [
            'title'    => ['en' => 'Fresh'],
            'taken_at' => '2020-01-01',
            'files'    => [UploadedFile::fake()->image('a.jpg')],
        ], ['Accept' => 'application/json'])->assertCreated();

        $this->getJson('/api/albums')->assertJsonPath('data.0.title', 'Fresh');
    });

    it('validates the ids', function () {
        $this->actingAsAdmin();
        $a = Album::create(['title' => 'A', 'slug' => ['en' => 'a']]);

        $this->putJson('/api/albums/reorder', ['ids' => [$a->id, 9999]])
            ->assertUnprocessable()->assertJsonValidationErrors(['ids.1']);
        $this->putJson('/api/albums/reorder', ['ids' => [$a->id, $a->id]])
            ->assertUnprocessable();
    });
});
