<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * A basket checkout no longer asks for a name or an email: Stripe collects
 * them, and the webhook writes them onto the order when payment completes.
 * Until then a pending order has neither.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('orders', function (Blueprint $table) {
            $table->string('email')->nullable()->change();
            $table->string('name')->nullable()->change();
        });
    }

    public function down(): void
    {
        // Pending orders from a basket may hold no contact; give them an
        // empty string rather than fail the rollback.
        \Illuminate\Support\Facades\DB::table('orders')->whereNull('email')->update(['email' => '']);
        \Illuminate\Support\Facades\DB::table('orders')->whereNull('name')->update(['name' => '']);

        Schema::table('orders', function (Blueprint $table) {
            $table->string('email')->nullable(false)->change();
            $table->string('name')->nullable(false)->change();
        });
    }
};
