<?php

declare(strict_types=1);

namespace App\Support;

use DOMDocument;
use DOMXPath;

/**
 * What a web page says about itself: the title and description a pasted link
 * would show as a preview card. Open Graph first, since that is what the
 * page chose for exactly this purpose; `<title>` and the plain description
 * meta as fallbacks.
 *
 * Shared by the press-release form's "Fetch metadata" and the Promotion
 * logbook's announcement form. The fetch goes through SafeUrl: the URL is
 * typed by an admin, but it is still fetched from inside the server's network.
 */
final class LinkPreview
{
    /**
     * Generous on purpose: a YouTube watch page is 1.4 MB and a Facebook page
     * 1.1 MB (measured Dec 2026), and a page over the cap is not read at all.
     */
    private const MAX_BYTES = 5_000_000;

    private const HEADERS = [
        'User-Agent' => 'Mozilla/5.0 (compatible; BandMS-Bot/1.0; +http://localhost)',
        'Accept'     => 'text/html,application/xhtml+xml',
    ];

    /**
     * Fetch a page and read its preview. Null when the page could not be
     * read at all — a private address, an error status, a timeout, or
     * something that is not HTML (a PDF, an image).
     *
     * @return array{title: ?string, description: ?string, image: ?string, site_name: ?string}|null
     */
    public static function fetch(string $url, int $timeout = 10): ?array
    {
        try {
            $response = SafeUrl::get($url, $timeout, self::HEADERS, self::MAX_BYTES);
        } catch (\Throwable) {
            return null;
        }

        if ($response === null || ! $response->successful()) {
            return null;
        }

        // An absent Content-Type is given the benefit of the doubt.
        $type = strtolower($response->header('Content-Type'));
        if ($type !== '' && ! str_contains($type, 'html')) {
            return null;
        }

        return self::parse($response->body());
    }

    /**
     * @return array{title: ?string, description: ?string, image: ?string, site_name: ?string}
     */
    public static function parse(string $html): array
    {
        $meta = ['title' => null, 'description' => null, 'image' => null, 'site_name' => null];

        if (trim($html) === '') {
            return $meta;
        }

        $prev = libxml_use_internal_errors(true);
        $dom  = new DOMDocument();
        $dom->loadHTML('<?xml encoding="UTF-8">' . $html);
        libxml_clear_errors();
        libxml_use_internal_errors($prev);

        $xpath = new DOMXPath($dom);

        foreach ($xpath->query('//meta') as $node) {
            $key = match ($node->getAttribute('property') ?: $node->getAttribute('name')) {
                'og:title'       => 'title',
                'og:description' => 'description',
                'og:image'       => 'image',
                'og:site_name'   => 'site_name',
                default          => null,
            };
            // First one wins: a page that repeats a tag means the one in <head>.
            if ($key !== null && $meta[$key] === null) {
                $meta[$key] = self::clean($node->getAttribute('content'));
            }
        }

        if ($meta['title'] === null) {
            $titles = $xpath->query('//title');
            if ($titles->length > 0) {
                $meta['title'] = self::clean($titles->item(0)->textContent);
            }
        }
        if ($meta['description'] === null) {
            foreach ($xpath->query('//meta[@name="description"]') as $node) {
                $meta['description'] = self::clean($node->getAttribute('content'));
                break;
            }
        }

        return $meta;
    }

    /** Trimmed, or null when nothing is left. */
    private static function clean(string $value): ?string
    {
        $value = trim($value);

        return $value === '' ? null : $value;
    }
}
