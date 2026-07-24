<?php

namespace App\Console\Commands;

use App\Models\BlockedEmail;
use App\Models\User;
use Illuminate\Console\Command;

/**
 * Hard-deletes accounts whose 30-day recovery window (see
 * ProfileController::destroy()) has actually elapsed without an admin
 * recovering them. Scheduled daily — see Console/Kernel.php.
 *
 * The email is preserved in `blocked_emails` before the user row is dropped,
 * so it can never be used to register a fresh account afterward.
 */
class PurgeDeletedAccounts extends Command
{
    protected $signature = 'app:purge-deleted-accounts';

    protected $description = 'Permanently delete accounts whose 30-day deletion grace period has passed';

    public function handle(): int
    {
        $users = User::query()
            ->where('status', 'pending_deletion')
            ->whereNotNull('scheduled_deletion_at')
            ->where('scheduled_deletion_at', '<=', now())
            ->get();

        foreach ($users as $user) {
            $this->info("Purging user #{$user->id} ({$user->email}) — deletion grace period expired.");

            BlockedEmail::firstOrCreate(
                ['email' => strtolower($user->email)],
                ['reason' => 'account_deleted', 'blocked_at' => now()],
            );

            $user->tokens()->delete();
            $user->delete();
        }

        $this->info("Purged {$users->count()} account(s).");

        return self::SUCCESS;
    }
}
