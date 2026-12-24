/**
 * Which of a profile's bio lengths actually holds text.
 *
 * `bio_long` and `bio_full` are RichEditor (Tiptap) output, and an editor the
 * band opened and left blank saves `<p></p>` — a non-empty string that reads
 * as "written" to a truthy check and renders as an empty column. The About
 * page's fallback chain, the EPK's long-bio pick and the Contact page's
 * "show the bio" gate all tripped over it the same way. Blank means no text
 * once tags, comments and whitespace entities are gone, whichever editor
 * produced the value.
 */

const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }

/**
 * Visible text of an HTML (or plain) string: tags and comments removed,
 * entities decoded, whitespace collapsed. Decoding matters because the result
 * is printed as text and Astro escapes it again — RichEditor stores "Rock &
 * Roll" as `Rock &amp; Roll`, which otherwise reached the page as "&amp;".
 */
export function stripHtmlText(value: string): string {
  return value
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(?:nbsp|ensp|emsp|thinsp|#160|#xa0|#x2002|#x2003|#x2009);/gi, ' ') // token-lint-ignore: HTML entities, not colours
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16))) // token-lint-ignore: entity syntax, not a colour
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&(amp|lt|gt|quot|apos);/g, (_, n: string) => NAMED[n])
    .replace(/\s+/g, ' ')
    .trim()
}

export function hasBioText(value: string | null | undefined): boolean {
  return !!value && stripHtmlText(value) !== ''
}

/**
 * An HTML (or plain) bio as plain-text paragraphs, for a surface that must
 * not render band-supplied markup. Member bios are written by the `member`
 * role, not only admins, and nothing sanitises them server-side — so the
 * member panel keeps the paragraph breaks and prints the text, never the
 * HTML. Block closers and line breaks become paragraph boundaries.
 */
export function bioParagraphs(value: string | null | undefined): string[] {
  if (!value) return []
  return value
    .replace(/\r\n/g, '\n')
    .replace(/<\/(?:p|div|li|h[1-6]|blockquote)>|<br\s*\/?>/gi, '\n')
    .split(/\n+/)
    .map(stripHtmlText)
    .filter(Boolean)
}

/**
 * Which bio length a page prints: the first in `order` written in the page's
 * own language, and only when there is none, the first that holds any text.
 *
 * `resolved` is what the API sends, already filled from the other language
 * where this one is empty. Picking from it alone would print a Polish long bio
 * on the English page over the English medium one the band did write.
 */
export function pickBioVariant<V extends string>(
  order: readonly V[],
  own: Partial<Record<V, string | null | undefined>>,
  resolved: Record<V, string | null | undefined>,
): V | undefined {
  return order.find(v => hasBioText(own[v])) ?? order.find(v => hasBioText(resolved[v]))
}

/** The first candidate, in order, that holds text — or null when none does. */
export function firstBioWithText(candidates: readonly (string | null | undefined)[]): string | null {
  return candidates.find(hasBioText) ?? null
}
