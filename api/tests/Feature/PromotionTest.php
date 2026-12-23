<?php

use App\Models\ActivityLog;
use App\Models\PromotionAnnouncement;
use App\Models\PromotionGroup;
use App\Models\PromotionPlacement;
use App\Models\User;
use Illuminate\Support\Facades\RateLimiter;
use Laravel\Passport\Passport;

const PROMO = '/api/admin/promotion';
const BROWSER = ['User-Agent' => 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Firefox/133.0'];

function promoGroup(array $attributes = []): PromotionGroup
{
    return PromotionGroup::create($attributes + ['name' => 'Ska Fans PL', 'url' => 'https://facebook.com/groups/skafans']);
}

/** An announcement placed, planned, in one group. */
function promoPlacement(?PromotionGroup $group = null, array $announcement = []): PromotionPlacement
{
    $group ??= promoGroup();
    $announcement = PromotionAnnouncement::create($announcement + ['title' => 'Gig 14 Feb', 'target_url' => 'https://example.com/shows/krakow']);
    $announcement->placeIn([$group->id]);

    return $announcement->placements()->firstOrFail();
}

// ── Access ────────────────────────────────────────────────────────────────────

describe('access', function () {
    it('refuses a guest and a non-admin on every screen', function (string $method, string $path) {
        $this->json($method, PROMO . $path)->assertUnauthorized();

        Passport::actingAs(User::factory()->create(['role' => 'publisher']));
        $this->json($method, PROMO . $path)->assertForbidden();
    })->with([
        ['GET', '/groups'],
        ['POST', '/groups'],
        ['GET', '/announcements'],
        ['POST', '/announcements'],
        ['GET', '/summary'],
    ]);
});

// ── Groups ────────────────────────────────────────────────────────────────────

describe('groups', function () {
    it('creates, edits and archives a group', function () {
        $this->actingAsAdmin();

        $id = $this->postJson(PROMO . '/groups', [
            'name' => 'Ska Polska', 'url' => 'https://facebook.com/groups/skapolska', 'is_moderated' => true, 'notes' => 'Promo on Fridays',
        ])->assertCreated()->assertJsonPath('data.is_moderated', true)->assertJsonPath('data.posts', 0)->json('data.id');

        $this->putJson(PROMO . "/groups/{$id}", ['archived' => true])
            ->assertSuccessful()
            ->assertJsonPath('data.archived', true)
            ->assertJsonPath('data.name', 'Ska Polska');
    });

    it('needs a name and an http link', function () {
        $this->actingAsAdmin();

        $this->postJson(PROMO . '/groups', ['url' => 'javascript:alert(1)'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['name', 'url']);
    });

    it('deletes an unused group but only archives one with posts', function () {
        $this->actingAsAdmin();
        $unused = promoGroup(['name' => 'Unused']);
        $used   = promoPlacement()->group;

        $this->deleteJson(PROMO . "/groups/{$unused->id}")->assertNoContent();
        $this->deleteJson(PROMO . "/groups/{$used->id}")->assertUnprocessable()->assertJsonValidationErrors('group');

        expect(PromotionGroup::pluck('id')->all())->toBe([$used->id]);
    });

    it('adds up a scorecard that ignores planned posts and counts a repeat again', function () {
        $this->actingAsAdmin();
        $group = promoGroup(['is_moderated' => true]);

        $first = promoPlacement($group);
        $first->markPosted();
        $first->moveTo(PromotionPlacement::REJECTED);
        $second = $first->repost();
        $second->markPosted();
        $second->moveTo(PromotionPlacement::LIVE);
        $second->giveVerdict('lead');
        PromotionPlacement::whereKey($second->id)->update(['clicks' => 5]);
        promoPlacement($group, ['title' => 'Planned only']);

        $this->getJson(PROMO . '/groups')
            ->assertSuccessful()
            ->assertJsonPath('data.0.posts', 2)
            ->assertJsonPath('data.0.rejected', 1)
            ->assertJsonPath('data.0.leads', 1)
            ->assertJsonPath('data.0.conversations', 0)
            ->assertJsonPath('data.0.clicks', 5);
    });
});

// ── Announcements ─────────────────────────────────────────────────────────────

describe('announcements', function () {
    it('writes one once and plans it for every ticked group', function () {
        $this->actingAsAdmin();
        $a = promoGroup(['name' => 'A']);
        $b = promoGroup(['name' => 'B']);

        $this->postJson(PROMO . '/announcements', [
            'title' => 'New single', 'body' => 'Out now!', 'target_url' => 'https://example.com/music', 'group_ids' => [$a->id, $b->id],
        ])
            ->assertCreated()
            ->assertJsonCount(2, 'data.placements')
            ->assertJsonPath('data.placements.0.status', 'planned');

        $code = PromotionPlacement::firstOrFail()->code;
        $this->getJson(PROMO . '/announcements')->assertJsonPath('data.0.placements.0.go_url', rtrim(config('newsletter.frontend_url'), '/') . "/go/{$code}");
    });

    it('gives no counted link when the announcement points nowhere', function () {
        $this->actingAsAdmin();
        promoPlacement(null, ['target_url' => null]);

        $this->getJson(PROMO . '/announcements')->assertJsonPath('data.0.placements.0.go_url', null);
    });

    it('never plans a group twice by ticking, and refuses an archived group', function () {
        $this->actingAsAdmin();
        $placement = promoPlacement();
        $archived  = promoGroup(['name' => 'Old', 'archived_at' => now()]);
        $path      = PROMO . "/announcements/{$placement->promotion_announcement_id}/placements";

        $this->postJson($path, ['group_ids' => [$placement->promotion_group_id]])->assertSuccessful()->assertJsonCount(1, 'data.placements');
        $this->postJson($path, ['group_ids' => [$archived->id]])->assertUnprocessable();
    });

    it('deletes one nothing was posted from, and only archives one that was', function () {
        $this->actingAsAdmin();
        $planned = promoPlacement();
        $posted  = promoPlacement($planned->group, ['title' => 'Posted']);
        $posted->markPosted();

        $this->deleteJson(PROMO . "/announcements/{$planned->promotion_announcement_id}")->assertNoContent();
        $this->deleteJson(PROMO . "/announcements/{$posted->promotion_announcement_id}")
            ->assertUnprocessable()->assertJsonValidationErrors('announcement');
        $this->putJson(PROMO . "/announcements/{$posted->promotion_announcement_id}", ['archived' => true])
            ->assertSuccessful()->assertJsonPath('data.archived', true);

        expect(PromotionPlacement::pluck('id')->all())->toBe([$posted->id]);
    });
});

// ── Placements ────────────────────────────────────────────────────────────────

describe('placements', function () {
    it('goes straight to live in an open group and waits for approval in a moderated one', function (bool $moderated, string $status) {
        $this->actingAsAdmin();
        $placement = promoPlacement(promoGroup(['is_moderated' => $moderated]));

        $this->postJson(PROMO . "/placements/{$placement->id}/posted")
            ->assertSuccessful()
            ->assertJsonPath('data.status', $status);

        expect($placement->fresh()->posted_at)->not->toBeNull()
            ->and($placement->fresh()->live_at !== null)->toBe(!$moderated);
        $this->postJson(PROMO . "/placements/{$placement->id}/posted")->assertUnprocessable();
    })->with([[false, 'live'], [true, 'pending']]);

    it('approves or rejects a waiting post, and takes the post link with it', function () {
        $this->actingAsAdmin();
        $placement = promoPlacement(promoGroup(['is_moderated' => true]));
        $placement->markPosted();

        $this->putJson(PROMO . "/placements/{$placement->id}", ['status' => 'live', 'post_url' => 'https://facebook.com/groups/skafans/posts/1'])
            ->assertSuccessful()
            ->assertJsonPath('data.status', 'live')
            ->assertJsonPath('data.post_url', 'https://facebook.com/groups/skafans/posts/1');
        $this->putJson(PROMO . "/placements/{$placement->id}", ['status' => 'rejected'])
            ->assertSuccessful()->assertJsonPath('data.status', 'rejected');
    });

    it('takes a verdict only on a live post', function () {
        $this->actingAsAdmin();
        $placement = promoPlacement();

        $this->putJson(PROMO . "/placements/{$placement->id}", ['verdict' => 'some'])
            ->assertUnprocessable()->assertJsonValidationErrors('verdict');

        $placement->markPosted();
        $this->putJson(PROMO . "/placements/{$placement->id}", ['verdict' => 'conversation', 'note' => 'Admin pinned it'])
            ->assertSuccessful()
            ->assertJsonPath('data.verdict', 'conversation')
            ->assertJsonPath('data.note', 'Admin pinned it');
        expect($placement->fresh()->checked_at)->not->toBeNull();

        $this->putJson(PROMO . "/placements/{$placement->id}", ['verdict' => 'viral'])->assertUnprocessable();
    });

    it('undoes a mis-clicked "posted" completely', function () {
        $this->actingAsAdmin();
        $placement = promoPlacement();
        $placement->markPosted();
        $placement->giveVerdict('some');

        $this->putJson(PROMO . "/placements/{$placement->id}", ['status' => 'planned'])
            ->assertSuccessful()
            ->assertJsonPath('data.posted_at', null)
            ->assertJsonPath('data.live_at', null)
            ->assertJsonPath('data.verdict', null);
    });

    it('drops the verdict when a live post is rejected, so it is not scored as both', function () {
        $this->actingAsAdmin();
        $placement = promoPlacement();
        $placement->markPosted();
        $placement->giveVerdict('lead');

        $this->putJson(PROMO . "/placements/{$placement->id}", ['status' => 'rejected'])
            ->assertSuccessful()
            ->assertJsonPath('data.verdict', null)
            ->assertJsonPath('data.checked_at', null);

        $this->getJson(PROMO . '/groups')->assertJsonPath('data.0.leads', 0)->assertJsonPath('data.0.rejected', 1);
    });

    it('posts again as a new row and leaves the first attempt as it was', function () {
        $this->actingAsAdmin();
        $placement = promoPlacement(promoGroup(['is_moderated' => true]));

        $this->postJson(PROMO . "/placements/{$placement->id}/repost")->assertUnprocessable();

        $placement->markPosted();
        $placement->moveTo(PromotionPlacement::REJECTED);
        $new = $this->postJson(PROMO . "/placements/{$placement->id}/repost")
            ->assertCreated()
            ->assertJsonPath('data.status', 'planned')
            ->assertJsonPath('data.group_id', $placement->promotion_group_id)
            ->json('data');

        expect($new['id'])->not->toBe($placement->id)
            ->and($new['go_url'])->not->toBe($placement->goUrl())
            ->and($placement->fresh()->status)->toBe('rejected');
    });

    it('removes a planned row but never a post that was made', function () {
        $this->actingAsAdmin();
        $planned = promoPlacement();
        $posted  = promoPlacement($planned->group, ['title' => 'Posted']);
        $posted->markPosted();

        $this->deleteJson(PROMO . "/placements/{$planned->id}")->assertNoContent();
        $this->deleteJson(PROMO . "/placements/{$posted->id}")->assertUnprocessable();
    });

    it('is due a look once live for a week with no verdict', function () {
        $this->actingAsAdmin();
        $waiting = promoPlacement(promoGroup(['name' => 'Moderated', 'is_moderated' => true]));
        $waiting->markPosted();
        $fresh = promoPlacement(null, ['title' => 'Fresh']);
        $fresh->markPosted();
        $old = promoPlacement(null, ['title' => 'Old']);
        $old->markPosted();
        $judged = promoPlacement(null, ['title' => 'Judged']);
        $judged->markPosted();

        $this->travel(8)->days();
        $fresh->moveTo(PromotionPlacement::PLANNED);
        $fresh->markPosted();
        $judged->giveVerdict('nothing');

        $this->getJson(PROMO . '/summary')->assertExactJson(['data' => ['pending' => 1, 'due' => 1]]);
        expect($old->fresh()->isDue())->toBeTrue()
            ->and($fresh->fresh()->isDue())->toBeFalse()
            ->and($judged->fresh()->isDue())->toBeFalse();
    });
});

// ── The counted link ──────────────────────────────────────────────────────────

describe('GET /go/{code}', function () {
    it('sends a visitor on and counts the click, leaving no cookie and no log row', function () {
        $placement = promoPlacement();
        $logged    = ActivityLog::count();
        $touched   = $placement->updated_at;

        $this->travel(1)->minutes();
        $response = $this->get("/go/{$placement->code}", BROWSER)
            ->assertRedirect('https://example.com/shows/krakow')
            ->assertHeader('X-Robots-Tag', 'noindex');

        expect($response->headers->getCookies())->toBe([])
            ->and($response->headers->get('Cache-Control'))->toContain('no-store')
            ->and($placement->fresh()->clicks)->toBe(1)
            ->and($placement->fresh()->last_clicked_at)->not->toBeNull()
            ->and($placement->fresh()->updated_at->eq($touched))->toBeTrue()
            ->and(ActivityLog::count())->toBe($logged);
    });

    it('redirects a preview fetcher, a HEAD and an agentless request without counting', function () {
        $placement = promoPlacement();

        $this->get("/go/{$placement->code}", ['User-Agent' => 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)'])
            ->assertRedirect('https://example.com/shows/krakow');
        $this->get("/go/{$placement->code}", ['User-Agent' => 'Mozilla/5.0 (compatible; Googlebot/2.1)'])->assertRedirect();
        $this->call('HEAD', "/go/{$placement->code}", server: ['HTTP_USER_AGENT' => BROWSER['User-Agent']])->assertRedirect();
        $this->get("/go/{$placement->code}", ['User-Agent' => ''])->assertRedirect();

        expect($placement->fresh()->clicks)->toBe(0);
    });

    it('sends an unknown code, and a post with no target, to the home page', function () {
        $home      = rtrim(config('newsletter.frontend_url'), '/') . '/';
        $placement = promoPlacement(null, ['target_url' => null]);

        $this->get('/go/nosuchcode', BROWSER)->assertRedirect($home);
        $this->get("/go/{$placement->code}", BROWSER)->assertRedirect($home);
        expect($placement->fresh()->clicks)->toBe(0);
    });

    it('still redirects over the rate limit, just without counting', function () {
        $placement = promoPlacement();
        RateLimiter::clear('promotion-go:127.0.0.1');

        foreach (range(1, 32) as $i) {
            $this->get("/go/{$placement->code}", BROWSER)->assertRedirect('https://example.com/shows/krakow');
        }

        expect($placement->fresh()->clicks)->toBe(30);
    });
});
