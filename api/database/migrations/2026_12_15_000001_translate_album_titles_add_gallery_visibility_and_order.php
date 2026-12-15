<?php

use App\Support\Locales;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Three album changes, one table:
 *
 * - `title` becomes a translation bag. An existing title is filed under the
 *   band's first content language (`content_locale_order`), not the site
 *   default: the band writes album titles in that language, and filing a
 *   Polish title under English would put it in the wrong box in the admin.
 *   Read raw from site_settings so this migration's behaviour is frozen.
 * - `show_in_gallery` (default on): off keeps the album's page and its cards
 *   on posts/shows, and drops it from the Gallery listing only.
 * - `sort_order`: the Gallery's order, set by the band. Seeded from the order
 *   the gallery has shown until now (newest shot first), so nothing moves.
 */
return new class extends Migration
{
    /** JSON_VALID exists in both MySQL and SQLite (JSON1). */
    private const NOT_A_BAG = "NOT (JSON_VALID(title) AND title LIKE '{%')";

    public function up(): void
    {
        $locale = $this->firstContentLocale();

        // Widen first: the wrapped value is ~10 characters longer than the
        // title, so wrapping inside varchar(255) overflows a long title.
        Schema::table('albums', function (Blueprint $table) {
            $table->text('title')->change();
        });

        // A title is already a bag only when it is valid JSON *and* an object;
        // a real title can start with a brace ("{Live} at ..."), so a prefix
        // test alone would leave it unwrapped and the JSON change would fail.
        DB::table('albums')
            ->whereRaw(self::NOT_A_BAG)
            ->update(['title' => DB::raw("json_object('{$locale}', title)")]);

        Schema::table('albums', function (Blueprint $table) {
            $table->json('title')->change();
            $table->boolean('show_in_gallery')->default(true)->after('published_at');
            $table->integer('sort_order')->default(0)->after('show_in_gallery')->index();
        });

        $ids = DB::table('albums')
            ->orderByDesc('taken_at')->orderByDesc('created_at')->orderByDesc('id')
            ->pluck('id');
        foreach ($ids as $position => $id) {
            DB::table('albums')->where('id', $id)->update(['sort_order' => $position]);
        }
    }

    public function down(): void
    {
        Schema::table('albums', function (Blueprint $table) {
            $table->dropIndex(['sort_order']);
            $table->dropColumn(['show_in_gallery', 'sort_order']);
            $table->text('title')->nullable()->change();
        });

        // Unwrap in content order, then any locale left; each step guarded so
        // an already-unwrapped row is never fed to JSON_EXTRACT.
        foreach (array_unique([$this->firstContentLocale(), ...Locales::codes()]) as $code) {
            DB::statement(
                'UPDATE albums SET title = JSON_UNQUOTE(JSON_EXTRACT(title, \'$.'.$code.'\')) WHERE NOT ('.self::NOT_A_BAG.') AND JSON_EXTRACT(title, \'$.'.$code.'\') IS NOT NULL'
            );
        }
        DB::statement('UPDATE albums SET title = \'album\' WHERE title IS NULL OR NOT ('.self::NOT_A_BAG.')');

        Schema::table('albums', function (Blueprint $table) {
            $table->string('title')->nullable(false)->change();
        });
    }

    private function firstContentLocale(): string
    {
        $stored = json_decode((string) DB::table('site_settings')->where('key', 'content_locale_order')->value('value'), true);

        foreach (is_array($stored) ? $stored : [] as $code) {
            if (is_string($code) && Locales::isSupported($code)) {
                return $code;
            }
        }

        return Locales::default();
    }
};
