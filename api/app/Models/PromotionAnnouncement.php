<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;

/** What was posted: the text, written once, and the page it points at. */
class PromotionAnnouncement extends Model
{
    protected $fillable = ['title', 'body', 'ai_rules', 'target_url', 'archived_at'];

    protected $casts = ['archived_at' => 'datetime'];

    public function placements(): HasMany
    {
        return $this->hasMany(PromotionPlacement::class);
    }

    /** What a link's `utm_campaign` calls this announcement. The id keeps two with one name apart. */
    public function referralName(): string
    {
        return trim(Str::slug($this->title) . '-' . $this->id, '-');
    }

    /** True once any placement left `planned`: from then on it is history. */
    public function wasPosted(): bool
    {
        return $this->placements()->where('status', '!=', PromotionPlacement::PLANNED)->exists();
    }

    /**
     * A planned placement for each of these groups that has no placement yet.
     * Ticking a group twice never makes a second row; only repost() does.
     *
     * @param  int[]  $groupIds
     */
    public function placeIn(array $groupIds): void
    {
        $have = $this->placements()->pluck('promotion_group_id')->all();

        foreach (array_diff(array_unique($groupIds), $have) as $groupId) {
            $this->placements()->create(['promotion_group_id' => $groupId]);
        }
    }
}
