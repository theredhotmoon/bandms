<?php

namespace App\Http\Controllers;

use App\Models\SiteSetting;
use App\Support\SiteRebuild;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;

class SiteRebuildController extends Controller
{
    public function updateSettings(Request $request): JsonResponse
    {
        $validated = $request->validate(['auto_rebuild' => 'required|boolean']);

        SiteSetting::set('auto_rebuild', $validated['auto_rebuild'] ? 'true' : 'false');

        return response()->json(['auto_rebuild' => $validated['auto_rebuild']]);
    }

    public function rebuild(): JsonResponse
    {
        if (! SiteRebuild::rebuild()) {
            // The pending list is kept, so the admin still shows what has not
            // reached the site; a 503 makes the button's request fail rather
            // than report a rebuild that is not happening.
            return response()->json([
                'status'  => 'unavailable',
                'message' => 'The public site could not start a rebuild. Your changes are still pending.',
            ], 503);
        }

        return response()->json(['status' => 'rebuild_started']);
    }

    public function rebuildStatus(): JsonResponse
    {
        $status = ['status' => 'unknown', 'startedAt' => null, 'finishedAt' => null];

        try {
            $response = Http::timeout(5)->get('http://web:3001/status');
            if ($response->successful()) {
                $body = $response->json();
                $status = [
                    'status'     => $body['status']     ?? 'unknown',
                    'startedAt'  => $body['startedAt']  ?? null,
                    'finishedAt' => $body['finishedAt'] ?? null,
                ];
            }
        } catch (\Exception) {
            // fall through with the 'unknown' defaults above
        }

        return response()->json([
            ...$status,
            // The server's clock, in the same milliseconds as startedAt (the
            // webhook runs on this host). The admin estimates progress from
            // startedAt, and a browser clock off by a minute would otherwise
            // start the bar part-filled or hold it at zero.
            'serverNow'    => (int) round(microtime(true) * 1000),
            'autoRebuild'  => SiteSetting::get('auto_rebuild', 'false') === 'true',
            'pendingAreas' => SiteRebuild::pendingAreas(),
        ]);
    }
}
