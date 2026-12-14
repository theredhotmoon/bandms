<?php

use App\Support\SafeUrl;

// SafeUrl decides which addresses a band-typed URL may reach. It used to lean
// on filter_var's NO_PRIV_RANGE | NO_RES_RANGE alone, which on PHP 8.4 still
// passes shared/CGNAT space, benchmark and multicast IPv4, and — worse — IPv6
// forms that carry an IPv4 address inside them: NAT64 (64:ff9b::7f00:1 is
// 127.0.0.1 behind a NAT64 gateway), 6to4 (2002:7f00:1::) and the old
// IPv4-compatible ::a.b.c.d. These go through isAllowed() with IP-literal
// hosts, so no DNS is involved.

dataset('blocked addresses', [
    'CGNAT start'             => ['100.64.0.1'],
    'CGNAT end'               => ['100.127.255.254'],
    'IETF protocol block'     => ['192.0.0.1'],
    'benchmarking'            => ['198.18.0.1'],
    'documentation v4'        => ['203.0.113.5'],
    'multicast v4'            => ['224.0.0.1'],
    'broadcast'               => ['255.255.255.255'],
    'this network'            => ['0.0.0.0'],
    'loopback v4'             => ['127.0.0.1'],
    'cloud metadata'          => ['169.254.169.254'],
    'loopback v6'             => ['[::1]'],
    'unspecified v6'          => ['[::]'],
    'v4-mapped dotted'        => ['[::ffff:10.0.0.1]'],
    'v4-mapped hex'           => ['[::ffff:a00:1]'],
    'v4-compatible'           => ['[::7f00:1]'],
    'v4-compatible low'       => ['[::2]'],
    'v4-translated (SIIT)'    => ['[::ffff:0:7f00:1]'],
    'NAT64 to loopback'       => ['[64:ff9b::7f00:1]'],
    'NAT64 to metadata'       => ['[64:ff9b::a9fe:a9fe]'],
    'local-use NAT64'         => ['[64:ff9b:1::1]'],
    '6to4 to loopback'        => ['[2002:7f00:1::1]'],
    '6to4 to private'         => ['[2002:c0a8:101::1]'],
    'Teredo'                  => ['[2001:0:4136:e378:8000:63bf:3fff:fdd2]'],
    'documentation v6'        => ['[2001:db8::1]'],
    'documentation v6 (new)'  => ['[3fff::1]'],
    'ORCHIDv2'                => ['[2001:20::1]'],
    'SRv6 SID'                => ['[5f00::1]'],
    'unique local'            => ['[fd12:3456::1]'],
    'link local v6'           => ['[fe80::1]'],
    'multicast v6'            => ['[ff02::1]'],
]);

it('refuses an address that is not on the public internet', function (string $host) {
    expect(SafeUrl::isAllowed("https://{$host}/feed.ics"))->toBeFalse();
})->with('blocked addresses');

dataset('public addresses', [
    'public v4'               => ['93.184.216.34'],
    'just past CGNAT'         => ['100.128.0.1'],
    'just before CGNAT'       => ['100.63.255.255'],
    'public v6'               => ['[2606:2800:220:1::1]'],
    'Google v6'               => ['[2a00:1450:4001:c17::66]'],
    'v4-mapped public'        => ['[::ffff:93.184.216.34]'],
    'NAT64 to public'         => ['[64:ff9b::5db8:d822]'],
    '6to4 to public'          => ['[2002:5db8:d822::1]'],
    'SIIT to public'          => ['[::ffff:0:5db8:d822]'],
    'Google DNS v6'           => ['[2001:4860:4860::8888]'],
]);

it('allows a public address', function (string $host) {
    expect(SafeUrl::isAllowed("https://{$host}/feed.ics"))->toBeTrue();
})->with('public addresses');
