/**
 * What a band member plays, as one ordered list of names: the main instrument
 * first, then the rest without repeating it.
 *
 * This is how a member is described everywhere: the About grid, the member
 * page's kicker and JSON-LD, the admin's member list, the calendar legend and
 * the rider sheet's line under each name. It replaced the free-text `role`
 * column, which only repeated the instruments (`Perkusista` beside the drum
 * kit). It was also never translated, so `/en/` pages printed Polish.
 *
 * Structural on purpose: the admin's `BandMember`, the public site's own
 * member type and a frozen rider snapshot all satisfy it.
 */
export interface MemberWithInstruments {
  main_instrument?: { name: string } | null
  instruments?: ReadonlyArray<{ name: string }> | null
}

export function memberInstrumentNames(member: MemberWithInstruments): string[] {
  const main = member.main_instrument?.name?.trim()
  const rest = (member.instruments ?? [])
    .map((i) => i.name?.trim())
    .filter((n): n is string => !!n && n !== main)
  // A pivot can hold one instrument twice only through a bad import, but a
  // duplicated chip is cheap to rule out here.
  return [...new Set([...(main ? [main] : []), ...rest])]
}

/** The same list as one line, for places with room for text only. */
export function memberInstrumentLine(member: MemberWithInstruments, separator = ' · '): string {
  return memberInstrumentNames(member).join(separator)
}
