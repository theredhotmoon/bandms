<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;

/** A place the band posts in: a Facebook group, a forum, a subreddit. */
class PromotionGroup extends Model
{
    /**
     * Stands beside the country codes in `countries` for a group that is not
     * about any one country. Three letters, so it can never be a country.
     * Mirrored by INTERNATIONAL in app/src/utils/promotion.ts.
     */
    public const INTERNATIONAL = 'INT';

    /** The band is in the group, or asked to join and is still waiting. */
    public const MEMBER    = 'member';
    public const REQUESTED = 'requested';

    public const MEMBERSHIPS = [self::MEMBER, self::REQUESTED];

    protected $fillable = ['name', 'url', 'countries', 'membership', 'join_requested_at', 'is_moderated', 'notes', 'archived_at'];

    protected $attributes = ['membership' => self::MEMBER];

    protected $casts = [
        'countries'    => 'array',
        'join_requested_at' => 'datetime',
        'is_moderated' => 'boolean',
        'archived_at'  => 'datetime',
    ];

    /**
     * What makes two links the same group: host and path, with everything
     * that varies between two copies of one address taken off — the scheme,
     * `www.`/`m.`, letter case, a trailing slash, the query and the fragment
     * (Facebook appends `?ref=share` and the like to a copied link).
     */
    public static function urlKey(string $url): string
    {
        $host = strtolower((string) parse_url(trim($url), PHP_URL_HOST));
        $host = preg_replace('/^(www|m|mobile|web|mbasic)\./', '', $host);
        $host = $host === 'fb.com' ? 'facebook.com' : $host;
        $path = strtolower(rtrim((string) parse_url(trim($url), PHP_URL_PATH), '/'));

        return $host . $path;
    }

    /** The group already registered under this link, if any — archived ones too. */
    public static function registeredAs(string $url, ?int $exceptId = null): ?self
    {
        $key = self::urlKey($url);

        // Compared in PHP: the list is a band's handful of groups, and the
        // key is not something SQL can compute the same way.
        return self::query()
            ->when($exceptId !== null, fn (Builder $q) => $q->whereKeyNot($exceptId))
            ->get()
            ->first(fn (self $group) => self::urlKey($group->url) === $key);
    }

    /** Asked to join and not let in yet; an archived group is nobody's to-do. */
    public function scopeJoining(Builder $query): Builder
    {
        return $query->where('membership', self::REQUESTED)->whereNull('archived_at');
    }

    /**
     * What a link's `utm_source` calls this group: its name, readable, and
     * its id, because two groups can share a name (or differ only in what a
     * slug drops) and the site's analytics must still tell them apart.
     */
    public function referralName(): string
    {
        return (Str::slug($this->name) ?: 'group') . '-' . $this->id;
    }

    public function placements(): HasMany
    {
        return $this->hasMany(PromotionPlacement::class);
    }

    /**
     * The numbers behind "post here again?". A planned row was never posted,
     * so it counts for nothing; a repeat posting counts again.
     */
    public function scopeWithScorecard(Builder $query): Builder
    {
        return $query
            ->withCount([
                'placements as posts_count'         => fn (Builder $q) => $q->where('status', '!=', PromotionPlacement::PLANNED),
                'placements as rejected_count'      => fn (Builder $q) => $q->where('status', PromotionPlacement::REJECTED),
                'placements as some_count'          => fn (Builder $q) => $q->where('verdict', 'some'),
                'placements as conversations_count' => fn (Builder $q) => $q->where('verdict', 'conversation'),
                'placements as leads_count'         => fn (Builder $q) => $q->where('verdict', 'lead'),
            ])
            ->withSum('placements as clicks_sum', 'clicks')
            ->withMax('placements as last_posted_at', 'posted_at');
    }
}
