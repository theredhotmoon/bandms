<?php

namespace App\Http\Resources;

use App\Models\BandLogo;
use App\Http\Resources\BandLogoResource;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\Storage;

class BandProfileResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id'                      => $this->id,
            'name'                    => $this->name,
            'bio_short'               => $this->resolvedText('bio_short'),
            'bio_medium'              => $this->resolvedText('bio_medium'),
            'bio_long'                => $this->resolvedText('bio_long'),
            'bio_full'                => $this->resolvedText('bio_full'),
            'about_bio_variant'       => $this->about_bio_variant,
            'translations'            => [
                'bio_short'          => $this->getTranslations('bio_short'),
                'bio_medium'         => $this->getTranslations('bio_medium'),
                'bio_long'           => $this->getTranslations('bio_long'),
                'bio_full'           => $this->getTranslations('bio_full'),
                'artistic_statement' => $this->getTranslations('artistic_statement'),
            ],
            'formation_year'          => $this->formation_year,
            'hometown'                => $this->hometown,
            'genres'                  => $this->genres,
            'comparable_artists'      => $this->comparable_artists,
            'booking_email'           => $this->booking_email,
            'press_email'             => $this->press_email,
            'contact_email'           => $this->contact_email,
            'tech_contact_phone'      => $this->tech_contact_phone,
            'tech_contact_email'      => $this->tech_contact_email,
            'tech_rider_notes'        => $this->tech_rider_notes,
            'career_level'            => (int) $this->career_level,
            'artistic_statement'      => $this->resolvedText('artistic_statement'),
            'stat_spotify_monthly'    => $this->stat_spotify_monthly,
            'stat_instagram_followers'=> $this->stat_instagram_followers,
            'stat_tiktok_followers'   => $this->stat_tiktok_followers,
            'stat_youtube_subscribers'=> $this->stat_youtube_subscribers,
            'stat_facebook_followers'  => $this->stat_facebook_followers,
            'facebook_likes'           => $this->facebook_likes,
            'facebook_likes_synced_at' => $this->facebook_likes_synced_at?->toIso8601String(),
            // See BandProfile::epkTechRiderUrl() for the derivation.
            'tech_rider_url'          => $this->epkTechRiderUrl(),
            'epk_tech_rider_id'       => $this->epk_tech_rider_id,
            'epk_tech_rider'          => $this->epkTechRider ? [
                'id'                => $this->epkTechRider->id,
                'name'              => $this->epkTechRider->name,
                'published_version' => $this->epkTechRider->publishedVersion?->version_number,
            ] : null,
            'epk_release_id'          => $this->epk_release_id,
            'epk_album_id'            => $this->epk_album_id,
            // Logo fields
            'logo_url'                => $this->whenLoaded('defaultLogo', fn () => $this->defaultLogo?->url),
            'epk_logo_id'             => $this->epk_logo_id,
            'tech_rider_logo_id'      => $this->tech_rider_logo_id,
            'website_logo_id'         => $this->website_logo_id,
            'show_header_logo'        => (bool) $this->show_header_logo,
            'show_header_name'        => (bool) $this->show_header_name,
            'logos'                   => $this->whenLoaded('logos', fn () =>
                BandLogoResource::collection(
                    $this->logos->filter(fn ($l) => !$l->is_deprecated)
                )
            ),
            'members'                 => BandMemberResource::collection($this->whenLoaded('members')),
            'social_links'            => SocialLinkResource::collection($this->whenLoaded('socialLinks')),
            'updated_at'              => $this->updated_at,
        ];
    }
}
