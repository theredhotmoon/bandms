<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * The Promotion logbook: where the band posts (groups), what it posted
 * (announcements), and each posting of one in the other (placements).
 *
 * Prod-only tables: listed in scripts/prodsync/tables.py, because the counted
 * link changes `clicks` on production with every visit.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('promotion_groups', function (Blueprint $table) {
            $table->id();
            $table->string('name', 160);
            $table->string('url', 2048);
            $table->boolean('is_moderated')->default(false);
            $table->text('notes')->nullable();
            $table->timestamp('archived_at')->nullable();
            $table->timestamps();
        });

        Schema::create('promotion_announcements', function (Blueprint $table) {
            $table->id();
            $table->string('title', 160);
            $table->text('body')->nullable();
            $table->string('target_url', 2048)->nullable();
            $table->timestamp('archived_at')->nullable();
            $table->timestamps();
        });

        // No unique key on (announcement, group): a second attempt in the same
        // group is a second row, so a rejection stays on the scorecard.
        Schema::create('promotion_placements', function (Blueprint $table) {
            $table->id();
            $table->foreignId('promotion_announcement_id')->constrained()->cascadeOnDelete();
            $table->foreignId('promotion_group_id')->constrained()->restrictOnDelete();
            $table->string('status', 20)->default('planned')->index();
            $table->string('code', 16)->unique();
            $table->string('post_url', 2048)->nullable();
            $table->timestamp('posted_at')->nullable();
            $table->timestamp('live_at')->nullable();
            $table->timestamp('checked_at')->nullable();
            $table->string('verdict', 20)->nullable();
            $table->text('note')->nullable();
            $table->unsignedInteger('clicks')->default(0);
            $table->timestamp('last_clicked_at')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('promotion_placements');
        Schema::dropIfExists('promotion_announcements');
        Schema::dropIfExists('promotion_groups');
    }
};
