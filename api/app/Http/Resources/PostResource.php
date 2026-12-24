<?php

namespace App\Http\Resources;

use App\Support\Locales;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class PostResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id'           => $this->id,
            'title'        => $this->resolvedTitle(),
            // The default locale's slug. A post's URL is per language — the
            // public site resolves translations.slug down the locale chain.
            'slug'         => $this->slugIn(Locales::default()),
            // The draft preview's secret (/{lang}/post-preview/{token}/): for
            // the roles that may read drafts (the adminShow gate), and for the
            // build that bakes those pages — never on a public read.
            'preview_token' => $this->when(
                in_array($request->user('api')?->role, ['admin', 'publisher'], true)
                    || $request->routeIs('api.internal.post-previews'),
                fn () => $this->preview_token,
            ),
            'intro'        => $this->resolvedIntro(),
            'image'        => $this->image ? '/storage/' . $this->image : null,
            'published_at' => $this->published_at,
            // Null until a published post's text or pictures change.
            'content_updated_at' => $this->content_updated_at,
            // Whether the public page mounts the comments block at all. A row
            // read without the column (a narrow select) counts as enabled.
            'comments_enabled' => $this->comments_enabled ?? true,
            'event_dates'  => $this->whenLoaded('concerts', fn () => $this->sortedConcerts()
                ->map(fn ($c) => $c->date->format('Y-m-d'))),
            'event_date_display' => $this->event_date_display,
            'concerts' => $this->whenLoaded('concerts', fn () => $this->sortedConcerts()->map(fn ($c) => [
                'id'   => $c->id,
                'date' => $c->date->format('Y-m-d'),
            ])),
            'translations' => [
                'title'   => $this->getTranslations('title'),
                'intro'   => $this->getTranslations('intro'),
                'slug'    => collect(Locales::codes())->mapWithKeys(fn (string $c) => [$c => $this->slugIn($c)])->all(),
            ],
            // resolve() is batched deliberately (one query per ref entity type,
            // not per block) — it must be called once for the whole post, not
            // once per block inside each(), or the batching is defeated.
            'blocks' => $this->whenLoaded('blocks', function () {
                $resolved = \App\Support\PostBlockResolver::resolve($this->blocks);

                return PostBlockResource::collection($this->blocks)
                    ->each(fn ($r) => $r->withResolved($resolved));
            }),
            'tags'         => TagResource::collection($this->whenLoaded('tags')),
            'member_ids'   => $this->whenLoaded('members', fn () => $this->members->pluck('id')->values()),
            // Linked photo albums — see ConcertResource.
            'album_ids'    => $this->whenLoaded('albums', fn () => $this->albums->pluck('id')->values()),
            'albums'       => $this->whenLoaded('albums', fn () => AlbumCardResource::forOwner($this->albums)),
            // Clips listed at the foot of the article, in the band's order.
            // The public page drops any that a ref block already embeds.
            'clip_ids'     => $this->whenLoaded('clips', fn () => $this->clips->pluck('id')->values()),
            'clips'        => ClipResource::collection($this->whenLoaded('clips')),
            // `site` is the publication name, which the Article page renders above
            // each headline and as the attribution on the pull quote. It falls
            // back to the URL's host rather than being omitted: a quote with no
            // source reads as the band quoting itself.
            'press_releases' => $this->whenLoaded('pressReleases', fn () => $this->pressReleases->map(fn ($pr) => [
                'id'    => $pr->id,
                'title' => $pr->og_title ?? $pr->url,
                'url'   => $pr->url,
                'site'  => $pr->og_site_name ?: (parse_url($pr->url, PHP_URL_HOST) ?: null),
            ])),
            'created_at'     => $this->created_at,
            'updated_at'   => $this->updated_at,
        ];
    }
}
