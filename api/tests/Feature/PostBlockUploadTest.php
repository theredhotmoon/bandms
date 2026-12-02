<?php

use App\Models\Post;
use App\Models\PostBlock;
use App\Models\User;
use App\Support\PostBlockSync;
use App\Support\PostImageFiles;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Laravel\Passport\Passport;

beforeEach(function () {
    Storage::fake('public');
    Http::fake();
});

it('rejects an anonymous upload', function () {
    $this->postJson('/api/posts/blocks/image', ['image' => UploadedFile::fake()->image('x.jpg')])
        ->assertUnauthorized();
});

it('stores an uploaded image and returns its path and url', function () {
    Passport::actingAs(User::factory()->create(['role' => 'admin']));

    $res = $this->postJson('/api/posts/blocks/image', ['image' => UploadedFile::fake()->image('shot.jpg')])
        ->assertCreated();

    $path = $res->json('path');
    expect($path)->toStartWith('post-blocks/');
    expect($res->json('url'))->toBe('/storage/' . $path);
    Storage::disk('public')->assertExists($path);
});

it('rejects a non-image and an oversized file', function () {
    Passport::actingAs(User::factory()->create(['role' => 'admin']));

    $this->postJson('/api/posts/blocks/image', ['image' => UploadedFile::fake()->create('doc.pdf', 10)])
        ->assertStatus(422);

    $this->postJson('/api/posts/blocks/image', ['image' => UploadedFile::fake()->image('big.jpg')->size(5000)])
        ->assertStatus(422);
});

it('deletes an image file that an update drops from the blocks', function () {
    Passport::actingAs(User::factory()->create(['role' => 'admin']));

    $path = UploadedFile::fake()->image('a.jpg')->store('post-blocks', 'public');
    $post = Post::factory()->create();
    PostBlock::factory()->for($post)->image($path)->create();

    $this->putJson("/api/posts/{$post->id}", [
        'title'  => ['en' => 'X'],
        'blocks' => [['type' => 'text', 'payload' => ['body' => ['en' => 'no image now']]]],
    ])->assertSuccessful();

    Storage::disk('public')->assertMissing($path);
});

it('keeps an image file that survives an update', function () {
    Passport::actingAs(User::factory()->create(['role' => 'admin']));

    $path = UploadedFile::fake()->image('a.jpg')->store('post-blocks', 'public');
    $post = Post::factory()->create();
    PostBlock::factory()->for($post)->image($path)->create();

    $this->putJson("/api/posts/{$post->id}", [
        'title'  => ['en' => 'X'],
        'blocks' => [['type' => 'image', 'payload' => ['path' => $path]]],
    ])->assertSuccessful();

    Storage::disk('public')->assertExists($path);
});

it('deletes every block image when the post is deleted', function () {
    Passport::actingAs(User::factory()->create(['role' => 'admin']));

    $path = UploadedFile::fake()->image('a.jpg')->store('post-blocks', 'public');
    $post = Post::factory()->create();
    PostBlock::factory()->for($post)->image($path)->create();

    $this->deleteJson("/api/posts/{$post->id}")->assertNoContent();

    Storage::disk('public')->assertMissing($path);
});

// The files go only once the save is committed: a save that fails after its
// blocks were replaced is rolled back, and the article it leaves live still
// shows the picture.
it('keeps a dropped image file when the save rolls back', function () {
    $path = UploadedFile::fake()->image('a.jpg')->store('post-blocks', 'public');
    $post = Post::factory()->create();
    PostBlock::factory()->for($post)->image($path)->create();

    expect(fn () => DB::transaction(function () use ($post) {
        PostBlockSync::sync($post, [['type' => 'text', 'payload' => ['body' => ['en' => 'no image now']]]]);
        throw new RuntimeException('the save fails after the blocks');
    }))->toThrow(RuntimeException::class);

    expect($post->blocks()->first()->payload['path'])->toBe($path);
    Storage::disk('public')->assertExists($path);
});

it('deletes a dropped image file once the save commits', function () {
    $path = UploadedFile::fake()->image('a.jpg')->store('post-blocks', 'public');
    $post = Post::factory()->create();
    PostBlock::factory()->for($post)->image($path)->create();

    DB::transaction(function () use ($post, $path) {
        PostBlockSync::sync($post, [['type' => 'text', 'payload' => ['body' => ['en' => 'no image now']]]]);
        Storage::disk('public')->assertExists($path);
    });

    Storage::disk('public')->assertMissing($path);
});

// rerunTransactions() rolls the first attempt back and runs it again, the way
// a deadlock retry does; a rolled-back attempt's callbacks are discarded.
it('deletes a dropped image file when the first attempt rolls back and the retry commits', function () {
    Passport::actingAs(User::factory()->create(['role' => 'admin']));
    $path = UploadedFile::fake()->image('a.jpg')->store('post-blocks', 'public');
    $post = Post::factory()->create();
    PostBlock::factory()->for($post)->image($path)->create();
    $asked = rerunTransactions();

    $this->putJson("/api/posts/{$post->id}", [
        'title'  => ['en' => 'X'],
        'blocks' => [['type' => 'text', 'payload' => ['body' => ['en' => 'no image now']]]],
    ])->assertSuccessful();

    expect($asked())->not->toBeEmpty();
    expect($post->blocks()->pluck('type')->all())->toBe(['text']);
    Storage::disk('public')->assertMissing($path);
});

// A file is deleted only when nothing uses it at the moment of deleting:
// "dropped by this post's blocks" is not the same as "unused".
describe('a dropped picture still in use elsewhere', function () {
    beforeEach(fn () => Passport::actingAs(User::factory()->create(['role' => 'admin'])));

    it('keeps a block picture another post still uses', function () {
        $path = UploadedFile::fake()->image('a.jpg')->store('post-blocks', 'public');
        $mine = Post::factory()->create();
        $other = Post::factory()->create();
        PostBlock::factory()->for($mine)->image($path)->create();
        PostBlock::factory()->for($other)->image($path)->create();

        $this->putJson("/api/posts/{$mine->id}", [
            'title'  => ['en' => 'X'],
            'blocks' => [['type' => 'text', 'payload' => ['body' => ['en' => 'no image now']]]],
        ])->assertSuccessful();

        Storage::disk('public')->assertExists($path);
    });

    it('keeps a replaced main image that a block took over in the same save', function () {
        $path = UploadedFile::fake()->image('a.jpg')->store('post-images', 'public');
        $post = Post::factory()->create(['image' => $path]);

        $this->putJson("/api/posts/{$post->id}", [
            'title'  => ['en' => 'X'],
            'image'  => null,
            'blocks' => [['type' => 'image', 'payload' => ['path' => $path]]],
        ])->assertSuccessful();

        Storage::disk('public')->assertExists($path);
    });

    it('keeps the files of a deleted post that another post still uses', function () {
        $path = UploadedFile::fake()->image('a.jpg')->store('post-blocks', 'public');
        $gone = Post::factory()->create();
        $kept = Post::factory()->create();
        PostBlock::factory()->for($gone)->image($path)->create();
        PostBlock::factory()->for($kept)->image($path)->create();

        $this->deleteJson("/api/posts/{$gone->id}")->assertNoContent();

        Storage::disk('public')->assertExists($path);
    });

    // When a COMMIT itself fails, Laravel keeps the queued delete and the next
    // commit runs it, while the old blocks are still live. The check happens
    // at that moment, so the live picture survives.
    it('spares a picture the live blocks use, whenever the queued delete runs', function () {
        $used = UploadedFile::fake()->image('a.jpg')->store('post-blocks', 'public');
        $unused = UploadedFile::fake()->image('b.jpg')->store('post-blocks', 'public');
        PostBlock::factory()->for(Post::factory()->create())->image($used)->create();

        PostImageFiles::deleteUnused([$used, $unused]);

        Storage::disk('public')->assertExists($used);
        Storage::disk('public')->assertMissing($unused);
    });
});
