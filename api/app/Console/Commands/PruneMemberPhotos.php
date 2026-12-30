<?php

namespace App\Console\Commands;

use App\Support\MemberPhotoFiles;
use Illuminate\Console\Command;

class PruneMemberPhotos extends Command
{
    protected $signature = 'members:prune-photos {--dry-run : List the files without deleting them}';

    protected $description = 'Delete band-member photo files that no member has shown for a week';

    public function handle(): int
    {
        if (($reason = MemberPhotoFiles::blocked()) !== null) {
            $this->info("Nothing deleted: {$reason}.");

            return self::SUCCESS;
        }

        $dryRun = (bool) $this->option('dry-run');
        $paths  = MemberPhotoFiles::prune($dryRun);

        foreach ($paths as $path) {
            $this->line($path);
        }
        $this->info(($dryRun ? 'Would delete ' : 'Deleted ').count($paths).' member photo file(s).');

        return self::SUCCESS;
    }
}
