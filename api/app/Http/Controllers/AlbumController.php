<?php

namespace App\Http\Controllers;

use App\Http\Resources\AlbumResource;
use App\Models\Album;
use App\Models\Photo;
use App\Support\AlbumLinks;
use App\Support\ContentLocales;
use App\Support\Locales;
use App\Support\SiteRebuild;
use Closure;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

class AlbumController extends Controller
{
    /** What links to an album — AlbumResource's `linked`. */
    private const LINKED = ['linkedPosts', 'linkedConcerts.venue', 'linkedReleases', 'linkedShopItems'];

    /**
     * `?linked=1` adds what links to each album (AlbumResource's `linked`):
     * only the public build's album pages read it, so the admin's lists and
     * every album picker do not pay for four more relations.
     */
    public function index(Request $request): AnonymousResourceCollection
    {
        $albums = Album::with(['venue', 'concert', 'tags', 'photos.members', ...($request->boolean('linked') ? self::LINKED : [])])
            ->inGalleryOrder()
            ->get();

        return AlbumResource::collection($albums);
    }

    public function show(Album $album): AlbumResource
    {
        return new AlbumResource($album->load(['venue', 'concert', 'tags', 'photos.members', ...self::LINKED]));
    }

    public function batchStore(Request $request): AlbumResource
    {
        $data = $request->validate(self::titleRules() + [
            'description'  => 'nullable|string',
            'venue_id'     => 'nullable|integer|exists:venues,id',
            'concert_id'   => 'nullable|integer|exists:concerts,id',
            'taken_at'     => 'nullable|date',
            'published_at' => 'nullable|date',
            'show_in_gallery' => 'sometimes|boolean',
            'tag_ids'      => 'nullable|array',
            'tag_ids.*'    => 'integer|exists:tags,id',
            'files'        => 'required|array|min:1|max:100',
            'files.*'      => 'required|image|mimes:jpg,jpeg,png,gif,webp|max:20480',
            'captions'     => 'nullable|array',
            'captions.*'   => 'nullable|string|max:255',
        ] + Album::translatedSlugRules());

        $album = new Album([
            'description'     => $data['description'] ?? null,
            'venue_id'        => $data['venue_id'] ?? null,
            'concert_id'      => $data['concert_id'] ?? null,
            'taken_at'        => $data['taken_at'] ?? null,
            'published_at'    => $data['published_at'] ?? null,
            'show_in_gallery' => $data['show_in_gallery'] ?? true,
            // A new album goes first in the Gallery, where the newest has
            // always been; the band can move it from there.
            'sort_order'      => (Album::min('sort_order') ?? 1) - 1,
        ]);
        $titles = self::applyTitles($album, $data['title']);
        $album->applySlugBag(
            $data['slug'] ?? null,
            ContentLocales::firstFilled($titles, Locales::default()) ?? 'album',
            $titles,
        );
        $album->save();
        AlbumLinks::linkOwnConcert($album);

        if (!empty($data['tag_ids'])) {
            $album->tags()->sync($data['tag_ids']);
        }

        foreach (array_values($data['files']) as $index => $file) {
            $path = $file->store('photos', 'public');
            Photo::create([
                'album_id'   => $album->id,
                'image'      => $path,
                'sort_order' => $index,
                'caption'    => $data['captions'][$index] ?? null,
            ]);
        }

        AlbumLinks::markAlbumDirty($album);

        return new AlbumResource($album->load(['venue', 'concert', 'tags', 'photos']));
    }

    public function update(Request $request, Album $album): AlbumResource
    {
        $data = $request->validate(self::titleRules(sometimes: true) + [
            'description'  => 'nullable|string',
            'venue_id'     => 'nullable|integer|exists:venues,id',
            'concert_id'   => 'nullable|integer|exists:concerts,id',
            'taken_at'     => 'nullable|date',
            'published_at' => 'nullable|date',
            'show_in_gallery' => 'sometimes|boolean',
            'tag_ids'      => 'nullable|array',
            'tag_ids.*'    => 'integer|exists:tags,id',
        ] + Album::translatedSlugRules($album->id));

        $previousConcert = $album->concert_id;
        $album->fill(Arr::except($data, ['tag_ids', 'slug', 'title']));
        if (array_key_exists('title', $data)) {
            self::applyTitles($album, $data['title']);
        }
        if (array_key_exists('slug', $data)) {
            $album->applySlugBag($data['slug'], ContentLocales::firstFilled($album->getTranslations('title'), Locales::default()));
        }
        $album->save();
        AlbumLinks::linkOwnConcert($album, $previousConcert);

        if (array_key_exists('tag_ids', $data)) {
            $album->tags()->sync($data['tag_ids'] ?? []);
        }

        AlbumLinks::markAlbumDirty($album);

        return new AlbumResource($album->load(['venue', 'concert', 'tags', 'photos']));
    }

    /**
     * The Gallery's order. `ids` is the admin list top to bottom; an album
     * missing from it (made in another tab since the list loaded) keeps its
     * relative place after the ones given, rather than colliding with them.
     *
     * Saved through the model, one album at a time, so the activity log
     * itemises each move.
     */
    public function reorder(Request $request): AnonymousResourceCollection
    {
        $data = $request->validate([
            'ids'   => 'required|array|min:1',
            'ids.*' => 'integer|distinct|exists:albums,id',
        ]);

        $given = array_map('intval', $data['ids']);
        $rest  = Album::inGalleryOrder()->whereNotIn('id', $given)->pluck('id')->all();
        $order = array_flip([...$given, ...$rest]);

        DB::transaction(function () use ($order) {
            foreach (Album::whereIn('id', array_keys($order))->get() as $album) {
                $album->sort_order = $order[$album->id];
                $album->save();
            }
        });

        // The Gallery is the only page that lists albums in this order.
        SiteRebuild::markDirty('photos');

        return $this->index($request);
    }

    /**
     * `title` is a bag, `{"en": …, "pl": …}`, at least one locale filled. A
     * plain string (an older client) is still taken, as the default locale.
     */
    private static function titleRules(bool $sometimes = false): array
    {
        return [
            'title' => [...($sometimes ? ['sometimes'] : []), 'required', function (string $attribute, mixed $value, Closure $fail) {
                if (is_string($value)) {
                    if (mb_strlen($value) > 255) {
                        $fail(__('validation.max.string', ['attribute' => $attribute, 'max' => 255]));
                    }
                    return;
                }
                if (!is_array($value)) {
                    $fail(__('validation.string', ['attribute' => $attribute]));
                    return;
                }
                if ($unknown = Locales::unsupportedKeys($value)) {
                    $fail("Unsupported locale(s) in {$attribute}: " . implode(', ', $unknown) . '.');
                    return;
                }
                if (ContentLocales::firstFilled($value) === null) {
                    $fail(__('validation.required', ['attribute' => $attribute]));
                }
            }],
            'title.*' => 'nullable|string|max:255',
        ];
    }

    /**
     * Per locale, never setTranslations(): that merges, so a cleared locale
     * would keep its old text. A locale absent from the bag is left alone.
     *
     * @return array<string, string|null> the titles given, by locale
     */
    private static function applyTitles(Album $album, string|array $title): array
    {
        $bag = is_string($title) ? [Locales::default() => $title] : $title;

        foreach (Locales::codes() as $code) {
            if (!array_key_exists($code, $bag)) {
                continue;
            }
            filled($bag[$code])
                ? $album->setTranslation('title', $code, trim($bag[$code]))
                : $album->forgetTranslation('title', $code);
        }

        return $bag;
    }

    public function destroy(Album $album): JsonResponse
    {
        // Delete the rows, not just the files.
        //
        // photos.album_id is nullOnDelete, so dropping the album used to leave
        // orphan rows whose `image` still named a file that had just been
        // deleted. Nothing lists those rows — /api/albums only reaches photos
        // through an album — so an orphan just sat there forever, its file
        // never reclaimed.
        //
        // Deleting the photo also cascades to photo_tag and photo_post.
        $paths = $album->photos->pluck('image')->filter()->all();

        // Before the delete: the link rows cascade away with the album.
        AlbumLinks::markAlbumDirty($album);

        // Rows first, in one transaction; files only once it has committed.
        // Storage is not transactional, so the orders are not equivalent:
        // deleting files first means a failure part-way leaves rows pointing at
        // files that are gone — reintroducing the exact bug above. This way a
        // failure leaves the album intact, and the worst case is an orphaned
        // file taking up disk.
        DB::transaction(function () use ($album) {
            $album->photos->each->delete();
            $album->delete();
        });

        foreach ($paths as $path) {
            Storage::disk('public')->delete($path);
        }

        return response()->json(null, 204);
    }

    public function addPhotos(Request $request, Album $album): AlbumResource
    {
        $data = $request->validate([
            'files'    => 'required|array|min:1|max:100',
            'files.*'  => 'required|image|mimes:jpg,jpeg,png,gif,webp|max:20480',
            'captions' => 'nullable|array',
            'captions.*' => 'nullable|string|max:255',
        ]);

        $maxOrder = $album->photos()->max('sort_order') ?? -1;

        foreach (array_values($data['files']) as $index => $file) {
            $path = $file->store('photos', 'public');
            Photo::create([
                'album_id'   => $album->id,
                'image'      => $path,
                'sort_order' => $maxOrder + 1 + $index,
                'caption'    => $data['captions'][$index] ?? null,
            ]);
        }

        AlbumLinks::markAlbumDirty($album);

        return new AlbumResource($album->load(['venue', 'concert', 'tags', 'photos']));
    }

    public function removePhoto(Album $album, Photo $photo): JsonResponse
    {
        abort_if($photo->album_id !== $album->id, 404);

        if ($photo->image) {
            Storage::disk('public')->delete($photo->image);
        }

        $photo->delete();

        AlbumLinks::markAlbumDirty($album);

        return response()->json(null, 204);
    }

    public function reorderPhotos(Request $request, Album $album): AlbumResource
    {
        $data = $request->validate([
            'order'   => 'required|array',
            'order.*' => 'integer|exists:photos,id',
        ]);

        foreach ($data['order'] as $sortOrder => $photoId) {
            $album->photos()->where('id', $photoId)->update(['sort_order' => $sortOrder]);
        }

        AlbumLinks::markAlbumDirty($album);

        return new AlbumResource($album->load(['venue', 'concert', 'tags', 'photos']));
    }
}
