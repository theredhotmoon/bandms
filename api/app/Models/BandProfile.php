<?php

namespace App\Models;

use App\Support\Locales;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Spatie\Translatable\HasTranslations;

class BandProfile extends Model
{
    use HasFactory, HasTranslations;

    public array $translatable = ['bio_short', 'bio_medium', 'bio_long', 'bio_full', 'artistic_statement'];

    protected $fillable = [
        'name', 'bio_short', 'bio_medium', 'bio_long', 'bio_full', 'about_bio_variant',
        'formation_year', 'hometown', 'genres', 'comparable_artists',
        'booking_email', 'press_email', 'contact_email', 'artistic_statement',
        'tech_contact_phone', 'tech_contact_email', 'tech_rider_notes', 'career_level',
        'stat_spotify_monthly', 'stat_instagram_followers', 'stat_tiktok_followers',
        'stat_youtube_subscribers', 'stat_facebook_followers',
        'facebook_likes', 'facebook_likes_synced_at',
        'epk_release_id', 'epk_album_id', 'epk_tech_rider_id',
        'epk_logo_id', 'tech_rider_logo_id', 'website_logo_id', 'show_header_logo', 'show_header_name',
        'shop_currencies',
    ];

    protected $casts = [
        'facebook_likes'          => 'integer',
        'facebook_likes_synced_at' => 'datetime',
        'shop_currencies'          => 'array',
        'show_header_logo'         => 'boolean',
        'show_header_name'         => 'boolean',
    ];

    /**
     * A bio (or the artistic statement) in the request's language, down the
     * declared fallback chain. Null when no language holds text.
     *
     * Not Locales::resolve(): the long bios come from RichEditor, and an
     * editor left blank saves `<p></p>` — filled, so it would stop the chain
     * on an empty English bio and hide the Polish one.
     */
    public function resolvedText(string $field, ?string $locale = null): ?string
    {
        foreach (Locales::chain($locale ?? app()->getLocale()) as $code) {
            if ($text = $this->ownText($field, $code)) {
                return $text;
            }
        }

        return null;
    }

    /**
     * The press kit's three bio lengths, all from ONE language: the first in
     * the chain that has any of them. The kit prints the longest it is given,
     * so filling gaps one by one would put a Polish long bio over the English
     * medium one the band wrote for that page.
     *
     * @return array{bio_short: ?string, bio_medium: ?string, bio_long: ?string}
     */
    public function pressKitBios(?string $locale = null): array
    {
        $bios = ['bio_short' => null, 'bio_medium' => null, 'bio_long' => null];

        foreach (Locales::chain($locale ?? app()->getLocale()) as $code) {
            foreach (array_keys($bios) as $field) {
                $bios[$field] = $this->ownText($field, $code);
            }
            if (array_filter($bios) !== []) {
                break;
            }
        }

        return $bios;
    }

    /**
     * One language's text, or null when it holds none once markup is gone.
     *
     * The same test as the site's hasBioText(): only complete tags go.
     * strip_tags() also drops everything after a lone "<", so the plain-text
     * bio "<3 ska" read as blank here and as text there.
     */
    private function ownText(string $field, string $code): ?string
    {
        $value   = (string) $this->getTranslation($field, $code, false);
        $visible = preg_replace('/<!--.*?-->|<[^>]*>/s', '', $value) ?? $value;
        $visible = html_entity_decode($visible, ENT_QUOTES | ENT_HTML5, 'UTF-8');

        return preg_match('/[^\s\p{Z}]/u', $visible) === 1 ? $value : null;
    }

    public function logos(): HasMany
    {
        return $this->hasMany(BandLogo::class, 'profile_id')
            ->orderBy('sort_order')
            ->orderBy('created_at', 'desc');
    }

    public function defaultLogo(): HasOne
    {
        return $this->hasOne(BandLogo::class, 'profile_id')
            ->where('is_default', true);
    }

    public function epkLogo(): BelongsTo
    {
        return $this->belongsTo(BandLogo::class, 'epk_logo_id');
    }

    public function techRiderLogo(): BelongsTo
    {
        return $this->belongsTo(BandLogo::class, 'tech_rider_logo_id');
    }

    public function websiteLogo(): BelongsTo
    {
        return $this->belongsTo(BandLogo::class, 'website_logo_id');
    }

    public function members(): HasMany
    {
        return $this->hasMany(BandMember::class, 'profile_id');
    }

    public function releases(): HasMany
    {
        return $this->hasMany(Release::class, 'profile_id');
    }

    /**
     * The band's own links. A social link has exactly one owner, so anything
     * belonging to a member, author or venue is excluded — otherwise a
     * journalist's Instagram would surface in the band's public links.
     */
    public function socialLinks(): HasMany
    {
        return $this->hasMany(SocialLink::class, 'profile_id')
            ->whereNull('member_id')
            ->whereNull('author_id')
            ->whereNull('venue_id')
            ->orderBy('position');
    }

    public function testimonials(): HasMany
    {
        return $this->hasMany(Testimonial::class, 'profile_id')->orderBy('sort_order')->orderBy('id');
    }

    public function epkRelease(): BelongsTo
    {
        return $this->belongsTo(Release::class, 'epk_release_id');
    }

    public function epkAlbum(): BelongsTo
    {
        return $this->belongsTo(Album::class, 'epk_album_id');
    }

    /** The rider the press kit links to — see epkTechRiderUrl() for the token it publishes. */
    public function epkTechRider(): BelongsTo
    {
        return $this->belongsTo(TechRider::class, 'epk_tech_rider_id');
    }

    /**
     * Where the press kit sends a promoter for the rider — the rider's own
     * token, so a republish reaches every link without a new EPK version.
     * Null until that rider has a published version: its page 404s before
     * then, and every public row hides on null.
     */
    public function epkTechRiderUrl(): ?string
    {
        $rider = $this->epkTechRider;

        return $rider && $rider->publishedVersion
            ? '/rider/' . $rider->public_token
            : null;
    }
}
