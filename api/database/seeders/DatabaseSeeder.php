<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $this->seedAdminUser();
        $this->seedDemoData();

        DB::table('band_profiles')->insertOrIgnore([[
            'id'         => 1,
            'name'       => 'My Band',
            'created_at' => now(),
            'updated_at' => now(),
        ]]);

        // Every row handed to one insert must carry an identical key set.
        // Illuminate builds the INSERT column list from the *first* row and
        // then flattens the bindings from every row, so a row with an extra
        // key shifts every value after it and the statement dies with
        // "SQLSTATE[21S01]: Column count doesn't match value count at row N".
        //
        // That is what happened here: most rows had six keys, `merch` added
        // `custom_slug` and `contact` added `custom_name` too, so the seeder
        // blew up on row 7 — and with it `migrate:fresh --seed`, `make fresh`
        // and `rebuild.sh --fresh-db`, all of which had already wiped the
        // database by that point.
        // content_width lives here rather than on the few rows that differ:
        // uniformRows() pads an undeclared column with null, and the column is
        // NOT NULL. The 'limited' rows match what the column's migration
        // backfills on an existing database, which it cannot do for these —
        // they are inserted after it runs.
        $defaults = [
            'enabled'    => true,
            'content_width' => 'full',
            'created_at' => now(),
            'updated_at' => now(),
        ];

        $modules = [
            ['slug' => 'concerts',   'display_name' => 'Concerts',   'sort_order' => 1,  'content_width' => 'limited'],
            ['slug' => 'releases',   'display_name' => 'Releases',   'sort_order' => 2],
            // 'News' does not slugify to the key 'posts', so without an explicit
            // slug a freshly seeded database serves News at /en/posts while every
            // migrated one serves /en/news: the 2026_08_26_000002 backfill derives
            // slugs from the label, but it only sees rows that exist when it runs,
            // and the seeder runs after it. These values reproduce that derivation.
            // `merch`/'Shop' below is the same case. No other seeded label diverges
            // from its key, and where they agree the key fallback already serves it.
            ['slug' => 'posts',      'display_name' => 'News',       'sort_order' => 3,  'custom_slug' => json_encode(['en' => 'news', 'pl' => 'news']), 'content_width' => 'limited'],
            ['slug' => 'photos',     'display_name' => 'Photos',     'sort_order' => 4],
            ['slug' => 'press',      'display_name' => 'Press',      'sort_order' => 5],
            ['slug' => 'videos',     'display_name' => 'Videos',     'sort_order' => 6],
            ['slug' => 'merch',      'display_name' => 'Shop',       'sort_order' => 7,  'custom_slug' => json_encode(['en' => 'shop', 'pl' => 'shop']), 'content_width' => 'limited'],
            ['slug' => 'epk',        'display_name' => 'EPK',        'sort_order' => 8],
            ['slug' => 'tech-rider', 'display_name' => 'Tech Rider', 'sort_order' => 9],
            ['slug' => 'newsletter', 'display_name' => 'Newsletter', 'sort_order' => 10],
            // Belt and braces: 2026_08_26_000001_add_contact_website_module
            // already creates this row, and `slug` is unique, so insertOrIgnore
            // discards what follows on every database that has run migrations —
            // which is all of them. Editing these values changes nothing;
            // /pl/kontakt is set by that migration and its custom_slug backfill.
            ['slug' => 'contact',    'display_name' => 'Contact',    'sort_order' => 11, 'custom_name' => json_encode(['pl' => 'Kontakt']), 'custom_slug' => json_encode(['en' => 'contact', 'pl' => 'kontakt']), 'content_width' => 'limited'],
            // Same belt and braces: 2026_12_01_000001_add_comments_website_module
            // creates it, enabled. The site-wide switch for news comments.
            ['slug' => 'comments',   'display_name' => 'Comments',   'sort_order' => 94, 'custom_name' => json_encode(['pl' => 'Komentarze'])],
        ];

        DB::table('website_modules')->insertOrIgnore(self::uniformRows($modules, $defaults));

        DB::table('site_settings')->insertOrIgnore([
            ['key' => 'auto_rebuild', 'value' => 'false', 'created_at' => now(), 'updated_at' => now()],
        ]);
    }

    /**
     * Create the initial admin, but only from credentials supplied by the
     * environment.
     *
     * This used to hardcode admin@bandms.test / "password". The container
     * entrypoint runs this seeder on any empty database, so a first production
     * boot published a known-credential admin account on the public internet.
     *
     * Gating on APP_ENV would not help: docker-compose.yml sets
     * APP_ENV=production for the local stack too. Requiring the credentials to
     * be named explicitly makes production safe by default — nothing is
     * created unless someone chose the values — while the dev stack and the
     * E2E suite keep their fixed login by declaring it in compose.
     */
    private function seedAdminUser(): void
    {
        $email    = env('ADMIN_EMAIL');
        $password = env('ADMIN_PASSWORD');

        if (blank($email) || blank($password)) {
            $this->command?->warn(
                'No ADMIN_EMAIL / ADMIN_PASSWORD set — skipping admin user. '
                .'Create one with: php artisan bandms:create-admin'
            );

            return;
        }

        DB::table('users')->insertOrIgnore([[
            'first_name' => env('ADMIN_FIRST_NAME', 'Admin'),
            'last_name'  => env('ADMIN_LAST_NAME', 'User'),
            'email'      => $email,
            'password'   => Hash::make($password),
            'role'       => 'admin',
            // The superadmin migration's backfill runs before this seeder, on an
            // empty table — the first admin must be flagged here, or a fresh
            // install has nobody who can manage assistant access.
            'is_superadmin' => true,
            'created_at' => now(),
            'updated_at' => now(),
        ]]);
    }

    /**
     * Placeholder venue and concert. Useful locally and for the E2E suite,
     * noise in production — so it is opt-in via SEED_DEMO_DATA.
     */
    private function seedDemoData(): void
    {
        if (! filter_var(env('SEED_DEMO_DATA', false), FILTER_VALIDATE_BOOLEAN)) {
            return;
        }

        DB::table('venues')->insertOrIgnore([[
            'id'         => 1,
            'name'       => 'Test Venue',
            'city'       => 'Kraków',
            'created_at' => now(),
            'updated_at' => now(),
        ]]);

        DB::table('concerts')->insertOrIgnore([[
            'id'         => 1,
            'venue_id'   => 1,
            'date'       => '2099-12-31',
            'start_time' => '20:00:00',
            'created_at' => now(),
            'updated_at' => now(),
        ]]);
    }

    /**
     * Pads every row to one column set so a multi-row insert cannot mismatch.
     *
     * Illuminate takes the INSERT column list from the *first* row but emits one
     * placeholder per key per row, so a row carrying an extra key is rejected
     * outright by the engine — MySQL with "SQLSTATE[21S01]: Column count doesn't
     * match value count at row N", SQLite with "all VALUES must have the same
     * number of terms". Nothing is written, including the rows before it.
     *
     * The width is derived from the rows rather than from a hand-written list of
     * optional columns, which would only cover the ones used today;
     * `website_modules` also carries `per_page`, `settings` and `visibility`.
     *
     * Only safe for nullable columns, and the reason is specific to the IGNORE
     * modifier this seeder inserts with. A column omitted by some row is bound
     * as an explicit NULL rather than left out, and `insertOrIgnore` emits
     * INSERT IGNORE / INSERT OR IGNORE, which downgrades the resulting NOT NULL
     * violation instead of raising it. Measured, because reasoning from strict
     * mode gets this wrong — a NOT NULL `enabled` column with DEFAULT 1, set on
     * one row only:
     *
     *   MySQL 8.4 (STRICT_TRANS_TABLES on): no exception; the row stores 0, the
     *                                       implicit type default, NOT DEFAULT 1
     *   SQLite:                             no exception; the row is skipped
     *
     * So the failure is silent data loss either way, never an error you would
     * notice. Every NOT NULL column here is supplied by $defaults on all rows,
     * which is what keeps that out of reach.
     */
    public static function uniformRows(array $rows, array $defaults = []): array
    {
        $width = array_fill_keys(array_keys(array_merge($defaults, ...$rows)), null);

        return array_map(
            static fn (array $row): array => array_merge($width, $defaults, $row),
            $rows
        );
    }
}
