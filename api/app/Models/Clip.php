<?php

namespace App\Models;

use App\Models\Concerns\HasMembers;
use App\Support\ClipOwners;
use App\Support\Locales;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\MorphToMany;
use Spatie\Translatable\HasTranslations;

class Clip extends Model
{
    use HasFactory, HasTranslations, HasMembers;

    public array $translatable = ['title'];

    protected $fillable = [
        'provider', 'url', 'title', 'category', 'source', 'recorded_on', 'show_in_epk',
        'channel_name', 'channel_url', 'thumbnail_url', 'duration', 'view_count', 'views_synced_at',
    ];

    protected function casts(): array
    {
        return [
            'recorded_on' => 'date:Y-m-d',
            'show_in_epk' => 'boolean',
            'view_count'  => 'integer',
            'views_synced_at' => 'datetime',
        ];
    }

    public function concerts(): MorphToMany
    {
        return $this->owners(Concert::class);
    }

    public function releases(): MorphToMany
    {
        return $this->owners(Release::class);
    }

    public function shopItems(): MorphToMany
    {
        return $this->owners(ShopItem::class);
    }

    public function albums(): MorphToMany
    {
        return $this->owners(Album::class);
    }

    public function posts(): MorphToMany
    {
        return $this->owners(Post::class);
    }

    /** The relation for a morph alias — `concerts()` for 'concert', etc. */
    public function ownerRelation(string $alias): MorphToMany
    {
        return $this->owners(ClipOwners::MAP[$alias]);
    }

    private function owners(string $class): MorphToMany
    {
        return $this->morphedByMany($class, 'clippable')->withPivot('position');
    }

    /**
     * Every owner, flattened for the resource: {type, id, label, slug?, date?}.
     * Relies on the four owner relations being eager-loaded by the caller.
     *
     * @return array<int, array<string, mixed>>
     */
    public function ownersList(): array
    {
        $out = [];

        foreach ($this->concerts as $c) {
            $out[] = ['type' => 'concert', 'id' => $c->id, 'slug' => $c->slugIn(Locales::default()) ?? 'concert-' . $c->id, 'date' => $c->date?->format('Y-m-d'),
                      'label' => trim(($c->date?->format('Y-m-d') ?? '') . ' — ' . ($c->venue?->name ?? $c->getTranslation('name', Locales::default()) ?? ''), ' —')];
        }
        foreach ($this->releases as $r) {
            $out[] = ['type' => 'release', 'id' => $r->id, 'label' => $r->resolvedTitle()];
        }
        foreach ($this->shopItems as $s) {
            $out[] = ['type' => 'shop_item', 'id' => $s->id, 'slug' => $s->slugIn(Locales::default()), 'label' => $s->name];
        }
        foreach ($this->albums as $a) {
            $out[] = ['type' => 'album', 'id' => $a->id, 'label' => $a->resolvedTitle()];
        }
        // Loaded only where the caller asked (ClipController does); an owner
        // list built without them must not lazy-load one query per clip.
        if ($this->relationLoaded('posts')) {
            foreach ($this->posts as $p) {
                $out[] = ['type' => 'post', 'id' => $p->id, 'label' => $p->getTranslation('title', Locales::default(), true)];
            }
        }

        return $out;
    }
}
