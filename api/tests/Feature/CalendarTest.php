<?php

use App\Models\BandMember;
use App\Models\User;
use Laravel\Passport\Passport;

// ── GET /api/band-profile/calendar/events ─────────────────────────────────────

describe('GET /api/band-profile/calendar/events', function () {
    beforeEach(fn () => $this->createProfile());

    it('returns 401 without authentication', function () {
        $this->getJson('/api/band-profile/calendar/events?start=2025-01-01&end=2025-02-01')
            ->assertUnauthorized();
    });

    it('returns 403 for non-admin roles', function () {
        Passport::actingAs(User::factory()->create(['role' => 'member']));

        $this->getJson('/api/band-profile/calendar/events?start=2025-01-01&end=2025-02-01')
            ->assertForbidden();
    });

    it('validates start is required', function () {
        $this->actingAsAdmin();

        $this->getJson('/api/band-profile/calendar/events?end=2025-02-01')
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['start']);
    });

    it('validates end is required', function () {
        $this->actingAsAdmin();

        $this->getJson('/api/band-profile/calendar/events?start=2025-01-01')
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['end']);
    });

    it('validates end must be after start', function () {
        $this->actingAsAdmin();

        $this->getJson('/api/band-profile/calendar/events?start=2025-02-01&end=2025-01-01')
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['end']);
    });

    it('returns empty data array when no members have calendar_url', function () {
        $this->actingAsAdmin();
        BandMember::create(['profile_id' => 1, 'first_name' => 'John', 'last_name' => 'Doe', 'is_current' => true, 'can_login' => false]);

        $this->getJson('/api/band-profile/calendar/events?start=2025-01-01&end=2025-02-01')
            ->assertSuccessful()
            ->assertJsonPath('data', []);
    });

    // band-calendar.spec.ts stubs this response, so this is what keeps that
    // stub honest.
    it('turns a feed into events the calendar page can read', function () {
        $this->actingAsAdmin();
        memberWithFeed(ical('20250110', '20250111', 'Rehearsal'));
        $member = BandMember::first();

        $this->getJson('/api/band-profile/calendar/events?start=2025-01-01&end=2025-02-01')
            ->assertSuccessful()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.title', "{$member->first_name}: Rehearsal")
            ->assertJsonPath('data.0.start', '2025-01-10')
            ->assertJsonPath('data.0.end', '2025-01-11')
            ->assertJsonPath('data.0.allDay', true)
            ->assertJsonPath('data.0.extendedProps.source', 'member')
            ->assertJsonPath('data.0.extendedProps.memberId', $member->id)
            ->assertJsonPath('data.0.extendedProps.memberName', "{$member->first_name} {$member->last_name}");
    });

    it('leaves out the feed of a former member', function () {
        $this->actingAsAdmin();
        memberWithFeed(ical('20250110', '20250111'));
        BandMember::query()->update(['is_current' => false]);

        $this->getJson('/api/band-profile/calendar/events?start=2025-01-01&end=2025-02-01')
            ->assertSuccessful()
            ->assertJsonPath('data', []);
    });
});

// ── GET /api/band-profile/calendar/availability ───────────────────────────────

describe('GET /api/band-profile/calendar/availability', function () {
    beforeEach(fn () => $this->createProfile());

    it('is publicly accessible', function () {
        $this->getJson('/api/band-profile/calendar/availability?date=2025-06-01')
            ->assertSuccessful();
    });

    it('validates date is required', function () {
        $this->getJson('/api/band-profile/calendar/availability')
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['date']);
    });

    it('returns availability structure with no members', function () {
        $this->getJson('/api/band-profile/calendar/availability?date=2025-06-15')
            ->assertSuccessful()
            ->assertJsonStructure(['data' => ['date', 'available', 'total_members', 'busy_count']])
            ->assertJsonPath('data.available', true)
            ->assertJsonPath('data.total_members', 0);
    });

    // This endpoint needs no auth. It used to return busy_members with each
    // member's full name and role, so anyone could enumerate which musician was
    // unavailable on which day. The aggregate is all a promoter ever needed.
    it('never exposes which member is busy', function () {
        $this->getJson('/api/band-profile/calendar/availability?date=2025-06-15')
            ->assertSuccessful()
            ->assertJsonMissingPath('data.busy_members');
    });
});

// ── GET /api/band-profile/calendar/availability-range ─────────────────────────

describe('GET /api/band-profile/calendar/availability-range', function () {
    beforeEach(fn () => $this->createProfile());

    it('is publicly accessible', function () {
        $this->getJson('/api/band-profile/calendar/availability-range?start=2025-06-01&end=2025-06-30')
            ->assertSuccessful();
    });

    it('validates start and end', function () {
        $this->getJson('/api/band-profile/calendar/availability-range')
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['start', 'end']);
    });

    it('rejects an end before the start', function () {
        $this->getJson('/api/band-profile/calendar/availability-range?start=2025-06-30&end=2025-06-01')
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['end']);
    });

    // Every extra day is remote iCal parsing, so an unbounded range is a way to
    // hang the request rather than a feature.
    it('caps the range at 92 days', function () {
        $this->getJson('/api/band-profile/calendar/availability-range?start=2025-01-01&end=2025-12-31')
            ->assertUnprocessable();
    });

    it('returns one entry per day, inclusive of both ends', function () {
        $this->getJson('/api/band-profile/calendar/availability-range?start=2025-06-01&end=2025-06-30')
            ->assertSuccessful()
            ->assertJsonCount(30, 'data')
            ->assertJsonPath('data.0.date', '2025-06-01')
            ->assertJsonPath('data.29.date', '2025-06-30');
    });

    it('reports days as open when nothing is booked', function () {
        $this->getJson('/api/band-profile/calendar/availability-range?start=2025-06-01&end=2025-06-03')
            ->assertJsonPath('data.0.status', 'open');
    });

    // Same privacy contract as the single-date endpoint: coarse status only.
    it('exposes only a status per day, never member identities', function () {
        $response = $this->getJson('/api/band-profile/calendar/availability-range?start=2025-06-01&end=2025-06-03')
            ->assertSuccessful();

        foreach ($response->json('data') as $day) {
            expect(array_keys($day))->toBe(['date', 'status'])
                ->and($day['status'])->toBeIn(['open', 'held', 'booked']);
        }
    });
});
// ── availability-range: iCal day coverage ───────────────────────────────────
//
// The block below this one never created a member with a calendar_url and never
// faked a feed, so neither the expand window nor daysCovered() was ever entered —
// every assertion landed on the Concert branch instead. These drive a real iCal
// body through Http::fake so the code under test actually runs.

/** Minimal VCALENDAR with one VEVENT. `Ymd` for all-day, `Ymd\THis\Z` for timed. */
function ical(string $start, string $end, string $summary = 'Busy'): string
{
    $value = !str_contains($start, 'T') ? ';VALUE=DATE' : '';

    return implode("

", [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//test//EN',
        'BEGIN:VEVENT',
        'UID:test-' . md5($start . $end),
        'DTSTAMP:20250101T000000Z',
        "DTSTART{$value}:{$start}",
        "DTEND{$value}:{$end}",
        "SUMMARY:{$summary}",
        'END:VEVENT',
        'END:VCALENDAR',
    ]);
}

/** A current member whose feed returns $body. Cache flushed so runs cannot bleed. */
function memberWithFeed(string $body): void
{
    \Illuminate\Support\Facades\Cache::flush();
    \Illuminate\Support\Facades\Http::fake([
        '*' => \Illuminate\Support\Facades\Http::response($body, 200),
    ]);

    BandMember::factory()->create([
        'is_current'   => true,
        'calendar_url' => 'https://calendar.test/feed.ics',
    ]);
}

function statusOn(array $days, string $date): ?string
{
    foreach ($days as $day) {
        if ($day['date'] === $date) {
            return $day['status'];
        }
    }

    return null;
}

describe('availability-range iCal coverage', function () {
    beforeEach(fn () => $this->createProfile());

    // The expand window ran to midnight at the *start* of the last day.
    it('sees an event on the final day of the range', function () {
        memberWithFeed(ical('20250630T090000Z', '20250630T170000Z'));

        $days = $this->getJson('/api/band-profile/calendar/availability-range?start=2025-06-01&end=2025-06-30')
            ->assertSuccessful()->json('data');

        expect(statusOn($days, '2025-06-30'))->toBe('held');
    });

    // Only the start day was marked, so the rest of a run read as free.
    it('marks every day a multi-day timed event covers', function () {
        memberWithFeed(ical('20250610T090000Z', '20250612T180000Z'));

        $days = $this->getJson('/api/band-profile/calendar/availability-range?start=2025-06-01&end=2025-06-30')
            ->assertSuccessful()->json('data');

        expect(statusOn($days, '2025-06-10'))->toBe('held')
            ->and(statusOn($days, '2025-06-11'))->toBe('held')
            // The day it actually ends on — walking the end back for every
            // multi-day event, not just exclusive-end ones, dropped this.
            ->and(statusOn($days, '2025-06-12'))->toBe('held')
            ->and(statusOn($days, '2025-06-13'))->toBe('open');
    });

    // An all-day DTEND is exclusive: 10 -> 12 covers the 10th and 11th only.
    it('honours an exclusive all-day end', function () {
        memberWithFeed(ical('20250610', '20250612'));

        $days = $this->getJson('/api/band-profile/calendar/availability-range?start=2025-06-01&end=2025-06-30')
            ->assertSuccessful()->json('data');

        expect(statusOn($days, '2025-06-10'))->toBe('held')
            ->and(statusOn($days, '2025-06-11'))->toBe('held')
            ->and(statusOn($days, '2025-06-12'))->toBe('open');
    });

    // expand() does not clip DTSTART, so an event starting before the window
    // keyed a day outside the range and vanished.
    it('marks days for an event that started before the range', function () {
        memberWithFeed(ical('20250528T090000Z', '20250603T180000Z'));

        $days = $this->getJson('/api/band-profile/calendar/availability-range?start=2025-06-01&end=2025-06-30')
            ->assertSuccessful()->json('data');

        expect(statusOn($days, '2025-06-01'))->toBe('held')
            ->and(statusOn($days, '2025-06-03'))->toBe('held')
            ->and(statusOn($days, '2025-06-04'))->toBe('open');
    });

    it('reports open across the range when the only event is outside it', function () {
        memberWithFeed(ical('20250901T090000Z', '20250901T170000Z'));

        $days = $this->getJson('/api/band-profile/calendar/availability-range?start=2025-06-01&end=2025-06-30')
            ->assertSuccessful()->json('data');

        expect(collect($days)->pluck('status')->unique()->all())->toBe(['open']);
    });
});

// ── availability-range window and multi-day coverage (fixed 2026-08-27) ──────

describe('availability-range day coverage', function () {
    beforeEach(fn () => $this->createProfile());

    // The expand window ran to midnight *at the start* of the last day, so
    // nothing happening on it was ever seen and it always reported `open`.
    // Shape only. This passed against the buggy code, so it pins nothing about
    // the window — the iCal block above does that.
    it('emits an entry for the final day of the range', function () {
        $this->getJson('/api/band-profile/calendar/availability-range?start=2025-06-01&end=2025-06-30')
            ->assertSuccessful()
            ->assertJsonPath('data.29.date', '2025-06-30');
    });

    it('marks a concert on the final day as booked', function () {
        $venue = \App\Models\Venue::factory()->create();
        \App\Models\Concert::factory()->create(['venue_id' => $venue->id, 'date' => '2025-06-30']);

        $this->getJson('/api/band-profile/calendar/availability-range?start=2025-06-01&end=2025-06-30')
            ->assertSuccessful()
            ->assertJsonPath('data.29.status', 'booked');
    });

    it('marks a concert on the first day as booked', function () {
        $venue = \App\Models\Venue::factory()->create();
        \App\Models\Concert::factory()->create(['venue_id' => $venue->id, 'date' => '2025-06-01']);

        $this->getJson('/api/band-profile/calendar/availability-range?start=2025-06-01&end=2025-06-30')
            ->assertSuccessful()
            ->assertJsonPath('data.0.status', 'booked');
    });

    it('is rate limited', function () {
        // Unauthenticated and expensive: each uncached call expands up to 92 days
        // of iCal per member, and the cache key is the exact range.
        $route = collect(app('router')->getRoutes())
            ->first(fn ($r) => $r->getName() === 'api.calendar.availability-range');

        expect($route->gatherMiddleware())->toContain('throttle:30,1');
    });
});

// ── Band-wide shared calendar (site setting, not a member) ───────────────────
//
// The band keeps one shared "unavailability" Google Calendar beside each
// member's own. Its URL is a secret iCal address, so it lives in an admin-only
// site setting rather than on a member row: on a member it took that member's
// colour and legend entry, displaced their own calendar, and silently stopped
// counting once they were marked former.

const SHARED_URL = 'https://calendar.test/shared/private-secret/basic.ics';

function sharedFeed(string $body): void
{
    \Illuminate\Support\Facades\Cache::flush();
    \Illuminate\Support\Facades\Http::fake([
        '*' => \Illuminate\Support\Facades\Http::response($body, 200),
    ]);
    \App\Support\SharedCalendar::set(SHARED_URL);
}

describe('shared calendar setting', function () {
    beforeEach(fn () => $this->createProfile());

    it('is admin-only to read and to write', function () {
        $this->getJson('/api/band-profile/calendar/shared')->assertUnauthorized();
        $this->putJson('/api/band-profile/calendar/shared', ['url' => SHARED_URL])->assertUnauthorized();

        Passport::actingAs(User::factory()->create(['role' => 'member']));
        $this->getJson('/api/band-profile/calendar/shared')->assertForbidden();
        $this->putJson('/api/band-profile/calendar/shared', ['url' => SHARED_URL])->assertForbidden();
    });

    it('stores, returns and clears the url', function () {
        $this->actingAsAdmin();

        $this->getJson('/api/band-profile/calendar/shared')
            ->assertSuccessful()->assertJsonPath('data.url', null);

        $this->putJson('/api/band-profile/calendar/shared', ['url' => SHARED_URL])
            ->assertSuccessful()->assertJsonPath('data.url', SHARED_URL);
        $this->getJson('/api/band-profile/calendar/shared')
            ->assertJsonPath('data.url', SHARED_URL);

        $this->putJson('/api/band-profile/calendar/shared', ['url' => null])
            ->assertSuccessful()->assertJsonPath('data.url', null);
        expect(\App\Support\SharedCalendar::url())->toBeNull();
    });

    it('rejects something that is not a url', function () {
        $this->actingAsAdmin();

        $this->putJson('/api/band-profile/calendar/shared', ['url' => 'not a url'])
            ->assertUnprocessable()->assertJsonValidationErrors(['url']);
    });

    it('reaches the activity log masked', function () {
        $this->actingAsAdmin();
        $this->putJson('/api/band-profile/calendar/shared', ['url' => SHARED_URL])->assertSuccessful();

        $change = \App\Models\ActivityChange::where('subject_type', 'SiteSetting')->latest('id')->first();
        expect($change)->not->toBeNull()
            ->and($change->diff['value'][1])->toBe(['secret_url' => '***']);
        expect(json_encode(\App\Models\ActivityChange::all()->toArray()))->not->toContain('private-secret');
    });

    it('never appears in a public response', function () {
        \App\Support\SharedCalendar::set(SHARED_URL);
        BandMember::factory()->create(['is_current' => true]);

        foreach (['/api/band-profile', '/api/band-profile/members'] as $route) {
            expect($this->getJson($route)->getContent())->not->toContain('private-secret');
        }
    });
});

describe('shared calendar feeds availability and the admin view', function () {
    beforeEach(fn () => $this->createProfile());

    it('holds a day in availability-range with no member calendars at all', function () {
        sharedFeed(ical('20250610', '20250612', 'Kuba – wedding'));

        $days = $this->getJson('/api/band-profile/calendar/availability-range?start=2025-06-01&end=2025-06-30')
            ->assertSuccessful()->json('data');

        expect(statusOn($days, '2025-06-10'))->toBe('held')
            ->and(statusOn($days, '2025-06-11'))->toBe('held')
            ->and(statusOn($days, '2025-06-12'))->toBe('open');
    });

    it('makes a single date unavailable', function () {
        sharedFeed(ical('20250610', '20250611'));

        $this->getJson('/api/band-profile/calendar/availability?date=2025-06-10')
            ->assertSuccessful()
            ->assertJsonPath('data.available', false)
            ->assertJsonPath('data.total_members', 0);

        $this->getJson('/api/band-profile/calendar/availability?date=2025-06-11')
            ->assertJsonPath('data.available', true);
    });

    it('lists shared events in the admin view under no member, titled as written', function () {
        sharedFeed(ical('20250610', '20250611', 'Kuba – wedding'));
        $this->actingAsAdmin();

        $events = $this->getJson('/api/band-profile/calendar/events?start=2025-06-01&end=2025-07-01')
            ->assertSuccessful()->json('data');

        expect($events)->toHaveCount(1)
            ->and($events[0]['title'])->toBe('Kuba – wedding')
            ->and($events[0]['extendedProps']['source'])->toBe('shared')
            ->and($events[0]['extendedProps']['memberId'])->toBeNull();
    });

    it('keeps a member’s own calendar alongside the shared one', function () {
        sharedFeed(ical('20250610', '20250611', 'Shared'));
        BandMember::factory()->create([
            'is_current'   => true,
            'first_name'   => 'Kuba',
            'calendar_url' => 'https://calendar.test/kuba.ics',
        ]);
        $this->actingAsAdmin();

        $events = $this->getJson('/api/band-profile/calendar/events?start=2025-06-01&end=2025-07-01')
            ->assertSuccessful()->json('data');

        // One fake answers both URLs, so the same event arrives once per source.
        expect(collect($events)->pluck('extendedProps.source')->sort()->values()->all())
            ->toBe(['member', 'shared']);
    });
    // The first how-to said to paste the shared feed into one member's
    // calendar_url. Once it is also the band calendar, that member copy is the
    // same feed: counting it would double every event and name the member.
    it('ignores a member link that is the shared calendar itself', function () {
        sharedFeed(ical('20250610', '20250611', 'Kuba – wedding'));
        BandMember::factory()->create(['is_current' => true, 'calendar_url' => SHARED_URL]);
        $this->actingAsAdmin();

        $events = $this->getJson('/api/band-profile/calendar/events?start=2025-06-01&end=2025-07-01')
            ->assertSuccessful()->json('data');
        expect($events)->toHaveCount(1)
            ->and($events[0]['extendedProps']['source'])->toBe('shared');

        $this->getJson('/api/band-profile/calendar/availability?date=2025-06-10')
            ->assertJsonPath('data.available', false)
            ->assertJsonPath('data.busy_count', 0);
    });
    it('never writes the feed address to the log when the fetch fails', function () {
        \Illuminate\Support\Facades\Cache::flush();
        \Illuminate\Support\Facades\Http::fake(function ($request) {
            throw new \Illuminate\Http\Client\ConnectionException('cURL error 28: timed out for ' . $request->url());
        });
        \App\Support\SharedCalendar::set(SHARED_URL);
        $logged = [];
        \Illuminate\Support\Facades\Log::listen(function ($m) use (&$logged) { $logged[] = $m->message; });

        $this->getJson('/api/band-profile/calendar/availability?date=2025-06-10')->assertSuccessful();

        expect($logged)->not->toBeEmpty()
            ->and(implode("\n", $logged))->not->toContain('private-secret')
            ->and(implode("\n", $logged))->toContain('[url]');
    });
});


