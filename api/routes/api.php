<?php

use App\Http\Controllers\AssistantController;
use App\Http\Controllers\CrawlerSettingsController;
use App\Http\Controllers\AssistantBlockedSiteController;
use App\Http\Controllers\AssistantFindingController;
use App\Http\Controllers\ClipController;
use App\Http\Controllers\ClipMetadataController;
use App\Http\Controllers\ConcertTicketController;
use App\Http\Controllers\ContactController;
use App\Http\Controllers\FaqController;
use App\Http\Controllers\HeroImageController;
use App\Http\Controllers\PresaleCodeController;
use App\Http\Controllers\TicketTransferController;
use App\Http\Controllers\FanAccountController;
use App\Http\Controllers\FanAuthController;
use App\Http\Controllers\FanSocialAuthController;
use App\Http\Controllers\CheckoutController;
use App\Http\Controllers\OrderController;
use App\Http\Controllers\ShopItemController;
use App\Http\Controllers\ShopItemVariantController;
use App\Http\Controllers\ShopCategoryController;
use App\Http\Controllers\NewsletterSubscriberController;
use App\Http\Controllers\ActivityLogController;
use App\Http\Controllers\AlbumController;
use App\Http\Controllers\FacebookSyncController;
use App\Http\Controllers\SetlistController;
use App\Http\Controllers\SetlistFmController;
use App\Http\Controllers\SongController;
use App\Http\Controllers\BandCalendarController;
use App\Http\Controllers\EpkVersionController;
use App\Http\Controllers\UserController;
use App\Http\Controllers\AuthorController;
use App\Http\Controllers\TechRiderConfirmationController;
use App\Http\Controllers\TechRiderController;
use App\Http\Controllers\TechRiderVersionController;
use App\Http\Controllers\PressReleaseController;
use App\Http\Controllers\PromotionAnnouncementController;
use App\Http\Controllers\PromotionGroupController;
use App\Http\Controllers\PromotionPlacementController;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\BandController;
use App\Http\Controllers\BandMemberController;
use App\Http\Controllers\BandMemberSetupController;
use App\Http\Controllers\BandLogoController;
use App\Http\Controllers\BandProfileController;
use App\Http\Controllers\ConcertController;
use App\Http\Controllers\ContentLocaleController;
use App\Http\Controllers\HealthCheckController;
use App\Http\Controllers\InstrumentController;
use App\Http\Controllers\PhotoController;
use App\Http\Controllers\AdminCommentController;
use App\Http\Controllers\PostCommentController;
use App\Http\Controllers\PostController;
use App\Http\Controllers\ReleaseController;
use App\Http\Controllers\SocialLinkController;
use App\Http\Controllers\TourController;
use App\Http\Controllers\TagController;
use App\Http\Controllers\VenueController;
use App\Http\Controllers\WebsiteModuleController;
use App\Http\Controllers\WelcomeNearbyController;
use App\Http\Controllers\WelcomeSettingsController;
use App\Http\Controllers\SiteRebuildController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Public routes
|--------------------------------------------------------------------------
*/

Route::get('/health', HealthCheckController::class)->name('api.health');
Route::get('/site-config', [WebsiteModuleController::class, 'siteConfig'])->name('api.site-config');

/*
|--------------------------------------------------------------------------
| Auth routes (public — rate-limited)
|--------------------------------------------------------------------------
*/

Route::prefix('auth')->name('api.auth.')->group(function () {

    Route::post('/login', [AuthController::class, 'login'])
        ->middleware('throttle:login')
        ->name('login');

    Route::post('/logout', [AuthController::class, 'logout'])
        ->middleware('auth:api')
        ->name('logout');
});

/*
|--------------------------------------------------------------------------
| Public read-only routes
|--------------------------------------------------------------------------
*/

Route::get('/band-profile', [BandProfileController::class, 'show'])->name('api.band-profile.show');
// Throttled for the same reason as the range endpoint below, and more so: this
// one caches nothing but the raw feed body, so every call re-runs Reader::read()
// and expand() for every member.
Route::get('/band-profile/calendar/availability', [BandCalendarController::class, 'availability'])
    ->middleware('throttle:30,1')
    ->name('api.calendar.availability');
// Throttled: unauthenticated, and each uncached call expands up to 92 days of
// iCal for every member. The 5-minute cache is keyed on the exact range, so
// shifting it by a day sidesteps it — cheap CPU amplification otherwise.
Route::get('/band-profile/calendar/availability-range', [BandCalendarController::class, 'availabilityRange'])
    ->middleware('throttle:30,1')
    ->name('api.calendar.availability-range');
Route::get('/band-profile/epk', [BandProfileController::class, 'showEpk'])->name('api.band-profile.epk');
Route::get('/band-profile/members', [BandMemberController::class, 'index'])->name('api.band-profile.members.index');
Route::get('/band-profile/social-links', [SocialLinkController::class, 'index'])->name('api.band-profile.social-links.index');

// Public, fail-open geo lookup for the welcome screen; the IP is read, never echoed or stored.
Route::get('/welcome/nearby', WelcomeNearbyController::class)
    ->middleware('throttle:30,1,welcome-nearby')
    ->name('api.welcome.nearby');

Route::get('/concerts', [ConcertController::class, 'index'])->name('api.concerts.index');
Route::get('/concerts/{concert}', [ConcertController::class, 'show'])->name('api.concerts.show');
Route::get('/concerts/{concert}/setlist', [SetlistController::class, 'showByConcert'])->name('api.concerts.setlist');
Route::get('/concerts/{concert}/tickets', [ConcertTicketController::class, 'index'])->name('api.concerts.tickets.index');


Route::get('/tags', [TagController::class, 'index'])->name('api.tags.index');
Route::get('/tags/{tag}', [TagController::class, 'show'])->name('api.tags.show');

// A search scans every post and block, and the News page sends one per
// pause in typing; the limiter only counts requests that carry one, so the
// site build's many plain reads are never throttled.
Route::get('/posts', [PostController::class, 'index'])->middleware('throttle:post-search')->name('api.posts.index');
// Must precede /posts/{post}, which would capture "featured".
Route::get('/posts/featured', [PostController::class, 'featured'])->name('api.posts.featured');
Route::get('/posts/{post}', [PostController::class, 'show'])->name('api.posts.show');
// Drafts, for the public build's preview pages — reachable only from inside
// the Docker network (InternalOnly; Caddy refuses /api/internal/* too).
Route::get('/internal/post-previews', [PostController::class, 'previews'])
    ->middleware('internal')->name('api.internal.post-previews');
// Read by the browser at runtime, never by the site build. A fan token is
// optional here (it only decides `mine`), so this is not behind fan.auth.
Route::get('/posts/{post}/comments', [PostCommentController::class, 'index'])
    ->middleware('throttle:120,1,post-comments')->name('api.posts.comments.index');

Route::get('/albums', [AlbumController::class, 'index'])->name('api.albums.index');
Route::get('/albums/{album}', [AlbumController::class, 'show'])->name('api.albums.show');

Route::get('/photos', [PhotoController::class, 'index'])->name('api.photos.index');
Route::get('/photos/{photo}', [PhotoController::class, 'show'])->name('api.photos.show');

Route::get('/releases', [ReleaseController::class, 'index'])->name('api.releases.index');
Route::get('/releases/{release}', [ReleaseController::class, 'show'])->name('api.releases.show');

Route::get('/tech-riders/active', [TechRiderController::class, 'showActive'])->name('api.tech-riders.active');
Route::get('/public/rider/{token}', [TechRiderController::class, 'showByToken'])->name('api.tech-riders.public');

Route::get('/tours', [TourController::class, 'index'])->name('api.tours.index');
Route::get('/tours/{tour}', [TourController::class, 'show'])->name('api.tours.show');

Route::get('/press-releases', [PressReleaseController::class, 'index'])->name('api.press-releases.index');
Route::get('/press-releases/{pressRelease}', [PressReleaseController::class, 'show'])->name('api.press-releases.show');

Route::get('/clips', [ClipController::class, 'index'])->name('api.clips.index');

Route::get('/instruments', [InstrumentController::class, 'index'])->name('api.instruments.index');

Route::get('/shop', [ShopItemController::class, 'index'])->name('api.shop.index');
Route::get('/shop/by-slug/{slug}', [ShopItemController::class, 'showBySlug'])->name('api.shop.show-by-slug');
Route::get('/shop/{shopItem}', [ShopItemController::class, 'show'])->name('api.shop.show');
Route::get('/shop-categories', [ShopCategoryController::class, 'index'])->name('api.shop-categories.index');

Route::post('/checkout', [CheckoutController::class, 'checkout'])->middleware('throttle:20,1')->name('api.checkout');
Route::post('/webhooks/stripe', [CheckoutController::class, 'webhook'])->name('api.webhooks.stripe');
Route::get('/orders/{uuid}', [OrderController::class, 'show'])->middleware('throttle:30,1')->name('api.orders.show');

Route::get('/tickets/{uuid}/qr', [ConcertTicketController::class, 'qrCode'])->middleware('throttle:30,1')->name('api.tickets.qr');
Route::get('/tickets/{uuid}/pdf', [ConcertTicketController::class, 'pdf'])->middleware('throttle:30,1')->name('api.tickets.pdf');
Route::get('/tickets/{uuid}/wallet/apple', [ConcertTicketController::class, 'walletApple'])->middleware('throttle:30,1')->name('api.tickets.wallet.apple');
Route::get('/tickets/{uuid}/wallet/google', [ConcertTicketController::class, 'walletGoogle'])->middleware('throttle:30,1')->name('api.tickets.wallet.google');

Route::get('/faqs', [FaqController::class, 'index'])->name('api.faqs.index');

Route::post('/contact', [ContactController::class, 'store'])
    ->middleware('throttle:5,1')
    ->name('api.contact.store');

Route::post('/newsletter/subscribe', [NewsletterSubscriberController::class, 'subscribe'])
    ->middleware('throttle:5,1')
    ->name('api.newsletter.subscribe');

Route::get('/newsletter/confirm/{token}', [NewsletterSubscriberController::class, 'confirm'])
    ->middleware('throttle:20,1')
    ->name('api.newsletter.confirm');

Route::get('/newsletter/unsubscribe/{token}', [NewsletterSubscriberController::class, 'unsubscribe'])
    ->middleware('throttle:20,1')
    ->name('api.newsletter.unsubscribe');

/*
|--------------------------------------------------------------------------
| Fan auth (public)
|--------------------------------------------------------------------------
|
| These carry an explicit throttle *prefix*, and it is load-bearing.
| An inline `throttle:5,1` keys its counter on sha1(domain|ip) alone — not on
| the route — so every inline-throttled endpoint in this file shares one
| bucket per visitor and only the ceiling differs. A fan who had loaded a few
| availability months, looked up an order or subscribed to the newsletter had
| already spent the five attempts sign-in is allowed, and got a 429 before
| typing anything. Verified against the running stack: three POSTs to
| /api/presale-codes/validate (limit 30) took magic-link's remaining from 4
| to 0.
|
| The prefix gives each of these its own counter, which is what the declared
| limits were always meant to mean. The rest of the file still shares one —
| see the note in TODO.md. FanAuthThrottleTest pins this.
|
*/

Route::prefix('fan/auth')->group(function () {
    Route::post('magic-link', [FanAccountController::class, 'requestMagicLink'])
        ->middleware('throttle:5,1,fan-magic-link');
    Route::get('verify', [FanAccountController::class, 'verifyMagicLink'])
        ->middleware('throttle:20,1,fan-verify');
    // Mails a link to any address it is given, so it is held as tight as magic-link.
    Route::post('register', [FanAuthController::class, 'register'])
        ->middleware('throttle:5,1,fan-register');
    // The route throttle is per address; the per-email failure limit lives in
    // FanAuthController, so a botnet cannot guess one fan's password from many IPs.
    Route::post('login', [FanAuthController::class, 'login'])
        ->middleware('throttle:10,1,fan-login');
    // Public, marks nothing dirty and is never baked by the site build.
    Route::get('providers', [FanAuthController::class, 'providers'])
        ->middleware('throttle:60,1,fan-providers');
    // Page navigations, not fetches: both answer with a redirect.
    Route::get('{provider}/redirect', [FanSocialAuthController::class, 'redirect'])
        ->whereIn('provider', ['google', 'facebook'])->middleware('throttle:fan-social-redirect');
    Route::get('{provider}/callback', [FanSocialAuthController::class, 'callback'])
        ->whereIn('provider', ['google', 'facebook'])->middleware('throttle:fan-social-callback');
});

// Fan portal (fan-auth protected)
Route::prefix('fan')->middleware('fan.auth')->group(function () {
    Route::get('me', [FanAccountController::class, 'me']);
    Route::get('tickets', [FanAccountController::class, 'tickets']);
    Route::get('orders', [FanAccountController::class, 'orders']);
    // The only fan route that had no throttle at all, and it dispatches
    // SendTicketTransferNotification on every call — so one session was an
    // unbounded outbound-mail endpoint (loop `to_email` over a list). Reachable
    // only once sign-in works, which is the accident that hid it; see TODO.md.
    Route::post('tickets/{uuid}/transfer', [TicketTransferController::class, 'initiate'])
        ->middleware('throttle:20,1,fan-transfer');
    Route::put('me/password', [FanAuthController::class, 'setPassword'])
        ->middleware('throttle:10,1,fan-password');
    Route::post('auth/logout', [FanAccountController::class, 'logout']);

    // Comments on news. Own throttle prefixes, for the reason given above
    // the fan auth routes: an inline throttle shares one bucket per visitor.
    Route::put('me', [FanAccountController::class, 'updateMe'])
        ->middleware('throttle:10,1,fan-profile');
    // The band's per-fan limit is CommentSettings, checked in the controller.
    // This is only the address-keyed backstop behind it, set above the
    // highest limit the band can choose per minute's worth of posting.
    Route::post('posts/{post}/comments', [PostCommentController::class, 'store'])
        ->middleware('throttle:30,1,fan-comment');
    Route::delete('comments/{comment}', [PostCommentController::class, 'destroy'])
        ->middleware('throttle:30,1,fan-comment-delete');
});

// Ticket claim — public (recipient may not have an account)
Route::post('/tickets/claim/{token}', [TicketTransferController::class, 'claim'])
    ->middleware('throttle:20,1,ticket-claim');

// Public presale code validation (BEFORE auth:api group — no auth required)
Route::post('/presale-codes/validate', [PresaleCodeController::class, 'validate'])->middleware('throttle:30,1');

/*
|--------------------------------------------------------------------------
| Protected routes — valid Passport Bearer token required
|--------------------------------------------------------------------------
*/

Route::middleware('auth:api')->group(function () {
    Route::get('/user', fn (Request $request) => $request->user())->name('api.user');

    // ── Any authenticated user: venues read ────────────────────────────────
    Route::get('/venues', [VenueController::class, 'index'])->name('api.venues.index');
    Route::get('/venues/{venue}', [VenueController::class, 'show'])->name('api.venues.show');

    // ── Any authenticated user: the band's content-language order ──────────
    // Read by every translated form, publishers' post editor included, so it
    // cannot sit behind role:admin. Changing it is admin-only (below).
    Route::get('/admin/content-locales', [ContentLocaleController::class, 'show'])->name('api.admin.content-locales.show');

    // ── Any authenticated user: the admin assistant ────────────────────────
    // Same reasoning: every translated form carries the Translate button. The
    // throttle carries its own key — an inline `throttle:60,1` would share one
    // counter with every other inline-throttled route in this file (see the
    // fan-routes note below).
    Route::post('/admin/assistant/rewrite', [AssistantController::class, 'rewrite'])
        ->middleware('throttle:30,1,assistant-rewrite')
        ->name('api.admin.assistant.rewrite');
    Route::get('/admin/assistant/capabilities', [AssistantController::class, 'capabilities'])
        ->name('api.admin.assistant.capabilities');
    Route::post('/admin/assistant/translate', [AssistantController::class, 'translate'])
        ->middleware('throttle:60,1,assistant-translate')
        ->name('api.admin.assistant.translate');

    // ── Member + Admin: own BandMember record & setups ─────────────────────

    // Static segment must come before the {member} wildcard to avoid shadowing.
    Route::put('/band-profile/members/reorder', [BandMemberController::class, 'reorder'])
        ->middleware('role:admin')
        ->name('api.band-profile.members.reorder');

    Route::put('/band-profile/members/{member}', [BandMemberController::class, 'update'])
        ->middleware('role:admin,member')
        ->name('api.band-profile.members.update');

    Route::post('/band-profile/members/{member}/photo', [BandMemberController::class, 'uploadPhoto'])
        ->middleware('role:admin,member')
        ->name('api.band-profile.members.photo.upload');

    Route::get('/band-profile/members/{member}/setups', [BandMemberSetupController::class, 'index'])
        ->middleware('role:admin,member')
        ->name('api.member-setups.index');
    Route::post('/band-profile/members/{member}/setups', [BandMemberSetupController::class, 'store'])
        ->middleware('role:admin,member')
        ->name('api.member-setups.store');
    Route::get('/band-profile/members/{member}/setups/{setup}', [BandMemberSetupController::class, 'show'])
        ->middleware('role:admin,member')
        ->name('api.member-setups.show');
    Route::put('/band-profile/members/{member}/setups/{setup}', [BandMemberSetupController::class, 'update'])
        ->middleware('role:admin,member')
        ->name('api.member-setups.update');
    Route::delete('/band-profile/members/{member}/setups/{setup}', [BandMemberSetupController::class, 'destroy'])
        ->middleware('role:admin,member')
        ->name('api.member-setups.destroy');

    // ── Member + Admin: confirming your own rig for a gig ──────────────────

    Route::get('/my-rider-confirmations', [TechRiderConfirmationController::class, 'mine'])
        ->middleware('role:admin,member')
        ->name('api.rider-confirmations.mine');
    Route::post('/tech-riders/{techRider}/confirm', [TechRiderConfirmationController::class, 'confirm'])
        ->middleware('role:admin,member')
        ->name('api.rider-confirmations.confirm');

    // ── Publisher + Admin: posts ────────────────────────────────────────────

    // Whether news comments are on site-wide — read by the post editor.
    Route::get('/admin/comment-switch', [AdminCommentController::class, 'switch'])
        ->middleware('role:admin,publisher')
        ->name('api.admin.comment-switch.show');

    // The editor reads through these, not the public GETs, because the public
    // list and detail hide drafts (null published_at).
    Route::get('/admin/posts', [PostController::class, 'adminIndex'])
        ->middleware('role:admin,publisher')
        ->name('api.admin.posts.index');
    Route::get('/admin/posts/{post}', [PostController::class, 'adminShow'])
        ->middleware('role:admin,publisher')
        ->name('api.admin.posts.show');
    Route::post('/posts', [PostController::class, 'store'])
        ->middleware('role:admin,publisher')
        ->name('api.posts.store');
    // Must precede PUT /posts/{post} — otherwise "blocks" is captured as {post}.
    Route::post('/posts/image', [PostController::class, 'uploadImage'])
        ->middleware('role:admin,publisher')
        ->name('api.posts.image');
    Route::post('/posts/blocks/image', [PostController::class, 'uploadBlockImage'])
        ->middleware('role:admin,publisher')
        ->name('api.posts.blocks.image');
    Route::put('/posts/{post}', [PostController::class, 'update'])
        ->middleware('role:admin,publisher')
        ->name('api.posts.update');
    Route::put('/posts/{post}/highlight', [PostController::class, 'highlight'])
        ->middleware('role:admin,publisher')
        ->name('api.posts.highlight');
    Route::delete('/posts/{post}', [PostController::class, 'destroy'])
        ->middleware('role:admin,publisher')
        ->name('api.posts.destroy');

    // ── Admin-only routes ───────────────────────────────────────────────────

    Route::middleware('role:admin')->group(function () {

        // The assistant's crawler — settings are superadmin-only (checked in
        // the controller): they decide how much quota and money is spent.
        Route::get('/admin/assistant/settings', [CrawlerSettingsController::class, 'show'])->name('api.admin.assistant.settings.show');
        Route::put('/admin/assistant/settings', [CrawlerSettingsController::class, 'update'])->name('api.admin.assistant.settings.update');
        // The inbox: any admin may read and triage it by hand.
        Route::get('/admin/assistant/findings', [AssistantFindingController::class, 'index'])->name('api.admin.assistant.findings.index');
        Route::patch('/admin/assistant/findings/{finding}', [AssistantFindingController::class, 'update'])->name('api.admin.assistant.findings.update');
        Route::get('/admin/assistant/runs', [AssistantFindingController::class, 'runs'])->name('api.admin.assistant.runs');
        Route::get('/admin/assistant/summary', [AssistantFindingController::class, 'summary'])->name('api.admin.assistant.summary');
        Route::post('/admin/assistant/findings/{finding}/saved', [AssistantFindingController::class, 'saved'])->name('api.admin.assistant.findings.saved');
        Route::get('/admin/assistant/blocked-sites', [AssistantBlockedSiteController::class, 'index'])->name('api.admin.assistant.blocked-sites.index');
        Route::delete('/admin/assistant/blocked-sites/{site}', [AssistantBlockedSiteController::class, 'destroy'])->name('api.admin.assistant.blocked-sites.destroy');
        Route::post('/admin/assistant/run', [AssistantFindingController::class, 'run'])
            ->middleware('throttle:2,1,assistant-run')
            ->name('api.admin.assistant.run');

        // User management (admin creates/manages all user accounts)
        Route::get('/users', [UserController::class, 'index'])->name('api.users.index');
        Route::post('/users', [UserController::class, 'store'])->name('api.users.store');
        Route::put('/users/{user}', [UserController::class, 'update'])->name('api.users.update');
        Route::delete('/users/{user}', [UserController::class, 'destroy'])->name('api.users.destroy');

        // Activity log: who changed what, and when (read-only).
        Route::get('/admin/activity', [ActivityLogController::class, 'index'])->name('api.admin.activity.index');
        Route::get('/admin/activity/filters', [ActivityLogController::class, 'filters'])->name('api.admin.activity.filters');

        Route::get('/band-profile/calendar/events', [BandCalendarController::class, 'events'])->name('api.calendar.events');
        Route::get('/band-profile/calendar/shared', [BandCalendarController::class, 'shared'])->name('api.calendar.shared');
        Route::put('/band-profile/calendar/shared', [BandCalendarController::class, 'updateShared'])->name('api.calendar.shared.update');
        Route::put('/band-profile', [BandProfileController::class, 'update'])->name('api.band-profile.update');
        Route::post('/band-profile/sync-facebook-likes', [FacebookSyncController::class, 'syncLikes'])->name('api.band-profile.sync-facebook-likes');
        Route::post('/band-profile/members', [BandMemberController::class, 'store'])->name('api.band-profile.members.store');
        Route::delete('/band-profile/members/{member}', [BandMemberController::class, 'destroy'])->name('api.band-profile.members.destroy');

        // All setups across all members (for tech rider import panel)
        Route::get('/band-profile/member-setups', [BandMemberSetupController::class, 'allSetups'])->name('api.member-setups.all');

        // ── Band logos ────────────────────────────────────────────────────────
        Route::get('/band-profile/logos', [BandLogoController::class, 'index'])
            ->name('api.band-profile.logos.index');
        Route::post('/band-profile/logos', [BandLogoController::class, 'store'])
            ->name('api.band-profile.logos.store');
        Route::put('/band-profile/logos/{logo}', [BandLogoController::class, 'update'])
            ->name('api.band-profile.logos.update');
        Route::post('/band-profile/logos/{logo}/set-default', [BandLogoController::class, 'setDefault'])
            ->name('api.band-profile.logos.set-default');
        Route::delete('/band-profile/logos/{logo}', [BandLogoController::class, 'destroy'])
            ->name('api.band-profile.logos.destroy');

        Route::post('/band-profile/social-links', [SocialLinkController::class, 'store'])->name('api.band-profile.social-links.store');
        Route::put('/band-profile/social-links', [SocialLinkController::class, 'sync'])->name('api.band-profile.social-links.sync');
        Route::put('/band-profile/social-links/{link}', [SocialLinkController::class, 'update'])->name('api.band-profile.social-links.update');
        Route::delete('/band-profile/social-links/{link}', [SocialLinkController::class, 'destroy'])->name('api.band-profile.social-links.destroy');

        Route::post('/venues', [VenueController::class, 'store'])->name('api.venues.store');
        Route::put('/venues/{venue}', [VenueController::class, 'update'])->name('api.venues.update');
        Route::delete('/venues/{venue}', [VenueController::class, 'destroy'])->name('api.venues.destroy');

        Route::get('/bands', [BandController::class, 'index'])->name('api.bands.index');
        Route::get('/bands/{band}', [BandController::class, 'show'])->name('api.bands.show');
        Route::post('/bands', [BandController::class, 'store'])->name('api.bands.store');
        Route::put('/bands/{band}', [BandController::class, 'update'])->name('api.bands.update');
        Route::delete('/bands/{band}', [BandController::class, 'destroy'])->name('api.bands.destroy');

        Route::post('/concerts', [ConcertController::class, 'store'])->name('api.concerts.store');
        Route::put('/concerts/{concert}', [ConcertController::class, 'update'])->name('api.concerts.update');
        Route::delete('/concerts/{concert}', [ConcertController::class, 'destroy'])->name('api.concerts.destroy');
        Route::post('/concerts/{concert}/poster', [ConcertController::class, 'uploadPoster'])->name('api.concerts.poster.upload');
        Route::delete('/concerts/{concert}/poster', [ConcertController::class, 'destroyPoster'])->name('api.concerts.poster.destroy');
        // Issued tickets for a concert. Kept off /concerts/{concert}/tickets:
        // that path is the public ticket-type listing the Astro build and the
        // checkout both read unauthenticated, and two routes cannot share a URI.
        Route::get('/admin/concerts/{concert}/tickets', [ConcertTicketController::class, 'adminTicketList'])->name('api.admin.concerts.tickets.index');

        // Ticket types
        Route::post('/concerts/{concert}/tickets', [ConcertTicketController::class, 'store'])->name('api.concerts.tickets.store');
        Route::put('/concerts/{concert}/tickets/{ticketType}', [ConcertTicketController::class, 'update'])->name('api.concerts.tickets.update');
        Route::delete('/concerts/{concert}/tickets/{ticketType}', [ConcertTicketController::class, 'destroy'])->name('api.concerts.tickets.destroy');

        // Price tiers
        Route::post('/concerts/{concert}/tickets/{ticketType}/tiers', [ConcertTicketController::class, 'storeTier'])->name('api.concerts.tickets.tiers.store');
        Route::put('/concerts/{concert}/tickets/{ticketType}/tiers/{tier}', [ConcertTicketController::class, 'updateTier'])->name('api.concerts.tickets.tiers.update');
        Route::delete('/concerts/{concert}/tickets/{ticketType}/tiers/{tier}', [ConcertTicketController::class, 'destroyTier'])->name('api.concerts.tickets.tiers.destroy');

        // Promo codes
        Route::get('/promo-codes', [ConcertTicketController::class, 'promoCodes'])->name('api.promo-codes.index');
        Route::post('/promo-codes', [ConcertTicketController::class, 'storePromoCode'])->name('api.promo-codes.store');
        Route::delete('/promo-codes/{promoCode}', [ConcertTicketController::class, 'destroyPromoCode'])->name('api.promo-codes.destroy');

        Route::post('/tags', [TagController::class, 'store'])->name('api.tags.store');
        Route::put('/tags/{tag}', [TagController::class, 'update'])->name('api.tags.update');
        Route::delete('/tags/{tag}', [TagController::class, 'destroy'])->name('api.tags.destroy');

        Route::post('/albums/batch', [AlbumController::class, 'batchStore'])->name('api.albums.batch');
        // Before /albums/{album}, or "reorder" binds as an album id.
        Route::put('/albums/reorder', [AlbumController::class, 'reorder'])->name('api.albums.reorder');
        Route::put('/albums/{album}', [AlbumController::class, 'update'])->name('api.albums.update');
        Route::delete('/albums/{album}', [AlbumController::class, 'destroy'])->name('api.albums.destroy');
        Route::post('/albums/{album}/photos', [AlbumController::class, 'addPhotos'])->name('api.albums.photos.add');
        Route::delete('/albums/{album}/photos/{photo}', [AlbumController::class, 'removePhoto'])->name('api.albums.photos.remove');
        Route::put('/albums/{album}/photos/reorder', [AlbumController::class, 'reorderPhotos'])->name('api.albums.photos.reorder');

        Route::match(['POST', 'PUT'], '/photos/{photo}', [PhotoController::class, 'update'])->name('api.photos.update');
        Route::put('/photos/{photo}/members', [PhotoController::class, 'syncMembers'])->name('api.photos.members.sync');
        Route::delete('/photos/{photo}', [PhotoController::class, 'destroy'])->name('api.photos.destroy');

        Route::post('/releases', [ReleaseController::class, 'store'])->name('api.releases.store');
        Route::put('/releases/{release}', [ReleaseController::class, 'update'])->name('api.releases.update');
        Route::delete('/releases/{release}', [ReleaseController::class, 'destroy'])->name('api.releases.destroy');
        Route::post('/releases/{release}/cover', [ReleaseController::class, 'uploadCover'])->name('api.releases.cover.upload');
        Route::delete('/releases/{release}/cover', [ReleaseController::class, 'destroyCover'])->name('api.releases.cover.destroy');
        Route::post('/releases/{release}/photos', [ReleaseController::class, 'addPhotos'])->name('api.releases.photos.add');
        Route::delete('/releases/{release}/photos/{photo}', [ReleaseController::class, 'removePhoto'])->name('api.releases.photos.remove');
        Route::put('/releases/{release}/photos/reorder', [ReleaseController::class, 'reorderPhotos'])->name('api.releases.photos.reorder');

        Route::post('/tours', [TourController::class, 'store'])->name('api.tours.store');
        Route::put('/tours/{tour}', [TourController::class, 'update'])->name('api.tours.update');
        Route::delete('/tours/{tour}', [TourController::class, 'destroy'])->name('api.tours.destroy');

        Route::post('/press-releases/fetch-meta', [PressReleaseController::class, 'fetchMeta'])->name('api.press-releases.fetch-meta');
        Route::post('/press-releases', [PressReleaseController::class, 'store'])->name('api.press-releases.store');
        Route::put('/press-releases/{pressRelease}', [PressReleaseController::class, 'update'])->name('api.press-releases.update');
        Route::delete('/press-releases/{pressRelease}', [PressReleaseController::class, 'destroy'])->name('api.press-releases.destroy');

        // Clips library. Attach/detach are the owner forms' quick paths, so a
        // concert form can add a clip without knowing the clip's other owners.
        Route::post('/clips', [ClipController::class, 'store'])->name('api.clips.store');
        // Literal paths before /clips/{clip}: YouTube view sync, and the
        // oEmbed lookup the form's Retrieve button fills itself from.
        Route::post('/clips/sync-views', [ClipMetadataController::class, 'syncViews'])->name('api.clips.sync-views');
        Route::post('/clips/retrieve-metadata', [ClipMetadataController::class, 'retrieve'])->name('api.clips.retrieve-metadata');
        Route::put('/clips/{clip}', [ClipController::class, 'update'])->name('api.clips.update');
        Route::delete('/clips/{clip}', [ClipController::class, 'destroy'])->name('api.clips.destroy');
        Route::post('/clips/{clip}/attach', [ClipController::class, 'attach'])->name('api.clips.attach');
        Route::delete('/clips/{clip}/attach', [ClipController::class, 'detach'])->name('api.clips.detach');

        Route::post('/instruments', [InstrumentController::class, 'store'])->name('api.instruments.store');
        Route::put('/instruments/{instrument}', [InstrumentController::class, 'update'])->name('api.instruments.update');
        Route::delete('/instruments/{instrument}', [InstrumentController::class, 'destroy'])->name('api.instruments.destroy');

        // Authors carry personal contact data — email, phone, WhatsApp and
        // private notes — plus the bands each person handles. Admin-only,
        // including the reads; the public site does not consume them.
        Route::get('/authors', [AuthorController::class, 'index'])->name('api.authors.index');
        Route::get('/authors/{author}', [AuthorController::class, 'show'])->name('api.authors.show');
        Route::post('/authors', [AuthorController::class, 'store'])->name('api.authors.store');
        Route::put('/authors/{author}', [AuthorController::class, 'update'])->name('api.authors.update');
        Route::delete('/authors/{author}', [AuthorController::class, 'destroy'])->name('api.authors.destroy');

        // The Promotion logbook: where the band posted what, and how it went.
        // The counted link itself (/go/{code}) is public and lives in
        // bootstrap/app.php, outside both route files.
        Route::prefix('admin/promotion')->name('api.admin.promotion.')->group(function () {
            Route::get('/summary', [PromotionGroupController::class, 'summary'])->name('summary');

            Route::get('/groups', [PromotionGroupController::class, 'index'])->name('groups.index');
            Route::post('/groups', [PromotionGroupController::class, 'store'])->name('groups.store');
            Route::put('/groups/{group}', [PromotionGroupController::class, 'update'])->name('groups.update');
            Route::delete('/groups/{group}', [PromotionGroupController::class, 'destroy'])->name('groups.destroy');

            Route::get('/announcements', [PromotionAnnouncementController::class, 'index'])->name('announcements.index');
            Route::post('/announcements', [PromotionAnnouncementController::class, 'store'])->name('announcements.store');
            Route::put('/announcements/{announcement}', [PromotionAnnouncementController::class, 'update'])->name('announcements.update');
            Route::delete('/announcements/{announcement}', [PromotionAnnouncementController::class, 'destroy'])->name('announcements.destroy');
            Route::post('/link-preview', [PromotionAnnouncementController::class, 'preview'])->name('link-preview');
            Route::post('/announcements/{announcement}/placements', [PromotionAnnouncementController::class, 'place'])->name('announcements.place');

            Route::put('/placements/{placement}', [PromotionPlacementController::class, 'update'])->name('placements.update');
            Route::post('/placements/{placement}/posted', [PromotionPlacementController::class, 'posted'])->name('placements.posted');
            Route::post('/placements/{placement}/variant', [PromotionPlacementController::class, 'variant'])
                ->middleware('throttle:30,1,promotion-variant')
                ->name('placements.variant');
            Route::post('/placements/{placement}/repost', [PromotionPlacementController::class, 'repost'])->name('placements.repost');
            Route::delete('/placements/{placement}', [PromotionPlacementController::class, 'destroy'])->name('placements.destroy');
        });

        Route::get('/epk-versions', [EpkVersionController::class, 'index'])->name('api.epk-versions.index');
        Route::post('/epk-versions', [EpkVersionController::class, 'store'])->name('api.epk-versions.store');
        Route::post('/epk-versions/{version}/publish', [EpkVersionController::class, 'publish'])->name('api.epk-versions.publish');
        Route::delete('/epk-versions/{version}', [EpkVersionController::class, 'destroy'])->name('api.epk-versions.destroy');

        // Songs library
        Route::get('/songs', [SongController::class, 'index'])->name('api.songs.index');
        Route::post('/songs', [SongController::class, 'store'])->name('api.songs.store');
        Route::put('/songs/{song}', [SongController::class, 'update'])->name('api.songs.update');
        Route::delete('/songs/{song}', [SongController::class, 'destroy'])->name('api.songs.destroy');

        // Setlists — static segments before {setlist} wildcard
        Route::get('/setlists/setlistfm/search', [SetlistFmController::class, 'searchArtist'])->name('api.setlistfm.search');
        Route::get('/setlists/setlistfm/{mbid}/setlists', [SetlistFmController::class, 'artistSetlists'])->name('api.setlistfm.setlists');

        Route::get('/setlists', [SetlistController::class, 'index'])->name('api.setlists.index');
        Route::post('/setlists', [SetlistController::class, 'store'])->name('api.setlists.store');
        Route::get('/setlists/{setlist}', [SetlistController::class, 'show'])->name('api.setlists.show');
        Route::put('/setlists/{setlist}', [SetlistController::class, 'update'])->name('api.setlists.update');
        Route::delete('/setlists/{setlist}', [SetlistController::class, 'destroy'])->name('api.setlists.destroy');

        Route::post('/setlists/{setlist}/items', [SetlistController::class, 'addItem'])->name('api.setlists.items.add');
        Route::put('/setlists/{setlist}/items/reorder', [SetlistController::class, 'reorderItems'])->name('api.setlists.items.reorder');
        Route::put('/setlists/{setlist}/items/{item}', [SetlistController::class, 'updateItem'])->name('api.setlists.items.update');
        Route::delete('/setlists/{setlist}/items/{item}', [SetlistController::class, 'removeItem'])->name('api.setlists.items.remove');

        Route::post('/setlists/import-setlistfm', [SetlistController::class, 'importFromSetlistFm'])->name('api.setlists.import-setlistfm');

        // Newsletter subscribers — superadmin only, reading included: the list
        // is every subscriber's email address, and an edit mails one of them.
        Route::middleware('superadmin')->group(function () {
            Route::get('/newsletter-subscribers', [NewsletterSubscriberController::class, 'index'])->name('api.newsletter-subscribers.index');
            Route::put('/newsletter-subscribers/{subscriber}', [NewsletterSubscriberController::class, 'update'])->name('api.newsletter-subscribers.update');
            Route::delete('/newsletter-subscribers/{subscriber}', [NewsletterSubscriberController::class, 'destroy'])->name('api.newsletter-subscribers.destroy');
        });

        // Shop
        Route::get('/shop-admin', [ShopItemController::class, 'adminIndex'])->name('api.shop.admin-index');
        Route::post('/shop', [ShopItemController::class, 'store'])->name('api.shop.store');
        Route::put('/shop/{shopItem}', [ShopItemController::class, 'update'])->name('api.shop.update');
        Route::delete('/shop/{shopItem}', [ShopItemController::class, 'destroy'])->name('api.shop.destroy');
        Route::post('/shop/{shopItem}/photos', [ShopItemController::class, 'uploadPhoto'])->name('api.shop.photos.upload');
        Route::delete('/shop/{shopItem}/photos/{photo}', [ShopItemController::class, 'deletePhoto'])->name('api.shop.photos.delete');
        Route::put('/shop/{shopItem}/photos/reorder', [ShopItemController::class, 'reorderPhotos'])->name('api.shop.photos.reorder');
        Route::get('/shop-currencies', [ShopItemController::class, 'getCurrencies'])->name('api.shop.currencies.get');
        Route::put('/shop-currencies', [ShopItemController::class, 'updateCurrencies'])->name('api.shop.currencies.update');
        Route::get('/shop-shipping-countries', [ShopItemController::class, 'getShippingCountries'])->name('api.shop.shipping-countries.get');
        Route::put('/shop-shipping-countries', [ShopItemController::class, 'updateShippingCountries'])->name('api.shop.shipping-countries.update');

        Route::get('/shop/{shopItem}/variants', [ShopItemVariantController::class, 'index'])->name('api.shop.variants.index');
        Route::post('/shop/{shopItem}/variants', [ShopItemVariantController::class, 'store'])->name('api.shop.variants.store');
        Route::put('/shop/{shopItem}/variants/{variant}', [ShopItemVariantController::class, 'update'])->name('api.shop.variants.update');
        Route::delete('/shop/{shopItem}/variants/{variant}', [ShopItemVariantController::class, 'destroy'])->name('api.shop.variants.destroy');

        Route::post('/shop-categories', [ShopCategoryController::class, 'store'])->name('api.shop-categories.store');
        Route::put('/shop-categories/{shopCategory}', [ShopCategoryController::class, 'update'])->name('api.shop-categories.update');
        Route::delete('/shop-categories/{shopCategory}', [ShopCategoryController::class, 'destroy'])->name('api.shop-categories.destroy');

        // Fan accounts admin list
        Route::get('/fan-accounts', [FanAccountController::class, 'adminList'])->name('api.fan-accounts.index');

        // Fan comments — moderation. Admin-only: the list carries fan emails.
        Route::get('/admin/comments', [AdminCommentController::class, 'index'])->name('api.admin.comments.index');
        Route::put('/admin/comments/{comment}', [AdminCommentController::class, 'update'])->name('api.admin.comments.update');
        Route::delete('/admin/comments/{comment}', [AdminCommentController::class, 'destroy'])->name('api.admin.comments.destroy');
        Route::get('/admin/comment-settings', [AdminCommentController::class, 'settings'])->name('api.admin.comment-settings.show');
        Route::put('/admin/comment-settings', [AdminCommentController::class, 'updateSettings'])->name('api.admin.comment-settings.update');
        Route::get('/admin/welcome-settings', [WelcomeSettingsController::class, 'show'])->name('api.admin.welcome-settings.show');
        Route::put('/admin/welcome-settings', [WelcomeSettingsController::class, 'update'])->name('api.admin.welcome-settings.update');
        Route::post('/admin/welcome-settings/campaign', [WelcomeSettingsController::class, 'campaign'])->name('api.admin.welcome-settings.campaign');
        Route::put('/admin/fan-accounts/{fan}/comments-block', [AdminCommentController::class, 'block'])->name('api.admin.fan-accounts.comments-block');

        // Door check — QR scanning at venue entry. Throttled: both endpoints
        // take a code and report whether it is valid, so they are guessable.
        Route::post('/door-check', [ConcertTicketController::class, 'doorCheck'])->middleware('throttle:60,1')->name('api.door-check');
        Route::post('/door-check/scan', [ConcertTicketController::class, 'doorScan'])->middleware('throttle:60,1')->name('api.door-check.scan');

        // Presale codes (admin CRUD)
        Route::get('/presale-codes', [PresaleCodeController::class, 'index'])->name('api.presale-codes.index');
        Route::post('/presale-codes', [PresaleCodeController::class, 'store'])->name('api.presale-codes.store');
        Route::delete('/presale-codes/{id}', [PresaleCodeController::class, 'destroy'])->name('api.presale-codes.destroy');

        // Ticket analytics
        Route::get('/admin/ticket-stats', function () {
            $total       = \App\Models\Ticket::count();
            $active      = \App\Models\Ticket::where('status', 'active')->count();
            $transferred = \App\Models\Ticket::where('status', 'transferred')->count();
            $scanned     = \App\Models\Ticket::where('status', 'scanned')->count();
            return response()->json([
                'total'         => $total,
                'active'        => $active,
                'transferred'   => $transferred,
                'scanned'       => $scanned,
                'transfer_rate' => $total > 0 ? round($transferred / $total * 100, 1) : 0,
                'scan_rate'     => $total > 0 ? round($scanned / $total * 100, 1) : 0,
            ]);
        })->name('api.admin.ticket-stats');
        // Website modules
        Route::get('/admin/faqs', [FaqController::class, 'adminIndex'])->name('api.admin.faqs.index');
        Route::post('/admin/faqs', [FaqController::class, 'store'])->name('api.admin.faqs.store');
        Route::put('/admin/faqs/reorder', [FaqController::class, 'reorder'])->name('api.admin.faqs.reorder');
        Route::put('/admin/faqs/{faq}', [FaqController::class, 'update'])->name('api.admin.faqs.update');
        Route::delete('/admin/faqs/{faq}', [FaqController::class, 'destroy'])->name('api.admin.faqs.destroy');

        // ── Hero background images ────────────────────────────────────────────
        Route::get('/admin/hero-images', [HeroImageController::class, 'index'])
            ->name('api.admin.hero-images.index');
        Route::post('/admin/hero-images/{scope}', [HeroImageController::class, 'store'])
            ->name('api.admin.hero-images.store');
        Route::patch('/admin/hero-images/{heroImage}', [HeroImageController::class, 'patch'])
            ->name('api.admin.hero-images.patch');
        Route::put('/admin/hero-images/{scope}/order', [HeroImageController::class, 'reorder'])
            ->name('api.admin.hero-images.reorder');
        Route::delete('/admin/hero-images/{heroImage}', [HeroImageController::class, 'destroy'])
            ->name('api.admin.hero-images.destroy');

        Route::get('/admin/modules', [WebsiteModuleController::class, 'index'])->name('api.admin.modules.index');
        Route::put('/admin/modules/reorder', [WebsiteModuleController::class, 'reorder'])->name('api.admin.modules.reorder');
        Route::put('/admin/modules/{slug}', [WebsiteModuleController::class, 'update'])->name('api.admin.modules.update');
        Route::put('/admin/site/settings', [SiteRebuildController::class, 'updateSettings'])->name('api.admin.site.settings');
        Route::put('/admin/content-locales', [ContentLocaleController::class, 'update'])->name('api.admin.content-locales.update');
        Route::post('/admin/site/rebuild', [SiteRebuildController::class, 'rebuild'])->name('api.admin.site.rebuild');
        Route::get('/admin/site/rebuild/status', [SiteRebuildController::class, 'rebuildStatus'])->name('api.admin.site.rebuild.status');

        // Tech Riders
        Route::get('/tech-riders', [TechRiderController::class, 'index'])->name('api.tech-riders.index');
        Route::post('/tech-riders', [TechRiderController::class, 'store'])->name('api.tech-riders.store');
        Route::get('/tech-riders/{techRider}', [TechRiderController::class, 'show'])->name('api.tech-riders.show');
        Route::put('/tech-riders/{techRider}', [TechRiderController::class, 'update'])->name('api.tech-riders.update');
        Route::post('/tech-riders/{techRider}/activate', [TechRiderController::class, 'activate'])->name('api.tech-riders.activate');
        Route::post('/tech-riders/{techRider}/duplicate', [TechRiderController::class, 'duplicate'])->name('api.tech-riders.duplicate');
        Route::post('/concerts/{concert}/tech-rider', [TechRiderController::class, 'storeForConcert'])->name('api.concerts.tech-rider.store');
        Route::delete('/tech-riders/{techRider}', [TechRiderController::class, 'destroy'])->name('api.tech-riders.destroy');

        // Published rider versions — the frozen copies the public link serves.
        Route::get('/tech-riders/{techRider}/versions', [TechRiderVersionController::class, 'index'])->name('api.tech-rider-versions.index');
        Route::post('/tech-riders/{techRider}/versions', [TechRiderVersionController::class, 'store'])->name('api.tech-rider-versions.store');
        // Asking the band to confirm their rigs.
        Route::get('/tech-riders/{techRider}/confirmations', [TechRiderConfirmationController::class, 'index'])->name('api.rider-confirmations.index');
        Route::post('/tech-riders/{techRider}/confirmations', [TechRiderConfirmationController::class, 'store'])->name('api.rider-confirmations.store');

        Route::get('/tech-rider-versions/{version}', [TechRiderVersionController::class, 'show'])->name('api.tech-rider-versions.show');
        Route::delete('/tech-rider-versions/{version}', [TechRiderVersionController::class, 'destroy'])->name('api.tech-rider-versions.destroy');
    });
});
