<?php

namespace App\Http\Controllers;

use App\Models\BandMember;
use App\Models\Concert;
use App\Support\SafeUrl;
use App\Support\SharedCalendar;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;
use Sabre\VObject\Reader;

class BandCalendarController extends Controller
{
    private const MAX_RANGE_DAYS = 92;

    private array $colors = [
        '#6366f1', '#f59e0b', '#10b981', '#f43f5e',
        '#3b82f6', '#8b5cf6', '#ec4899', '#14b8a6',
    ];

    /** The band-wide shared calendar's colour: neutral, so no member owns it. */
    private const SHARED_COLOR = '#64748b';

    /** Admin: the shared calendar's feed URL (a secret — admin-only). */
    public function shared(): JsonResponse
    {
        return response()->json(['data' => ['url' => SharedCalendar::url()]]);
    }

    /** Admin: set or clear the shared calendar's feed URL. */
    public function updateShared(Request $request): JsonResponse
    {
        $data = $request->validate([
            'url' => ['present', 'nullable', 'url', 'max:1000'],
        ]);

        SharedCalendar::set($data['url']);

        return response()->json(['data' => ['url' => SharedCalendar::url()]]);
    }

    /** Admin: all active members' events in a date range. */
    public function events(Request $request): JsonResponse
    {
        $data = $request->validate([
            'start' => 'required|date',
            'end'   => 'required|date|after:start',
        ]);

        $members = BandMember::where('is_current', true)
            ->whereNotNull('calendar_url')
            ->orderBy('sort_order')
            ->get();

        $events = [];
        foreach ($members as $index => $member) {
            $color        = $this->colors[$index % count($this->colors)];
            $memberEvents = $this->parseMemberCalendar($member, $data['start'], $data['end'], $color);
            $events       = array_merge($events, $memberEvents);
        }

        $events = array_merge($events, $this->parseSharedCalendar($data['start'], $data['end']));

        return response()->json(['data' => $events]);
    }

    /**
     * Public: availability check for a single date.
     *
     * This endpoint is unauthenticated. It used to return `busy_members` with
     * each member's full name and role, which let anyone enumerate which
     * musician was unavailable on which day — a private-calendar leak dressed
     * as a booking convenience. It now reports only the aggregate, which is all
     * a promoter ever needed.
     */
    public function availability(Request $request): JsonResponse
    {
        $data = $request->validate(['date' => 'required|date']);

        $members = BandMember::where('is_current', true)
            ->whereNotNull('calendar_url')
            ->orderBy('sort_order')
            ->get();

        $dayEnd    = date('Y-m-d', strtotime($data['date'] . ' +1 day'));
        $busyCount = 0;

        foreach ($members as $member) {
            if (!empty($this->parseMemberCalendar($member, $data['date'], $dayEnd))) {
                $busyCount++;
            }
        }

        // The shared calendar names nobody, so it never adds to busy_count —
        // it only makes the date unavailable.
        $sharedBusy = !empty($this->parseSharedCalendar($data['date'], $dayEnd));

        return response()->json([
            'data' => [
                'date'          => $data['date'],
                'available'     => $busyCount === 0 && !$sharedBusy,
                'total_members' => $members->count(),
                'busy_count'    => $busyCount,
            ],
        ]);
    }

    /**
     * Public: day-by-day availability across a range, for the booking calendar.
     *
     * The single-date endpoint above cannot back a month grid: it would take 30
     * requests, each re-parsing every member's remote iCal feed. This walks all
     * members once for the whole window instead.
     *
     * Statuses are deliberately coarse — `booked` (a concert is on the books),
     * `held` (at least one member is busy) and `open`. Nothing identifies WHICH
     * member is busy, or how many; see the note on availability() above.
     */
    public function availabilityRange(Request $request): JsonResponse
    {
        $data = $request->validate([
            'start' => ['required', 'date'],
            'end'   => ['required', 'date', 'after:start'],
        ]);

        $start = new \DateTimeImmutable($data['start']);
        $end   = new \DateTimeImmutable($data['end']);

        // A calendar UI never needs more than a few months, and each extra day
        // is remote iCal parsing. Cap rather than let a crafted range hang the
        // request.
        if ($start->diff($end)->days > self::MAX_RANGE_DAYS) {
            return response()->json([
                'message' => 'Range may not exceed ' . self::MAX_RANGE_DAYS . ' days.',
            ], 422);
        }

        $startStr = $start->format('Y-m-d');
        $endStr   = $end->format('Y-m-d');

        $payload = Cache::remember(
            "availability_range_{$startStr}_{$endStr}",
            300,
            function () use ($start, $end, $startStr, $endStr) {
                $busy = [];
                $members = BandMember::where('is_current', true)
                    ->whereNotNull('calendar_url')
                    ->get();

                // The expand window runs to midnight *after* the last day, or
                // nothing happening on that day is ever seen — the same reason
                // availability() above passes `date + 1 day`. Without it the last
                // day of every month reported `open` regardless.
                $expandEnd = $end->modify('+1 day')->format('Y-m-d');

                foreach ($members as $member) {
                    foreach ($this->parseMemberCalendar($member, $startStr, $expandEnd) as $event) {
                        // Mark every day the event covers, not just the day it
                        // starts: a member away 10-15 June is busy for all six,
                        // and Sabre's expand() does not clip DTSTART to the
                        // window, so an event that began earlier would otherwise
                        // key a day outside the range and be dropped entirely.
                        foreach ($this->daysCovered($event, $startStr, $endStr) as $day) {
                            $busy[$day] = true;
                        }
                    }
                }

                foreach ($this->parseSharedCalendar($startStr, $expandEnd) as $event) {
                    foreach ($this->daysCovered($event, $startStr, $endStr) as $day) {
                        $busy[$day] = true;
                    }
                }

                $booked = Concert::whereBetween('date', [$startStr, $endStr])
                    ->pluck('date')
                    ->map(fn ($d) => $d instanceof \DateTimeInterface ? $d->format('Y-m-d') : substr((string) $d, 0, 10))
                    ->flip()
                    ->all();

                $days = [];
                for ($d = $start; $d <= $end; $d = $d->modify('+1 day')) {
                    $key = $d->format('Y-m-d');

                    $days[] = [
                        'date'   => $key,
                        'status' => match (true) {
                            isset($booked[$key]) => 'booked',
                            isset($busy[$key])   => 'held',
                            default              => 'open',
                        },
                    ];
                }

                return $days;
            }
        );

        return response()->json(['data' => $payload]);
    }

    /**
     * Convert Google Calendar web viewer URLs to iCal feed URLs.
     *
     * Web URL: https://calendar.google.com/calendar/u/0?cid=BASE64_CALENDAR_ID
     * iCal URL: https://calendar.google.com/calendar/ical/CALENDAR_ID/public/basic.ics
     *
     * The cid param is the calendar ID base64-encoded (e.g. email@gmail.com).
     */
    private function normalizeCalendarUrl(string $url): string
    {
        if (!str_contains($url, 'calendar.google.com')) {
            return $url;
        }

        // Already an iCal feed — nothing to do
        if (str_ends_with($url, '.ics')) {
            return $url;
        }

        $parsed = parse_url($url);
        if (!empty($parsed['query'])) {
            parse_str($parsed['query'], $params);
            if (!empty($params['cid'])) {
                $calendarId = base64_decode($params['cid'], strict: false);
                if ($calendarId) {
                    return 'https://calendar.google.com/calendar/ical/' . urlencode($calendarId) . '/public/basic.ics';
                }
            }
        }

        return $url;
    }

    /**
     * Every day in [$from, $to] that an expanded event covers.
     *
     * `start`/`end` are either `Y-m-d` (all-day) or a full timestamp. An all-day
     * event's DTEND is exclusive, so the last day is walked back by one; a timed
     * event ending at 00:00 is treated the same way. A missing end means a
     * single day.
     */
    private function daysCovered(array $event, string $from, string $to): array
    {
        $startDay = substr((string) $event['start'], 0, 10);
        $endRaw   = $event['end'] ?? null;

        if (!$endRaw) {
            return ($startDay >= $from && $startDay <= $to) ? [$startDay] : [];
        }

        $endDay = substr((string) $endRaw, 0, 10);

        // Only an *exclusive* end is walked back: an all-day event 10->12 covers
        // the 10th and 11th, and a timed event finishing at 00:00 belongs to the
        // previous day. A timed event 10T09:00 -> 12T18:00 genuinely covers the
        // 12th — the earlier `|| $endDay !== $startDay` clause fired for every
        // multi-day event and silently dropped its last day, which is the bug
        // this whole helper was written to fix.
        $endsAtMidnight = ($event['allDay'] ?? false) || str_contains((string) $endRaw, 'T00:00:00');

        if ($endsAtMidnight && $endDay > $startDay) {
            $endDay = (new \DateTimeImmutable($endDay))->modify('-1 day')->format('Y-m-d');
        }

        $days = [];
        $cursor = new \DateTimeImmutable(max($startDay, $from));
        $last   = min($endDay, $to);

        while ($cursor->format('Y-m-d') <= $last) {
            $days[] = $cursor->format('Y-m-d');
            $cursor = $cursor->modify('+1 day');
        }

        return $days;
    }

    private function parseMemberCalendar(
        BandMember $member,
        string $start,
        string $end,
        string $color = '#6366f1'
    ): array {
        $feedUrl = $this->normalizeCalendarUrl($member->calendar_url);

        // A member link that IS the band calendar (the first how-to said to put
        // it on a member) is read once, as the shared feed — not twice, and
        // not under that member's name.
        $shared = SharedCalendar::url();
        if ($shared !== null && $feedUrl === $this->normalizeCalendarUrl($shared)) {
            return [];
        }

        // Key includes a hash of the feed URL so changing the URL auto-invalidates the cache.
        $raw = $this->parseFeed($feedUrl, 'ical_member_' . $member->id . '_' . md5($feedUrl), "member {$member->id}", $start, $end);

        return array_map(fn (array $e) => [
            'id'     => $member->id . '-' . md5($e['uid'] . $e['start']),
            'title'  => $member->first_name . ': ' . ($e['summary'] ?: 'Busy'),
            'start'  => $e['start'],
            'end'    => $e['end'],
            'allDay' => $e['allDay'],
            'color'  => $color,
            'extendedProps' => [
                'source'      => 'member',
                'memberId'    => $member->id,
                'memberName'  => $member->first_name . ' ' . $member->last_name,
                'description' => $e['description'],
            ],
        ], $raw);
    }

    /**
     * The band-wide shared calendar (SharedCalendar), if one is set. Its events
     * belong to no member: members write their own name into the title, so the
     * title is kept as written.
     */
    private function parseSharedCalendar(string $start, string $end): array
    {
        $url = SharedCalendar::url();
        if ($url === null) {
            return [];
        }

        $feedUrl = $this->normalizeCalendarUrl($url);
        $raw     = $this->parseFeed($feedUrl, 'ical_shared_' . md5($feedUrl), 'shared calendar', $start, $end);

        return array_map(fn (array $e) => [
            'id'     => 'shared-' . md5($e['uid'] . $e['start']),
            'title'  => $e['summary'] ?: 'Busy',
            'start'  => $e['start'],
            'end'    => $e['end'],
            'allDay' => $e['allDay'],
            'color'  => self::SHARED_COLOR,
            'extendedProps' => [
                'source'      => 'shared',
                'memberId'    => null,
                'memberName'  => null,
                'description' => $e['description'],
            ],
        ], $raw);
    }

    /**
     * Fetch (cached 5 min), parse and expand one iCal feed over [$start, $end].
     *
     * @return list<array{uid: string, start: string, end: ?string, allDay: bool, summary: string, description: ?string}>
     */
    private function parseFeed(string $feedUrl, string $cacheKey, string $label, string $start, string $end): array
    {
        try {
            if (! SafeUrl::isAllowed($feedUrl)) {
                return [];
            }

            $ical = Cache::remember(
                $cacheKey,
                300,
                fn () => SafeUrl::get($feedUrl, 15)?->body() ?? ''
            );

            // The URL is not logged: for the shared calendar, and usually for
            // a member's too, it is a secret address that reads the calendar.
            if (!$ical || !str_contains($ical, 'BEGIN:VCALENDAR')) {
                Log::warning("Calendar feed for {$label} did not return iCal data.");
                return [];
            }

            $vcalendar = Reader::read($ical, Reader::OPTION_FORGIVING);
            $startDt   = new \DateTimeImmutable($start, new \DateTimeZone('UTC'));
            $endDt     = new \DateTimeImmutable($end,   new \DateTimeZone('UTC'));
            $expanded  = $vcalendar->expand($startDt, $endDt);

            if (!isset($expanded->VEVENT)) return [];

            $events = [];
            foreach ($expanded->VEVENT as $vevent) {
                $dtStart  = $vevent->DTSTART->getDateTime();
                $isAllDay = !$vevent->DTSTART->hasTime();
                $dtEnd    = isset($vevent->DTEND) ? $vevent->DTEND->getDateTime() : null;

                $events[] = [
                    'uid'         => isset($vevent->UID) ? (string) $vevent->UID : uniqid(),
                    'start'       => $isAllDay ? $dtStart->format('Y-m-d') : $dtStart->format('c'),
                    'end'         => $dtEnd
                        ? ($isAllDay ? $dtEnd->format('Y-m-d') : $dtEnd->format('c'))
                        : null,
                    'allDay'      => $isAllDay,
                    'summary'     => isset($vevent->SUMMARY) ? (string) $vevent->SUMMARY : '',
                    'description' => isset($vevent->DESCRIPTION) ? (string) $vevent->DESCRIPTION : null,
                ];
            }

            return $events;

        } catch (\Throwable $e) {
            // A Guzzle error names the URL it was fetching; strip any URL so a
            // secret feed address never reaches the log.
            $message = preg_replace('#\bhttps?://\S+#i', '[url]', $e->getMessage());
            Log::warning("Calendar parse failed for {$label}: " . $e::class . ': ' . $message);
            return [];
        }
    }
}
