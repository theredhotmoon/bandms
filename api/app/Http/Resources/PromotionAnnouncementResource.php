<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class PromotionAnnouncementResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id'         => $this->id,
            'title'      => $this->title,
            'body'       => $this->body,
            'ai_rules'   => $this->ai_rules,
            'target_url' => $this->target_url,
            'archived'   => $this->archived_at !== null,
            'created_at' => $this->created_at?->toIso8601String(),
            'placements' => PromotionPlacementResource::collection($this->placements),
        ];
    }
}
