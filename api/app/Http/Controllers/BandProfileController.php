<?php

namespace App\Http\Controllers;

use App\Http\Resources\BandProfileResource;
use App\Models\BandProfile;
use App\Models\EpkVersion;
use App\Models\TechRider;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use App\Services\EpkSnapshotBuilder;
use App\Support\SiteRebuild;

class BandProfileController extends Controller
{
    private function profile(): BandProfile
    {
        return BandProfile::findOrFail(1);
    }

    public function show(): BandProfileResource
    {
        return new BandProfileResource(
            $this->profile()->load(['members', 'socialLinks', 'logos', 'defaultLogo', 'epkTechRider.publishedVersion'])
        );
    }

    public function update(Request $request): BandProfileResource
    {
        $data = $request->validate([
            'name'                     => ['sometimes', 'required', 'string', 'max:255'],
            'bio_short'                => ['nullable', function ($attribute, $value, $fail) {
                if (is_string($value) && mb_strlen($value) > 280) {
                    $fail("The {$attribute} may not be greater than 280 characters.");
                }
            }],
            'bio_short.en'             => ['nullable', 'string', 'max:280'],
            'bio_short.pl'             => ['nullable', 'string', 'max:280'],
            'bio_medium'               => ['nullable'],
            'bio_medium.en'            => ['nullable', 'string'],
            'bio_medium.pl'            => ['nullable', 'string'],
            'bio_long'                 => ['nullable'],
            'bio_long.en'              => ['nullable', 'string'],
            'bio_long.pl'              => ['nullable', 'string'],
            'bio_full'                 => ['nullable'],
            'bio_full.en'              => ['nullable', 'string'],
            'bio_full.pl'              => ['nullable', 'string'],
            'about_bio_variant'        => ['sometimes', 'required', 'string', 'in:short,medium,long,full'],
            'formation_year'           => ['nullable', 'integer', 'min:1900', 'max:2100'],
            'hometown'                 => ['nullable', 'string', 'max:255'],
            'genres'                   => ['nullable', 'string', 'max:500'],
            'comparable_artists'       => ['nullable', 'string', 'max:500'],
            'booking_email'            => ['nullable', 'email', 'max:255'],
            'press_email'              => ['nullable', 'email', 'max:255'],
            'contact_email'            => ['nullable', 'email', 'max:255'],
            'tech_contact_phone'       => ['nullable', 'string', 'max:50'],
            'tech_contact_email'       => ['nullable', 'email', 'max:255'],
            'tech_rider_notes'         => ['nullable', 'string'],
            'artistic_statement'       => ['nullable'],
            'artistic_statement.en'    => ['nullable', 'string'],
            'artistic_statement.pl'    => ['nullable', 'string'],
            'stat_spotify_monthly'     => ['nullable', 'integer', 'min:0'],
            'stat_instagram_followers' => ['nullable', 'integer', 'min:0'],
            'stat_tiktok_followers'    => ['nullable', 'integer', 'min:0'],
            'stat_youtube_subscribers' => ['nullable', 'integer', 'min:0'],
            'stat_facebook_followers'  => ['nullable', 'integer', 'min:0'],
            'epk_release_id'           => ['nullable', 'integer', 'exists:releases,id'],
            'epk_album_id'             => ['nullable', 'integer', 'exists:albums,id'],
            // Laravel's `exists` rule cannot express "has a published version",
            // and a never-published rider's public page 404s — so the press kit
            // must never be allowed to point at one.
            'epk_tech_rider_id'        => ['nullable', 'integer', function (string $attribute, mixed $value, \Closure $fail) {
                $published = TechRider::whereKey($value)
                    ->where('profile_id', $this->profile()->id)
                    ->whereHas('publishedVersion')
                    ->exists();
                if (! $published) {
                    $fail('Only a rider with a published version can be linked to the EPK.');
                }
            }],
            'career_level'             => ['nullable', 'integer', 'min:1', 'max:4'],
            // Context-specific logo pins (must belong to this profile)
            'epk_logo_id'              => ['nullable', 'integer', 'exists:band_logos,id'],
            'tech_rider_logo_id'       => ['nullable', 'integer', 'exists:band_logos,id'],
            'website_logo_id'          => ['nullable', 'integer', 'exists:band_logos,id'],
            // What the public header shows: the logo, the band's name or both.
            'show_header_logo'         => ['sometimes', 'required', 'boolean'],
            'show_header_name'         => ['sometimes', 'required', 'boolean'],
        ]);

        $profile = $this->profile();
        $profile->update($data);

        // The public About page bakes this profile at build time, so a save
        // that does not rebuild leaves the band looking at an unchanged page.
        SiteRebuild::markDirty('band-profile');

        return new BandProfileResource($profile->load(['members', 'socialLinks', 'logos', 'defaultLogo', 'epkTechRider.publishedVersion']));
    }

    public function showEpk(): JsonResponse
    {
        $published = EpkVersion::where('status', 'published')->latest('published_at')->first();

        if ($published) {
            return response()->json(['data' => $published->snapshot]);
        }

        return response()->json(['data' => EpkSnapshotBuilder::build()]);
    }
}
