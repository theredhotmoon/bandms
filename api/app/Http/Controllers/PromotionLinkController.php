<?php

namespace App\Http\Controllers;

use App\Models\PromotionPlacement;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\RateLimiter;

/**
 * The counted link, `/go/{code}`: send the visitor on to the announcement's
 * page and add one to that placement's clicks.
 *
 * Nothing about the visitor is kept: the route is registered outside the
 * `web` group (bootstrap/app.php), so no session row and no cookie. And a
 * visitor is never shown an error page — an unknown code goes to the home
 * page, and over the rate limit the redirect still happens, uncounted.
 */
class PromotionLinkController extends Controller
{
    /** Counted clicks per address per minute; beyond it the link still works. */
    private const PER_MINUTE = 30;

    /**
     * Preview fetchers and crawlers. Facebook fetches the link itself to draw
     * the preview card, which would give every post a phantom click.
     */
    private const NOT_A_PERSON = '/facebookexternalhit|facebot|bot|crawl|spider|preview|slurp|whatsapp|telegram|curl|wget|python-requests/i';

    public function __invoke(Request $request, string $code): RedirectResponse
    {
        $placement = PromotionPlacement::with('announcement')->where('code', $code)->first();
        $target    = $placement?->announcement->target_url;

        if ($target && $this->isAPerson($request) && $this->withinLimit($request)) {
            // Query builder on purpose: a click is not an edit, so it must not
            // reach the activity log (or touch updated_at).
            DB::table('promotion_placements')->where('id', $placement->id)->update([
                'clicks'          => DB::raw('clicks + 1'),
                'last_clicked_at' => now(),
            ]);
        }

        return redirect()
            ->away($target ?: rtrim((string) config('newsletter.frontend_url'), '/') . '/')
            ->header('Cache-Control', 'no-store')
            ->header('X-Robots-Tag', 'noindex');
    }

    private function isAPerson(Request $request): bool
    {
        $agent = (string) $request->userAgent();

        return !$request->isMethod('HEAD') && $agent !== '' && !preg_match(self::NOT_A_PERSON, $agent);
    }

    private function withinLimit(Request $request): bool
    {
        return (bool) RateLimiter::attempt('promotion-go:' . $request->ip(), self::PER_MINUTE, fn () => true);
    }
}
