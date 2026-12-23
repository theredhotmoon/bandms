<?php

declare(strict_types=1);

namespace App\Support;

use GuzzleHttp\Psr7\Response as PsrResponse;
use Illuminate\Http\Client\Response;
use Psr\Http\Message\ResponseInterface;
use RuntimeException;
use Illuminate\Support\Facades\Http;

/**
 * Outbound fetches of URLs the band typed in (member iCal feeds, press
 * release links). Checking the hostname is not enough on its own: the HTTP
 * client would resolve the name again, so a record that answers a public IP
 * to the check and 127.0.0.1 to the fetch (DNS rebinding) walks straight
 * past it, and so does a public URL that redirects somewhere internal.
 * get() therefore resolves once, rejects the request if any address is
 * private, pins curl to the addresses it checked, and follows redirects
 * itself so every hop is checked the same way.
 */
final class SafeUrl
{
    private const BLOCKED_HOSTS = [
        'localhost',
        'web',
        'backend',
        'mysql',
        'redis',
        'caddy',
        'frontend',
        'mailpit',
    ];

    private const MAX_REDIRECTS = 3;

    /**
     * Not the public internet (IANA special-purpose registry). PHP's
     * NO_PRIV_RANGE | NO_RES_RANGE flags miss several of these — shared
     * CGNAT space, benchmarking, multicast, documentation — so they are
     * listed here rather than trusted to filter_var.
     */
    private const BLOCKED_V4 = [
        '0.0.0.0/8',        // "this network"
        '10.0.0.0/8',
        '100.64.0.0/10',    // shared address space (CGNAT)
        '127.0.0.0/8',
        '169.254.0.0/16',   // link local, cloud metadata
        '172.16.0.0/12',
        '192.0.0.0/24',     // IETF protocol assignments
        '192.0.2.0/24',     // documentation
        '192.88.99.0/24',   // 6to4 relay anycast (deprecated)
        '192.168.0.0/16',
        '198.18.0.0/15',    // benchmarking
        '198.51.100.0/24',  // documentation
        '203.0.113.0/24',   // documentation
        '224.0.0.0/4',      // multicast
        '240.0.0.0/4',      // reserved, broadcast
    ];

    /** Addresses carrying an IPv4 one are judged by it first (embeddedIpv4). */
    private const BLOCKED_V6 = [
        '::/96',            // IPv4-compatible (deprecated), with :: and ::1
        '64:ff9b:1::/48',   // local-use NAT64
        '100::/64',         // discard only
        '2001::/32',        // Teredo
        '2001:2::/48',      // benchmarking
        '2001:10::/28',     // ORCHID (deprecated)
        '2001:20::/28',     // ORCHIDv2
        '2001:db8::/32',    // documentation
        '3fff::/20',        // documentation (RFC 9637)
        '5f00::/16',        // SRv6 SIDs
        'fc00::/7',         // unique local
        'fe80::/10',        // link local
        'fec0::/10',        // site local (deprecated)
        'ff00::/8',         // multicast
    ];

    public static function isAllowed(string $url): bool
    {
        return self::resolve($url) !== null;
    }

    /**
     * GET a band-supplied URL, or null when it (or a redirect hop) points
     * anywhere that is not a public http(s) address.
     *
     * @param  array<string, string>  $headers
     * @param  int|null  $maxBytes  stop the download past this size (see sizeGuard)
     */
    public static function get(string $url, int $timeout, array $headers = [], ?int $maxBytes = null): ?Response
    {
        for ($hop = 0; $hop <= self::MAX_REDIRECTS; $hop++) {
            $target = self::resolve($url);
            if ($target === null) {
                return null;
            }

            $options = ['allow_redirects' => false, 'curl' => []];
            if ($target['ips'] !== []) {
                $options['curl'][CURLOPT_RESOLVE] = self::curlResolve($target['host'], $target['port'], $target['ips']);
            }
            $tripped = new \ArrayObject();
            if ($maxBytes !== null) {
                // The guard below counts bytes on the wire. Left to curl, a
                // few KB of gzip would be unpacked into gigabytes before
                // anyone looked, so the body arrives packed and unpack()
                // opens it under the same cap.
                $options['decode_content'] = false;
                $headers += ['Accept-Encoding' => 'gzip'];
                $guard = self::sizeGuard($maxBytes, $tripped);
                $options['on_headers'] = $guard['on_headers'];
                $options['curl'] += $guard['curl'];
            }

            try {
                $response = Http::withHeaders($headers)->withOptions($options)->timeout($timeout)->get($url);
            } catch (\Throwable $e) {
                // Guzzle wraps both trips (an on_headers error, a callback
                // abort) in generic messages; say what actually happened.
                if ($tripped->count() > 0) {
                    throw new RuntimeException(
                        "The response from {$target['host']} is larger than " . number_format($maxBytes / 1_000_000, 1) . ' MB.', 0, $e,
                    );
                }
                throw $e;
            }

            if (! $response->redirect()) {
                return $maxBytes === null ? $response : self::unpack($response, $maxBytes, $target['host']);
            }

            $location = $response->header('Location');
            if ($location === '') {
                return $response;
            }
            $url = self::absolutise($location, $url);
        }

        return null;
    }

    /**
     * A size-capped response with its body unpacked, held to the same cap:
     * zlib stops at $maxBytes instead of inflating whatever it was sent.
     * An encoding it cannot open (br, zstd — never asked for) is refused
     * rather than handed on as bytes a parser would misread.
     */
    private static function unpack(Response $response, int $maxBytes, string $host): Response
    {
        $encoding = strtolower(trim($response->header('Content-Encoding')));
        if ($encoding === '' || $encoding === 'identity') {
            return $response;
        }

        $body = in_array($encoding, ['gzip', 'x-gzip', 'deflate'], true)
            ? @zlib_decode($response->body(), $maxBytes)
            : false;
        if ($body === false) {
            throw new RuntimeException(
                "The response from {$host} could not be unpacked, or is larger than " . number_format($maxBytes / 1_000_000, 1) . ' MB once unpacked.',
            );
        }

        $headers = array_filter(
            $response->headers(),
            fn (string $name) => ! in_array(strtolower($name), ['content-encoding', 'content-length'], true),
            ARRAY_FILTER_USE_KEY,
        );

        return new Response(new PsrResponse($response->status(), $headers, $body));
    }

    /**
     * Options that stop a download larger than $maxBytes while it happens:
     * `on_headers` refuses a declared Content-Length over the limit before
     * the body is read, and curl's XFERINFOFUNCTION returns non-zero — which
     * is what makes curl abort — once an undeclared body passes it. (Throwing
     * from Guzzle's `progress` option does not abort: curl only stops on a
     * non-zero return, and a probe against a slow 5 MB stream downloaded the
     * lot.) Each trip is recorded in $tripped so get() can name it.
     *
     * @return array{on_headers: callable, curl: array<int, mixed>}
     */
    public static function sizeGuard(int $maxBytes, \ArrayObject $tripped): array
    {
        return [
            'on_headers' => function (ResponseInterface $response) use ($maxBytes, $tripped): void {
                $length = $response->getHeaderLine('Content-Length');
                if ($length !== '' && (int) $length > $maxBytes) {
                    $tripped->append('content-length');
                    throw new RuntimeException('Declared size over the limit.');
                }
            },
            'curl' => [
                CURLOPT_NOPROGRESS       => false,
                CURLOPT_XFERINFOFUNCTION => function ($handle, $downloadTotal, $downloaded) use ($maxBytes, $tripped): int {
                    if ($downloaded > $maxBytes) {
                        $tripped->append('downloaded');

                        return 1;
                    }

                    return 0;
                },
            ],
        ];
    }

    /**
     * @return array{host: string, port: int, ips: list<string>}|null
     */
    private static function resolve(string $url): ?array
    {
        $parsed = parse_url($url);
        if (! is_array($parsed)) {
            return null;
        }

        $scheme = strtolower((string) ($parsed['scheme'] ?? ''));
        if (! in_array($scheme, ['http', 'https'], true)) {
            return null;
        }

        $host = strtolower(trim((string) ($parsed['host'] ?? ''), '[]'));
        if ($host === '') {
            return null;
        }

        if (
            in_array($host, self::BLOCKED_HOSTS, true)
            || str_ends_with($host, '.local')
            || str_ends_with($host, '.internal')
            || str_ends_with($host, '.localhost')
        ) {
            return null;
        }

        $port = (int) ($parsed['port'] ?? ($scheme === 'https' ? 443 : 80));

        if (filter_var($host, FILTER_VALIDATE_IP) !== false) {
            return self::isPublicIp($host) ? ['host' => $host, 'port' => $port, 'ips' => []] : null;
        }

        // Tests fake the HTTP client and must not touch real DNS.
        if (app()->environment('testing')) {
            return ['host' => $host, 'port' => $port, 'ips' => []];
        }

        $ips = self::lookup($host);
        if ($ips === []) {
            return null;   // fail closed: an unresolvable host is not "allowed"
        }
        foreach ($ips as $ip) {
            if (! self::isPublicIp($ip)) {
                return null;
            }
        }

        return ['host' => $host, 'port' => $port, 'ips' => $ips];
    }

    /**
     * The CURLOPT_RESOLVE pins for one vetted host: a single entry carrying
     * every address. curl keeps one pin per host:port, so separate entries
     * overwrite each other and only the last address survives — on a
     * dual-stack host that was an IPv6 one, which a server without an IPv6
     * route cannot reach. IPv4 goes first; curl falls back along the list.
     * Needs libcurl 7.59+ for the comma list (production runs 8.23, where
     * this exact form was checked against calendar.google.com).
     *
     * @internal public for its test
     * @param  list<string>  $ips
     * @return list<string>
     */
    public static function curlResolve(string $host, int $port, array $ips): array
    {
        if ($ips === []) {
            return [];
        }

        $v4 = array_values(array_filter($ips, fn (string $ip) => ! str_contains($ip, ':')));
        $v6 = array_values(array_filter($ips, fn (string $ip) => str_contains($ip, ':')));
        $list = implode(',', [...$v4, ...array_map(fn (string $ip) => "[{$ip}]", $v6)]);

        return ["{$host}:{$port}:{$list}"];
    }

    /** @return list<string> */
    private static function lookup(string $host): array
    {
        $records = @dns_get_record($host, DNS_A | DNS_AAAA);
        if (! is_array($records)) {
            return [];
        }

        $ips = [];
        foreach ($records as $record) {
            $ip = $record['ip'] ?? $record['ipv6'] ?? null;
            if (is_string($ip) && $ip !== '') {
                $ips[] = $ip;
            }
        }

        return array_values(array_unique($ips));
    }

    private static function isPublicIp(string $ip): bool
    {
        $bin = @inet_pton($ip);
        if ($bin === false) {
            return false;
        }

        if (strlen($bin) === 16) {
            // An IPv6 address that carries an IPv4 one is judged by that
            // IPv4 address, whatever notation it was written in
            // (::ffff:a00:1 is ::ffff:10.0.0.1).
            $embedded = self::embeddedIpv4($bin);
            if ($embedded !== null) {
                return self::isPublicIp($embedded);
            }
            $ranges = self::BLOCKED_V6;
        } else {
            $ranges = self::BLOCKED_V4;
        }

        foreach ($ranges as $cidr) {
            if (self::inCidr($bin, $cidr)) {
                return false;
            }
        }

        // Belt and braces: whatever PHP itself counts as private or reserved.
        return filter_var(inet_ntop($bin), FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE) !== false;
    }

    /**
     * The IPv4 address an IPv6 one stands for on the wire, if any:
     * IPv4-mapped (::ffff:0:0/96), IPv4-translated (::ffff:0:0:0/96, SIIT),
     * the well-known NAT64 prefix (64:ff9b::/96) and 6to4 (2002::/16).
     * IPv4-compatible ::/96 is not here: BLOCKED_V6 refuses it outright.
     * Without this, 64:ff9b::7f00:1 reaches 127.0.0.1 through a NAT64
     * gateway while looking like an ordinary public IPv6 address.
     */
    private static function embeddedIpv4(string $bin): ?string
    {
        $prefix96 = substr($bin, 0, 12);

        if ($prefix96 === str_repeat("\0", 10) . "\xff\xff"
            || $prefix96 === str_repeat("\0", 8) . "\xff\xff\0\0"
            || $prefix96 === "\x00\x64\xff\x9b" . str_repeat("\0", 8)) {
            return inet_ntop(substr($bin, 12, 4));
        }
        if (substr($bin, 0, 2) === "\x20\x02") {
            return inet_ntop(substr($bin, 2, 4));
        }

        return null;
    }

    private static function inCidr(string $bin, string $cidr): bool
    {
        [$net, $bits] = explode('/', $cidr);
        $netBin = inet_pton($net);
        if ($netBin === false || strlen($netBin) !== strlen($bin)) {
            return false;
        }

        $bits = (int) $bits;
        $bytes = intdiv($bits, 8);
        if (substr($bin, 0, $bytes) !== substr($netBin, 0, $bytes)) {
            return false;
        }
        $rest = $bits % 8;
        if ($rest === 0) {
            return true;
        }
        $mask = (0xff << (8 - $rest)) & 0xff;

        return (ord($bin[$bytes]) & $mask) === (ord($netBin[$bytes]) & $mask);
    }

    private static function absolutise(string $location, string $base): string
    {
        if (preg_match('#^https?://#i', $location) === 1) {
            return $location;
        }

        $parsed = parse_url($base);
        $origin = ($parsed['scheme'] ?? 'https') . '://' . ($parsed['host'] ?? '')
            . (isset($parsed['port']) ? ':' . $parsed['port'] : '');

        if (str_starts_with($location, '//')) {
            return ($parsed['scheme'] ?? 'https') . ':' . $location;
        }
        if (str_starts_with($location, '/')) {
            return $origin . $location;
        }

        $dir = rtrim(dirname($parsed['path'] ?? '/'), '/');

        return $origin . $dir . '/' . $location;
    }
}
