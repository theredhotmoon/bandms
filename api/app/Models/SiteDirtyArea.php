<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * One row per content area with unrebuilt changes. Upserted, never appended —
 * a second edit to the same area just bumps `changed_at`.
 */
class SiteDirtyArea extends Model
{
    public $timestamps = false;

    protected $primaryKey = 'area';
    protected $keyType = 'string';
    public $incrementing = false;

    protected $fillable = ['area', 'changed_at'];

    protected $casts = ['changed_at' => 'datetime'];

    /**
     * Milliseconds, as the column holds them (`timestamp(3)`). At Eloquent's
     * default second precision a save made in the same second as a rebuild
     * request compared equal to it and was cleared with that request, though
     * it may have missed the build — see SiteRebuild::rebuild().
     */
    protected $dateFormat = 'Y-m-d H:i:s.v';

    private const MS = 'Y-m-d H:i:s.v';

    public static function markDirty(string $area): void
    {
        static::updateOrCreate(['area' => $area], ['changed_at' => now()]);
    }

    /**
     * Clears the areas last changed at or before $asOf and returns them; an
     * area changed later stays pending. There is deliberately no "clear
     * everything": that is what lost saves made while a rebuild was asked for.
     *
     * @return list<string>
     */
    public static function clearUpTo(\DateTimeInterface $asOf): array
    {
        // Formatted here: a bound Carbon is written at second precision.
        $cutoff = $asOf->format(self::MS);
        $areas  = static::where('changed_at', '<=', $cutoff)->pluck('area')->all();

        static::whereIn('area', $areas)->where('changed_at', '<=', $cutoff)->delete();

        return $areas;
    }

    /** Most-recently-changed first, so the admin's pending list reads newest-on-top. */
    public static function pending(): array
    {
        return static::orderByDesc('changed_at')
            ->get()
            ->map(fn (self $row) => [
                'area'      => $row->area,
                'changedAt' => $row->changed_at?->toISOString(),
            ])
            ->all();
    }
}
