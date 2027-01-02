<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('band_profiles', function (Blueprint $table) {
            // On by default: the name stood alone in the header, and now stands
            // beside the logo until the band switches it off.
            $table->boolean('show_header_name')->default(true)->after('show_header_logo');
        });
    }

    public function down(): void
    {
        Schema::table('band_profiles', function (Blueprint $table) {
            $table->dropColumn('show_header_name');
        });
    }
};
