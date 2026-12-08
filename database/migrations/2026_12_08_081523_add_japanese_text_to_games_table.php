<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Optional Japanese title and description, shown when the site is in
     * Japanese (the English ones are used when these are empty).
     */
    public function up(): void
    {
        Schema::table('games', function (Blueprint $table) {
            $table->string('title_ja', 80)->nullable()->after('title');
            $table->string('description_ja', 300)->nullable()->after('description');
        });
    }

    public function down(): void
    {
        Schema::table('games', function (Blueprint $table) {
            $table->dropColumn(['title_ja', 'description_ja']);
        });
    }
};
