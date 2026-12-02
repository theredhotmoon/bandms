import { describe, expect, it } from 'vitest'
import { resolveStageInstruments } from './stageInstruments'
import { legacyRole } from './types/bandMember'
import { member, placement } from './__fixtures__/rider'

const bass = { id: 2, name: 'Bass', category: null, stage_plot_type: 'bass' as const, translations: { name: {} }, created_at: '', updated_at: '' }

describe('resolveStageInstruments — a position with no instrument of its own', () => {
  it("infers the member's main instrument", () => {
    const [inst] = resolveStageInstruments(placement(), [member({ main_instrument: bass })])

    expect(inst).toMatchObject({ type: 'bass', label: 'Bass', inferred: true })
  })

  it('shows nothing for a member with no main instrument', () => {
    expect(resolveStageInstruments(placement(), [member()])).toEqual([])
  })

  // Roles were dropped in Dec 2026, but a rider published before then keeps
  // them in its frozen snapshot; its public link must not lose the drum kit.
  it("falls back to a frozen snapshot's role", () => {
    const [inst] = resolveStageInstruments(placement(), [member({ role: 'Drums' })])

    expect(inst).toMatchObject({ type: 'drums', label: 'Drums', inferred: true })
  })

  it('prefers the main instrument over a frozen role', () => {
    const [inst] = resolveStageInstruments(placement(), [member({ main_instrument: bass, role: 'Drums' })])

    expect(inst.label).toBe('Bass')
  })
})

describe('legacyRole', () => {
  it('reads a frozen role and treats a blank one as none', () => {
    expect(legacyRole(member({ role: ' Drums ' }))).toBe('Drums')
    expect(legacyRole(member({ role: '  ' }))).toBe('')
    expect(legacyRole(member())).toBe('')
  })
})
