<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Seeder;
use RuntimeException;

class DatabaseSeeder extends Seeder
{
    /**
     * Create (or update) the single admin user from .env:
     * ADMIN_EMAIL, ADMIN_PASSWORD (and optional ADMIN_NAME).
     *
     * Safe to run again: re-running it resets the admin password to
     * the value in .env (use this to change the password).
     */
    public function run(): void
    {
        $email = config('arcade.admin_email');
        $password = config('arcade.admin_password');

        if (blank($email) || blank($password)) {
            throw new RuntimeException('Set ADMIN_EMAIL and ADMIN_PASSWORD in .env first (then run "php artisan config:clear").');
        }

        if (strlen($password) < 12) {
            throw new RuntimeException('ADMIN_PASSWORD must be at least 12 characters.');
        }

        User::query()->updateOrCreate(
            ['email' => $email],
            [
                'name' => config('arcade.admin_name'),
                'password' => $password, // hashed by the "hashed" cast on User
                'email_verified_at' => now(),
            ],
        );

        $this->command?->info("Admin user ready: {$email}");

        $this->call([CategorySeeder::class, DefaultGamesSeeder::class]);
    }
}
