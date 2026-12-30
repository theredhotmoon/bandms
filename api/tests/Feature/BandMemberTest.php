<?php

use App\Models\BandMember;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Laravel\Passport\Passport;

// ── GET /api/band-profile/members ─────────────────────────────────────────────

describe('GET /api/band-profile/members', function () {
    it('returns 404 when no profile exists', function () {
        $this->getJson('/api/band-profile/members')->assertNotFound();
    });

    it('is publicly accessible without authentication', function () {
        $this->createProfile();

        $this->getJson('/api/band-profile/members')->assertSuccessful();
    });

    it('returns empty collection when profile has no members', function () {
        $this->createProfile();

        $this->getJson('/api/band-profile/members')
            ->assertSuccessful()
            ->assertJsonCount(0, 'data');
    });

    it('returns current members before former members', function () {
        $this->createProfile();

        BandMember::create(['profile_id' => 1, 'first_name' => 'Former', 'last_name' => 'M', 'is_current' => false, 'sort_order' => 0, 'can_login' => false]);
        BandMember::create(['profile_id' => 1, 'first_name' => 'Active', 'last_name' => 'M', 'is_current' => true,  'sort_order' => 0, 'can_login' => false]);

        $this->getJson('/api/band-profile/members')
            ->assertSuccessful()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.first_name', 'Active');
    });

    it('returns members with social_links and instruments arrays', function () {
        $this->createProfile();
        BandMember::create(['profile_id' => 1, 'first_name' => 'John', 'last_name' => 'Doe', 'is_current' => true, 'sort_order' => 0, 'can_login' => false]);

        $this->getJson('/api/band-profile/members')
            ->assertSuccessful()
            ->assertJsonStructure(['data' => [['id', 'first_name', 'last_name', 'social_links', 'instruments']]]);
    });

    it('hides login_email from an unauthenticated request', function () {
        $this->createProfile();
        BandMember::create(['profile_id' => 1, 'first_name' => 'John', 'last_name' => 'Doe', 'is_current' => true, 'sort_order' => 0, 'can_login' => true, 'login_email' => 'john@example.com']);

        $this->getJson('/api/band-profile/members')
            ->assertSuccessful()
            ->assertJsonMissingPath('data.0.login_email');
    });

    // Regression: this route deliberately carries no auth:api middleware (the
    // public site builds from it too), so nothing switches the app's default
    // guard to 'api'. A real Bearer token sent by the admin panel must still
    // be honoured here. Passport::actingAs() can't exercise this — it sets
    // the default guard directly — so this issues a real token over a real
    // HTTP header instead, the same way the admin SPA actually calls this.
    it('exposes login_email to an admin sending a real Bearer token, even on this unmiddlewared route', function () {
        $this->createProfile();
        BandMember::create(['profile_id' => 1, 'first_name' => 'John', 'last_name' => 'Doe', 'is_current' => true, 'sort_order' => 0, 'can_login' => true, 'login_email' => 'john@example.com']);

        \Laravel\Passport\Client::factory()->asPersonalAccessTokenClient()->create();
        $admin = User::factory()->create(['role' => 'admin']);
        $token = $admin->createToken('test')->accessToken;

        $this->withHeader('Authorization', "Bearer {$token}")
            ->getJson('/api/band-profile/members')
            ->assertSuccessful()
            ->assertJsonPath('data.0.login_email', 'john@example.com');
    });

    // calendar_url is typically a Google "secret address in iCal format":
    // whoever holds it reads the whole calendar. This route is public (the
    // Astro build fetches it with no token), so the URL goes only to an admin
    // and to the member it belongs to — the one self-editing their profile,
    // whose form would otherwise load it blank and wipe it on save. Everyone
    // else gets has_calendar, which is all the calendar legend needs.
    $calendarMembers = function (): array {
        test()->createProfile();
        $own   = BandMember::create(['profile_id' => 1, 'first_name' => 'Own', 'last_name' => 'Member', 'is_current' => true, 'sort_order' => 0, 'calendar_url' => 'https://calendar.google.com/calendar/ical/own/private-secret/basic.ics']);
        $other = BandMember::create(['profile_id' => 1, 'first_name' => 'Other', 'last_name' => 'Member', 'is_current' => true, 'sort_order' => 1, 'calendar_url' => 'https://calendar.google.com/calendar/ical/other/private-secret/basic.ics']);
        BandMember::create(['profile_id' => 1, 'first_name' => 'No', 'last_name' => 'Calendar', 'is_current' => true, 'sort_order' => 2]);
        \Laravel\Passport\Client::factory()->asPersonalAccessTokenClient()->create();

        return [$own, $other];
    };

    it('hides calendar_url from an unauthenticated request but says one is set', function () use ($calendarMembers) {
        $calendarMembers();

        $res = $this->getJson('/api/band-profile/members')->assertSuccessful();
        foreach ([0, 1, 2] as $i) {
            $res->assertJsonMissingPath("data.{$i}.calendar_url");
        }
        $res->assertJsonPath('data.0.has_calendar', true)
            ->assertJsonPath('data.1.has_calendar', true)
            ->assertJsonPath('data.2.has_calendar', false);
        expect($res->getContent())->not->toContain('private-secret');
    });

    it('shows a member only their own calendar_url', function () use ($calendarMembers) {
        [$own] = $calendarMembers();
        $user  = User::factory()->create(['role' => 'member', 'band_member_id' => $own->id]);
        $token = $user->createToken('test')->accessToken;

        $this->withHeader('Authorization', "Bearer {$token}")
            ->getJson('/api/band-profile/members')
            ->assertSuccessful()
            ->assertJsonPath('data.0.calendar_url', $own->calendar_url)
            ->assertJsonMissingPath('data.1.calendar_url')
            ->assertJsonPath('data.1.has_calendar', true);
    });

    it('shows an admin every calendar_url', function () use ($calendarMembers) {
        [$own, $other] = $calendarMembers();
        $token = User::factory()->create(['role' => 'admin'])->createToken('test')->accessToken;

        $this->withHeader('Authorization', "Bearer {$token}")
            ->getJson('/api/band-profile/members')
            ->assertSuccessful()
            ->assertJsonPath('data.0.calendar_url', $own->calendar_url)
            ->assertJsonPath('data.1.calendar_url', $other->calendar_url);
    });
});

// ── POST /api/band-profile/members ────────────────────────────────────────────

describe('POST /api/band-profile/members', function () {
    beforeEach(fn () => $this->createProfile());

    it('returns 401 without authentication', function () {
        $this->postJson('/api/band-profile/members', ['first_name' => 'John', 'last_name' => 'Doe'])
            ->assertUnauthorized();
    });

    it('returns 403 for non-admin roles', function () {
        Passport::actingAs(User::factory()->create(['role' => 'member']));

        $this->postJson('/api/band-profile/members', ['first_name' => 'John', 'last_name' => 'Doe'])
            ->assertForbidden();
    });

    it('creates a band member with required fields', function () {
        $this->actingAsAdmin();

        $this->postJson('/api/band-profile/members', $this->validMember([
            'first_name' => 'John',
            'last_name'  => 'Doe',
        ]))->assertCreated()
          ->assertJsonPath('data.first_name', 'John')
          ->assertJsonPath('data.last_name', 'Doe');

        $this->assertDatabaseHas('band_members', ['profile_id' => 1, 'first_name' => 'John', 'last_name' => 'Doe']);
    });

    it('creates a member with a nickname', function () {
        $this->actingAsAdmin();

        $this->postJson('/api/band-profile/members', $this->validMember([
            'first_name' => 'Jane',
            'nickname'   => 'JJ',
            'last_name'  => 'Smith',
        ]))->assertCreated()
          ->assertJsonPath('data.nickname', 'JJ');
    });

    // `role` was dropped: a member is described by their instruments.
    it('sends no role and ignores one from an old client', function () {
        $this->actingAsAdmin();

        $this->postJson('/api/band-profile/members', $this->validMember([
            'first_name' => 'Jane',
            'last_name'  => 'Smith',
            'role'       => 'Vocals',
        ]))->assertCreated()
          ->assertJsonMissingPath('data.role');
    });

    it('validates that first_name is required', function () {
        $this->actingAsAdmin();

        $this->postJson('/api/band-profile/members', ['last_name' => 'Doe'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['first_name']);
    });

    it('validates that last_name is required', function () {
        $this->actingAsAdmin();

        $this->postJson('/api/band-profile/members', ['first_name' => 'John'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['last_name']);
    });

    it('creates a member with social links', function () {
        $this->actingAsAdmin();

        $this->postJson('/api/band-profile/members', $this->validMember([
            'first_name'   => 'John',
            'last_name'    => 'Doe',
            'social_links' => [
                ['platform' => 'instagram', 'url' => 'https://instagram.com/johndoe'],
            ],
        ]))->assertCreated()
          ->assertJsonPath('data.social_links.0.platform', 'instagram')
          ->assertJsonPath('data.social_links.0.url', 'https://instagram.com/johndoe');

        $this->assertDatabaseHas('social_links', ['platform' => 'instagram', 'member_id' => 1]);
    });

    it('validates social link platform must be a known value', function () {
        $this->actingAsAdmin();

        $this->postJson('/api/band-profile/members', [
            'first_name'   => 'John',
            'last_name'    => 'Doe',
            'social_links' => [['platform' => 'unknown_platform', 'url' => 'https://example.com']],
        ])->assertUnprocessable()
          ->assertJsonValidationErrors(['social_links.0.platform']);
    });

    it('validates quit_at must be after or equal to joined_at', function () {
        $this->actingAsAdmin();

        $this->postJson('/api/band-profile/members', [
            'first_name' => 'John',
            'last_name'  => 'Doe',
            'joined_at'  => '2020-01-01',
            'quit_at'    => '2019-01-01',
        ])->assertUnprocessable()
          ->assertJsonValidationErrors(['quit_at']);
    });
});

// ── PUT /api/band-profile/members/{member} ────────────────────────────────────

describe('PUT /api/band-profile/members/{member}', function () {
    beforeEach(fn () => $this->createProfile());

    it('returns 401 without authentication', function () {
        $member = BandMember::create(['profile_id' => 1, 'first_name' => 'John', 'last_name' => 'Doe', 'can_login' => false]);

        $this->putJson("/api/band-profile/members/{$member->id}", ['first_name' => 'Jane'])
            ->assertUnauthorized();
    });

    it('allows admin to update any member', function () {
        $this->actingAsAdmin();
        $member = BandMember::create(['profile_id' => 1, 'first_name' => 'John', 'last_name' => 'Doe', 'can_login' => false]);

        $this->putJson("/api/band-profile/members/{$member->id}", [
            'first_name' => 'Jane',
            'last_name'  => 'Smith',
        ])->assertSuccessful()
          ->assertJsonPath('data.first_name', 'Jane');

        $this->assertDatabaseHas('band_members', ['id' => $member->id, 'first_name' => 'Jane']);
    });

    it('allows a member to update their own record', function () {
        $member = BandMember::create(['profile_id' => 1, 'first_name' => 'John', 'last_name' => 'Doe', 'can_login' => false]);
        $this->actingAsMember($member->id);

        $this->putJson("/api/band-profile/members/{$member->id}", ['bio' => 'Updated bio.'])
            ->assertSuccessful()
            ->assertJsonPath('data.bio', 'Updated bio.');
    });

    it('prevents a member from altering admin-only fields on their own profile', function () {
        $member = BandMember::create([
            'profile_id'  => 1,
            'first_name'  => 'John',
            'last_name'   => 'Doe',
            'is_current'  => false,
            'can_login'   => false,
            'login_email' => 'original@example.com',
            'sort_order'  => 5,
            'joined_at'   => '2020-01-01',
            'quit_at'     => '2021-01-01',
            'photo'       => '/storage/members/original.jpg',
        ]);
        $this->actingAsMember($member->id);

        $this->putJson("/api/band-profile/members/{$member->id}", [
            'bio'         => 'Member updated bio',
            'can_login'   => true,
            'login_email' => 'escalated@example.com',
            'is_current'  => true,
            'sort_order'  => 0,
            'joined_at'   => '2022-02-02',
            'quit_at'     => '2023-03-03',
            'photo'       => 'https://example.com/not-mine.jpg',
        ])->assertSuccessful();

        $member->refresh();
        expect($member->bio)->toBe('Member updated bio')
            ->and((bool) $member->can_login)->toBeFalse()
            ->and($member->login_email)->toBe('original@example.com')
            ->and((bool) $member->is_current)->toBeFalse()
            ->and($member->sort_order)->toBe(5)
            ->and($member->joined_at->toDateString())->toBe('2020-01-01')
            ->and($member->quit_at->toDateString())->toBe('2021-01-01')
            ->and($member->photo)->toBe('/storage/members/original.jpg');
    });

    // They can upload one, so they can take it down too.
    it('lets a member remove their own photo', function () {
        $member = BandMember::create([
            'profile_id' => 1, 'first_name' => 'John', 'last_name' => 'Doe',
            'can_login'  => false, 'photo' => '/storage/members/original.jpg',
        ]);
        $this->actingAsMember($member->id);

        $this->putJson("/api/band-profile/members/{$member->id}", ['photo' => null])
            ->assertSuccessful();

        expect($member->fresh()->photo)->toBeNull();
    });

    it('forbids a member from updating another member', function () {
        $memberA = BandMember::create(['profile_id' => 1, 'first_name' => 'Alice', 'last_name' => 'A', 'can_login' => false]);
        $memberB = BandMember::create(['profile_id' => 1, 'first_name' => 'Bob',   'last_name' => 'B', 'can_login' => false]);
        $this->actingAsMember($memberA->id);

        $this->putJson("/api/band-profile/members/{$memberB->id}", ['first_name' => 'Hacked'])
            ->assertForbidden();
    });

    it('replaces social links on update', function () {
        $this->actingAsAdmin();
        $member = BandMember::create(['profile_id' => 1, 'first_name' => 'John', 'last_name' => 'Doe', 'can_login' => false]);

        $this->putJson("/api/band-profile/members/{$member->id}", [
            'social_links' => [['platform' => 'spotify', 'url' => 'https://open.spotify.com/artist/test']],
        ])->assertSuccessful();

        // Second update replaces the first set of links
        $this->putJson("/api/band-profile/members/{$member->id}", [
            'social_links' => [['platform' => 'instagram', 'url' => 'https://instagram.com/test']],
        ])->assertSuccessful();

        $this->assertDatabaseCount('social_links', 1);
        $this->assertDatabaseHas('social_links', ['platform' => 'instagram', 'member_id' => $member->id]);
    });

    it('returns 404 for a non-existent member', function () {
        $this->actingAsAdmin();

        $this->putJson('/api/band-profile/members/9999', ['first_name' => 'X'])->assertNotFound();
    });
});

// ── DELETE /api/band-profile/members/{member} ─────────────────────────────────

describe('DELETE /api/band-profile/members/{member}', function () {
    beforeEach(fn () => $this->createProfile());

    it('returns 401 without authentication', function () {
        $member = BandMember::create(['profile_id' => 1, 'first_name' => 'John', 'last_name' => 'Doe', 'can_login' => false]);

        $this->deleteJson("/api/band-profile/members/{$member->id}")->assertUnauthorized();
    });

    it('returns 403 for non-admin roles', function () {
        $member = BandMember::create(['profile_id' => 1, 'first_name' => 'John', 'last_name' => 'Doe', 'can_login' => false]);
        Passport::actingAs(User::factory()->create(['role' => 'member']));

        $this->deleteJson("/api/band-profile/members/{$member->id}")->assertForbidden();
    });

    it('deletes a member', function () {
        $this->actingAsAdmin();
        $member = BandMember::create(['profile_id' => 1, 'first_name' => 'John', 'last_name' => 'Doe', 'can_login' => false]);

        $this->deleteJson("/api/band-profile/members/{$member->id}")->assertNoContent();

        $this->assertDatabaseMissing('band_members', ['id' => $member->id]);
    });

    it('returns 404 for a non-existent member', function () {
        $this->actingAsAdmin();

        $this->deleteJson('/api/band-profile/members/9999')->assertNotFound();
    });
});

// ── PUT /api/band-profile/members/reorder ────────────────────────────────────

describe('PUT /api/band-profile/members/reorder', function () {
    beforeEach(fn () => $this->createProfile());

    it('returns 401 without authentication', function () {
        $this->putJson('/api/band-profile/members/reorder', ['ids' => []])->assertUnauthorized();
    });

    it('returns 403 for non-admin roles', function () {
        Passport::actingAs(User::factory()->create(['role' => 'member']));

        $this->putJson('/api/band-profile/members/reorder', ['ids' => []])->assertForbidden();
    });

    it('reorders members by updating sort_order', function () {
        $this->actingAsAdmin();
        $memberA = BandMember::create(['profile_id' => 1, 'first_name' => 'A', 'last_name' => 'A', 'sort_order' => 0, 'can_login' => false]);
        $memberB = BandMember::create(['profile_id' => 1, 'first_name' => 'B', 'last_name' => 'B', 'sort_order' => 1, 'can_login' => false]);

        $this->putJson('/api/band-profile/members/reorder', [
            'ids' => [$memberB->id, $memberA->id],
        ])->assertSuccessful()
          ->assertJsonPath('ok', true);

        expect(BandMember::find($memberB->id)->sort_order)->toBe(0);
        expect(BandMember::find($memberA->id)->sort_order)->toBe(1);
    });

    it('validates ids is required', function () {
        $this->actingAsAdmin();

        $this->putJson('/api/band-profile/members/reorder', [])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['ids']);
    });
});

// ── Every member plays something ─────────────────────────────────────────────

describe('a member has an instrument', function () {
    beforeEach(function () {
        $this->createProfile();
        $this->actingAsAdmin();
        $this->trumpet = \App\Models\Instrument::create(['name' => 'Trumpet', 'category' => 'Brass']);
    });

    it('refuses a new member with no instrument', function () {
        $this->postJson('/api/band-profile/members', ['first_name' => 'No', 'last_name' => 'Part'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['instrument_ids']);

        $this->assertDatabaseMissing('band_members', ['first_name' => 'No']);
    });

    // A role used to count as a part. It no longer exists, so an old client
    // sending one alone is refused like a member with nothing.
    it('does not count a role sent by an old client', function () {
        $this->postJson('/api/band-profile/members', ['first_name' => 'No', 'last_name' => 'Part', 'role' => 'Sound engineer'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['instrument_ids']);
    });

    it('accepts a new member with only an instrument', function () {
        $this->postJson('/api/band-profile/members', [
            'first_name' => 'Has', 'last_name' => 'Trumpet', 'instrument_ids' => [$this->trumpet->id],
        ])->assertCreated();
    });

    it('refuses an update that clears every instrument', function () {
        $member = BandMember::create(['profile_id' => 1, 'first_name' => 'A', 'last_name' => 'B', 'can_login' => false]);
        $member->instruments()->sync([$this->trumpet->id]);

        $this->putJson("/api/band-profile/members/{$member->id}", ['instrument_ids' => []])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['instrument_ids']);

        expect($member->fresh()->instruments->pluck('id')->all())->toBe([$this->trumpet->id]);
    });

    it('lets an update that touches no instrument through, even for a member with none', function () {
        $member = BandMember::create(['profile_id' => 1, 'first_name' => 'A', 'last_name' => 'B', 'can_login' => false]);

        $this->putJson("/api/band-profile/members/{$member->id}", ['bio' => 'New bio'])
            ->assertSuccessful();
    });

    it('judges a field the update did not send by its stored value', function () {
        $member = BandMember::create(['profile_id' => 1, 'first_name' => 'A', 'last_name' => 'B', 'can_login' => false]);
        $member->instruments()->sync([$this->trumpet->id]);

        // Clearing the main instrument is fine: the stored pivot still counts.
        $this->putJson("/api/band-profile/members/{$member->id}", ['main_instrument_id' => null])
            ->assertSuccessful();
    });

    // `update()` used to sync `instrument_ids ?? []`, so any PUT that left the
    // key out — a partial update — silently removed every instrument.
    it('keeps the instruments when an update does not send them', function () {
        $member = BandMember::create(['profile_id' => 1, 'first_name' => 'A', 'last_name' => 'B', 'can_login' => false]);
        $member->instruments()->sync([$this->trumpet->id]);

        $this->putJson("/api/band-profile/members/{$member->id}", ['bio' => 'New bio'])
            ->assertSuccessful();

        expect($member->fresh()->instruments->pluck('id')->all())->toBe([$this->trumpet->id]);
    });

    // Same wipe, for links: `socialLinks()->delete()` ran on every update.
    it('keeps the social links when an update does not send them', function () {
        $member = BandMember::create(['profile_id' => 1, 'first_name' => 'A', 'last_name' => 'B', 'can_login' => false]);
        $member->socialLinks()->create(['profile_id' => 1, 'platform' => 'instagram', 'url' => 'https://instagram.com/a', 'position' => 0]);

        $this->putJson("/api/band-profile/members/{$member->id}", ['public_page' => false])
            ->assertSuccessful();

        expect($member->fresh()->socialLinks->pluck('url')->all())->toBe(['https://instagram.com/a']);
    });

    it('still clears the social links when an update sends an empty list', function () {
        $member = BandMember::create(['profile_id' => 1, 'first_name' => 'A', 'last_name' => 'B', 'can_login' => false]);
        $member->socialLinks()->create(['profile_id' => 1, 'platform' => 'instagram', 'url' => 'https://instagram.com/a', 'position' => 0]);

        $this->putJson("/api/band-profile/members/{$member->id}", ['social_links' => []])
            ->assertSuccessful();

        expect($member->fresh()->socialLinks)->toHaveCount(0);
    });

    // My Profile: the rule reads the request, the write reads the validated
    // data, and a member's data has fields stripped — the two must agree.
    it('refuses a musician clearing their instruments on their own profile', function () {
        $member = BandMember::create(['profile_id' => 1, 'first_name' => 'A', 'last_name' => 'B', 'can_login' => false]);
        $member->instruments()->sync([$this->trumpet->id]);
        $this->actingAsMember($member->id);

        $this->putJson("/api/band-profile/members/{$member->id}", ['instrument_ids' => []])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['instrument_ids']);

        expect($member->fresh()->instruments->pluck('id')->all())->toBe([$this->trumpet->id]);
    });

    // The main instrument is a column beside the pivot; on its own it counts.
    it('accepts a new member with only a main instrument', function () {
        $this->postJson('/api/band-profile/members', [
            'first_name' => 'Has', 'last_name' => 'Main', 'main_instrument_id' => $this->trumpet->id,
        ])->assertCreated();
    });

    it('counts a stored main instrument when the pivot is empty', function () {
        $member = BandMember::create([
            'profile_id' => 1, 'first_name' => 'A', 'last_name' => 'B',
            'main_instrument_id' => $this->trumpet->id, 'can_login' => false,
        ]);

        $this->putJson("/api/band-profile/members/{$member->id}", ['instrument_ids' => []])
            ->assertSuccessful();
    });

    it('refuses an update that clears the main instrument too', function () {
        $member = BandMember::create([
            'profile_id' => 1, 'first_name' => 'A', 'last_name' => 'B',
            'main_instrument_id' => $this->trumpet->id, 'can_login' => false,
        ]);

        // Sending only the main instrument is judged: it can remove the last part.
        $this->putJson("/api/band-profile/members/{$member->id}", ['main_instrument_id' => null])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['instrument_ids']);

        expect($member->fresh()->main_instrument_id)->toBe($this->trumpet->id);
    });
});

describe('POST /api/band-profile/members/{member}/photo', function () {
    beforeEach(function () {
        Storage::fake('public');
        $this->createProfile();
        $this->owner = BandMember::create(['profile_id' => 1, 'first_name' => 'Own', 'last_name' => 'Er', 'can_login' => true]);
        $this->other = BandMember::create(['profile_id' => 1, 'first_name' => 'Oth', 'last_name' => 'Er', 'can_login' => false]);
    });

    it('lets a member with an account upload their own photo', function () {
        $this->actingAsMember($this->owner->id);

        $this->postJson("/api/band-profile/members/{$this->owner->id}/photo", ['photo' => UploadedFile::fake()->image('me.jpg', 200, 200)])
            ->assertOk();

        $stored = $this->owner->fresh()->photo;
        expect($stored)->toStartWith('/storage/members/');
        Storage::disk('public')->assertExists(substr($stored, strlen('/storage/')));
    });

    it("forbids a member from uploading to another member's record", function () {
        $this->actingAsMember($this->owner->id);

        $this->postJson("/api/band-profile/members/{$this->other->id}/photo", ['photo' => UploadedFile::fake()->image('me.jpg', 200, 200)])
            ->assertForbidden();

        expect($this->other->fresh()->photo)->toBeNull();
    });

    it('forbids a member account that is linked to no band member', function () {
        $this->actingAsMember(null);

        $this->postJson("/api/band-profile/members/{$this->owner->id}/photo", ['photo' => UploadedFile::fake()->image('me.jpg', 200, 200)])
            ->assertForbidden();
    });

    it('forbids a publisher, who owns no band member', function () {
        Passport::actingAs(User::factory()->create(['role' => 'publisher', 'band_member_id' => $this->owner->id]));

        $this->postJson("/api/band-profile/members/{$this->owner->id}/photo", ['photo' => UploadedFile::fake()->image('me.jpg', 200, 200)])
            ->assertForbidden();
    });

    it('still lets an admin upload for any member', function () {
        $this->actingAsAdmin();

        $this->postJson("/api/band-profile/members/{$this->other->id}/photo", ['photo' => UploadedFile::fake()->image('me.jpg', 200, 200)])
            ->assertOk();

        expect($this->other->fresh()->photo)->toStartWith('/storage/members/');
    });

    it('rejects an anonymous upload', function () {
        $this->postJson("/api/band-profile/members/{$this->owner->id}/photo", ['photo' => UploadedFile::fake()->image('me.jpg', 200, 200)])
            ->assertUnauthorized();
    });

    it('rejects a file that is not an image and keeps the current photo', function () {
        $this->owner->update(['photo' => '/storage/members/old.jpg']);
        $this->actingAsMember($this->owner->id);

        $this->postJson("/api/band-profile/members/{$this->owner->id}/photo", [
            'photo' => UploadedFile::fake()->create('notes.pdf', 10, 'application/pdf'),
        ])->assertUnprocessable()->assertJsonValidationErrors('photo');

        expect($this->owner->fresh()->photo)->toBe('/storage/members/old.jpg');
    });
});
