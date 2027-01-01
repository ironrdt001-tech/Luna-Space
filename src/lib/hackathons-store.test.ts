import { beforeEach, describe, expect, it } from 'vitest'
import { isDateOnly, todayIn } from './dates'
import {
  clearHackathonHistoryItem,
  getHackathons,
  HACKATHON_PLATFORMS,
  refreshHackathons,
  toggleHackathonApplied,
  trackHackathonClick,
} from './local-backend'

describe('hackathons-store (local-first provider)', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('seeds 36–48 Indian hackathons across all 4 platforms with valid YYYY-MM-DD deadlines', async () => {
    const state = await getHackathons()
    expect(state.items.length).toBeGreaterThanOrEqual(36)
    expect(state.items.length).toBeLessThanOrEqual(48)

    const platforms = new Set(state.items.map((i) => i.platform))
    for (const p of HACKATHON_PLATFORMS) {
      expect(platforms.has(p)).toBe(true)
    }

    const today = todayIn('Asia/Kolkata')
    const closingToday = state.items.filter((i) => i.deadlineDate === today)
    expect(closingToday.length).toBeGreaterThanOrEqual(3)

    for (const item of state.items) {
      expect(isDateOnly(item.deadlineDate)).toBe(true)
      expect(item.applied).toBe(false)
      expect(item.clickedAt).toBeUndefined()
    }
  })

  it('tracks clicks and toggles applied state in localStorage', async () => {
    const initial = await getHackathons()
    const target = initial.items[0]
    expect(target).toBeDefined()
    if (!target) return

    const afterClick = await trackHackathonClick(target.id)
    const clickedItem = afterClick.items.find((i) => i.id === target.id)
    expect(clickedItem?.clickedAt).toBeTruthy()
    expect(clickedItem?.applied).toBe(false)

    const afterApply = await toggleHackathonApplied(target.id)
    const appliedItem = afterApply.items.find((i) => i.id === target.id)
    expect(appliedItem?.applied).toBe(true)
    expect(appliedItem?.appliedAt).toBeTruthy()

    const afterUnapply = await toggleHackathonApplied(target.id)
    const unappliedItem = afterUnapply.items.find((i) => i.id === target.id)
    expect(unappliedItem?.applied).toBe(false)
    expect(unappliedItem?.appliedAt).toBeUndefined()
    expect(unappliedItem?.clickedAt).toBeTruthy()

    const afterClear = await clearHackathonHistoryItem(target.id)
    const clearedItem = afterClear.items.find((i) => i.id === target.id)
    expect(clearedItem?.clickedAt).toBeUndefined()
    expect(clearedItem?.applied).toBe(false)
  })

  it('updates lastSyncedAt on refreshHackathons', async () => {
    const initial = await getHackathons()
    const refreshed = await refreshHackathons()
    expect(Date.parse(refreshed.lastSyncedAt)).toBeGreaterThanOrEqual(
      Date.parse(initial.lastSyncedAt),
    )
    expect(refreshed.items.length).toBe(initial.items.length)
  })
})
