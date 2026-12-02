import { describe, expect, it } from 'vitest'
import { memberInstrumentLine, memberInstrumentNames } from './memberInstruments'

describe('memberInstrumentNames', () => {
  it('puts the main instrument first and does not repeat it', () => {
    expect(memberInstrumentNames({
      main_instrument: { name: 'Bass' },
      instruments: [{ name: 'Vocals' }, { name: 'Bass' }],
    })).toEqual(['Bass', 'Vocals'])
  })

  it('lists the instruments alone when no main one is set', () => {
    expect(memberInstrumentNames({ main_instrument: null, instruments: [{ name: 'Trumpet' }] }))
      .toEqual(['Trumpet'])
  })

  it('names the main instrument even when the pivot is empty', () => {
    expect(memberInstrumentNames({ main_instrument: { name: 'Drums' }, instruments: [] })).toEqual(['Drums'])
  })

  it('tolerates a frozen snapshot without the fields', () => {
    expect(memberInstrumentNames({})).toEqual([])
  })

  it('drops blank and duplicated names', () => {
    expect(memberInstrumentNames({ instruments: [{ name: ' ' }, { name: 'Sax' }, { name: 'Sax' }] }))
      .toEqual(['Sax'])
  })
})

describe('memberInstrumentLine', () => {
  it('joins with a middle dot by default, or the separator given', () => {
    const m = { main_instrument: { name: 'Bass' }, instruments: [{ name: 'Vocals' }] }
    expect(memberInstrumentLine(m)).toBe('Bass · Vocals')
    expect(memberInstrumentLine(m, ', ')).toBe('Bass, Vocals')
  })

  it('is empty for a member with no instruments', () => {
    expect(memberInstrumentLine({ instruments: [] })).toBe('')
  })
})
