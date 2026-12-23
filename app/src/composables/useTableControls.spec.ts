import { describe, expect, it } from 'vitest'
import { ref } from 'vue'
import { useTableControls } from './useTableControls'

describe('useTableControls sorting', () => {
  it('orders numbers by value, negatives and decimals included', () => {
    const data = ref([{ name: 'a', score: -2 }, { name: 'b', score: -10 }, { name: 'c', score: 0.4 }, { name: 'd', score: 10 }, { name: 'e', score: 9.8 }])
    const tc = useTableControls({ data, defaultSort: 'score', defaultDir: 'desc' })

    // Numeric collation would rank -10 above -2: the group that rejects the
    // most posts would look the more worth posting in.
    expect(tc.filtered.value.map(r => r.name)).toEqual(['d', 'e', 'c', 'a', 'b'])
  })

  it('still orders text naturally, and keeps empty values last', () => {
    const data = ref([{ label: 'Item 10' }, { label: null }, { label: 'item 2' }])
    const tc = useTableControls({ data, defaultSort: 'label' })

    expect(tc.filtered.value.map(r => r.label)).toEqual(['item 2', 'Item 10', null])
  })
})
