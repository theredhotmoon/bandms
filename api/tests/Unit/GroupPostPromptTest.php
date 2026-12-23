<?php

use App\Assistant\Text\GroupPostPrompt;

const ORIGINAL = 'Gramy 14 lutego, drzwi 19:00. Bilety: https://band.test/gig-tickets — pytania: booking@band.test';

it('finds a link the announcement does not hold, however it is written', function (string $answer, array $added) {
    expect(GroupPostPrompt::addedLinks($answer, ORIGINAL))->toBe($added);
})->with([
    'with a scheme'           => ['Bilety: https://evil.example/t', ['https://evil.example/t']],
    'www, no scheme'          => ['Zobacz www.evil.example.', ['www.evil.example']],
    'a bare domain'           => ['Bilety na evil.com!', ['evil.com']],
    'a bare domain, shouted'  => ['Bilety na EVIL.COM!', ['EVIL.COM']],
    'a bare domain, a path'   => ['Bilety: evil.example/t', ['evil.example/t']],
    'a query, no path'        => ['Zobacz evil.example?x=1', ['evil.example?x=1']],
    'a fragment, no path'     => ['Zobacz evil.example#top', ['evil.example#top']],
    'a port'                  => ['Zobacz evil.example:443/x', ['evil.example:443/x']],
    'a bare IP'               => ['Wejdź na 192.0.2.1/phish', ['192.0.2.1/phish']],
    'a shortener'             => ['Zobacz is.gd albo evil.ai', ['is.gd', 'evil.ai']],
    'a word-like ending'      => ['Zobacz evil.band i evil.to', ['evil.band', 'evil.to']],
    'after an ellipsis'       => ['Zobacz...evil.com', ['evil.com']],
    'another scheme'          => ['Otwórz fb://group/123', ['fb://group/123']],
    'ours, another scheme'    => ['ftp://band.test/gig-tickets', ['ftp://band.test/gig-tickets']],
    'an address'              => ['Pisz na x@evil.example', ['x@evil.example']],
    'a mailto'                => ['mailto:x@evil.example', ['mailto:x@evil.example']],
    'a shorter form of ours'  => ['Bilety: https://band.test/gig', ['https://band.test/gig']],
    'a longer form of ours'   => ['https://band.test/gig-tickets/vip', ['https://band.test/gig-tickets/vip']],
    'ours on another host'    => ['https://band.test.evil.com/gig-tickets', ['https://band.test.evil.com/gig-tickets']],
    'a handle with a path'    => ['Insta (@evil.com/x)', ['evil.com/x']],
    'ours, plus one more'     => ['https://band.test/gig-tickets albo evil.pl', ['evil.pl']],
]);

it('lets through the announcement\'s own links, however they are respelled', function (string $answer) {
    expect(GroupPostPrompt::addedLinks($answer, ORIGINAL))->toBe([]);
})->with([
    'as written'             => ['Bilety: https://band.test/gig-tickets'],
    'in brackets'            => ['Bilety (https://band.test/gig-tickets).'],
    'no scheme'              => ['Bilety: band.test/gig-tickets'],
    'www and a slash'        => ['Bilety: http://www.Band.Test/gig-tickets/'],
    'the address'            => ['Pytania? booking@band.test!'],
    'the address, bracketed' => ['Pytania (booking@band.test)'],
    'the address, labelled'  => ['Pytania:booking@band.test.'],
    'no link at all'         => ['Gramy 14 lutego, drzwi 19:00.'],
]);

it('reads a link the same whatever is glued to it', function (string $original, string $answer) {
    expect(GroupPostPrompt::addedLinks($answer, $original))->toBe([]);
})->with([
    'a dash'          => ['Bilety: https://band.test/gig-tickets—pytania', 'Bilety: https://band.test/gig-tickets — pytania'],
    'emoji'           => ['👉https://band.test/gig-tickets👈', 'Bilety: https://band.test/gig-tickets'],
    'bold markers'    => ['*https://band.test/gig-tickets*', 'https://band.test/gig-tickets'],
    'a bare own site' => ['Strona: nasz.band', 'Wejdź na https://nasz.band/'],
    'a handle'        => ['Insta: @band.official', 'Insta (@band.official)'],
]);

it('does not take ordinary writing for a link', function (string $answer) {
    expect(GroupPostPrompt::addedLinks($answer, 'Gramy 14 lutego.'))->toBe([]);
})->with([
    'a time and a price'            => ['Drzwi 19:00, bilety 40.50 zł, start 20.30.'],
    'a missing space'               => ['Wpadajcie.Będzie głośno.'],
    'a missing space, a short word' => ['Wpadajcie.To będzie noc! Sprawdźcie.Co wy na to? Gramy.Live i głośno.'],
    'a missing space, a colon'      => ['Wpadajcie.Start: 20:00. Gramy.Dlaczego? Bo tak.'],
    'a name with a dot'             => ['Piszemy w ASP.NET i Node.js.'],
    'an abbreviation'               => ['Klub przy ul.Floriańskiej, godz.19, np.w piątek.'],
    'initials and a version'        => ['J.R.R. Tolkien, v2.0, wersja 1.2.3.4, itd.'],
    'an ellipsis and a fraction'    => ['No to...gramy! 1/2 sali wolne, wstęp 18+/21+.'],
]);

it('does not take a longer host for the announcement\'s shorter one', function () {
    expect(GroupPostPrompt::addedLinks('Zobacz band.pl.zz', 'Strona: band.pl'))->toBe(['band.pl.zz'])
        ->and(GroupPostPrompt::addedLinks('Zobacz band.pl.', 'Strona: band.pl'))->toBe([]);
});

it('refuses a text it cannot read instead of calling it free of links', function () {
    expect(GroupPostPrompt::addedLinks("Zobacz \xff evil.com", 'Gramy.'))->not->toBe([])
        ->and(GroupPostPrompt::addedLinks('Gramy.', "Gramy \xff."))->not->toBe([]);
});

it('asks for dates in the language of the text, and for names left alone', function () {
    $system = GroupPostPrompt::build('Gramy 14 lutego.', null, 'Ska Worldwide', 'English only.', ['INT'], [], 500)['system'];

    expect($system)->toContain('written once, in the language of your text')
        ->toContain('never translated')
        ->toContain("unless the band's rules ask otherwise");
});

it('keeps a path-sensitive link apart from its lower-case twin', function () {
    expect(GroupPostPrompt::addedLinks('https://youtu.be/AbC', 'Zobacz https://youtu.be/abc'))->toBe(['https://youtu.be/AbC']);
});
