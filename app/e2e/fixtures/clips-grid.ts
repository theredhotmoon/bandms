import { expect, type Locator } from '@playwright/test'

/**
 * A section holding exactly one video clip shows it across the whole row,
 * capped at 520px tall so it stays within the screen on full-width pages.
 * Measures the player itself: a capped box can narrow inside a full-width cell.
 */
export async function expectLoneClipFillsRow(section: Locator) {
  await expect(section.locator('.clips-item')).toHaveCount(1)
  const list = (await section.locator('.clips-list').boundingBox())!
  const player = (await section.locator('.clips-item iframe').boundingBox())!
  expect(player.width).toBeGreaterThan(list.width - 2)
  expect(player.height).toBeLessThanOrEqual(521)
  // Nor may it collapse: 16:9 until the cap applies.
  expect(player.height).toBeGreaterThan(Math.min(list.width * 9 / 16, 520) - 2)
}
