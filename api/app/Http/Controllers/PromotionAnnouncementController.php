<?php

namespace App\Http\Controllers;

use App\Http\Resources\PromotionAnnouncementResource;
use App\Models\PromotionAnnouncement;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/** Admin: what was posted, each with the groups it went to. */
class PromotionAnnouncementController extends Controller
{
    public function index(): JsonResponse
    {
        $announcements = PromotionAnnouncement::with('placements.announcement')->orderByDesc('id')->get();

        return response()->json(['data' => PromotionAnnouncementResource::collection($announcements)]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate($this->rules(creating: true) + $this->groupRules());

        $announcement = DB::transaction(function () use ($data) {
            $announcement = PromotionAnnouncement::create($this->attributes($data));
            $announcement->placeIn($data['group_ids'] ?? []);

            return $announcement;
        });

        return response()->json(['data' => $this->resource($announcement)], 201);
    }

    public function update(Request $request, PromotionAnnouncement $announcement): JsonResponse
    {
        $announcement->update($this->attributes($request->validate($this->rules(creating: false))));

        return response()->json(['data' => $this->resource($announcement)]);
    }

    /** Tick more groups for an announcement that already exists. */
    public function place(Request $request, PromotionAnnouncement $announcement): JsonResponse
    {
        $data = $request->validate($this->groupRules(required: true));

        DB::transaction(fn () => $announcement->placeIn($data['group_ids']));

        return response()->json(['data' => $this->resource($announcement)]);
    }

    /**
     * Only while nothing was posted. After that a delete would wipe posts,
     * rejections, verdicts and clicks out of every group's scorecard and kill
     * the counted links inside live posts, so it is archived instead.
     */
    public function destroy(PromotionAnnouncement $announcement): JsonResponse
    {
        if ($announcement->wasPosted()) {
            throw ValidationException::withMessages([
                'announcement' => ['This announcement was already posted. Archive it instead.'],
            ]);
        }

        DB::transaction(function () use ($announcement) {
            // One by one, through the model, so the activity log sees each.
            $announcement->placements->each->delete();
            $announcement->delete();
        });

        return response()->json(null, 204);
    }

    private function rules(bool $creating): array
    {
        return [
            'title'      => [$creating ? 'required' : 'sometimes', 'string', 'max:160'],
            'body'       => ['sometimes', 'nullable', 'string', 'max:10000'],
            'target_url' => ['sometimes', 'nullable', 'string', 'max:2048', 'url:http,https'],
            'archived'   => ['sometimes', 'boolean'],
        ];
    }

    /** Archived groups are not offered, so they are not accepted either. */
    private function groupRules(bool $required = false): array
    {
        return [
            'group_ids'   => [$required ? 'required' : 'sometimes', 'array'],
            'group_ids.*' => ['integer', Rule::exists('promotion_groups', 'id')->whereNull('archived_at')],
        ];
    }

    private function attributes(array $data): array
    {
        if (array_key_exists('archived', $data)) {
            $data['archived_at'] = $data['archived'] ? now() : null;
        }
        unset($data['archived'], $data['group_ids']);

        return $data;
    }

    private function resource(PromotionAnnouncement $announcement): PromotionAnnouncementResource
    {
        return new PromotionAnnouncementResource($announcement->fresh()->load('placements.announcement'));
    }
}
