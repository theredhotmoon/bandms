<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * The logbook's second round.
 *
 * Groups: `countries` is a list of country codes and/or
 * PromotionGroup::INTERNATIONAL — a list on the row, not a pivot, because it
 * is only ever read whole with its group. `membership` says whether the band
 * is in yet; `join_requested_at` is when it asked.
 *
 * Announcements: `ai_rules`, the band's standing instructions for the
 * per-group rewrite. Placements: `body`, that group's own wording; null
 * means the announcement's text is posted as written.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('promotion_groups', function (Blueprint $table) {
            $table->json('countries')->nullable()->after('url');
            $table->string('membership', 20)->default('member')->after('countries');
            $table->timestamp('join_requested_at')->nullable()->after('membership');
        });

        Schema::table('promotion_announcements', function (Blueprint $table) {
            $table->text('ai_rules')->nullable()->after('body');
        });

        Schema::table('promotion_placements', function (Blueprint $table) {
            $table->text('body')->nullable()->after('code');
        });
    }

    public function down(): void
    {
        Schema::table('promotion_placements', fn (Blueprint $table) => $table->dropColumn('body'));
        Schema::table('promotion_announcements', fn (Blueprint $table) => $table->dropColumn('ai_rules'));
        Schema::table('promotion_groups', fn (Blueprint $table) => $table->dropColumn(['countries', 'membership', 'join_requested_at']));
    }
};
