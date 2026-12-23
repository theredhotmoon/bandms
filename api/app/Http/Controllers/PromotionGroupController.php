<?php

namespace App\Http\Controllers;

use App\Http\Resources\PromotionGroupResource;
use App\Models\PromotionGroup;
use App\Models\PromotionPlacement;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

/** Admin: the groups the band posts in, each with its scorecard. */
class PromotionGroupController extends Controller
{
    public function index(): JsonResponse
    {
        return response()->json([
            'data' => PromotionGroupResource::collection(PromotionGroup::withScorecard()->orderBy('name')->get()),
        ]);
    }

    /** The dashboard's line: what is waiting on the admin. */
    public function summary(): JsonResponse
    {
        return response()->json(['data' => [
            'pending' => PromotionPlacement::pending()->count(),
            'due'     => PromotionPlacement::due()->count(),
        ]]);
    }

    public function store(Request $request): JsonResponse
    {
        $group = PromotionGroup::create($this->attributes($request, creating: true));

        return response()->json(['data' => $this->resource($group)], 201);
    }

    public function update(Request $request, PromotionGroup $group): JsonResponse
    {
        $group->update($this->attributes($request, creating: false));

        return response()->json(['data' => $this->resource($group)]);
    }

    /** Only a group nothing was ever attached to; one with history is archived instead. */
    public function destroy(PromotionGroup $group): JsonResponse
    {
        if ($group->placements()->exists()) {
            throw ValidationException::withMessages([
                'group' => ['This group has posts logged against it. Archive it instead.'],
            ]);
        }

        $group->delete();

        return response()->json(null, 204);
    }

    private function attributes(Request $request, bool $creating): array
    {
        $required = $creating ? 'required' : 'sometimes';

        $data = $request->validate([
            'name'         => [$required, 'string', 'max:160'],
            'url'          => [$required, 'string', 'max:2048', 'url:http,https'],
            'is_moderated' => ['sometimes', 'boolean'],
            'notes'        => ['sometimes', 'nullable', 'string', 'max:2000'],
            'archived'     => ['sometimes', 'boolean'],
        ]);

        if (array_key_exists('archived', $data)) {
            $data['archived_at'] = $data['archived'] ? now() : null;
            unset($data['archived']);
        }

        return $data;
    }

    private function resource(PromotionGroup $group): PromotionGroupResource
    {
        return new PromotionGroupResource(PromotionGroup::withScorecard()->findOrFail($group->id));
    }
}
