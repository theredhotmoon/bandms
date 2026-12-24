<?php

namespace App\Models;

use App\Models\Concerns\HasAlbums;
use App\Models\Concerns\HasClips;
use App\Models\Concerns\HasMembers;
use App\Traits\HasTranslatedSlug;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use App\Models\PressRelease;
use App\Support\Locales;
use Illuminate\Support\Str;
use Spatie\Translatable\HasTranslations;

class Post extends Model
{
    use HasFactory, HasTranslatedSlug, HasTranslations, HasMembers, HasAlbums, HasClips;

    public array $translatable = ['title', 'intro', 'slug'];

    /** Never in a public payload; PostResource adds it for signed-in users. */
    protected $hidden = ['preview_token'];

    protected static function booted(): void
    {
        // The secret the draft preview page is baked under (see the
        // add_preview_token migration). Set once; never part of $fillable.
        static::creating(function (Post $post): void {
            $post->preview_token ??= Str::random(40);
        });
    }

    protected $fillable = ['title', 'slug', 'intro', 'image', 'published_at', 'event_date_display', 'comments_enabled'];

    protected function casts(): array
    {
        return [
            'published_at' => 'datetime',
            'content_updated_at' => 'datetime',
            'is_highlighted' => 'boolean',
            'comments_enabled' => 'boolean',
        ];
    }

    /**
     * The title in the request's language, down the declared fallback chain
     * (Locales::resolve, not Spatie's own fallback config) — as on Album and
     * Release. Never null: a static build bakes it.
     */
    public function resolvedTitle(?string $locale = null): string
    {
        return Locales::resolve($this->getTranslations('title'), $locale) ?? '';
    }

    /**
     * The intro by the same chain; null when no language has one, so the
     * site's `intro ?? excerpt` reaches the excerpt.
     */
    public function resolvedIntro(?string $locale = null): ?string
    {
        return Locales::resolve($this->getTranslations('intro'), $locale);
    }

    /**
     * Posts the public site may show. A null published_at is a draft: the admin
     * lists it as "Draft", and nothing a visitor reaches may include it — not
     * the list, not the detail, not a search hit. Scheduling (a future
     * published_at) is not modelled yet; see TODO.md.
     */
    public function scopePublished(Builder $query): Builder
    {
        return $query->whereNotNull('published_at');
    }

    public function comments(): HasMany
    {
        return $this->hasMany(PostComment::class);
    }

    public function tags(): BelongsToMany
    {
        return $this->belongsToMany(Tag::class, 'post_tag');
    }

    public function concerts(): BelongsToMany
    {
        return $this->belongsToMany(Concert::class, 'post_concerts');
    }

    /**
     * Linked concerts in date order — shared so PostResource and
     * PostSummaryResource can't drift apart on ordering or sort logic.
     * Callers are responsible for checking relationLoaded('concerts') first.
     */
    public function sortedConcerts(): \Illuminate\Support\Collection
    {
        return $this->concerts->sortBy('date')->values();
    }

    public function blocks(): HasMany
    {
        return $this->hasMany(PostBlock::class)->orderBy('position')->orderBy('id');
    }

    public function photos(): BelongsToMany
    {
        return $this->belongsToMany(Photo::class, 'photo_post');
    }

    public function pressReleases(): BelongsToMany
    {
        return $this->belongsToMany(PressRelease::class, 'press_release_posts');
    }
}
