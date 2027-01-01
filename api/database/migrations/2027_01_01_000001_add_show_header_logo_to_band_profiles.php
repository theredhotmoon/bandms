<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('band_profiles', function (Blueprint $table) {
            // Off by default: the public header keeps showing the band's name
            // until the band switches the logo on.
            $table->boolean('show_header_logo')->default(false)->after('website_logo_id');
        });
    }

    public function down(): void
    {
        Schema::table('band_profiles', function (Blueprint $table) {
            $table->dropColumn('show_header_logo');
        });
    }
};
