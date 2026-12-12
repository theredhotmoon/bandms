<?php

use App\Support\SafeUrl;

// SafeUrl pins the connection to the addresses it vetted (CURLOPT_RESOLVE), so
// a DNS answer cannot change between the check and the connect. curl keeps ONE
// pin per host:port — a later entry for the same pair replaces an earlier one.
// The pins used to be one entry per address, A records first, so on a
// dual-stack host the last (IPv6) address was the only one left. Production
// has no IPv6 route, so every Google Calendar fetch died with "Failed to
// connect … after 0 ms" while curl -4 from the same container got a 200.

it('pins every address in one entry, so curl can fall back between them', function () {
    $pins = SafeUrl::curlResolve('calendar.google.com', 443, ['142.250.154.101', '2a00:1450:4001:c17::66', '142.250.154.102']);

    expect($pins)->toHaveCount(1)
        ->and($pins[0])->toBe('calendar.google.com:443:142.250.154.101,142.250.154.102,[2a00:1450:4001:c17::66]');
});

it('lists IPv4 first, whatever order DNS answered in', function () {
    $pins = SafeUrl::curlResolve('example.com', 80, ['2606:2800:220:1::1', '93.184.216.34']);

    expect($pins)->toBe(['example.com:80:93.184.216.34,[2606:2800:220:1::1]']);
});

it('pins nothing when there is nothing to pin', function () {
    expect(SafeUrl::curlResolve('example.com', 443, []))->toBe([]);
});
