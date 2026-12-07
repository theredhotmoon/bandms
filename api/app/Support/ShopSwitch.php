<?php

namespace App\Support;

use App\Models\WebsiteModule;

/**
 * Whether the shop is open: the `merch` website_modules row.
 *
 * Switching the module off unbuilds the shop's pages and hides the cart, and
 * checkout refuses shop items through this — otherwise an order could still
 * be placed by calling the API directly, or from a cart filled before the
 * switch. Tickets are not the shop's: they sell from the concert page whatever
 * this says.
 *
 * Fails open, like the public site's module map: a database without the row
 * (a fresh one before seeding, an old dump) behaves as the shop always did.
 */
final class ShopSwitch
{
    public const MODULE = 'merch';

    public static function on(): bool
    {
        $enabled = WebsiteModule::where('slug', self::MODULE)->value('enabled');

        return $enabled === null || (bool) $enabled;
    }
}
