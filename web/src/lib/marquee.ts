/**
 * The homepage scrolling bar's phrases, from the band's copy field
 * (HOME_COPY.marqueeText): one phrase per line, blanks and padding dropped.
 *
 * Lines rather than commas, because a phrase may itself hold a comma
 * ("Ska, but louder") and a textarea makes one-per-line the obvious input.
 */
export function marqueeItems(text: string | null | undefined): string[] {
  return (text ?? '')
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(line => line !== '')
}

/** Characters one run of phrases takes, separators (" ✦ ") included. */
function runLength(items: string[]): number {
  return items.reduce((n, item) => n + item.length + 3, 0)
}

/**
 * How many times one run of phrases is repeated inside each half of the track.
 *
 * The track is two identical halves animated by -50%, so each half has to be
 * at least as wide as the bar or a blank gap scrolls in before it wraps. A
 * build has no viewport to measure, so this sizes by character count, with
 * margin for the narrowest display face in use: the 2-Tone theme's condensed
 * Anton runs about 13px a glyph at 28px, so 400 characters is ~5200px — past
 * a 3840px screen. A wider face only makes the half longer.
 */
export function marqueeRepeats(items: string[], minChars = 400): number {
  const perRun = runLength(items)
  if (perRun === 0) return 0
  return Math.max(2, Math.ceil(minChars / perRun))
}

/**
 * Seconds for one half to scroll past, so the bar moves at the same speed
 * whatever the band typed: a fixed duration over a longer half would just
 * scroll faster. ~10 characters a second is the old bar's pace, read aloud.
 */
export function marqueeDuration(items: string[], repeats: number, charsPerSecond = 10): number {
  return Math.round((runLength(items) * repeats) / charsPerSecond)
}
