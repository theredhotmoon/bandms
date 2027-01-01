import { describe, expect, it } from 'vitest'
import { mergeForm } from './mergeForm'

const baseline = { name: 'Storks', email: 'old@x.test', bio: { en: 'Hi', pl: null as string | null } }

describe('mergeForm', () => {
  it('takes the incoming value of every untouched field', () => {
    const incoming = { name: 'Storks', email: 'new@x.test', bio: { en: 'Hello', pl: 'Cześć' } }
    expect(mergeForm(baseline, baseline, incoming)).toEqual(incoming)
  })

  it('keeps an edited field and still updates the others', () => {
    const current = { ...baseline, bio: { en: 'Edited', pl: null } }
    expect(mergeForm(current, baseline, { ...baseline, email: 'new@x.test' }))
      .toEqual({ name: 'Storks', email: 'new@x.test', bio: { en: 'Edited', pl: null } })
  })

  // After a save the baseline is what was sent.
  it('takes what the server stored, but not over text typed during the save', () => {
    const sent = { ...baseline, name: '', bio: { en: 'Sent', pl: null } }
    const current = { ...sent, bio: { en: 'Sent and more', pl: null } }
    const stored = { ...baseline, bio: { en: 'Sent', pl: null } }
    expect(mergeForm(current, sent, stored)).toEqual({ ...baseline, bio: { en: 'Sent and more', pl: null } })
  })
})
