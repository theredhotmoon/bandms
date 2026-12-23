<?php

namespace App\Http\Controllers;

use App\Http\Resources\PromotionGroupResource;
use App\Models\PromotionGroup;
use App\Models\PromotionPlacement;
use App\Support\ContactCodes;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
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
            'joining' => PromotionGroup::joining()->count(),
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
            'countries'    => ['sometimes', 'array'],
            'countries.*'  => ['string', 'distinct', Rule::in([PromotionGroup::INTERNATIONAL, ...ContactCodes::COUNTRIES])],
            'membership'   => ['sometimes', Rule::in(PromotionGroup::MEMBERSHIPS)],
            'is_moderated' => ['sometimes', 'boolean'],
            'notes'        => ['sometimes', 'nullable', 'string', 'max:2000'],
            'archived'     => ['sometimes', 'boolean'],
        ]);

        // One group, one row: a second entry would split its posts, its
        // clicks and its scorecard in two.
        if (isset($data['url']) && $twin = PromotionGroup::registeredAs($data['url'], $request->route('group')?->id)) {
            throw ValidationException::withMessages(['url' => [
                $twin->archived_at
                    ? "This group is already on the list as “{$twin->name}”, archived. Restore that one instead."
                    : "This group is already on the list as “{$twin->name}”.",
            ]]);
        }

        if (array_key_exists('archived', $data)) {
            $data['archived_at'] = $data['archived'] ? now() : null;
            unset($data['archived']);
        }

        // The clock starts when the band asked, and stops when it is let in.
        // An edit that leaves it waiting must not restart it.
        if (array_key_exists('membership', $data)) {
            $data['join_requested_at'] = $data['membership'] === PromotionGroup::REQUESTED
                ? ($request->route('group')?->join_requested_at ?? now())
                : null;
        }

        return $data;
    }

    private function resource(PromotionGroup $group): PromotionGroupResource
    {
        return new PromotionGroupResource(PromotionGroup::withScorecard()->findOrFail($group->id));
    }
}
