<?php

namespace App\Support;

use App\Models\SiteSetting;

/**
 * Where the shop ships to — the band's own setting, edited on the admin's
 * Shop page (Shipping) and stored as one JSON row in site_settings.
 *
 * Checkout hands the list to Stripe as `shipping_address_collection`, so a fan
 * buying merch picks their address on Stripe's page from exactly these
 * countries. Nothing on the public site is baked from it, so a change needs no
 * rebuild.
 */
final class ShippingCountries
{
    public const SETTING_KEY = 'shop_shipping_countries';

    /** The EU's 27 member states, plus the UK, Switzerland and Norway. */
    public const DEFAULT = [
        'AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE',
        'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE',
        'GB', 'CH', 'NO',
    ];

    /**
     * Every code Stripe accepts in `shipping_address_collection.allowed_countries`
     * (API reference, 2026-12). Not every region Intl can name is one — no
     * CU, IR, KP, SY, AS, VI, no EU or UN — and a single code outside this
     * list makes Stripe refuse the session, which would stop every merch
     * checkout. Stripe's own `ZZ` ("unknown") is left out on purpose.
     */
    public const SUPPORTED = [
        'AC', 'AD', 'AE', 'AF', 'AG', 'AI', 'AL', 'AM', 'AO', 'AQ', 'AR', 'AT', 'AU', 'AW', 'AX', 'AZ', 'BA', 'BB', 'BD', 'BE',
        'BF', 'BG', 'BH', 'BI', 'BJ', 'BL', 'BM', 'BN', 'BO', 'BQ', 'BR', 'BS', 'BT', 'BV', 'BW', 'BY', 'BZ', 'CA', 'CD', 'CF',
        'CG', 'CH', 'CI', 'CK', 'CL', 'CM', 'CN', 'CO', 'CR', 'CV', 'CW', 'CY', 'CZ', 'DE', 'DJ', 'DK', 'DM', 'DO', 'DZ', 'EC',
        'EE', 'EG', 'EH', 'ER', 'ES', 'ET', 'FI', 'FJ', 'FK', 'FO', 'FR', 'GA', 'GB', 'GD', 'GE', 'GF', 'GG', 'GH', 'GI', 'GL',
        'GM', 'GN', 'GP', 'GQ', 'GR', 'GS', 'GT', 'GU', 'GW', 'GY', 'HK', 'HN', 'HR', 'HT', 'HU', 'ID', 'IE', 'IL', 'IM', 'IN',
        'IO', 'IQ', 'IS', 'IT', 'JE', 'JM', 'JO', 'JP', 'KE', 'KG', 'KH', 'KI', 'KM', 'KN', 'KR', 'KW', 'KY', 'KZ', 'LA', 'LB',
        'LC', 'LI', 'LK', 'LR', 'LS', 'LT', 'LU', 'LV', 'LY', 'MA', 'MC', 'MD', 'ME', 'MF', 'MG', 'MK', 'ML', 'MM', 'MN', 'MO',
        'MQ', 'MR', 'MS', 'MT', 'MU', 'MV', 'MW', 'MX', 'MY', 'MZ', 'NA', 'NC', 'NE', 'NG', 'NI', 'NL', 'NO', 'NP', 'NR', 'NU',
        'NZ', 'OM', 'PA', 'PE', 'PF', 'PG', 'PH', 'PK', 'PL', 'PM', 'PN', 'PR', 'PS', 'PT', 'PY', 'QA', 'RE', 'RO', 'RS', 'RU',
        'RW', 'SA', 'SB', 'SC', 'SD', 'SE', 'SG', 'SH', 'SI', 'SJ', 'SK', 'SL', 'SM', 'SN', 'SO', 'SR', 'SS', 'ST', 'SV', 'SX',
        'SZ', 'TA', 'TC', 'TD', 'TF', 'TG', 'TH', 'TJ', 'TK', 'TL', 'TM', 'TN', 'TO', 'TR', 'TT', 'TV', 'TW', 'TZ', 'UA', 'UG',
        'US', 'UY', 'UZ', 'VA', 'VC', 'VE', 'VG', 'VN', 'VU', 'WF', 'WS', 'XK', 'YE', 'YT', 'ZA', 'ZM', 'ZW',
    ];

    /**
     * Never empty: Stripe refuses a shipping collection with no countries,
     * so an unreadable or empty row falls back to the default.
     *
     * @return list<string>
     */
    public static function get(): array
    {
        $stored = json_decode((string) SiteSetting::get(self::SETTING_KEY, ''), true);

        if (! is_array($stored)) {
            return self::DEFAULT;
        }

        $codes = self::normalise($stored);

        return $codes === [] ? self::DEFAULT : $codes;
    }

    /** @param list<string> $codes */
    public static function set(array $codes): void
    {
        SiteSetting::set(self::SETTING_KEY, json_encode(self::normalise($codes)));
    }

    /** True when a fan may ship to this code (any case). */
    public static function allows(string $code): bool
    {
        return in_array(strtoupper(trim($code)), self::get(), true);
    }

    /**
     * Upper-case, a code Stripe ships to, each once, in the order given.
     *
     * @param array<mixed> $codes
     * @return list<string>
     */
    private static function normalise(array $codes): array
    {
        $out = [];
        foreach ($codes as $code) {
            if (! is_string($code)) {
                continue;
            }
            $code = strtoupper(trim($code));
            if (in_array($code, self::SUPPORTED, true) && ! in_array($code, $out, true)) {
                $out[] = $code;
            }
        }

        return $out;
    }
}
