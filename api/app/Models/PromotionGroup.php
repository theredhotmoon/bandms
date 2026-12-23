<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** A place the band posts in: a Facebook group, a forum, a subreddit. */
class PromotionGroup extends Model
{
    protected $fillable = ['name', 'url', 'is_moderated', 'notes', 'archived_at'];

    protected $casts = [
        'is_moderated' => 'boolean',
        'archived_at'  => 'datetime',
    ];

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
