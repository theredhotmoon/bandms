<?php

namespace App\Support;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

/**
 * Deletes post picture files, but only those nothing uses any more.
 *
 * A save works out which files it dropped, but "dropped by this post's
 * blocks" is not "unused": the same file can have become the post's main
 * image in the same save (or the main image moved into a block), or be used
 * by another post. And a delete queued with DB::afterCommit() can outlive its
 * save: when the COMMIT itself fails, Laravel keeps the callback, and the next
 * commit in the process runs it while the old blocks are still live. So the
 * check is made against the database at the moment of deleting, whatever the
 * caller believed when it queued the delete.
 */
final class PostImageFiles
{
    /** @param list<string|null> $paths */
    public static function deleteUnused(array $paths): void
    {
        $paths = array_values(array_unique(array_filter($paths)));
        if ($paths === []) {
            return;
        }

        $inUse = DB::table('posts')->whereIn('image', $paths)->pluck('image')
            ->merge(
                DB::table('post_blocks')
                    ->where('type', PostBlockType::IMAGE)
                    ->whereIn('payload->path', $paths)
                    ->pluck('payload')
                    ->map(fn ($p) => json_decode($p, true)['path'] ?? null),
            )
            ->filter()
            ->unique()
            ->all();

        $unused = array_values(array_diff($paths, $inUse));
        if ($unused !== []) {
            Storage::disk('public')->delete($unused);
        }
    }
}
