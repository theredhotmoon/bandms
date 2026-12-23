<?php

namespace App\Http\Controllers;

use App\Http\Resources\PromotionPlacementResource;
use App\Models\PromotionPlacement;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/** Admin: what happened to one posting. The rules live on the model. */
class PromotionPlacementController extends Controller
{
    public function posted(PromotionPlacement $placement): JsonResponse
    {
        $placement->markPosted();

        return $this->answer($placement);
    }

    /**
     * Everything else about a posting in one call: the status (a step, or the
     * correction of a mis-click), the post's own link, the verdict and its note.
     */
    public function update(Request $request, PromotionPlacement $placement): JsonResponse
    {
        $data = $request->validate([
            'status'   => ['sometimes', Rule::in(PromotionPlacement::STATUSES)],
            'post_url' => ['sometimes', 'nullable', 'string', 'max:2048', 'url:http,https'],
            'verdict'  => ['sometimes', 'nullable', Rule::in(PromotionPlacement::VERDICTS)],
            'note'     => ['sometimes', 'nullable', 'string', 'max:2000'],
        ]);

        DB::transaction(function () use ($placement, $data) {
            if (isset($data['status']) && $data['status'] !== $placement->status) {
                $placement->moveTo($data['status']);
            }
            if (array_key_exists('verdict', $data)) {
                $placement->giveVerdict($data['verdict']);
            }
            $placement->fill(array_intersect_key($data, array_flip(['post_url', 'note'])))->save();
        });

        return $this->answer($placement);
    }

    public function repost(PromotionPlacement $placement): JsonResponse
    {
        return $this->answer($placement->repost(), 201);
    }

    /** Only a planned row: "we decided not to post there". */
    public function destroy(PromotionPlacement $placement): JsonResponse
    {
        if ($placement->status !== PromotionPlacement::PLANNED) {
            throw ValidationException::withMessages([
                'placement' => ['A post that was made cannot be removed from the log.'],
            ]);
        }

        $placement->delete();

        return response()->json(null, 204);
    }

    private function answer(PromotionPlacement $placement, int $status = 200): JsonResponse
    {
        return response()->json(['data' => new PromotionPlacementResource($placement->fresh())], $status);
    }
}
