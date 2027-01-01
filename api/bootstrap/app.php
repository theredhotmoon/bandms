<?php

use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Support\Facades\Route;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
        // The Promotion logbook's counted link. Registered here, in neither
        // route file: api.php would put it under /api, and web.php would run
        // it through the `web` group, which starts a session — production
        // keeps those in the database with the visitor's IP and user-agent,
        // and sets two cookies. A click must leave neither.
        then: function () {
            Route::get('/go/{code}', \App\Http\Controllers\PromotionLinkController::class)
                ->where('code', '[A-Za-z0-9]{1,16}')
                ->name('promotion.go');
        },
    )
    // The assistant crawler on the band's clock: crawl 03:00, triage 03:40, digest
    // Monday 08:00. Here and not in routes/console.php: this callback runs only
    // when the schedule is resolved, while console.php runs on every boot, and
    // resolving the schedule there on each test's boot exhausted the suite's
    // 256 MB.
    ->withSchedule(function (Schedule $schedule) {
        $schedule->command('assistant:crawl')->dailyAt('03:00')->timezone('Europe/Warsaw')->withoutOverlapping()
            ->when(fn () => (bool) config('assistant.crawler_scheduled'));
        $schedule->command('assistant:triage')->dailyAt('03:40')->timezone('Europe/Warsaw')->withoutOverlapping();
        $schedule->command('assistant:digest')->weeklyOn(1, '08:00')->timezone('Europe/Warsaw')->withoutOverlapping();
        $schedule->command('geoip:update')->weeklyOn(3, '04:00')->timezone('Europe/Warsaw')->withoutOverlapping();
        $schedule->command('members:prune-photos')->dailyAt('04:30')->timezone('Europe/Warsaw')->withoutOverlapping();
        $schedule->command('logos:prune')->dailyAt('04:35')->timezone('Europe/Warsaw')->withoutOverlapping();
    })
    ->withMiddleware(function (Middleware $middleware) {
        // Every request arrives through Caddy on a private Docker network, and
        // no other container publishes a port, so the proxy chain is trusted by
        // construction. Without this Laravel reads the proxy's container IP as
        // the client IP, which collapses the per-IP login throttle into a
        // single global bucket — one bot then locks out every real user — and
        // ignores X-Forwarded-Proto, so generated URLs go out as http.
        $middleware->trustProxies(at: '*');

        // There is no login page to send a guest to: the admin SPA renders its
        // sign-in form at the panel root on a 401 (see CLAUDE.md, "There is no
        // /login route"). Laravel's default is route('login'), and the
        // Authenticate middleware builds that URL itself — before any exception
        // renderer runs — so with the route gone every unauthenticated request
        // lacking `Accept: application/json` died with RouteNotFoundException.
        // Null means "no redirect"; the renderer below then answers 401 JSON.
        $middleware->redirectGuestsTo(fn () => null);

        $middleware->append(\App\Http\Middleware\SetLocale::class);
        // Names the who/route/record of every API write in the activity log.
        $middleware->api(append: [\App\Http\Middleware\RecordActivity::class]);
        $middleware->alias([
            'role'     => \App\Http\Middleware\RequireRole::class,
            'superadmin' => \App\Http\Middleware\RequireSuperadmin::class,
            'fan.auth' => \App\Http\Middleware\FanAuth::class,
            'internal' => \App\Http\Middleware\InternalOnly::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions) {
        // Everything under /api is a JSON API, whatever the client's Accept
        // header says. Without this, a guest on an auth:api route who did not
        // send `Accept: application/json` got Laravel's redirect to
        // route('login') — a route that no longer exists — so the redirect
        // itself threw and the answer was a 500 instead of a 401. Validation
        // failures had the same split: a 302 back instead of a 422 body.
        $exceptions->shouldRenderJsonWhen(
            fn ($request) => $request->is('api/*') || $request->expectsJson(),
        );
    })->create();
