<?php

namespace App\Models;

use App\Models\Concerns\HasAlbums;
use App\Models\Concerns\HasClips;
use App\Models\Concerns\HasMembers;
use App\Support\Locales;
use App\Traits\HasTranslatedSlug;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Spatie\Translatable\HasTranslations;

class Release extends Model
{
    use HasFactory, HasTranslatedSlug, HasTranslations, HasClips, HasMembers, HasAlbums;

    public array $translatable = ['title', 'description', 'slug'];

    protected $fillable = ['profile_id', 'title', 'type', 'release_date', 'cover_image', 'description', 'is_upcoming', 'presave_url', 'label_name', 'slug'];

    protected $casts = [
        'release_date' => 'date:Y-m-d',
        'is_upcoming'  => 'boolean',
    ];

    /**
     * The title in the request's language, down the declared fallback chain
     * (Locales::resolve, not Spatie's own fallback config) — as on Album.
     * Never null: a static build bakes it.
     */
    public function resolvedTitle(?string $locale = null): string
    {
        return Locales::resolve($this->getTranslations('title'), $locale) ?? '';
    }

    /** The description by the same chain; null when no language has one. */
    public function resolvedDescription(?string $locale = null): ?string
    {
        return Locales::resolve($this->getTranslations('description'), $locale);
    }

    public function profile(): BelongsTo
    {
        return $this->belongsTo(BandProfile::class, 'profile_id');
    }

    public function tracks(): HasMany
    {
        return $this->hasMany(ReleaseTrack::class)->orderBy('sort_order')->orderBy('id');
    }

    public function links(): HasMany
    {
        return $this->hasMany(ReleaseLink::class);
    }

    public function photos(): HasMany
    {
        return $this->hasMany(ReleasePhoto::class)->orderBy('sort_order')->orderBy('id');
    }
}
