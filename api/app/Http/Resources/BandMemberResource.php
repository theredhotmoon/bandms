<?php

namespace App\Http\Resources;

use App\Support\Locales;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class BandMemberResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id'         => $this->id,
            'band_id'    => $this->band_id,
            'first_name' => $this->first_name,
            'nickname'   => $this->nickname,
            'last_name'  => $this->last_name,
            'slug'       => $this->slug,
            'public_page' => $this->public_page,
            'bio'        => $this->bio,
            'photo'      => $this->photo ? preg_replace('#^https?://[^/]+#', '', $this->photo) : null,
            'is_current' => $this->is_current,
            'joined_at'  => $this->joined_at?->format('Y-m-d'),
            'quit_at'    => $this->quit_at?->format('Y-m-d'),
            'sort_order'   => $this->sort_order,
            // Usually a Google "secret address in iCal format", which reads the
            // whole calendar — and this resource serves a public route. Only an
            // admin and the member it belongs to (self-editing, whose form
            // would otherwise load it blank and wipe it on save) see the URL;
            // everyone else gets has_calendar. Same 'api' guard caveat as
            // login_email below.
            'calendar_url' => $this->when($this->canSeeCalendarUrl($request), $this->calendar_url),
            'has_calendar' => !empty($this->calendar_url),
            // Resolve explicitly against the 'api' guard: this resource is also
            // rendered by the public, unauthenticated GET /band-profile/members
            // route (the Astro build fetches it with no token), which carries no
            // auth:api middleware. Without a middleware to switch the app's
            // default guard to 'api', $request->user() would resolve against the
            // session-based 'web' guard and always be null here — even for an
            // admin sending a valid Bearer token — silently dropping login_email
            // on every list refetch after a save.
            'login_email'  => $this->when($request->user('api')?->isAdmin(), $this->login_email),
            'can_login'    => $this->can_login,
            'main_instrument_id' => $this->main_instrument_id,
            'main_instrument'    => $this->mainInstrument ? [
                'id'             => $this->mainInstrument->id,
                'name'           => Locales::resolve($this->mainInstrument->getTranslations('name')) ?? '',
                'category'       => $this->mainInstrument->category,
                'stage_plot_type'=> $this->mainInstrument->stage_plot_type,
            ] : null,
            'instruments'  => $this->instruments->map(fn ($i) => [
                'id'             => $i->id,
                'name'           => Locales::resolve($i->getTranslations('name')) ?? '',
                'category'       => $i->category,
                'stage_plot_type'=> $i->stage_plot_type,
            ]),
            'photos'       => $this->whenLoaded('photos', fn () => $this->photos->map(fn ($p) => [
                'id'      => $p->id,
                'url'     => '/storage/' . $p->image,
                'caption' => $p->caption,
            ])->values()),
            // Ids only: the public site already fetches every post and builds
            // their titles, dates and per-language URLs from that list.
            'post_ids'     => $this->whenLoaded('posts', fn () => $this->posts->pluck('id')->values()),
            'concert_ids'  => $this->whenLoaded('concerts', fn () => $this->concerts->pluck('id')->values()),
            'clip_ids'     => $this->whenLoaded('clips', fn () => $this->clips->pluck('id')->values()),
            'release_ids'  => $this->whenLoaded('releases', fn () => $this->releases->pluck('id')->values()),
            'press_release_ids' => $this->whenLoaded('pressReleases', fn () => $this->pressReleases->pluck('id')->values()),
            'social_links' => $this->socialLinks->map(fn ($l) => [
                'id'       => $l->id,
                'platform' => $l->platform,
                'url'      => $l->url,
            ]),
            'default_gear'   => $this->default_gear ?? [],
            // Setup summaries — loaded when setups relation is eager-loaded
            'setup_summaries' => $this->whenLoaded('setups', fn () =>
                $this->setups->map(fn ($s) => [
                    'id'                => $s->id,
                    'name'              => $s->name,
                    'instrument_id'     => $s->instrument_id,
                    'signal_chain_type' => $s->signal_chain_type,
                    'input_count'       => count($s->inputs ?? []),
                    'updated_at'        => $s->updated_at,
                ])
            ),
            'created_at' => $this->created_at,
            'updated_at' => $this->updated_at,
        ];
    }

    private function canSeeCalendarUrl(Request $request): bool
    {
        $user = $request->user('api');

        return $user !== null
            && ($user->isAdmin() || (int) $user->band_member_id === (int) $this->id);
    }
}
