<?php

namespace App\Support;

use App\Models\WebsiteModule;

/**
 * The site-wide switch for news comments: the `comments` website_modules row.
 *
 * A post takes comments only when this is on AND its own comments_enabled is.
 * Off is the band's brake for a spam wave and its setup choice for a site
 * without comments; turning it off never touches a post's own flag, so
 * turning it back on restores every post as it was.
 *
 * Fails open: a database without the row (an old dump, a sync before migrate)
 * behaves as it did before the switch existed.
 */
final class CommentSwitch
{
    public const MODULE = 'comments';

    public static function on(): bool
    {
        $enabled = WebsiteModule::where('slug', self::MODULE)->value('enabled');

        return $enabled === null || (bool) $enabled;
    }
}
