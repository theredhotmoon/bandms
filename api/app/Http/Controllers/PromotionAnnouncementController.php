<?php

namespace App\Http\Controllers;

use App\Http\Resources\PromotionAnnouncementResource;
use App\Models\PromotionAnnouncement;
use App\Models\PromotionPlacement;
use App\Support\LinkPreview;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/** Admin: what was posted, each with the groups it went to. */
class PromotionAnnouncementController extends Controller
{
    private const TITLE_MAX = 160;
    public const BODY_MAX   = 10000;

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
        $data = $this->attributes($request->validate($this->rules(creating: false)));

        DB::transaction(function () use ($announcement, $data) {
            $announcement->fill($data);
            // A version was written from the text and the rules as they were.
            // Once either changes, a planned post's version may state an old
            // door time: drop it, so "Copy post" writes it again. One by one,
            // through the model, so the activity log sees each.
            if ($announcement->isDirty(['body', 'ai_rules'])) {
                $announcement->placements()->where('status', PromotionPlacement::PLANNED)->whereNotNull('body')
                    ->get()->each->update(['body' => null]);
            }
            $announcement->save();
        });

        return response()->json(['data' => $this->resource($announcement)]);
    }

    /**
     * What the linked page calls itself, for the form to offer as the name
     * and the post text. Writes nothing: the form decides what to keep.
     * Cut to the two fields' own limits, so what comes back always saves.
     */
    public function preview(Request $request): JsonResponse
    {
        $data = $request->validate(['url' => ['required', 'string', 'max:2048', 'url:http,https']]);

        $meta = LinkPreview::fetch($data['url']);
        if ($meta === null) {
            throw ValidationException::withMessages(['url' => ['This page could not be read.']]);
        }

        return response()->json(['data' => [
            'title'       => $meta['title'] === null ? null : mb_substr($meta['title'], 0, self::TITLE_MAX),
            'description' => $meta['description'] === null ? null : mb_substr($meta['description'], 0, self::BODY_MAX),
        ]]);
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
            'title'      => [$creating ? 'required' : 'sometimes', 'string', 'max:' . self::TITLE_MAX],
            'body'       => ['sometimes', 'nullable', 'string', 'max:' . self::BODY_MAX],
            'ai_rules'   => ['sometimes', 'nullable', 'string', 'max:2000'],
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
