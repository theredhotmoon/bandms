<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class PromotionPlacementResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id'              => $this->id,
            'announcement_id' => $this->promotion_announcement_id,
            'group_id'        => $this->promotion_group_id,
            'status'          => $this->status,
            // This group's own wording; null when the announcement's text is used.
            'body'            => $this->body,
            'post_url'        => $this->post_url,
            // Null when the announcement has no target to count visits to.
            'go_url'          => $this->goUrl(),
            'posted_at'       => $this->posted_at?->toIso8601String(),
            'live_at'         => $this->live_at?->toIso8601String(),
            'checked_at'      => $this->checked_at?->toIso8601String(),
            'verdict'         => $this->verdict,
            'note'            => $this->note,
            'clicks'          => $this->clicks,
            // Decided here so the 7-day rule lives in one place.
            'due'             => $this->isDue(),
        ];
    }
}
