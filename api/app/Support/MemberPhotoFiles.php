<?php

namespace App\Support;

use App\Models\BandMember;
use App\Models\SiteDirtyArea;
use App\Models\TechRiderVersion;
use Illuminate\Support\Facades\Storage;

/**
 * Cleans up band-member photo files that nothing shows any more.
 *
 * Never at the moment a photo is replaced. The public site is baked: its pages
 * keep the old `/storage/members/…` address until the next build, so a file
 * deleted with the save is a broken portrait for every visitor until someone
 * rebuilds. And an admin form loaded before the change sends its old path back
 * on the next save, which puts the row on a file that would already be gone.
 *
 * So a save only marks the file (`retire()`), and `prune()`, run nightly by
 * `members:prune-photos`, deletes what has been out of use for GRACE_DAYS,
 * and only while the public site is up to date with the members (`blocked()`).
 *
 * Every doubt keeps the file. An orphan costs a few megabytes; a deleted file
 * that a page still shows cannot be brought back.
 *
 * Only files `BandMemberController::uploadPhoto()` stored, which sit directly
 * under `members/`. An admin can point `photo` at any path, a gallery picture
 * included; that file belongs to whoever uploaded it.
 */
final class MemberPhotoFiles
{
    public const GRACE_DAYS = 7;

    private const DIR = 'members';

    /**
     * Call when a member row stops showing $photo. Stamps the file with the
     * moment it left use, which is what the grace period counts from: its own
     * age says when it was uploaded, and that may be years ago.
     */
    public static function retire(?string $photo): void
    {
        $path = self::path($photo);
        $disk = Storage::disk('public');

        if ($path !== null && $disk->exists($path)) {
            @touch($disk->path($path));
        }
    }

    /**
     * Why nothing may be deleted right now, or null. The public site may still
     * show any retired file until a build that followed the change has
     * finished, however long ago the row let go of it.
     */
    public static function blocked(): ?string
    {
        if (SiteDirtyArea::where('area', 'band-members')->exists()) {
            return 'member changes are waiting for a rebuild of the public site';
        }
        if (! SiteRebuild::settled()) {
            return 'the public site is being rebuilt, its last rebuild failed, or it cannot be asked';
        }

        return null;
    }

    /**
     * Deletes member uploads out of use for GRACE_DAYS. Nothing while
     * `blocked()`.
     *
     * @return list<string> the paths deleted, or that a dry run would delete
     */
    public static function prune(bool $dryRun = false): array
    {
        if (self::blocked() !== null) {
            return [];
        }

        $disk   = Storage::disk('public');
        $cutoff = now()->subDays(self::GRACE_DAYS)->getTimestamp();

        $deleted = [];
        foreach ($disk->files(self::DIR) as $path) {
            // Asked per file, at the moment of deleting: a save during the run
            // can put a retired file back on a row.
            if ($disk->lastModified($path) > $cutoff || self::shown($path) || self::inPublishedRider($path)) {
                continue;
            }
            if (! $dryRun) {
                $disk->delete($path);
            }
            $deleted[] = $path;
        }

        return $deleted;
    }

    /**
     * The disk path of a member upload, or null for anything else. The column
     * holds `/storage/members/x.jpg`, and on rows from before the host was
     * stripped a full URL.
     */
    private static function path(?string $photo): ?string
    {
        if (! $photo || ! preg_match('#^(?:https?://[^/]+)?/storage/('.self::DIR.'/[A-Za-z0-9._-]+)$#', $photo, $match)) {
            return null;
        }

        return $match[1];
    }

    /**
     * Whether any member's `photo` names this file. By file name anywhere in
     * the value and not by parsing it: an admin can save any string there
     * (`…/x.jpg?v=2`, a path with no leading slash), and a value this class
     * cannot read must count as in use. `_` is a wildcard in a LIKE, which can
     * only keep a file too many.
     */
    private static function shown(string $path): bool
    {
        return BandMember::where('photo', 'like', '%'.basename($path).'%')->exists();
    }

    /**
     * A published rider version freezes its members, photo path included, and
     * its link is permanent. Nothing prints that photo today; the file is kept
     * so that a sheet that one day does is not left with a dead address.
     * Matched on the file name: JSON may escape the slashes around it.
     */
    private static function inPublishedRider(string $path): bool
    {
        return TechRiderVersion::where('snapshot', 'like', '%'.basename($path).'%')->exists();
    }
}
