<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Schema;

/**
 * A band member's free-text `role` only repeated their instruments
 * ("Perkusista" beside the drum kit), and it was a plain string, so `/en/`
 * pages printed it in Polish. Every surface now describes a member by their
 * instruments (memberInstrumentNames() in @bandms/rider-core), and the rule
 * that a member needs a part counts instruments only.
 *
 * Every member had an instrument when this ran; one that did not is logged
 * below. down() brings the column back empty: the values themselves are in
 * the backup each deploy takes before its migrations.
 *
 * Published tech-rider snapshots still carry `role` in their frozen JSON and
 * are never rewritten. The rider sheet reads it as a last fallback
 * (`legacyRole()` in @bandms/rider-core), so an old public link renders as
 * it did.
 */
return new class extends Migration
{
    public function up(): void
    {
        // A member with a role and no instrument loses their only part, and
        // the admin then refuses their next save until one is picked. True of
        // nobody when this was written; on any other database, say so rather
        // than drop it unseen. Logged, not refused: a failed migration would
        // leave a deploy half-done for the sake of one text field.
        $orphans = DB::table('band_members')
            ->whereNotNull('role')->where('role', '!=', '')
            ->whereNull('main_instrument_id')
            ->whereNotExists(fn ($q) => $q->select(DB::raw(1))
                ->from('band_member_instrument')
                ->whereColumn('band_member_instrument.band_member_id', 'band_members.id'))
            ->get(['id', 'first_name', 'last_name', 'role']);

        foreach ($orphans as $m) {
            Log::warning("Dropping role \"{$m->role}\" of band member {$m->id} ({$m->first_name} {$m->last_name}), who has no instrument: pick one in the admin.");
        }

        Schema::table('band_members', function (Blueprint $table) {
            $table->dropColumn('role');
        });
    }

    public function down(): void
    {
        Schema::table('band_members', function (Blueprint $table) {
            $table->string('role')->nullable()->after('photo');
        });
    }
};
