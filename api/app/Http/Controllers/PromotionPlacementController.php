<?php

namespace App\Http\Controllers;

use App\Assistant\Text\GroupPostPrompt;
use App\Assistant\Text\RewriteResult;
use App\Assistant\Text\TextModel;
use App\Assistant\Text\TextModelUnavailable;
use App\Http\Resources\PromotionPlacementResource;
use App\Models\PromotionPlacement;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/** Admin: what happened to one posting. The rules live on the model. */
class PromotionPlacementController extends Controller
{
    /** How many other groups' versions the model is shown, newest first. */
    private const OTHER_VERSIONS = 8;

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
            'body'     => ['sometimes', 'nullable', 'string', 'max:' . PromotionAnnouncementController::BODY_MAX],
        ]);

        DB::transaction(function () use ($placement, $data) {
            if (isset($data['status']) && $data['status'] !== $placement->status) {
                $placement->moveTo($data['status']);
            }
            if (array_key_exists('verdict', $data)) {
                $placement->giveVerdict($data['verdict']);
            }
            $placement->fill(array_intersect_key($data, array_flip(['post_url', 'note', 'body'])))->save();
        });

        return $this->answer($placement);
    }

    /**
     * This group's own wording of the announcement, written by the text
     * model and kept on the placement. Asking again replaces it. Only while
     * planned: once posted, the text in the group is what it is.
     */
    public function variant(Request $request, PromotionPlacement $placement, TextModel $model): JsonResponse
    {
        // Enforced here, not only by hiding the button: tokens are the point.
        if (! $request->user()->mayEnhance()) {
            return response()->json(['message' => "Enhance isn't enabled for your account."], 403);
        }
        if ($placement->status !== PromotionPlacement::PLANNED) {
            throw ValidationException::withMessages(['placement' => ['This post was already made.']]);
        }

        $announcement = $placement->announcement;
        if (! filled($announcement->body)) {
            throw ValidationException::withMessages(['body' => ['Write the post text first.']]);
        }

        $group  = $placement->group;
        $max    = PromotionAnnouncementController::BODY_MAX;
        $prompt = GroupPostPrompt::build(
            text: $announcement->body,
            rules: $announcement->ai_rules,
            groupName: $group->name,
            groupNotes: $group->notes,
            countries: $group->countries ?? [],
            others: $announcement->placements()->whereKeyNot($placement->id)->whereNotNull('body')->orderByDesc('id')->limit(self::OTHER_VERSIONS)->pluck('body')->all(),
            maxLength: $max,
        );

        try {
            $answer = $model->structured($prompt['system'], $prompt['user'], GroupPostPrompt::SCHEMA);
        } catch (TextModelUnavailable $e) {
            return response()->json(['message' => $e->userMessage], 503);
        }

        $text = is_string($answer['text'] ?? null) ? RewriteResult::clean($answer['text'], $announcement->body) : '';
        if ($text === '' || mb_strlen($text) > $max) {
            return response()->json(['message' => 'The assistant gave an unusable answer — try again.'], 503);
        }

        // The rules are the band's own words too: "sign off with booking@…"
        // must not get every version refused for obeying it.
        if (GroupPostPrompt::addedLinks($text, implode("\n", [$announcement->body, $announcement->ai_rules, $group->notes])) !== []) {
            Log::warning('promotion.variant.added_link', ['placement' => $placement->id]);

            return response()->json(['message' => 'The assistant gave an unusable answer — try again.'], 503);
        }

        Log::info('promotion.variant', ['placement' => $placement->id, 'chars_in' => mb_strlen($announcement->body), 'chars_out' => mb_strlen($text)]);

        $placement->update(['body' => $text]);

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
