<?php

namespace App\Support;

use App\Models\SiteSetting;

/**
 * The band's shared "unavailability" calendar: one iCal feed, beside each
 * member's own `calendar_url`, that every member writes into.
 *
 * Kept as a site setting rather than on a member row. On a member it would
 * take that member's colour and legend entry, push out their own calendar,
 * and silently stop counting once they were marked former. The value is
 * usually a Google "secret address in iCal format" — whoever holds it reads
 * the whole calendar — so only the admin-only endpoints ever return it.
 * Nothing on the public site is baked from it (availability is fetched live),
 * so changing it needs no rebuild.
 */
final class SharedCalendar
{
    public const SETTING_KEY = 'shared_calendar_url';

    /**
     * Stored as `{"secret_url": …}`, not a bare string: the activity log
     * masks a JSON key matching its REDACTED pattern, but would print a plain
     * `value` column — and with it the address — to every admin, for good.
     */
    private const JSON_KEY = 'secret_url';

    public static function url(): ?string
    {
        $stored = json_decode((string) SiteSetting::get(self::SETTING_KEY, ''), true);
        $url    = is_array($stored) ? trim((string) ($stored[self::JSON_KEY] ?? '')) : '';

        return $url === '' ? null : $url;
    }

    public static function set(?string $url): void
    {
        $url = $url === null ? '' : trim($url);

        SiteSetting::set(self::SETTING_KEY, json_encode([self::JSON_KEY => $url === '' ? null : $url]));
    }
}
