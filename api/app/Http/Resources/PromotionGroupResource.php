<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Carbon;

/** A group with its scorecard (PromotionGroup::scopeWithScorecard). */
class PromotionGroupResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id'             => $this->id,
            'name'           => $this->name,
            'url'            => $this->url,
            'countries'      => $this->countries ?? [],
            'membership'     => $this->membership,
            'join_requested_at' => $this->join_requested_at?->toIso8601String(),
            'is_moderated'   => $this->is_moderated,
            'notes'          => $this->notes,
            'archived'       => $this->archived_at !== null,
            'posts'          => (int) ($this->posts_count ?? 0),
            'rejected'       => (int) ($this->rejected_count ?? 0),
            'some'           => (int) ($this->some_count ?? 0),
            'conversations'  => (int) ($this->conversations_count ?? 0),
            'leads'          => (int) ($this->leads_count ?? 0),
            'clicks'         => (int) ($this->clicks_sum ?? 0),
            'last_posted_at' => $this->last_posted_at ? Carbon::parse($this->last_posted_at)->toIso8601String() : null,
        ];
    }
}
