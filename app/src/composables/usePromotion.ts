import { computed } from 'vue'
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import {
  createPromotionAnnouncement, createPromotionGroup, deletePromotionAnnouncement, deletePromotionGroup,
  deletePromotionPlacement, fetchPromotionAnnouncements, fetchPromotionGroups, fetchPromotionLinkPreview, fetchPromotionSummary,
  markPromotionPlacementPosted, placePromotionAnnouncement, repostPromotionPlacement,
  updatePromotionAnnouncement, updatePromotionGroup, updatePromotionPlacement, writePromotionVariant,
} from '@/api/promotion'
import type { PromotionAnnouncementPayload, PromotionGroupPayload, PromotionPlacementPayload } from '@/types/promotion'
import { useAuth } from './useAuth'

const ROOT = ['promotion'] as const
const SUMMARY_KEY = [...ROOT, 'summary'] as const

/** The dashboard's line: how many posts are waiting on the admin. */
export function usePromotionSummary() {
  const { token, isAdmin } = useAuth()
  return useQuery({
    queryKey: SUMMARY_KEY,
    queryFn: () => fetchPromotionSummary(token.value!),
    enabled: computed(() => !!token.value && isAdmin.value),
  })
}

/**
 * The whole logbook: groups (with their scorecards) and announcements (with
 * their placements). Every write changes a scorecard, a to-check count or
 * both, so each one refreshes all three reads rather than patching a cache.
 */
export function usePromotion() {
  const { token } = useAuth()
  const queryClient = useQueryClient()
  const enabled = () => !!token.value

  const groups = useQuery({ queryKey: [...ROOT, 'groups'], queryFn: () => fetchPromotionGroups(token.value!), enabled })
  const announcements = useQuery({
    queryKey: [...ROOT, 'announcements'],
    queryFn: () => fetchPromotionAnnouncements(token.value!),
    enabled,
  })

  const write = <V, R>(mutationFn: (vars: V) => Promise<R>) =>
    useMutation({ mutationFn, onSuccess: () => queryClient.invalidateQueries({ queryKey: ROOT }) })

  return {
    groups,
    announcements,
    createGroup: write((payload: PromotionGroupPayload) => createPromotionGroup(token.value!, payload)),
    updateGroup: write(({ id, payload }: { id: number; payload: PromotionGroupPayload }) =>
      updatePromotionGroup(token.value!, id, payload)),
    removeGroup: write((id: number) => deletePromotionGroup(token.value!, id)),
    createAnnouncement: write((payload: PromotionAnnouncementPayload) => createPromotionAnnouncement(token.value!, payload)),
    updateAnnouncement: write(({ id, payload }: { id: number; payload: PromotionAnnouncementPayload }) =>
      updatePromotionAnnouncement(token.value!, id, payload)),
    removeAnnouncement: write((id: number) => deletePromotionAnnouncement(token.value!, id)),
    placeAnnouncement: write(({ id, groupIds }: { id: number; groupIds: number[] }) =>
      placePromotionAnnouncement(token.value!, id, groupIds)),
    updatePlacement: write(({ id, payload }: { id: number; payload: PromotionPlacementPayload }) =>
      updatePromotionPlacement(token.value!, id, payload)),
    markPosted: write((id: number) => markPromotionPlacementPosted(token.value!, id)),
    writeVariant: write((id: number) => writePromotionVariant(token.value!, id)),
    repost: write((id: number) => repostPromotionPlacement(token.value!, id)),
    removePlacement: write((id: number) => deletePromotionPlacement(token.value!, id)),
  }
}

/** The announcement form's "Fill from link". Writes nothing — the form decides what to keep. */
export function usePromotionLinkPreview() {
  const { token } = useAuth()
  return useMutation({ mutationFn: (url: string) => fetchPromotionLinkPreview(token.value!, url) })
}

export type PromotionStore = ReturnType<typeof usePromotion>
