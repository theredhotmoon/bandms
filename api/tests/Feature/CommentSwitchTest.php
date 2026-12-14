<?php

use App\Models\Post;
use App\Models\User;
use App\Models\WebsiteModule;
use App\Support\CommentSwitch;
use Illuminate\Support\Facades\Mail;
use Laravel\Passport\Passport;

/**
 * The site-wide comments switch: the `comments` website_modules row, ANDed
 * with each post's own comments_enabled. Helpers commentFan()/commentOn() live
 * in tests/Pest.php, so they exist whichever worker runs this file.
 */
beforeEach(fn () => Mail::fake());

function setCommentsModule(bool $enabled): void
{
    WebsiteModule::where('slug', 'comments')->update(['enabled' => $enabled]);
}

it('registers the comments module, switched on', function () {
    expect(WebsiteModule::where('slug', 'comments')->value('enabled'))->toBeTrue()
        ->and(CommentSwitch::on())->toBeTrue();
});

it('says disabled when switched off, whatever the post says', function () {
    $post = Post::factory()->create(['comments_enabled' => true]);
    [$fan] = commentFan();
    commentOn($post, $fan);
    setCommentsModule(false);

    $this->getJson("/api/posts/{$post->id}/comments")
        ->assertOk()
        ->assertExactJson(['data' => [], 'enabled' => false]);
});

it('refuses a new comment when switched off', function () {
    $post = Post::factory()->create(['comments_enabled' => true]);
    [, $headers] = commentFan();
    setCommentsModule(false);

    $this->postJson("/api/fan/posts/{$post->id}/comments", ['body' => 'Spam'], $headers)
        ->assertForbidden();

    expect($post->comments()->count())->toBe(0);
});

it('restores each post\'s own choice when switched back on', function () {
    $open = Post::factory()->create(['comments_enabled' => true]);
    $closed = Post::factory()->create(['comments_enabled' => false]);
    $this->actingAsAdmin();

    $this->putJson('/api/admin/modules/comments', ['enabled' => false])->assertOk();
    $this->getJson("/api/posts/{$open->id}/comments")->assertJsonPath('enabled', false);

    $this->putJson('/api/admin/modules/comments', ['enabled' => true])->assertOk();
    $this->getJson("/api/posts/{$open->id}/comments")->assertJsonPath('enabled', true);
    $this->getJson("/api/posts/{$closed->id}/comments")->assertJsonPath('enabled', false);

    expect($open->fresh()->comments_enabled)->toBeTrue()
        ->and($closed->fresh()->comments_enabled)->toBeFalse();
});

it('fails open when the row is missing', function () {
    $post = Post::factory()->create(['comments_enabled' => true]);
    WebsiteModule::where('slug', 'comments')->delete();

    expect(CommentSwitch::on())->toBeTrue();
    $this->getJson("/api/posts/{$post->id}/comments")->assertJsonPath('enabled', true);
});

describe('GET /api/admin/comment-switch', function () {
    it('answers admins and publishers', function (string $role) {
        setCommentsModule(false);
        Passport::actingAs(User::factory()->create(['role' => $role]));

        $this->getJson('/api/admin/comment-switch')->assertOk()->assertExactJson(['enabled' => false]);
    })->with(['admin', 'publisher']);

    it('refuses members and anonymous visitors', function () {
        $this->getJson('/api/admin/comment-switch')->assertUnauthorized();

        $this->actingAsMember();
        $this->getJson('/api/admin/comment-switch')->assertForbidden();
    });
});
