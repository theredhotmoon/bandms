<?php

namespace App\Support;

use App\Models\SiteDirtyArea;
use App\Models\SiteSetting;
use App\Support\Activity\ActivityRecorder;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

/**
 * Asks the `web` container to rebuild the static public site, and tracks
 * which content areas have unrebuilt changes.
 *
 * Extracted from WebsiteModuleController, which owned the only copy — so every
 * *other* thing the public site bakes had to remember to call a private method
 * on an unrelated controller, and hero images did not. Anything that changes
 * baked content belongs here rather than growing a second copy.
 */
final class SiteRebuild
{
    /**
     * Call this after any write whose result the public site bakes. Always
     * records the area as dirty. If the band has asked for automatic
     * rebuilds, also asks for one, which clears the area once the web
     * container accepts. A refusal leaves it pending, and with auto-rebuild
     * on the admin's Rebuild button is enabled only then.
     */
    public static function markDirty(string $area): void
    {
        SiteDirtyArea::markDirty($area);

        if (SiteSetting::get('auto_rebuild', 'false') === 'true') {
            self::rebuild(automatic: true);
        }
    }

    /**
     * Ask for a rebuild and, only if the web container took the request,
     * clear the pending areas and put the cleared ones in the activity log.
     *
     * A refused or unreachable request keeps every pending area: the list is
     * the admin's only record of changes not on the public site, and it used
     * to be cleared whatever the webhook answered — so a `409` (a build in
     * progress), a down container or a timeout turned a save into one that
     * silently never reached the site, with nothing left to say so.
     *
     * Only areas changed up to the moment of asking are cleared: a save that
     * lands while the request is in flight may not be in the build it asked
     * for, so it stays pending for the next.
     *
     * @return bool whether the web container accepted the rebuild
     */
    public static function rebuild(bool $automatic = false): bool
    {
        $asOf = now();

        if (! self::request()) {
            return false;
        }

        // Logged as shipped: exactly the areas cleared, so the history never
        // names one still pending, nor misses one it cleared.
        $areas = SiteDirtyArea::clearUpTo($asOf);

        app(ActivityRecorder::class)->recordRebuild($areas, $automatic);

        return true;
    }

    /**
     * Ask the web container to rebuild. True only when it accepted (a 2xx:
     * `started`, or `queued` behind a build already running). The webhook
     * answered `409` to a request during a build until Dec 2026, and an
     * image from before that still does; that is a refusal like any other.
     *
     * Never throws: a rebuild that cannot be reached must not fail the write
     * that triggered it. The webhook is absent in tests and may be down in dev.
     */
    public static function request(): bool
    {
        try {
            $response = Http::timeout(5)->post('http://web:3001/rebuild');
        } catch (\Exception $e) {
            Log::warning('Public site rebuild could not be requested: '.$e::class);

            return false;
        }

        if (! $response->successful()) {
            Log::warning("Public site rebuild was refused: HTTP {$response->status()}");

            return false;
        }

        return true;
    }

    /**
     * Whether the site being served is the result of the last rebuild asked
     * for. `rebuild()` clears the pending areas when the web container takes
     * the request, which is before the build has run and says nothing about
     * whether it worked: a failed build leaves the old pages up with nothing
     * pending. So anything that must not get ahead of the public site (a file
     * the old pages still show) asks here as well.
     *
     * False while a build runs, after one failed, and when the web container
     * cannot be asked. `idle` is a container that has built nothing since it
     * started, and it builds the site before it starts serving.
     */
    public static function settled(): bool
    {
        try {
            $response = Http::timeout(5)->get('http://web:3001/status');
        } catch (\Exception $e) {
            return false;
        }

        return $response->successful() && in_array($response->json('status'), ['idle', 'done'], true);
    }

    public static function pendingAreas(): array
    {
        return SiteDirtyArea::pending();
    }
}
