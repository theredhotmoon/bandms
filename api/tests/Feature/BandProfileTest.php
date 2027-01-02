<?php

use App\Models\BandProfile;
use App\Models\EpkVersion;
use App\Models\SiteSetting;
use App\Models\TechRider;
use App\Models\User;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Schema;
use Laravel\Passport\Passport;

describe('GET /api/band-profile', function () {
    it('returns 404 when no profile exists', function () {
        $this->getJson('/api/band-profile')->assertNotFound();
    });

    it('is publicly accessible without authentication', function () {
        $this->createProfile();
        $this->getJson('/api/band-profile')->assertSuccessful();
    });

    it('returns the band name', function () {
        $this->createProfile(['name' => 'Skanking Storks']);

        $this->getJson('/api/band-profile')
            ->assertSuccessful()
            ->assertJsonPath('data.name', 'Skanking Storks');
    });

    it('includes empty members and social_links collections', function () {
        $this->createProfile();

        $this->getJson('/api/band-profile')
            ->assertSuccessful()
            ->assertJsonStructure(['data' => ['id', 'name', 'members', 'social_links']]);
    });
});

describe('PUT /api/band-profile', function () {
    beforeEach(fn () => $this->createProfile());

    it('returns 401 without authentication', function () {
        $this->putJson('/api/band-profile', ['name' => 'New Name'])->assertUnauthorized();
    });

    it('returns 403 for non-admin roles', function () {
        Passport::actingAs(User::factory()->create(['role' => 'member']));

        $this->putJson('/api/band-profile', ['name' => 'New Name'])->assertForbidden();
    });

    it('updates the band name', function () {
        $this->actingAsAdmin();

        $this->putJson('/api/band-profile', ['name' => 'Skanking Storks'])
            ->assertSuccessful()
            ->assertJsonPath('data.name', 'Skanking Storks');

        expect(BandProfile::findOrFail(1)->name)->toBe('Skanking Storks');
    });

    it('has the header logo off and the name on until they are switched', function () {
        $this->getJson('/api/band-profile')
            ->assertJsonPath('data.show_header_logo', false)
            ->assertJsonPath('data.show_header_name', true);
    });

    it('switches the header logo and name on and off', function (string $field) {
        $this->actingAsAdmin();

        foreach ([false, true, false] as $on) {
            $this->putJson('/api/band-profile', [$field => $on])
                ->assertSuccessful()
                ->assertJsonPath("data.{$field}", $on);
            $this->getJson('/api/band-profile')->assertJsonPath("data.{$field}", $on);
        }
    })->with(['show_header_logo', 'show_header_name']);

    it('leaves the header switches alone when other fields are saved', function () {
        $this->actingAsAdmin();
        $this->putJson('/api/band-profile', ['show_header_logo' => true, 'show_header_name' => false])->assertSuccessful();

        $this->putJson('/api/band-profile', ['name' => 'Skanking Storks'])
            ->assertJsonPath('data.show_header_logo', true)
            ->assertJsonPath('data.show_header_name', false);
    });

    it('rejects a header switch that is not a boolean', function (string $field, mixed $value) {
        $this->actingAsAdmin();

        $this->putJson('/api/band-profile', [$field => $value])
            ->assertUnprocessable()
            ->assertJsonValidationErrors([$field]);
    })->with(['show_header_logo', 'show_header_name'])->with([null, 'maybe']);

    it('validates name max length is 255', function () {
        $this->actingAsAdmin();

        $this->putJson('/api/band-profile', ['name' => str_repeat('a', 256)])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['name']);
    });

    it('does not allow clearing the name', function () {
        $this->actingAsAdmin();

        $this->putJson('/api/band-profile', ['name' => ''])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['name']);
    });

    it('updates all four bio versions', function () {
        $this->actingAsAdmin();

        $this->putJson('/api/band-profile', [
            'bio_short'  => 'Short (max 280).',
            'bio_medium' => 'Medium press-kit bio.',
            'bio_long'   => 'Long website bio.',
            'bio_full'   => 'Full comprehensive biography.',
        ])->assertSuccessful()
          ->assertJsonPath('data.bio_short', 'Short (max 280).')
          ->assertJsonPath('data.bio_medium', 'Medium press-kit bio.')
          ->assertJsonPath('data.bio_long', 'Long website bio.')
          ->assertJsonPath('data.bio_full', 'Full comprehensive biography.');

        $profile = BandProfile::findOrFail(1);
        expect($profile->bio_short)->toBe('Short (max 280).');
        expect($profile->bio_full)->toBe('Full comprehensive biography.');
    });

    it('validates bio_short max length is 280', function () {
        $this->actingAsAdmin();

        $this->putJson('/api/band-profile', ['bio_short' => str_repeat('x', 281)])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['bio_short']);
    });

    it('allows clearing bios to null', function () {
        $this->actingAsAdmin();

        $this->putJson('/api/band-profile', ['bio_short' => null, 'bio_medium' => null])
            ->assertSuccessful()
            ->assertJsonPath('data.bio_short', null);
    });

    it('defaults about_bio_variant to medium', function () {
        $this->getJson('/api/band-profile')
            ->assertSuccessful()
            ->assertJsonPath('data.about_bio_variant', 'medium');
    });

    it('updates about_bio_variant', function () {
        $this->actingAsAdmin();

        $this->putJson('/api/band-profile', ['about_bio_variant' => 'full'])
            ->assertSuccessful()
            ->assertJsonPath('data.about_bio_variant', 'full');

        expect(BandProfile::findOrFail(1)->about_bio_variant)->toBe('full');
    });

    it('rejects an about_bio_variant outside short/medium/long/full', function () {
        $this->actingAsAdmin();

        $this->putJson('/api/band-profile', ['about_bio_variant' => 'extra-long'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['about_bio_variant']);
    });

    it('does not allow clearing about_bio_variant to null', function () {
        $this->actingAsAdmin();

        $this->putJson('/api/band-profile', ['about_bio_variant' => null])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['about_bio_variant']);
    });

    it('updates career fields', function () {
        $this->actingAsAdmin();

        $this->putJson('/api/band-profile', [
            'formation_year'     => 2010,
            'hometown'           => 'Warsaw',
            'genres'             => 'Ska, Reggae, Dub',
            'comparable_artists' => 'Madness, The Specials',
            'artistic_statement' => 'We play ska with love.',
            'career_level'       => 2,
        ])->assertSuccessful()
          ->assertJsonPath('data.formation_year', 2010)
          ->assertJsonPath('data.hometown', 'Warsaw')
          ->assertJsonPath('data.genres', 'Ska, Reggae, Dub')
          ->assertJsonPath('data.comparable_artists', 'Madness, The Specials')
          ->assertJsonPath('data.artistic_statement', 'We play ska with love.')
          ->assertJsonPath('data.career_level', 2);
    });

    it('validates career_level must be between 1 and 4', function () {
        $this->actingAsAdmin();

        $this->putJson('/api/band-profile', ['career_level' => 0])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['career_level']);

        $this->putJson('/api/band-profile', ['career_level' => 5])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['career_level']);
    });

    it('accepts all valid career_level values', function (int $level) {
        $this->actingAsAdmin();

        $this->putJson('/api/band-profile', ['career_level' => $level])
            ->assertSuccessful()
            ->assertJsonPath('data.career_level', $level);
    })->with([1, 2, 3, 4]);

    it('updates contact fields', function () {
        $this->actingAsAdmin();

        $this->putJson('/api/band-profile', [
            'booking_email'      => 'booking@band.com',
            'press_email'        => 'press@band.com',
            'contact_email'      => 'hello@band.com',
            'tech_contact_phone' => '+48 123 456 789',
            'tech_contact_email' => 'tech@band.com',
        ])->assertSuccessful()
          ->assertJsonPath('data.booking_email', 'booking@band.com')
          ->assertJsonPath('data.press_email', 'press@band.com')
          ->assertJsonPath('data.contact_email', 'hello@band.com')
          ->assertJsonPath('data.tech_contact_phone', '+48 123 456 789')
          ->assertJsonPath('data.tech_contact_email', 'tech@band.com');
    });

    it('validates contact email fields must be valid email addresses', function () {
        $this->actingAsAdmin();

        $this->putJson('/api/band-profile', ['booking_email' => 'not-an-email'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['booking_email']);

        $this->putJson('/api/band-profile', ['press_email' => 'also-invalid'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['press_email']);

        $this->putJson('/api/band-profile', ['contact_email' => 'not-valid'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['contact_email']);

        $this->putJson('/api/band-profile', ['tech_contact_email' => 'bad'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['tech_contact_email']);
    });

    it('is a partial update — unset fields are not cleared', function () {
        $this->actingAsAdmin();

        $this->putJson('/api/band-profile', ['hometown' => 'Kraków'])
            ->assertSuccessful()
            ->assertJsonPath('data.name', 'Test Band')
            ->assertJsonPath('data.hometown', 'Kraków');
    });

    it('asks the public site to rebuild after a save, when auto-rebuild is on', function () {
        Http::fake();
        SiteSetting::set('auto_rebuild', 'true');
        $this->actingAsAdmin();

        $this->putJson('/api/band-profile', ['about_bio_variant' => 'full'])->assertSuccessful();

        Http::assertSent(fn ($request) => str_contains($request->url(), '/rebuild'));
    });

    it('does not rebuild when auto-rebuild is off', function () {
        Http::fake();
        SiteSetting::set('auto_rebuild', 'false');
        $this->actingAsAdmin();

        $this->putJson('/api/band-profile', ['about_bio_variant' => 'full'])->assertSuccessful();

        Http::assertNothingSent();
    });
});

describe('GET /api/band-profile/epk', function () {
    it('returns 404 when no profile exists', function () {
        $this->getJson('/api/band-profile/epk')->assertNotFound();
    });

    it('is publicly accessible without authentication', function () {
        $this->createProfile();

        $this->getJson('/api/band-profile/epk')->assertSuccessful();
    });

    it('returns a data key in the response', function () {
        $this->createProfile();

        $this->getJson('/api/band-profile/epk')
            ->assertSuccessful()
            ->assertJsonStructure(['data']);
    });

    it('returns the published snapshot when a published EPK version exists', function () {
        $this->createProfile();

        EpkVersion::create([
            'version_number' => 1,
            'release_reason' => 'Initial release',
            'snapshot'       => ['name' => 'Snapshot Band'],
            'status'         => 'published',
            'published_at'   => now(),
        ]);

        $this->getJson('/api/band-profile/epk')
            ->assertSuccessful()
            ->assertJsonPath('data.name', 'Snapshot Band');
    });

    it('returns the live profile data when no published EPK version exists', function () {
        $this->createProfile(['name' => 'Live Band']);

        $this->getJson('/api/band-profile/epk')
            ->assertSuccessful()
            ->assertJsonPath('data.name', 'Live Band');
    });

    it('returns the latest published snapshot when multiple published versions exist', function () {
        $this->createProfile();

        EpkVersion::create([
            'version_number' => 1,
            'release_reason' => 'First',
            'snapshot'       => ['name' => 'Old Snapshot'],
            'status'         => 'published',
            'published_at'   => now()->subDay(),
        ]);

        EpkVersion::create([
            'version_number' => 2,
            'release_reason' => 'Second',
            'snapshot'       => ['name' => 'Latest Snapshot'],
            'status'         => 'published',
            'published_at'   => now(),
        ]);

        $this->getJson('/api/band-profile/epk')
            ->assertSuccessful()
            ->assertJsonPath('data.name', 'Latest Snapshot');
    });
});


describe('epk_tech_rider_id schema', function () {
    beforeEach(fn () => $this->createProfile());

    it('has the FK column and no file columns', function () {
        expect(Schema::hasColumn('band_profiles', 'epk_tech_rider_id'))->toBeTrue()
            ->and(Schema::hasColumn('band_profiles', 'tech_rider_path'))->toBeFalse()
            ->and(Schema::hasColumn('band_profiles', 'stage_plot_path'))->toBeFalse();
    });

    it('resolves the linked rider through epkTechRider()', function () {
        $rider = TechRider::create(['profile_id' => 1, 'name' => 'Club show', 'is_active' => false]);
        BandProfile::findOrFail(1)->update(['epk_tech_rider_id' => $rider->id]);

        expect(BandProfile::findOrFail(1)->epkTechRider->id)->toBe($rider->id);
    });

    it('nulls the link when the rider is deleted', function () {
        $rider = TechRider::create(['profile_id' => 1, 'name' => 'Club show', 'is_active' => false]);
        BandProfile::findOrFail(1)->update(['epk_tech_rider_id' => $rider->id]);

        $rider->delete();

        expect(BandProfile::findOrFail(1)->epk_tech_rider_id)->toBeNull();
    });

    it('no longer exposes the upload endpoints', function () {
        $this->actingAsAdmin();

        $this->postJson('/api/band-profile/tech-rider')->assertNotFound();
        $this->deleteJson('/api/band-profile/tech-rider')->assertNotFound();
        $this->postJson('/api/band-profile/stage-plot')->assertNotFound();
        $this->deleteJson('/api/band-profile/stage-plot')->assertNotFound();
    });
});

describe('PUT /api/band-profile epk_tech_rider_id', function () {
    beforeEach(fn () => $this->createProfile());

    /** A rider with one published version, the way the module leaves it after Publish. */
    function publishedRider(string $name = 'Festival set'): TechRider
    {
        $rider = TechRider::create(['profile_id' => 1, 'name' => $name, 'is_active' => false]);
        $rider->versions()->create([
            'version_number' => 1,
            'snapshot'       => ['format' => 1],
            'status'         => 'published',
            'published_at'   => now(),
        ]);

        return $rider;
    }

    it('links a rider that has a published version', function () {
        $this->actingAsAdmin();
        $rider = publishedRider();

        $this->putJson('/api/band-profile', ['epk_tech_rider_id' => $rider->id])
            ->assertSuccessful()
            ->assertJsonPath('data.epk_tech_rider_id', $rider->id)
            ->assertJsonPath('data.tech_rider_url', "/rider/{$rider->public_token}")
            ->assertJsonPath('data.epk_tech_rider.name', 'Festival set')
            ->assertJsonPath('data.epk_tech_rider.published_version', 1);
    });

    it('rejects a rider that has never been published', function () {
        $this->actingAsAdmin();
        $rider = TechRider::create(['profile_id' => 1, 'name' => 'Draft', 'is_active' => false]);

        $this->putJson('/api/band-profile', ['epk_tech_rider_id' => $rider->id])
            ->assertUnprocessable()
            ->assertJsonPath('errors.epk_tech_rider_id.0', 'Only a rider with a published version can be linked to the EPK.');

        expect(BandProfile::findOrFail(1)->epk_tech_rider_id)->toBeNull();
    });

    it('rejects a rider whose only version is archived', function () {
        $this->actingAsAdmin();
        $rider = publishedRider();
        $rider->versions()->update(['status' => 'archived']);

        $this->putJson('/api/band-profile', ['epk_tech_rider_id' => $rider->id])
            ->assertUnprocessable();
    });

    it('rejects an id that names no rider', function () {
        $this->actingAsAdmin();

        $this->putJson('/api/band-profile', ['epk_tech_rider_id' => 999999])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('epk_tech_rider_id');
    });

    it('clears the link with null', function () {
        $this->actingAsAdmin();
        BandProfile::findOrFail(1)->update(['epk_tech_rider_id' => publishedRider()->id]);

        $this->putJson('/api/band-profile', ['epk_tech_rider_id' => null])
            ->assertSuccessful()
            ->assertJsonPath('data.epk_tech_rider_id', null)
            ->assertJsonPath('data.tech_rider_url', null)
            ->assertJsonPath('data.epk_tech_rider', null);
    });

    it('serves tech_rider_url publicly and never a stage_plot_url', function () {
        $rider = publishedRider();
        BandProfile::findOrFail(1)->update(['epk_tech_rider_id' => $rider->id]);

        $this->getJson('/api/band-profile')
            ->assertSuccessful()
            ->assertJsonPath('data.tech_rider_url', "/rider/{$rider->public_token}")
            ->assertJsonMissingPath('data.stage_plot_url');
    });

    it('serves null tech_rider_url when the rider is deleted after linking', function () {
        $rider = publishedRider();
        BandProfile::findOrFail(1)->update(['epk_tech_rider_id' => $rider->id]);
        $rider->delete();

        $this->getJson('/api/band-profile')
            ->assertSuccessful()
            ->assertJsonPath('data.tech_rider_url', null)
            ->assertJsonPath('data.epk_tech_rider', null);
    });
});

// The admin now sends every locale of a bio, a cleared one as null. It used to
// build `{ en: … || undefined }`, omitting the blank locale, and the bio is a
// translatable column whose setTranslations() merges — so clearing one
// language returned 200 and kept the old text.
it('clears one language of a bio sent as null and keeps the other', function () {
    // createProfile() is a raw DB insert, so the translation bag goes in as JSON.
    $profile = $this->createProfile(['bio_short' => json_encode(['en' => 'Old English', 'pl' => 'Polski opis'])]);
    $this->actingAsAdmin();

    $this->putJson('/api/band-profile', ['name' => $profile->name, 'bio_short' => ['en' => null, 'pl' => 'Polski opis']])
        ->assertOk();

    $fresh = $profile->fresh();
    expect($fresh->getTranslation('bio_short', 'en', false))->toBe('')
        ->and($fresh->getTranslation('bio_short', 'pl', false))->toBe('Polski opis');
});

describe('bios per language', function () {
    it('serves a Polish-only bio on the English site by fallback', function () {
        $pl = fn (string $text) => json_encode(['pl' => $text]);
        $this->createProfile([
            'bio_short'          => $pl('Krótko'),
            'bio_medium'         => $pl('Średnio'),
            'bio_long'           => $pl('<p>Długo</p>'),
            'bio_full'           => $pl('<p>W całości</p>'),
            'artistic_statement' => $pl('Manifest'),
        ]);

        $this->getJson('/api/band-profile?lang=en')
            ->assertJsonPath('data.bio_short', 'Krótko')
            ->assertJsonPath('data.bio_medium', 'Średnio')
            ->assertJsonPath('data.bio_long', '<p>Długo</p>')
            ->assertJsonPath('data.bio_full', '<p>W całości</p>')
            ->assertJsonPath('data.artistic_statement', 'Manifest')
            // What the admin form edits: the fallback must not leak in here.
            ->assertJsonMissingPath('data.translations.bio_short.en');
    });

    it('serves each language its own bio', function () {
        $this->createProfile(['bio_short' => json_encode(['en' => 'Short', 'pl' => 'Krótko'])]);

        $this->getJson('/api/band-profile?lang=en')->assertJsonPath('data.bio_short', 'Short');
        $this->getJson('/api/band-profile?lang=pl')->assertJsonPath('data.bio_short', 'Krótko');
    });

    it('does not let a blank editor stop the fallback', function (string $blank) {
        $this->createProfile(['bio_long' => json_encode(['en' => $blank, 'pl' => '<p>Długo</p>'])]);

        $this->getJson('/api/band-profile?lang=en')->assertJsonPath('data.bio_long', '<p>Długo</p>');
    })->with(['<p></p>', '<p>&nbsp;</p>', '<p><br></p>', '']);

    it('keeps a plain-text bio that starts with a "<"', function () {
        $this->createProfile(['bio_short' => json_encode(['en' => '<3 ska from Gdańsk', 'pl' => 'Krótko'])]);

        $this->getJson('/api/band-profile?lang=en')->assertJsonPath('data.bio_short', '<3 ska from Gdańsk');
    });

    it('sends null when no language holds text', function () {
        $this->createProfile(['bio_long' => json_encode(['en' => '<p></p>', 'pl' => null])]);

        $this->getJson('/api/band-profile?lang=en')->assertJsonPath('data.bio_long', null);
    });

    it('gives the press kit its bios in one language', function () {
        app()->setLocale('en');
        $profile = $this->createProfile([
            'bio_medium' => json_encode(['en' => 'Medium', 'pl' => 'Średnio']),
            'bio_long'   => json_encode(['en' => '<p></p>', 'pl' => '<p>Długo</p>']),
        ]);

        // English has a medium bio, so the Polish long one stays out: the kit
        // prints the longest it is given.
        $kit = \App\Services\EpkSnapshotBuilder::build();
        expect($kit['bio_medium'])->toBe('Medium')->and($kit['bio_long'])->toBeNull();

        $profile->fresh()->replaceTranslations('bio_medium', ['pl' => 'Średnio'])->save();
        $kit = \App\Services\EpkSnapshotBuilder::build();
        expect($kit['bio_medium'])->toBe('Średnio')->and($kit['bio_long'])->toBe('<p>Długo</p>');
    });
});

// Clearing the LAST language: the admin sends an all-null bag. It used to send
// a bare null, which Spatie applies to the request's current locale only, so a
// Polish-only bio cleared from an English browser survived.
it('clears every language of a bio sent as an all-null bag', function () {
    $profile = $this->createProfile(['bio_short' => json_encode(['pl' => 'Tylko po polsku'])]);
    $this->actingAsAdmin();

    $this->withHeader('Accept-Language', 'en')
        ->putJson('/api/band-profile', ['name' => $profile->name, 'bio_short' => ['en' => null, 'pl' => null]])
        ->assertOk();

    expect($profile->fresh()->getTranslation('bio_short', 'pl', false))->toBe('');
});
