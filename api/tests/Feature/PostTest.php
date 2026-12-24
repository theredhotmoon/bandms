<?php

use App\Models\Concert;
use App\Models\Post;
use App\Models\PostBlock;
use App\Models\Tag;
use App\Models\User;
use Laravel\Passport\Passport;


// ── GET /api/posts ────────────────────────────────────────────────────────────

describe('GET /api/posts', function () {
    it('is publicly accessible', function () {
        $this->getJson('/api/posts')->assertSuccessful();
    });

    it('returns posts newest first', function () {
        Post::factory()->create(['title' => 'Older', 'published_at' => now()->subDays(5)]);
        Post::factory()->create(['title' => 'Newer', 'published_at' => now()]);

        $this->getJson('/api/posts')
            ->assertSuccessful()
            ->assertJsonPath('data.0.title', 'Newer');
    });

    it('exposes the main image in the list response', function () {
        // The news list renders each post's main image on its card. The list
        // query selects an explicit column set, so this pins both the column
        // and the resource field — dropping either hides the picture from the
        // list while the detail page keeps showing it.
        Post::factory()->create(['title' => 'With picture', 'image' => 'post-images/pic.jpg']);

        $this->getJson('/api/posts')
            ->assertSuccessful()
            ->assertJsonPath('data.0.image', '/storage/post-images/pic.jpg');
    });

    it('filters by search term in title', function () {
        Post::factory()->create(['title' => 'Guitar Lessons Review']);
        Post::factory()->create(['title' => 'Drum Kit Advice']);

        $this->getJson('/api/posts?search=guitar')
            ->assertSuccessful()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.title', 'Guitar Lessons Review');
    });

    it('filters by search term in a text block', function () {
        $a = Post::factory()->create(['title' => 'Post A']);
        PostBlock::factory()->for($a)->text('We talked about amplifiers')->create();
        Post::factory()->create(['title' => 'Post B']);

        $this->getJson('/api/posts?search=amplifiers')
            ->assertSuccessful()
            ->assertJsonCount(1, 'data');
    });

    // Search covers any block's payload, not just text bodies — the old
    // `content` column this replaced searched the whole article regardless
    // of shape, and an embed's label or an image's caption is plain text too.
    it('filters by search term in an embed block label', function () {
        $a = Post::factory()->create(['title' => 'Post A']);
        PostBlock::factory()->for($a)->embed('https://vimeo.com/1', 'vimeo', 'Backstage soundcheck footage')->create();
        Post::factory()->create(['title' => 'Post B']);

        $this->getJson('/api/posts?search=soundcheck')
            ->assertSuccessful()
            ->assertJsonCount(1, 'data');
    });

    it('filters by search term in an image block caption', function () {
        $a = Post::factory()->create(['title' => 'Post A']);
        $block = PostBlock::factory()->for($a)->image('post-blocks/x.webp')->create();
        $block->update(['payload' => [...$block->payload, 'caption' => ['en' => 'Recording the new single', 'pl' => null]]]);
        Post::factory()->create(['title' => 'Post B']);

        $this->getJson('/api/posts?search=recording')
            ->assertSuccessful()
            ->assertJsonCount(1, 'data');
    });

    it('filters by tag_id', function () {
        $tag  = Tag::factory()->create(['name' => 'Live', 'slug' => ['en' => 'live']]);
        $post = Post::factory()->create(['title' => 'Live Show']);
        Post::factory()->create(['title' => 'Studio Notes']);
        $post->tags()->attach($tag);

        $this->getJson("/api/posts?tag_id={$tag->id}")
            ->assertSuccessful()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.title', 'Live Show');
    });

    // The public news listing (NewsFilter.vue) reads event_dates off this
    // endpoint, not the detail one — a regression here would only ever
    // surface in the slower E2E suite without a test at this layer.
    it('exposes event_dates for a linked concert in the list response', function () {
        $post    = Post::factory()->create(['title' => 'Festival Post']);
        $earlier = Concert::factory()->create(['date' => '2026-07-01']);
        $later   = Concert::factory()->create(['date' => '2026-07-03']);
        $post->concerts()->attach([$later->id, $earlier->id]);

        $this->getJson('/api/posts')
            ->assertSuccessful()
            ->assertJsonPath('data.0.event_dates', ['2026-07-01', '2026-07-03'])
            ->assertJsonPath('data.0.event_date_display', 'range');
    });
});

// ── GET /api/posts/{post} ─────────────────────────────────────────────────────

describe('GET /api/posts/{post}', function () {
    it('returns the post with full content', function () {
        $post = Post::factory()->create(['title' => 'Detail Post', 'image' => 'post-images/detail.jpg']);

        $this->getJson("/api/posts/{$post->id}")
            ->assertSuccessful()
            ->assertJsonPath('data.title', 'Detail Post');
    });

    it('returns 404 for a non-existent post', function () {
        $this->getJson('/api/posts/9999')->assertNotFound();
    });
});

// ── POST /api/posts ───────────────────────────────────────────────────────────

describe('POST /api/posts', function () {
    it('returns 401 without authentication', function () {
        $this->postJson('/api/posts', $this->validPost(['title' => 'Test']))->assertUnauthorized();
    });

    it('returns 403 for member role', function () {
        Passport::actingAs(User::factory()->create(['role' => 'member']));

        $this->postJson('/api/posts', $this->validPost(['title' => 'Test']))->assertForbidden();
    });

    it('allows publisher role to create a post', function () {
        Passport::actingAs(User::factory()->create(['role' => 'publisher']));

        $this->postJson('/api/posts', $this->validPost(['title' => 'Publisher Post']))
            ->assertCreated();
    });

    it('creates a post with required fields', function () {
        $this->actingAsAdmin();

        $this->postJson('/api/posts', $this->validPost(['title' => 'Hello World']))
            ->assertCreated()
            ->assertJsonPath('data.title', 'Hello World');

        // title is a JSON column — assert via the model accessor
        expect(Post::latest('id')->first()->title)->toBe('Hello World');
    });

    it('auto-generates a slug from the title', function () {
        $this->actingAsAdmin();

        $this->postJson('/api/posts', $this->validPost(['title' => 'Hello World Post']))
            ->assertCreated()
            ->assertJsonPath('data.slug', 'hello-world-post');
    });

    it('creates a draft when published_at is null', function () {
        $this->actingAsAdmin();

        $this->postJson('/api/posts', $this->validPost(['title' => 'Draft Post']))
            ->assertCreated()
            ->assertJsonPath('data.published_at', null);
    });

    it('creates a post with tags', function () {
        $this->actingAsAdmin();
        $tag = Tag::factory()->create(['name' => 'Live', 'slug' => ['en' => 'live']]);

        $this->postJson('/api/posts', $this->validPost(['title' => 'Tagged Post', 'tag_ids' => [$tag->id]]))
            ->assertCreated()
            ->assertJsonPath('data.tags.0.name', 'Live');
    });

    it('creates a post linked to a single concert and derives its event date', function () {
        $this->actingAsAdmin();
        $concert = Concert::factory()->create(['date' => '2026-05-03']);

        $this->postJson('/api/posts', $this->validPost(['title' => 'Concert Post', 'concert_ids' => [$concert->id]]))
            ->assertCreated()
            ->assertJsonPath('data.event_dates', ['2026-05-03'])
            ->assertJsonPath('data.concerts.0.id', $concert->id);
    });

    it('creates a post linked to multiple concerts (a festival) with sorted event dates', function () {
        $this->actingAsAdmin();
        $day2 = Concert::factory()->create(['date' => '2026-06-02']);
        $day1 = Concert::factory()->create(['date' => '2026-06-01']);

        $this->postJson('/api/posts', $this->validPost([
            'title'       => 'Festival Post',
            'concert_ids' => [$day2->id, $day1->id],
            'event_date_display' => 'list',
        ]))
            ->assertCreated()
            ->assertJsonPath('data.event_dates', ['2026-06-01', '2026-06-02'])
            ->assertJsonPath('data.event_date_display', 'list');
    });

    it('rejects a concert_id that does not exist', function () {
        $this->actingAsAdmin();

        $this->postJson('/api/posts', $this->validPost(['title' => 'Post', 'concert_ids' => [9999]]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['concert_ids.0']);
    });

    it('validates title is required', function () {
        $this->actingAsAdmin();

        $this->postJson('/api/posts', $this->validPost([]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['title']);
    });

    it('validates image must be a base64 data URL', function () {
        $this->actingAsAdmin();

        $this->postJson('/api/posts', $this->validPost(['title' => 'Post', 'image' => 'not-an-image']))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['image']);
    });

    // The public site resolves a post's URL per locale (/pl/ serves the Polish
    // slug, falling back to the English one) — so a Polish slug that collides
    // with a *different* post's English slug
    // would make one of them unreachable under /pl/ with no build error.
    it('rejects a Polish slug that collides with another post\'s English slug', function () {
        $this->actingAsAdmin();
        Post::factory()->create(['slug' => ['en' => 'shared-slug']]);

        $this->postJson('/api/posts', $this->validPost(['title' => 'New Post', 'slug' => ['pl' => 'shared-slug']]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['slug.pl']);
    });

    it('rejects an English slug that collides with another post\'s Polish slug', function () {
        $this->actingAsAdmin();
        Post::factory()->create(['slug' => ['en' => 'other-post', 'pl' => 'shared-slug']]);

        $this->postJson('/api/posts', $this->validPost(['title' => 'New Post', 'slug' => ['en' => 'shared-slug']]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['slug.en']);
    });

});

// ── PUT /api/posts/{post} ─────────────────────────────────────────────────────

describe('PUT /api/posts/{post}', function () {
    it('returns 401 without authentication', function () {
        $post = Post::factory()->create();

        $this->putJson("/api/posts/{$post->id}", ['title' => 'X'])->assertUnauthorized();
    });

    it('updates a post', function () {
        $this->actingAsAdmin();
        $post = Post::factory()->create(['title' => 'Old Title']);

        $this->putJson("/api/posts/{$post->id}", ['title' => 'New Title'])
            ->assertSuccessful()
            ->assertJsonPath('data.title', 'New Title');
    });

    it('syncs tags on update', function () {
        $this->actingAsAdmin();
        $post   = Post::factory()->create();
        $oldTag = Tag::factory()->create(['name' => 'Old', 'slug' => ['en' => 'old']]);
        $newTag = Tag::factory()->create(['name' => 'New', 'slug' => ['en' => 'new']]);
        $post->tags()->attach($oldTag);

        $this->putJson("/api/posts/{$post->id}", ['tag_ids' => [$newTag->id]])->assertSuccessful();

        $this->assertDatabaseMissing('post_tag', ['post_id' => $post->id, 'tag_id' => $oldTag->id]);
        $this->assertDatabaseHas('post_tag', ['post_id' => $post->id, 'tag_id' => $newTag->id]);
    });

    it('syncs concerts on update', function () {
        $this->actingAsAdmin();
        $post    = Post::factory()->create();
        $oldGig  = Concert::factory()->create(['date' => '2026-04-01']);
        $newGig  = Concert::factory()->create(['date' => '2026-05-01']);
        $post->concerts()->attach($oldGig);

        $this->putJson("/api/posts/{$post->id}", ['concert_ids' => [$newGig->id]])
            ->assertSuccessful()
            ->assertJsonPath('data.event_dates', ['2026-05-01']);

        $this->assertDatabaseMissing('post_concerts', ['post_id' => $post->id, 'concert_id' => $oldGig->id]);
        $this->assertDatabaseHas('post_concerts', ['post_id' => $post->id, 'concert_id' => $newGig->id]);
    });

    // event_date_display is validated as nullable, but the column itself is
    // NOT NULL — an explicit null must fall back rather than reach the
    // database as a constraint violation.
    it('falls back to "range" when event_date_display is explicitly nulled on update', function () {
        $this->actingAsAdmin();
        $post = Post::factory()->create(['event_date_display' => 'list']);

        $this->putJson("/api/posts/{$post->id}", ['event_date_display' => null])
            ->assertSuccessful()
            ->assertJsonPath('data.event_date_display', 'range');
    });

    it('returns 404 for a non-existent post', function () {
        $this->actingAsAdmin();

        $this->putJson('/api/posts/9999', ['title' => 'X'])->assertNotFound();
    });

    it('rejects updating the Polish slug to collide with another post\'s English slug', function () {
        $this->actingAsAdmin();
        Post::factory()->create(['slug' => ['en' => 'shared-slug']]);
        $post = Post::factory()->create();

        $this->putJson("/api/posts/{$post->id}", ['slug' => ['pl' => 'shared-slug']])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['slug.pl']);
    });

    it('allows a post to keep its own slug unchanged on update', function () {
        $this->actingAsAdmin();
        $post = Post::factory()->create(['slug' => ['en' => 'keep-me']]);

        $this->putJson("/api/posts/{$post->id}", ['slug' => ['en' => 'keep-me']])
            ->assertSuccessful();
    });
});

// ── DELETE /api/posts/{post} ──────────────────────────────────────────────────

describe('DELETE /api/posts/{post}', function () {
    it('returns 401 without authentication', function () {
        $post = Post::factory()->create();

        $this->deleteJson("/api/posts/{$post->id}")->assertUnauthorized();
    });

    it('returns 403 for member role', function () {
        $post = Post::factory()->create();
        Passport::actingAs(User::factory()->create(['role' => 'member']));

        $this->deleteJson("/api/posts/{$post->id}")->assertForbidden();
    });

    it('deletes a post', function () {
        $this->actingAsAdmin();
        $post = Post::factory()->create();

        $this->deleteJson("/api/posts/{$post->id}")->assertNoContent();

        $this->assertDatabaseMissing('posts', ['id' => $post->id]);
    });

    it('returns 404 for a non-existent post', function () {
        $this->actingAsAdmin();

        $this->deleteJson('/api/posts/9999')->assertNotFound();
    });
});

// ── press coverage on a post (added 2026-08-27) ──────────────────────────────

it('exposes the publication name alongside each press release', function () {
    $profile = \App\Models\BandProfile::factory()->create();
    $post    = \App\Models\Post::factory()->create(['published_at' => now()->subDay()]);

    $press = \App\Models\PressRelease::create([
        'profile_id'    => $profile->id,
        'url'           => 'https://gazeta-ska.example/review',
        'og_title'      => 'The most exciting brass on the scene',
        'og_site_name'  => 'Gazeta Ska',
    ]);
    $post->pressReleases()->attach($press->id);

    $this->getJson("/api/posts/{$post->id}")
        ->assertOk()
        ->assertJsonPath('data.press_releases.0.site', 'Gazeta Ska')
        ->assertJsonPath('data.press_releases.0.title', 'The most exciting brass on the scene')
        ->assertJsonPath('data.press_releases.0.url', 'https://gazeta-ska.example/review');
});

// A pull quote with no attribution reads as the band quoting itself, so the host
// stands in when the scrape found no og:site_name.
it('falls back to the url host when no site name was scraped', function () {
    $profile = \App\Models\BandProfile::factory()->create();
    $post    = \App\Models\Post::factory()->create(['published_at' => now()->subDay()]);

    $press = \App\Models\PressRelease::create([
        'profile_id' => $profile->id,
        'url'        => 'https://brassbass.example/analog-revival',
        'og_title'   => 'An all-analog revival',
    ]);
    $post->pressReleases()->attach($press->id);

    $this->getJson("/api/posts/{$post->id}")
        ->assertOk()
        ->assertJsonPath('data.press_releases.0.site', 'brassbass.example');
});

it('returns an empty event_dates array for a post with no linked concert', function () {
    $post = Post::factory()->create();

    $this->getJson("/api/posts/{$post->id}")
        ->assertOk()
        ->assertJsonPath('data.event_dates', []);
});

it('drops the pivot row when a linked concert is deleted', function () {
    $post    = Post::factory()->create();
    $concert = Concert::factory()->create();
    $post->concerts()->attach($concert);

    $concert->delete();

    $this->assertDatabaseMissing('post_concerts', ['post_id' => $post->id]);
});

it('omits press releases for a post with no coverage', function () {
    $profile = \App\Models\BandProfile::factory()->create();
    $post    = \App\Models\Post::factory()->create(['published_at' => now()->subDay()]);

    $this->getJson("/api/posts/{$post->id}")
        ->assertOk()
        ->assertJsonPath('data.press_releases', []);
});

// ── Titles and intros per language ────────────────────────────────────────────

describe('post text per language', function () {
    beforeEach(function () {
        $this->polishOnly = Post::factory()->create([
            'title'        => ['pl' => 'Tylko po polsku'],
            'intro'        => ['pl' => 'Wstęp po polsku'],
            'published_at' => now()->subDay(),
        ]);
    });

    it('serves a Polish-only post on the English site by fallback', function () {
        $this->getJson('/api/posts?lang=en')
            ->assertJsonPath('data.0.title', 'Tylko po polsku')
            ->assertJsonPath('data.0.intro', 'Wstęp po polsku')
            // No text block, so the excerpt (meta description) is the intro.
            ->assertJsonPath('data.0.excerpt', 'Wstęp po polsku');

        $this->getJson("/api/posts/{$this->polishOnly->id}?lang=en")
            ->assertJsonPath('data.title', 'Tylko po polsku')
            ->assertJsonPath('data.intro', 'Wstęp po polsku')
            // What the admin form edits: the fallback must not leak in here.
            ->assertJsonMissingPath('data.translations.title.en')
            ->assertJsonMissingPath('data.translations.intro.en');
    });

    it('serves each language its own title and intro', function () {
        $post = Post::factory()->create([
            'title'        => ['en' => 'Summer', 'pl' => 'Lato'],
            'intro'        => ['en' => 'Hot', 'pl' => 'Gorąco'],
            'published_at' => now(),
        ]);

        $this->getJson("/api/posts/{$post->id}?lang=en")
            ->assertJsonPath('data.title', 'Summer')->assertJsonPath('data.intro', 'Hot');
        $this->getJson("/api/posts/{$post->id}?lang=pl")
            ->assertJsonPath('data.title', 'Lato')->assertJsonPath('data.intro', 'Gorąco');
    });

    it('sends a null intro when no language has one', function () {
        $post = Post::factory()->create(['title' => ['en' => 'Bare'], 'intro' => [], 'published_at' => now()]);

        $this->getJson("/api/posts/{$post->id}?lang=en")->assertJsonPath('data.intro', null);
    });

    it('names it by fallback on a press article and in the clip library', function () {
        $press = \App\Models\PressRelease::factory()->create();
        $press->posts()->attach($this->polishOnly->id);
        $this->getJson("/api/press-releases/{$press->id}?lang=en")
            ->assertJsonPath('data.posts.0.title', 'Tylko po polsku');

        $clip = \App\Models\Clip::factory()->create();
        $this->polishOnly->clips()->attach($clip->id, ['position' => 0]);
        app()->setLocale('en');
        $owners = $clip->fresh()->load(['concerts', 'releases', 'shopItems', 'albums', 'posts'])->ownersList();
        expect(collect($owners)->firstWhere('type', 'post')['label'])->toBe('Tylko po polsku');
    });
});
