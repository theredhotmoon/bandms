<?php

namespace App\Console\Commands;

use App\Support\BandLogoFiles;
use Illuminate\Console\Command;

class PruneBandLogos extends Command
{
    protected $signature = 'logos:prune {--dry-run : List the files without deleting them}';

    protected $description = 'Delete the files of band logos that were deleted over a week ago';

    public function handle(): int
    {
        if (($reason = BandLogoFiles::blocked()) !== null) {
            $this->info("Nothing deleted: {$reason}.");

            return self::SUCCESS;
        }

        $dryRun = (bool) $this->option('dry-run');
        $paths  = BandLogoFiles::prune($dryRun);

        foreach ($paths as $path) {
            $this->line($path);
        }
        $this->info(($dryRun ? 'Would delete ' : 'Deleted ').count($paths).' logo file(s).');

        return self::SUCCESS;
    }
}
