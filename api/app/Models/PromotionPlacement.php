<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * One posting of one announcement in one group, and every rule about how it
 * moves: planned → pending (moderated group) → live, or rejected.
 */
class PromotionPlacement extends Model
{
    public const PLANNED  = 'planned';
    public const PENDING  = 'pending';
    public const LIVE     = 'live';
    public const REJECTED = 'rejected';

    public const STATUSES = [self::PLANNED, self::PENDING, self::LIVE, self::REJECTED];
    public const VERDICTS = ['nothing', 'some', 'conversation', 'lead'];

    /** A live post with no verdict is due a look after this many days. */
    public const DUE_AFTER_DAYS = 7;

    protected $fillable = ['promotion_group_id', 'body', 'post_url', 'note'];

    protected $attributes = ['status' => self::PLANNED, 'clicks' => 0];

    protected $casts = [
        'posted_at'       => 'datetime',
        'live_at'         => 'datetime',
        'checked_at'      => 'datetime',
        'last_clicked_at' => 'datetime',
        'clicks'          => 'integer',
    ];

    protected static function booted(): void
    {
        static::creating(function (self $placement): void {
            $placement->code ??= self::newCode();
        });
    }

    public function announcement(): BelongsTo
    {
        return $this->belongsTo(PromotionAnnouncement::class, 'promotion_announcement_id');
    }

    public function group(): BelongsTo
    {
        return $this->belongsTo(PromotionGroup::class, 'promotion_group_id');
    }

    public function scopePending(Builder $query): Builder
    {
        return $query->where('status', self::PENDING);
    }

    public function scopeDue(Builder $query, ?Carbon $at = null): Builder
    {
        return $query->where('status', self::LIVE)
            ->whereNull('verdict')
            ->where('live_at', '<=', ($at ?? now())->copy()->subDays(self::DUE_AFTER_DAYS));
    }

    public function isDue(?Carbon $at = null): bool
    {
        return $this->status === self::LIVE
            && $this->verdict === null
            && $this->live_at !== null
            && $this->live_at->lte(($at ?? now())->copy()->subDays(self::DUE_AFTER_DAYS));
    }

    /** "I posted it": a moderated group still has to approve it. */
    public function markPosted(): void
    {
        if ($this->status !== self::PLANNED) {
            throw ValidationException::withMessages(['status' => ['This post was already marked as posted.']]);
        }

        $this->moveTo($this->group->is_moderated ? self::PENDING : self::LIVE);
    }

    /**
     * Set the status, by a step or as a correction of a mis-click. The dates
     * follow: back to planned means it was never posted, so they go; a first
     * arrival at live starts the "due a look" clock. Only a live post holds a
     * verdict, so leaving live drops it — a rejected post that kept its
     * "lead" would count on the group's scorecard as both.
     */
    public function moveTo(string $status): void
    {
        if ($status !== self::LIVE) {
            $this->verdict = $this->checked_at = null;
        }

        if ($status === self::PLANNED) {
            $this->posted_at = $this->live_at = null;
        } else {
            $this->posted_at ??= now();
            if ($status === self::LIVE) {
                $this->live_at ??= now();
            }
            if ($status === self::PENDING) {
                $this->live_at = null;
            }
        }

        $this->status = $status;
        $this->save();
    }

    /** What the admin saw when they looked. Only a live post can have one. */
    public function giveVerdict(?string $verdict): void
    {
        if ($verdict !== null && $this->status !== self::LIVE) {
            throw ValidationException::withMessages(['verdict' => ['Only a live post can get a verdict.']]);
        }

        $this->verdict    = $verdict;
        $this->checked_at = $verdict === null ? null : now();
        $this->save();
    }

    /** A second attempt in the same group; this row keeps what happened to it. */
    public function repost(): self
    {
        if (!in_array($this->status, [self::LIVE, self::REJECTED], true)) {
            throw ValidationException::withMessages(['status' => ['Only a live or rejected post can be posted again.']]);
        }

        return $this->announcement->placements()->create(['promotion_group_id' => $this->promotion_group_id]);
    }

    /** The counted link, or null when the announcement points nowhere. */
    public function goUrl(): ?string
    {
        return $this->announcement->target_url
            ? rtrim((string) config('newsletter.frontend_url'), '/') . '/go/' . $this->code
            : null;
    }

    /** What goes into this group: its own wording, or the announcement's as written. */
    public function text(): ?string
    {
        return $this->body ?? $this->announcement->body;
    }

    /**
     * Where the counted link sends a visitor. On the band's own site the
     * address also says which group and which announcement it came from
     * (utm_source / utm_campaign), which is what the site's analytics reads.
     * Any other site gets its address untouched: a ticket shop's or a video's
     * link is theirs, and an unknown parameter can break a signed one.
     */
    public function landingUrl(): ?string
    {
        $target = $this->announcement->target_url;
        if (! $target || ! self::isOwnSite($target)) {
            return $target ?: null;
        }

        [$address, $fragment] = array_pad(explode('#', $target, 2), 2, null);
        parse_str((string) parse_url($address, PHP_URL_QUERY), $have);

        // What the band put in the link itself wins.
        $add = array_diff_key([
            'utm_source'   => $this->group->referralName(),
            'utm_medium'   => 'group',
            'utm_campaign' => $this->announcement->referralName(),
        ], $have);

        if ($add !== []) {
            $address .= (str_contains($address, '?') ? '&' : '?') . http_build_query($add);
        }

        return $address . ($fragment === null ? '' : '#' . $fragment);
    }

    private static function isOwnSite(string $url): bool
    {
        $host = fn (?string $u): string => preg_replace('/^www\./', '', strtolower((string) parse_url((string) $u, PHP_URL_HOST)));
        $own  = $host(config('newsletter.frontend_url'));

        return $own !== '' && $host($url) === $own;
    }

    private static function newCode(): string
    {
        do {
            $code = Str::lower(Str::random(8));
        } while (self::where('code', $code)->exists());

        return $code;
    }
}
