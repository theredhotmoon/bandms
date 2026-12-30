<?php

use App\Models\BandMember;
use App\Models\SiteDirtyArea;
use App\Models\TechRider;
use App\Models\TechRiderVersion;
use App\Support\MemberPhotoFiles;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;

// A replaced photo is not deleted with the save: the baked public site shows
// it until its next build. The save marks the file, a nightly prune deletes it.

/** A file under the public disk, last touched $daysAgo days ago. */
function storedFile(string $path, int $daysAgo): void
{
    Storage::disk('public')->put($path, 'x');
    touch(Storage::disk('public')->path($path), now()->subDays($daysAgo)->getTimestamp());
}

function memberShowing(?string $photo): BandMember
{
    return BandMember::create([
        'profile_id' => 1, 'first_name' => 'Pho', 'last_name' => 'To', 'can_login' => false, 'photo' => $photo,
    ]);
}

beforeEach(function () {
    // The real disk's URL carries APP_URL. A bare fake answers `/storage`,
    // which is how the old cleanup looked right in tests and never matched a
    // stored path anywhere else.
    Storage::fake('public', ['url' => 'http://bandms.test/storage']);
    // The public site's last rebuild finished and worked.
    Http::fake(['web:3001/status' => Http::response(['status' => 'done'])]);
    $this->createProfile();
});

describe('saving a member', function () {
    beforeEach(function () {
        $this->actingAsAdmin();
        storedFile('members/old.jpg', 400);
        $this->member = memberShowing('/storage/members/old.jpg');
        $this->url    = "/api/band-profile/members/{$this->member->id}";
        // Each of these saves leaves the area pending; cleared here so the
        // prune below is judged on the file alone.
        $this->prune = function () {
            SiteDirtyArea::query()->delete();

            return MemberPhotoFiles::prune();
        };
    });

    it('keeps the replaced file for now, however old it is', function () {
        $this->postJson("{$this->url}/photo", ['photo' => UploadedFile::fake()->image('new.jpg', 200, 200)])
            ->assertOk();

        expect(($this->prune)())->toBe([]);
        Storage::disk('public')->assertExists('members/old.jpg');
    });

    it('keeps the file of a photo that was removed, for now', function () {
        $this->putJson($this->url, ['photo' => null])->assertSuccessful();

        expect($this->member->fresh()->photo)->toBeNull()
            ->and(($this->prune)())->toBe([]);
        Storage::disk('public')->assertExists('members/old.jpg');
    });

    it('keeps the file of a deleted member, for now', function () {
        $this->deleteJson($this->url)->assertNoContent();

        expect(($this->prune)())->toBe([]);
        Storage::disk('public')->assertExists('members/old.jpg');
    });

    it('deletes the replaced file once the grace period has passed', function () {
        $this->postJson("{$this->url}/photo", ['photo' => UploadedFile::fake()->image('new.jpg', 200, 200)])
            ->assertOk();
        $current = substr($this->member->fresh()->photo, strlen('/storage/'));

        $this->travel(MemberPhotoFiles::GRACE_DAYS + 1)->days();

        expect(($this->prune)())->toBe(['members/old.jpg']);
        Storage::disk('public')->assertMissing('members/old.jpg');
        Storage::disk('public')->assertExists($current);
    });

    // An admin form loaded before the photo changed sends its old path back.
    it('keeps a file a later save put back on the row', function () {
        $this->postJson("{$this->url}/photo", ['photo' => UploadedFile::fake()->image('new.jpg', 200, 200)])
            ->assertOk();
        $this->putJson($this->url, ['photo' => '/storage/members/old.jpg'])->assertSuccessful();

        $this->travel(MemberPhotoFiles::GRACE_DAYS + 1)->days();
        ($this->prune)();

        Storage::disk('public')->assertExists('members/old.jpg');
    });
});

describe('members:prune-photos', function () {
    it('deletes a file no member shows and keeps the ones in use', function () {
        storedFile('members/orphan.jpg', 30);
        storedFile('members/shown.jpg', 30);
        storedFile('members/shown-by-url.jpg', 30);
        memberShowing('/storage/members/shown.jpg');
        // Rows saved before the host was stripped hold a full URL.
        memberShowing('http://localhost:8081/storage/members/shown-by-url.jpg');
        // An admin can save any string. One this code cannot parse is in use.
        storedFile('members/shown-oddly.jpg', 30);
        memberShowing('storage/members/shown-oddly.jpg?v=2');

        $this->artisan('members:prune-photos')
            ->expectsOutputToContain('Deleted 1 member photo file(s).')
            ->assertSuccessful();

        Storage::disk('public')->assertMissing('members/orphan.jpg');
        Storage::disk('public')->assertExists('members/shown.jpg');
        Storage::disk('public')->assertExists('members/shown-by-url.jpg');
        Storage::disk('public')->assertExists('members/shown-oddly.jpg');
    });

    it('keeps a file that left use less than a week ago', function () {
        storedFile('members/recent.jpg', MemberPhotoFiles::GRACE_DAYS - 1);

        expect(MemberPhotoFiles::prune())->toBe([]);
        Storage::disk('public')->assertExists('members/recent.jpg');
    });

    // The public site may still show any of them until it is rebuilt.
    it('deletes nothing while member changes wait for a rebuild', function () {
        storedFile('members/orphan.jpg', 30);
        SiteDirtyArea::markDirty('band-members');

        expect(MemberPhotoFiles::prune())->toBe([]);
        Storage::disk('public')->assertExists('members/orphan.jpg');
    });

    // The area is cleared when a rebuild is asked for, not when it has worked.
    it('deletes nothing unless the last rebuild finished and worked', function (array|int $status) {
        storedFile('members/orphan.jpg', 30);
        Http::swap(new \Illuminate\Http\Client\Factory);
        Http::fake(['web:3001/status' => is_int($status) ? Http::response([], $status) : Http::response($status)]);

        $this->artisan('members:prune-photos')
            ->expectsOutputToContain('Nothing deleted')
            ->assertSuccessful();

        expect(MemberPhotoFiles::prune())->toBe([]);
        Storage::disk('public')->assertExists('members/orphan.jpg');
    })->with([
        'a build is running'   => [['status' => 'building']],
        'the last one failed'  => [['status' => 'error']],
        'the webhook is down'  => [500],
    ]);

    it('counts a web container that has just started as built', function () {
        storedFile('members/orphan.jpg', 30);
        Http::swap(new \Illuminate\Http\Client\Factory);
        Http::fake(['web:3001/status' => Http::response(['status' => 'idle'])]);

        expect(MemberPhotoFiles::prune())->toBe(['members/orphan.jpg']);
    });

    it('is not held back by another area waiting for a rebuild', function () {
        storedFile('members/orphan.jpg', 30);
        SiteDirtyArea::markDirty('posts');

        expect(MemberPhotoFiles::prune())->toBe(['members/orphan.jpg']);
    });

    it('keeps a file a published rider version froze', function () {
        storedFile('members/in-rider.jpg', 30);
        $rider = TechRider::create(['profile_id' => 1, 'name' => 'Club show', 'is_active' => false]);
        TechRiderVersion::create([
            'tech_rider_id'  => $rider->id,
            'version_number' => 1,
            'status'         => 'published',
            'published_at'   => now(),
            'snapshot'       => ['members' => [['id' => 7, 'photo' => '/storage/members/in-rider.jpg']]],
        ]);

        expect(MemberPhotoFiles::prune())->toBe([]);
        Storage::disk('public')->assertExists('members/in-rider.jpg');
    });

    // An admin can point `photo` at any path. Only an upload made for a member
    // is this command's to delete.
    it('leaves every other folder alone', function () {
        storedFile('photos/gallery.jpg', 30);
        storedFile('members/nested/keep.jpg', 30);

        expect(MemberPhotoFiles::prune())->toBe([]);
        Storage::disk('public')->assertExists('photos/gallery.jpg');
        Storage::disk('public')->assertExists('members/nested/keep.jpg');
    });

    it('lists the files and deletes none on a dry run', function () {
        storedFile('members/orphan.jpg', 30);

        $this->artisan('members:prune-photos --dry-run')
            ->expectsOutputToContain('members/orphan.jpg')
            ->expectsOutputToContain('Would delete 1 member photo file(s).')
            ->assertSuccessful();

        Storage::disk('public')->assertExists('members/orphan.jpg');
    });

    it('runs every night at 04:30 Warsaw time, without overlap', function () {
        // bootstrap/app.php's withSchedule() runs when the console app starts.
        Artisan::all();
        $event = collect(app(Schedule::class)->events())
            ->first(fn ($e) => str_contains((string) $e->command, 'members:prune-photos'));

        expect($event)->not->toBeNull()
            ->and($event->expression)->toBe('30 4 * * *')
            ->and($event->timezone)->toBe('Europe/Warsaw')
            ->and($event->withoutOverlapping)->toBeTrue();
    });
});
