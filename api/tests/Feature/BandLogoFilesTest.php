<?php

use App\Models\BandLogo;
use App\Models\SiteDirtyArea;
use App\Models\TechRider;
use App\Models\TechRiderVersion;
use App\Support\BandLogoFiles;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;

// A deleted logo's file stays for a while: the baked public header shows it on
// every page until the next build.

beforeEach(function () {
    Storage::fake('public');
    Http::fake(['web:3001/status' => Http::response(['status' => 'done'])]);
    $this->createProfile();
    $this->store = function (string $path, int $daysAgo = 400) {
        Storage::disk('public')->put($path, 'x');
        touch(Storage::disk('public')->path($path), now()->subDays($daysAgo)->getTimestamp());
    };
});

it('keeps a deleted logo\'s file until the site is rebuilt and a week has passed', function () {
    $this->actingAsAdmin();
    ($this->store)('logos/old.png');
    $logo = BandLogo::factory()->create(['file_path' => 'logos/old.png']);

    $this->deleteJson("/api/band-profile/logos/{$logo->id}")->assertNoContent();
    Storage::disk('public')->assertExists('logos/old.png');

    // A week on, but never rebuilt.
    $this->travel(BandLogoFiles::GRACE_DAYS + 1)->days();
    expect(BandLogoFiles::prune())->toBe([]);

    SiteDirtyArea::query()->delete();
    expect(BandLogoFiles::prune())->toBe(['logos/old.png']);
    Storage::disk('public')->assertMissing('logos/old.png');
});

it('keeps a file deleted less than a week ago, however old the upload is', function () {
    $this->actingAsAdmin();
    ($this->store)('logos/old.png');
    $logo = BandLogo::factory()->create(['file_path' => 'logos/old.png']);
    $this->deleteJson("/api/band-profile/logos/{$logo->id}")->assertNoContent();
    SiteDirtyArea::query()->delete();

    expect(BandLogoFiles::prune())->toBe([]);
});

it('keeps logos in use, deprecated ones included, and other folders', function () {
    ($this->store)('logos/used.png');
    ($this->store)('logos/deprecated.png');
    ($this->store)('photos/gallery.png');
    BandLogo::factory()->create(['file_path' => 'logos/used.png']);
    BandLogo::factory()->deprecated()->create(['file_path' => 'logos/deprecated.png']);

    expect(BandLogoFiles::prune())->toBe([]);
});

it('keeps a logo that a rider version froze', function () {
    ($this->store)('logos/in-rider.png');
    $rider = TechRider::create(['profile_id' => 1, 'name' => 'Club show', 'is_active' => false]);
    TechRiderVersion::create([
        'tech_rider_id' => $rider->id, 'version_number' => 1, 'status' => 'published', 'published_at' => now(),
        'snapshot' => ['profile' => ['logo_url' => '/storage/logos/in-rider.png']],
    ]);

    expect(BandLogoFiles::prune())->toBe([]);
});

it('deletes nothing unless the last rebuild worked', function () {
    ($this->store)('logos/orphan.png');
    Http::swap(new \Illuminate\Http\Client\Factory);
    Http::fake(['web:3001/status' => Http::response(['status' => 'error'])]);

    $this->artisan('logos:prune')->expectsOutputToContain('Nothing deleted')->assertSuccessful();
    Storage::disk('public')->assertExists('logos/orphan.png');
});

it('lists without deleting on a dry run, and deletes without it', function () {
    ($this->store)('logos/orphan.png');

    $this->artisan('logos:prune --dry-run')->expectsOutputToContain('Would delete 1 logo file(s).')->assertSuccessful();
    Storage::disk('public')->assertExists('logos/orphan.png');

    $this->artisan('logos:prune')->expectsOutputToContain('Deleted 1 logo file(s).')->assertSuccessful();
    Storage::disk('public')->assertMissing('logos/orphan.png');
});

it('runs every night', function () {
    Artisan::all();
    $event = collect(app(Schedule::class)->events())->first(fn ($e) => str_contains((string) $e->command, 'logos:prune'));

    expect($event)->not->toBeNull()->and($event->expression)->toBe('35 4 * * *');
});
