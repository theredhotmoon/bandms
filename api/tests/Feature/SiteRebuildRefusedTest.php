<?php

use App\Models\ActivityChange;
use App\Models\SiteDirtyArea;
use App\Models\SiteSetting;
use App\Models\User;
use App\Support\SiteRebuild;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Http;
use Laravel\Passport\Passport;

/*
 * The pending list is the admin's only record of changes not yet on the
 * public site. It used to be cleared whatever the webhook answered, so a 409
 * (a build in progress), a down container or a timeout turned a save into
 * one that never reached the site, with nothing left to say so.
 */

uses(\Illuminate\Foundation\Testing\RefreshDatabase::class);

function rebuildsLogged(): int
{
    return ActivityChange::where('event', 'rebuilt')->count();
}

describe('the Rebuild button', function () {
    beforeEach(function () {
        Passport::actingAs(User::factory()->create(['role' => 'admin']));
        SiteDirtyArea::markDirty('concerts');
    });

    it('keeps the pending changes and answers 503 when the webhook refuses', function () {
        Http::fake(['http://web:3001/rebuild' => Http::response(['status' => 'building'], 409)]);

        $this->postJson('/api/admin/site/rebuild')
            ->assertStatus(503)
            ->assertJsonPath('status', 'unavailable');

        expect(SiteDirtyArea::pluck('area')->all())->toBe(['concerts'])
            ->and(rebuildsLogged())->toBe(0);
    });

    it('keeps the pending changes when the webhook answers with a server error', function () {
        Http::fake(['http://web:3001/rebuild' => Http::response(null, 500)]);

        $this->postJson('/api/admin/site/rebuild')->assertStatus(503);

        expect(SiteDirtyArea::count())->toBe(1);
    });

    it('keeps the pending changes when the web container cannot be reached', function () {
        Http::fake(fn () => throw new ConnectionException('Connection refused'));

        $this->postJson('/api/admin/site/rebuild')->assertStatus(503);

        expect(SiteDirtyArea::count())->toBe(1)
            ->and(rebuildsLogged())->toBe(0);
    });

    it('clears and logs when the webhook queues the rebuild behind a running one', function () {
        Http::fake(['http://web:3001/rebuild' => Http::response(['status' => 'queued'], 202)]);

        $this->postJson('/api/admin/site/rebuild')->assertOk();

        expect(SiteDirtyArea::count())->toBe(0)
            ->and(rebuildsLogged())->toBe(1);
    });
});

describe('auto-rebuild', function () {
    beforeEach(function () {
        SiteSetting::create(['key' => 'auto_rebuild', 'value' => 'true']);
    });

    it('keeps a save pending when the webhook refuses its rebuild', function () {
        Http::fake(['http://web:3001/rebuild' => Http::response(['status' => 'building'], 409)]);

        SiteRebuild::markDirty('concerts');

        expect(SiteDirtyArea::pluck('area')->all())->toBe(['concerts']);
    });

    it('ships the earlier pending change with the next accepted rebuild', function () {
        Http::fakeSequence('http://web:3001/rebuild')
            ->push(['status' => 'building'], 409)
            ->push(['status' => 'started'], 202);

        SiteRebuild::markDirty('concerts');
        SiteRebuild::markDirty('faqs');

        expect(SiteDirtyArea::count())->toBe(0);
    });
});

it('keeps a change saved while the request was in flight pending for the next rebuild', function () {
    Carbon::setTestNow('2026-12-07 12:00:00');
    SiteDirtyArea::markDirty('concerts');

    // A save lands while the webhook is being asked: it may not be in the
    // build that request starts, so it must not be cleared with it.
    Http::fake(function () {
        Carbon::setTestNow('2026-12-07 12:00:05');
        SiteDirtyArea::markDirty('faqs');

        return Http::response(['status' => 'started'], 202);
    });

    expect(SiteRebuild::rebuild())->toBeTrue()
        ->and(SiteDirtyArea::pluck('area')->all())->toBe(['faqs']);

    Carbon::setTestNow();
});

it('keeps a save from later in the same second pending, and logs only what it cleared', function () {
    // At second precision the two compared equal and the later save was
    // cleared with a rebuild it may have missed.
    Passport::actingAs(User::factory()->create(['role' => 'admin']));
    Carbon::setTestNow(Carbon::parse('2026-12-07 12:00:00.100'));
    SiteDirtyArea::markDirty('concerts');

    Http::fake(function () {
        Carbon::setTestNow(Carbon::parse('2026-12-07 12:00:00.400'));
        SiteDirtyArea::markDirty('faqs');

        return Http::response(['status' => 'started'], 202);
    });

    expect(SiteRebuild::rebuild())->toBeTrue()
        ->and(SiteDirtyArea::pluck('area')->all())->toBe(['faqs'])
        ->and(ActivityChange::where('event', 'rebuilt')->latest('id')->firstOrFail()->diff['areas'][1])->toBe(['concerts']);

    Carbon::setTestNow();
});
