<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Registers the `comments` row — the site-wide switch for news comments,
 * ANDed with each post's own comments_enabled (App\Support\CommentSwitch).
 * Like `welcome` it has no route; unlike it, it ships enabled, so a site that
 * already takes comments keeps taking them. A band that wants none turns it off.
 */
return new class extends Migration
{
    public function up(): void
    {
        DB::table('website_modules')->insertOrIgnore([
            'slug'         => 'comments',
            'display_name' => 'Comments',
            'custom_name'  => json_encode(['pl' => 'Komentarze'], JSON_UNESCAPED_UNICODE),
            'enabled'      => true,
            'sort_order'   => 94,
            'created_at'   => now(),
            'updated_at'   => now(),
        ]);
    }

    public function down(): void
    {
        DB::table('website_modules')->where('slug', 'comments')->delete();
    }
};
