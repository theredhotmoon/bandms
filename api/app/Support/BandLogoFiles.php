<?php

namespace App\Support;

use App\Models\BandLogo;
use App\Models\SiteDirtyArea;
use App\Models\TechRiderVersion;
use Illuminate\Support\Facades\Storage;

/**
 * Cleans up the files of deleted logos, the way MemberPhotoFiles does for
 * photos and for the same reason: the public site is baked, and the header of
 * every page can carry a logo's `/storage/logos/…` address until the next
 * build. Deleting a logo only marks its file; `logos:prune`, run nightly,
 * deletes it a week later and only once the site has been rebuilt.
 *
 * Only files directly under `logos/`, where BandLogoController stores them.
 */
final class BandLogoFiles
{
    public const GRACE_DAYS = 7;

    private const DIR = 'logos';

    /** Call when a logo is deleted: the grace period counts from this moment. */
    public static function retire(string $path): void
    {
        $disk = Storage::disk('public');

        if ($disk->exists($path)) {
            @touch($disk->path($path));
        }
    }

    /** Why nothing may be deleted right now, or null. */
    public static function blocked(): ?string
    {
        if (SiteDirtyArea::where('area', 'band-profile')->exists()) {
            return 'band profile changes are waiting for a rebuild of the public site';
        }
        if (! SiteRebuild::settled()) {
            return 'the public site is being rebuilt, its last rebuild failed, or it cannot be asked';
        }

        return null;
    }

    /**
     * Deletes logo files out of use for GRACE_DAYS. Nothing while `blocked()`.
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
            if ($disk->lastModified($path) > $cutoff || self::inUse($path)) {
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
     * A logo row, or a tech-rider version: those freeze the logo's address and
     * print it behind a permanent link. Matched on the file name, because JSON
     * may escape the slashes around it.
     */
    private static function inUse(string $path): bool
    {
        return BandLogo::where('file_path', $path)->exists()
            || TechRiderVersion::where('snapshot', 'like', '%'.basename($path).'%')->exists();
    }
}
