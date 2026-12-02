<script setup lang="ts">
/**
 * The stage plot — where placements are created and positioned.
 *
 * A card shows the *resolved* rig (saved setup + this gig's overrides), never a
 * copy held on the placement itself, so what you see here is what the channel
 * list and the printed rider show.
 */
import { computed, ref, watch } from 'vue'
import QRCode from 'qrcode'
import { useI18n } from 'vue-i18n'
import { enumLabel } from '@/utils/enumLabel'
import { useUiLang } from '@/composables/useUiLang'
import PlacementModal from './PlacementModal.vue'
import InstrumentIcon from '@bandms/rider-core/components/InstrumentIcon.vue'
import type { BandMember } from '@bandms/rider-core'
import type { BandMemberSetup, SetupLookup } from '@bandms/rider-core'
import type { RigSpec } from '@bandms/rider-core'
import type { GigLineup, GigTempMusician, StagePlacement } from '@bandms/rider-core'
import { defaultPlacement, defaultPlacedInstrument } from '@bandms/rider-core'
import { placementStatus, resolveRig, overriddenFields } from '@bandms/rider-core'
import { instrumentLabels, memberInstrumentLine, memberMainInstrumentType, resolveStageInstruments } from '@bandms/rider-core'

interface Props {
  modelValue: StagePlacement[]
  lineup: GigLineup
  bandMembers: BandMember[]
  /** Every saved rig, keyed by id — placements reference these. */
  setups: SetupLookup
  publicToken?: string
  /** Placement to open on mount, e.g. when jumped to from the channel list. */
  focusId?: string | null
  promoting?: boolean
}
const props = withDefaults(defineProps<Props>(), {
  bandMembers: () => [],
  setups: () => ({}),
  publicToken: undefined,
  focusId: null,
  promoting: false,
})

const { t } = useI18n()
const { uiLang } = useUiLang()

// A stored value — see enumLabel().
const chainLabel = (v: string) => enumLabel(t, `rider.rig.chains.${v}.label`, v)

const emit = defineEmits<{
  'update:modelValue': [StagePlacement[]]
  promote: [placement: StagePlacement]
  'focus-handled': []
}>()

// ── Stage view toggle ─────────────────────────────────────────────────────────

type StageView = 'members' | 'instruments' | 'signal_chain' | 'monitor' | 'wireless' | 'backline' | 'power' | 'foh'
const stageView = ref<StageView>('members')

const STAGE_VIEWS: { key: StageView; icon: string }[] = [
  { key: 'members',      icon: '👤' },
  { key: 'instruments',  icon: '🎸' },
  { key: 'signal_chain', icon: '🎙️' },
  { key: 'monitor',      icon: '🔊' },
  { key: 'wireless',     icon: '📡' },
  { key: 'backline',     icon: '🥁' },
  { key: 'power',        icon: '⚡' },
  { key: 'foh',          icon: '🎛️' },
]

// ── Resolving ─────────────────────────────────────────────────────────────────

/** Resolved rigs by placement id, so each card resolves once per render. */
const resolvedRigs = computed<Record<string, RigSpec>>(() => {
  const out: Record<string, RigSpec> = {}
  for (const placement of props.modelValue) {
    out[placement.id] = resolveRig(placement, props.setups)
  }
  return out
})

function rigFor(placement: StagePlacement): RigSpec {
  return resolvedRigs.value[placement.id]
}

function backlineNeeded(placement: StagePlacement): boolean {
  return rigFor(placement).backline.some((b) => b.needed)
}

function isOverridden(placement: StagePlacement): boolean {
  return overriddenFields(placement).length > 0
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function memberName(m: BandMember): string {
  return m.nickname ?? `${m.first_name} ${m.last_name}`
}

function memberInitials(m: BandMember): string {
  return `${m.first_name[0] ?? ''}${m.last_name[0] ?? ''}`.toUpperCase()
}

function tempInitials(t: GigTempMusician): string {
  return (t.name[0] ?? '?').toUpperCase()
}

/** A member's own saved rigs, pulled out of the shared lookup. */
function setupsFor(memberId: number | null): BandMemberSetup[] {
  if (!memberId) return []
  return Object.values(props.setups).filter((s) => s.band_member_id === memberId)
}

const availableMembers = computed<BandMember[]>(() =>
  props.bandMembers.filter((m) => {
    if (!m.is_current) return false
    const entry = props.lineup.regular_members.find((r) => r.band_member_id === m.id)
    return entry ? entry.is_available : true
  }),
)

const tempMusicians = computed(() => props.lineup.temp_musicians ?? [])

function memberPositionCount(memberId: number): number {
  return props.modelValue.filter((i) => i.band_member_id === memberId).length
}

function tempPositionCount(tempId: string): number {
  return props.modelValue.filter((i) => i.temp_id === tempId).length
}

// ── Profile completeness check ────────────────────────────────────────────────

interface ProfileCheck { ok: boolean; warnings: string[] }

function checkProfile(memberId: number): ProfileCheck {
  const setups = setupsFor(memberId)
  if (!setups.length) return { ok: false, warnings: [t('rider.stagePlot.warnNoRig')] }
  const warnings: string[] = []
  if (!setups.some((s) => (s.inputs?.length ?? 0) > 0)) warnings.push(t('rider.stagePlot.warnNoInputs'))
  if (!setups.some((s) => (s.monitors?.length ?? 0) > 0)) warnings.push(t('rider.stagePlot.warnNoMonitors'))
  return { ok: warnings.length === 0, warnings }
}

/** Colour helpers — CSS classes, not copy. */
const avatarClass = (memberId: number) =>
  checkProfile(memberId).ok ? 'bg-zinc-600 text-white' : 'bg-zinc-700 text-zinc-400' // i18n-ignore: CSS classes
const cardAvatarClass = (item: StagePlacement) =>
  item.temp_id ? 'bg-amber-800 text-amber-200' : 'bg-zinc-600 text-white' // i18n-ignore: CSS classes
const instrumentClass = (inferred?: boolean) =>
  inferred ? 'text-zinc-500 italic' : 'text-zinc-300' // i18n-ignore: CSS classes

const warnPending = ref<{ memberId: number | null; tempId?: string; x: number; y: number; warnings: string[] } | null>(null)

// ── Drag & drop ───────────────────────────────────────────────────────────────

const stageRef = ref<HTMLElement | null>(null)
const draggingMemberId = ref<number | null>(null)
const draggingTempId = ref<string | null>(null)
const draggingExistingId = ref<string | null>(null)
const dragOffsetX = ref(0)
const dragOffsetY = ref(0)

function onPanelMemberDragStart(e: DragEvent, memberId: number) {
  draggingMemberId.value = memberId
  draggingTempId.value = null
  draggingExistingId.value = null
  e.dataTransfer?.setData('text/plain', `member:${memberId}`)
}

function onPanelTempDragStart(e: DragEvent, tempId: string) {
  draggingTempId.value = tempId
  draggingMemberId.value = null
  draggingExistingId.value = null
  e.dataTransfer?.setData('text/plain', `temp:${tempId}`)
}

function onItemDragStart(e: DragEvent, item: StagePlacement) {
  draggingExistingId.value = item.id
  draggingMemberId.value = null
  draggingTempId.value = null
  const el = (e.target as HTMLElement).closest('.stage-member-card') as HTMLElement | null
  if (el && stageRef.value) {
    const rect = el.getBoundingClientRect()
    dragOffsetX.value = e.clientX - rect.left - rect.width / 2
    dragOffsetY.value = e.clientY - rect.top - rect.height / 2
  }
  e.dataTransfer?.setData('text/plain', `item:${item.id}`)
}

function onStageDragOver(e: DragEvent) {
  e.preventDefault()
  if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'
}

function dropCoords(e: DragEvent): { x: number; y: number } {
  const rect = stageRef.value!.getBoundingClientRect()
  const x = Math.min(Math.max(((e.clientX - rect.left - dragOffsetX.value) / rect.width) * 100, 5), 93)
  const y = Math.min(Math.max(((e.clientY - rect.top - dragOffsetY.value) / rect.height) * 100, 5), 88)
  return { x, y }
}

function onStageDrop(e: DragEvent) {
  e.preventDefault()
  if (!stageRef.value) return
  const { x, y } = dropCoords(e)

  if (draggingExistingId.value) {
    emit('update:modelValue', props.modelValue.map((i) =>
      i.id === draggingExistingId.value ? { ...i, x, y } : i,
    ))
  } else if (draggingMemberId.value !== null) {
    const memberId = draggingMemberId.value
    const check = checkProfile(memberId)
    if (!check.ok) {
      warnPending.value = { memberId, x, y, warnings: check.warnings }
    } else {
      placeOnStage(memberId, undefined, x, y)
    }
  } else if (draggingTempId.value) {
    placeOnStage(null, draggingTempId.value, x, y)
  }

  draggingMemberId.value = null
  draggingTempId.value = null
  draggingExistingId.value = null
  dragOffsetX.value = 0
  dragOffsetY.value = 0
}

function placeOnStage(memberId: number | null, tempId: string | undefined, x: number, y: number) {
  const placement = defaultPlacement(memberId, tempId, x, y)

  if (memberId !== null) {
    const member = props.bandMembers.find((m) => m.id === memberId)

    // Link the member's default rig straight away — placing someone should give
    // you their channels immediately, not an empty position to fill in.
    const own = setupsFor(memberId)
    const chosen = own.find((s) => s.is_default) ?? own[0]
    if (chosen) placement.setup_id = chosen.id

    const mainInst = member?.main_instrument
    const iconType = member ? memberMainInstrumentType(member) : null
    if (mainInst && iconType) {
      const placed = defaultPlacedInstrument()
      placed.type = iconType
      placed.label = mainInst.name
      placement.instruments = [placed]
    }
  }

  emit('update:modelValue', [...props.modelValue, placement])
  openModal(placement.id)
}

function confirmPlaceAnyway() {
  if (!warnPending.value) return
  const { memberId, tempId, x, y } = warnPending.value
  placeOnStage(memberId ?? null, tempId, x, y)
  warnPending.value = null
}

// ── Modal ─────────────────────────────────────────────────────────────────────

const modalItemId = ref<string | null>(null)
const modalItem = computed(() => props.modelValue.find((i) => i.id === modalItemId.value) ?? null)

const modalMember = computed<BandMember | null>(() => {
  if (!modalItem.value?.band_member_id) return null
  return props.bandMembers.find((m) => m.id === modalItem.value!.band_member_id) ?? null
})

const modalTemp = computed<GigTempMusician | null>(() => {
  if (!modalItem.value?.temp_id) return null
  return tempMusicians.value.find((t) => t.id === modalItem.value!.temp_id) ?? null
})

const modalSetups = computed<BandMemberSetup[]>(() =>
  setupsFor(modalItem.value?.band_member_id ?? null),
)

function openModal(itemId: string) {
  modalItemId.value = itemId
}

// The channel list and the completeness bar link back to a placement.
watch(
  () => props.focusId,
  (id) => {
    if (!id) return
    openModal(id)
    emit('focus-handled')
  },
  { immediate: true },
)

function onModalUpdate(updated: StagePlacement) {
  emit('update:modelValue', props.modelValue.map((i) => (i.id === updated.id ? updated : i)))
}

function removeItem(itemId: string) {
  emit('update:modelValue', props.modelValue.filter((i) => i.id !== itemId))
  if (modalItemId.value === itemId) modalItemId.value = null
}

// ── QR code modal ────────────────────────────────────────────────────────────

const qrItemId = ref<string | null>(null)
const qrDataUrl = ref<string>('')

const riderPublicUrl = computed(() =>
  props.publicToken ? `${window.location.origin}/rider/${props.publicToken}` : '',
)

watch(qrItemId, async (id) => {
  if (id && riderPublicUrl.value) {
    qrDataUrl.value = await QRCode.toDataURL(riderPublicUrl.value, {
      width: 240,
      margin: 2,
      color: { dark: '#000000', light: '#ffffff' },
    })
  } else {
    qrDataUrl.value = ''
  }
})

// ── Display helpers ───────────────────────────────────────────────────────────

function displayInstruments(item: StagePlacement) {
  return resolveStageInstruments(item, props.bandMembers, instrumentLabels(uiLang.value))
}

function itemDisplayName(item: StagePlacement): string {
  if (item.temp_id) {
    return tempMusicians.value.find((tm) => tm.id === item.temp_id)?.name ?? t('rider.stagePlot.guest')
  }
  const m = props.bandMembers.find((b) => b.id === item.band_member_id)
  if (!m) return t('rider.stagePlot.unknown')
  return m.nickname ?? `${m.first_name} ${m.last_name}`
}

function itemAvatar(item: StagePlacement): string {
  if (item.temp_id) {
    const t = tempMusicians.value.find((x) => x.id === item.temp_id)
    return (t?.name[0] ?? '?').toUpperCase()
  }
  const m = props.bandMembers.find((b) => b.id === item.band_member_id)
  if (!m) return '?'
  return `${m.first_name[0] ?? ''}${m.last_name[0] ?? ''}`.toUpperCase()
}

function itemPhoto(item: StagePlacement): string | null {
  if (!item.band_member_id) return null
  return props.bandMembers.find((b) => b.id === item.band_member_id)?.photo ?? null
}

function statusOf(item: StagePlacement) {
  return placementStatus(item, props.setups, props.bandMembers, tempMusicians.value)
}

function statusClass(item: StagePlacement): string {
  const status = statusOf(item)
  if (status.complete) return 'bg-emerald-500'
  return status.missing.length >= 3 ? 'bg-red-500' : 'bg-amber-500'
}

function cardBorderClass(item: StagePlacement): string {
  const status = statusOf(item)
  if (status.complete) return 'border-emerald-600/60'
  return status.missing.length >= 3 ? 'border-red-700/50' : 'border-amber-600/50'
}
</script>

<template>
  <div class="flex h-full min-h-0">

    <!-- ── Member panel (left) ─────────────────────────────────────────── -->
    <div class="w-52 flex-shrink-0 border-r border-zinc-700/60 bg-zinc-900/40 flex flex-col">
      <p class="px-3 pt-3 pb-2 text-[length:var(--fs-2xs)] font-semibold text-zinc-400 uppercase tracking-wider">
        {{ $t('rider.stagePlot.dragToPlace') }}
      </p>

      <!-- [touch-action:pan-y_pinch-zoom] on the draggable rows below: this panel
           is the scroll container (overflow-y-auto), so without it a touch swipe
           starting on a member/temp row is captured as a native drag instead of
           scrolling once the list overflows — same conflict as PostBlockEditor.vue's
           block rows. -->
      <div class="flex-1 overflow-y-auto px-2 pb-2 space-y-1.5">

        <!-- Regular members -->
        <div
          v-for="member in availableMembers"
          :key="member.id"
          draggable="true"
          class="flex items-center gap-2 p-2 rounded-lg border border-zinc-700/60 bg-zinc-800/40 cursor-grab active:cursor-grabbing hover:border-zinc-500/50 hover:bg-zinc-700/30 transition-all select-none [touch-action:pan-y_pinch-zoom]"
          :class="{ 'opacity-50': memberPositionCount(member.id) > 0 }"
          @dragstart="onPanelMemberDragStart($event, member.id)"
        >
          <!-- Avatar -->
          <div
            class="w-8 h-8 rounded-full flex-shrink-0 flex items-center justify-center text-[length:var(--fs-2xs)] font-bold overflow-hidden"
            :class="avatarClass(member.id)"
          >
            <img v-if="member.photo" :src="member.photo" :alt="memberName(member)" class="w-full h-full object-cover" />
            <span v-else>{{ memberInitials(member) }}</span>
          </div>

          <div class="flex-1 min-w-0">
            <div class="text-xs font-medium text-white truncate">{{ memberName(member) }}</div>
            <div class="text-[length:var(--fs-2xs)] text-zinc-400 truncate">{{ memberInstrumentLine(member) || $t('rider.stagePlot.musician') }}</div>
          </div>

          <!-- Main instrument icon -->
          <InstrumentIcon
            v-if="member.main_instrument"
            :type="memberMainInstrumentType(member)"
            :title="member.main_instrument.name"
            :size="22"
            class="flex-shrink-0 text-zinc-300"
          />

          <!-- Status indicators -->
          <div class="flex flex-col items-end gap-0.5 flex-shrink-0">
            <!-- Profile check -->
            <div
              class="w-1.5 h-1.5 rounded-full"
              :class="checkProfile(member.id).ok ? 'bg-emerald-500' : 'bg-amber-400'"
              :title="checkProfile(member.id).ok ? $t('rider.stagePlot.profileComplete') : checkProfile(member.id).warnings.join(', ')"
            />
            <!-- On stage count -->
            <span v-if="memberPositionCount(member.id) > 0" class="text-[length:var(--fs-2xs)] text-zinc-400">
              ×{{ memberPositionCount(member.id) }}
            </span>
          </div>
        </div>

        <!-- Temp musicians -->
        <div
          v-for="temp in tempMusicians"
          :key="temp.id"
          draggable="true"
          class="flex items-center gap-2 p-2 rounded-lg border border-amber-700/40 bg-amber-950/20 cursor-grab active:cursor-grabbing hover:border-amber-600/60 transition-all select-none [touch-action:pan-y_pinch-zoom]"
          :class="{ 'opacity-50': tempPositionCount(temp.id) > 0 }"
          @dragstart="onPanelTempDragStart($event, temp.id)"
        >
          <div class="w-8 h-8 rounded-full bg-amber-800/60 text-amber-300 flex-shrink-0 flex items-center justify-center text-[length:var(--fs-2xs)] font-bold">
            {{ tempInitials(temp) }}
          </div>
          <div class="flex-1 min-w-0">
            <div class="text-xs font-medium text-amber-200 truncate">{{ temp.name }}</div>
            <div class="text-[length:var(--fs-2xs)] text-amber-400/70">{{ $t('rider.stagePlot.guest') }}</div>
          </div>
        </div>

        <!-- Empty state -->
        <p v-if="availableMembers.length === 0 && tempMusicians.length === 0" class="text-xs text-zinc-500 text-center py-4 px-2">
          {{ $t('rider.stagePlot.setUpLineupFirst') }}
        </p>
      </div>

      <!-- Legend -->
      <div class="px-3 py-2 border-t border-zinc-700/50 space-y-1">
        <div class="flex items-center gap-1.5 text-[length:var(--fs-2xs)] text-zinc-500">
          <div class="w-1.5 h-1.5 rounded-full bg-emerald-500"></div>{{ $t('rider.stagePlot.profileComplete') }}
        </div>
        <div class="flex items-center gap-1.5 text-[length:var(--fs-2xs)] text-zinc-500">
          <div class="w-1.5 h-1.5 rounded-full bg-amber-400"></div>{{ $t('rider.stagePlot.profileIncomplete') }}
        </div>
      </div>
    </div>

    <!-- ── Stage canvas ────────────────────────────────────────────────── -->
    <div class="flex-1 flex flex-col min-w-0 p-3 gap-2">

      <!-- View toggle -->
      <div class="flex flex-wrap gap-1">
        <button
          v-for="v in STAGE_VIEWS"
          :key="v.key"
          type="button"
          class="flex items-center gap-1 px-2 py-0.5 rounded text-[length:var(--fs-2xs)] font-medium transition-colors"
          :class="stageView === v.key
            ? 'bg-zinc-200 text-zinc-900'
            : 'bg-zinc-800 text-zinc-400 hover:bg-zinc-700 hover:text-zinc-200'"
          @click="stageView = v.key"
        >{{ v.icon }} {{ $t(`rider.stagePlot.views.${v.key}`) }}</button>
      </div>

      <!-- Stage area -->
      <div
        ref="stageRef"
        class="relative flex-1 rounded-lg overflow-hidden select-none"
        style="background: linear-gradient(180deg, var(--c-1a1a1a) 0%, var(--c-111111) 100%); border: 1px solid var(--c-2a2a2a); aspect-ratio: 16/9; min-height: 340px; max-height: 100%;"
        @dragover="onStageDragOver"
        @drop="onStageDrop"
      >
        <!-- Stage backdrop label -->
        <div class="absolute inset-x-0 bottom-0 flex items-center justify-center pb-3 pointer-events-none">
          <span class="text-zinc-600 text-xs font-medium tracking-[0.3em] uppercase">{{ $t('rider.stagePlot.audience') }}</span>
        </div>
        <div class="absolute inset-x-0 top-0 flex items-center justify-center pt-2 pointer-events-none">
          <span class="text-zinc-700 text-[length:var(--fs-2xs)] uppercase tracking-widest">{{ $t('rider.stagePlot.stageBack') }}</span>
        </div>

        <!-- Drop hint when empty -->
        <div
          v-if="modelValue.length === 0"
          class="absolute inset-0 flex items-center justify-center pointer-events-none"
        >
          <div class="text-center">
            <p class="text-zinc-600 text-sm">{{ $t('rider.stagePlot.dragFromPanel') }}</p>
          </div>
        </div>

        <!-- Placed member cards -->
        <div
          v-for="item in modelValue"
          :key="item.id"
          class="stage-member-card absolute"
          draggable="true"
          style="transform: translate(-50%, -50%); cursor: grab; z-index: 10;"
          :style="{ left: `${item.x}%`, top: `${item.y}%` }"
          @dragstart="onItemDragStart($event, item)"
        >
          <div
            class="relative w-24 flex flex-col items-center gap-1 px-2 py-2 rounded-card border shadow-lg"
            :class="[cardBorderClass(item), 'bg-zinc-900/95']"
          >
            <!-- Status dot -->
            <div class="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full border border-zinc-900" :class="statusClass(item)" />

            <!-- Overridden marker — this gig differs from the saved rig -->
            <div
              v-if="isOverridden(item)"
              class="absolute -top-1 -left-1 w-2.5 h-2.5 rounded-full border border-zinc-900 bg-amber-400"
              :title="$t('rider.stagePlot.changedForGig')"
            />

            <!-- Avatar -->
            <div
              class="w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold overflow-hidden flex-shrink-0"
              :class="cardAvatarClass(item)"
            >
              <img v-if="itemPhoto(item)" :src="itemPhoto(item)!" :alt="itemDisplayName(item)" class="w-full h-full object-cover" />
              <span v-else>{{ itemAvatar(item) }}</span>
            </div>

            <!-- Name -->
            <div class="text-[length:var(--fs-2xs)] font-medium text-white text-center leading-tight max-w-full truncate w-full">
              {{ itemDisplayName(item) }}
            </div>

            <!-- Instruments — the headline of the card in the member/instrument views -->
            <div
              v-if="(stageView === 'members' || stageView === 'instruments') && displayInstruments(item).length"
              class="flex flex-wrap items-center justify-center gap-1 text-zinc-100"
            >
              <InstrumentIcon
                v-for="inst in displayInstruments(item).slice(0, 3)"
                :key="inst.id"
                :type="inst.type"
                :size="stageView === 'instruments' ? 34 : 26"
                :title="inst.inferred ? $t('rider.stagePlot.fromProfile', { name: inst.label }) : inst.label"
                :class="inst.inferred ? 'opacity-40' : ''"
              />
              <span v-if="(item.instruments?.length ?? 0) > 3" class="text-[length:var(--fs-2xs)] text-zinc-400 self-end">
                +{{ (item.instruments?.length ?? 0) - 3 }}
              </span>
            </div>

            <!-- ── View-specific body ─────────────────────────────── -->

            <!-- members: completeness dots -->
            <template v-if="stageView === 'members'">
              <div class="flex gap-1 justify-center items-center">
                <span class="text-[length:var(--fs-2xs)] transition-opacity" :class="rigFor(item).inputs.length > 0 ? 'opacity-100' : 'opacity-20'" :title="$t('rider.stagePlot.signalChain')">🎙️</span>
                <span class="text-[length:var(--fs-2xs)] transition-opacity" :class="rigFor(item).monitors.length > 0 ? 'opacity-100' : 'opacity-20'" :title="$t('rider.stagePlot.views.monitor')">🔊</span>
                <span class="text-[length:var(--fs-2xs)] transition-opacity" :class="rigFor(item).power.outlets_needed > 0 ? 'opacity-100' : 'opacity-20'" :title="$t('rider.stagePlot.views.power')">⚡</span>
              </div>
              <div v-if="rigFor(item).wireless.length || backlineNeeded(item) || rigFor(item).foh_notes?.trim()" class="flex gap-1 justify-center">
                <span v-if="rigFor(item).wireless.length" class="text-[length:var(--fs-2xs)]" :title="$t('rider.stagePlot.views.wireless')">📡</span>
                <span v-if="backlineNeeded(item)" class="text-[length:var(--fs-2xs)]" :title="$t('rider.stagePlot.views.backline')">🥁</span>
                <span v-if="rigFor(item).foh_notes?.trim()" class="text-[length:var(--fs-2xs)]" :title="$t('rider.stagePlot.views.foh')">🎛️</span>
              </div>
            </template>

            <!-- instruments — names under the icons above -->
            <template v-else-if="stageView === 'instruments'">
              <div v-if="displayInstruments(item).length" class="w-full text-center leading-tight">
                <div
                  v-for="inst in displayInstruments(item).slice(0, 3)"
                  :key="inst.id"
                  class="text-[length:var(--fs-2xs)] truncate"
                  :class="instrumentClass(inst.inferred)"
                >{{ inst.label }}</div>
              </div>
              <div v-else class="text-[length:var(--fs-2xs)] text-zinc-600 text-center">—</div>
            </template>

            <!-- signal chain / inputs -->
            <template v-else-if="stageView === 'signal_chain'">
              <div v-if="rigFor(item).inputs.length" class="text-center">
                <div class="text-sm font-bold text-white">{{ rigFor(item).inputs.length }}</div>
                <div class="text-[length:var(--fs-2xs)] text-zinc-400">{{ $t('rider.stagePlot.chLabel') }} · {{ chainLabel(rigFor(item).signal_chain_type) }}</div>
              </div>
              <div v-else class="text-[length:var(--fs-2xs)] text-zinc-600 text-center">—</div>
            </template>

            <!-- monitor -->
            <template v-else-if="stageView === 'monitor'">
              <div v-if="rigFor(item).monitors.length" class="flex flex-col items-center gap-0.5">
                <div v-for="mon in rigFor(item).monitors.slice(0, 3)" :key="mon.id" class="text-[length:var(--fs-2xs)] text-zinc-300 truncate w-full text-center">
                  {{ mon.type === 'wedge' ? '🔊' : '🎧' }} {{ mon.label || (mon.type === 'wedge' ? $t('rider.stagePlot.wedge') : $t('rider.stagePlot.iem')) }}
                </div>
                <span v-if="rigFor(item).monitors.length > 3" class="text-[length:var(--fs-2xs)] text-zinc-500">+{{ rigFor(item).monitors.length - 3 }}</span>
              </div>
              <div v-else class="text-[length:var(--fs-2xs)] text-zinc-600 text-center">—</div>
            </template>

            <!-- wireless -->
            <template v-else-if="stageView === 'wireless'">
              <div v-if="rigFor(item).wireless.length" class="text-center">
                <div class="text-sm font-bold text-white">{{ rigFor(item).wireless.length }}</div>
                <div class="text-[length:var(--fs-2xs)] text-zinc-400">{{ $t('rider.stagePlot.units', rigFor(item).wireless.length) }}</div>
              </div>
              <div v-else class="text-[length:var(--fs-2xs)] text-zinc-600 text-center">—</div>
            </template>

            <!-- backline -->
            <template v-else-if="stageView === 'backline'">
              <div v-if="backlineNeeded(item)" class="text-center">
                <div
                  v-for="bl in rigFor(item).backline.filter(b => b.needed).slice(0, 2)"
                  :key="bl.id"
                  class="text-[length:var(--fs-2xs)] text-zinc-300 truncate w-full"
                >{{ bl.name || bl.category }}</div>
              </div>
              <div v-else class="text-[length:var(--fs-2xs)] text-zinc-600 text-center">—</div>
            </template>

            <!-- power -->
            <template v-else-if="stageView === 'power'">
              <div v-if="rigFor(item).power.outlets_needed > 0" class="text-center">
                <div class="text-sm font-bold text-white">{{ rigFor(item).power.outlets_needed }}</div>
                <div class="text-[length:var(--fs-2xs)] text-zinc-400">{{ $t('rider.stagePlot.outlets', rigFor(item).power.outlets_needed) }}</div>
              </div>
              <div v-else class="text-[length:var(--fs-2xs)] text-zinc-600 text-center">—</div>
            </template>

            <!-- FOH notes -->
            <template v-else-if="stageView === 'foh'">
              <div v-if="rigFor(item).foh_notes?.trim()" class="text-[length:var(--fs-2xs)] text-zinc-300 text-center line-clamp-3 leading-snug">
                {{ rigFor(item).foh_notes.trim() }}
              </div>
              <div v-else class="text-[length:var(--fs-2xs)] text-zinc-600 text-center">—</div>
            </template>

            <!-- Action buttons -->
            <div class="flex gap-1 mt-0.5">
              <button
                type="button"
                class="w-5 h-5 rounded flex items-center justify-center bg-zinc-700/80 hover:bg-zinc-600 text-zinc-300 hover:text-white transition-colors"
                :title="$t('rider.stagePlot.editConfiguration')"
                @click.stop="openModal(item.id)"
              >
                <svg class="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                </svg>
              </button>
              <button
                v-if="publicToken"
                type="button"
                class="w-5 h-5 rounded flex items-center justify-center bg-zinc-700/80 hover:bg-zinc-600 text-zinc-300 hover:text-white transition-colors"
                :title="$t('rider.stagePlot.qrTitle')"
                @click.stop="qrItemId = item.id"
              >
                <svg class="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <rect x="3" y="3" width="7" height="7" stroke-width="2" rx="1"/>
                  <rect x="14" y="3" width="7" height="7" stroke-width="2" rx="1"/>
                  <rect x="3" y="14" width="7" height="7" stroke-width="2" rx="1"/>
                  <path stroke-width="2" d="M14 14h2v2h-2zM18 14h3v2h-3zM14 18h3v3h-3zM19 19h2v2h-2z"/>
                </svg>
              </button>
              <button
                type="button"
                class="w-5 h-5 rounded flex items-center justify-center bg-zinc-700/80 hover:bg-red-700 text-zinc-300 hover:text-[#fff] transition-colors"
                :title="$t('rider.stagePlot.removeFromStage')"
                @click.stop="removeItem(item.id)"
              >
                <svg class="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- ── Incomplete profile warning dialog ──────────────────────────── -->
    <Teleport to="body">
      <div
        v-if="warnPending"
        class="fixed inset-0 z-50 flex items-center justify-center"
        style="background: var(--scrim)"
      >
        <div class="bg-zinc-900 border border-amber-700/50 rounded-card p-6 max-w-sm w-full mx-4 shadow-(--shadow-modal)">
          <div class="flex items-center gap-3 mb-4">
            <div class="w-10 h-10 rounded-full bg-amber-900/60 flex items-center justify-center flex-shrink-0">
              <svg class="w-5 h-5 text-amber-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
            </div>
            <div>
              <h3 class="font-semibold text-white text-sm">{{ $t('rider.stagePlot.incompleteTitle') }}</h3>
              <p class="text-xs text-zinc-400">{{ $t('rider.stagePlot.incompleteLead') }}</p>
            </div>
          </div>

          <ul class="space-y-1 mb-5">
            <li
              v-for="(w, i) in warnPending.warnings"
              :key="i"
              class="flex items-start gap-2 text-sm text-amber-300"
            >
              <span class="mt-0.5 text-amber-500">·</span> {{ w }}
            </li>
          </ul>

          <p class="text-xs text-zinc-400 mb-5">{{ $t('rider.stagePlot.incompleteAsk') }}</p>

          <div class="flex gap-2">
            <button
              type="button"
              class="flex-1 py-2 text-sm font-medium rounded-lg border border-zinc-600 text-zinc-300 hover:text-white transition-colors"
              @click="warnPending = null"
            >{{ $t('common.actions.cancel') }}</button>
            <button
              type="button"
              class="flex-1 py-2 text-sm font-semibold rounded-lg bg-amber-600 hover:bg-amber-500 text-[#fff] transition-colors"
              @click="confirmPlaceAnyway"
            >{{ $t('rider.stagePlot.placeAnyway') }}</button>
          </div>
        </div>
      </div>
    </Teleport>

    <!-- ── Member config modal ────────────────────────────────────────── -->
    <PlacementModal
      v-if="modalItem"
      :placement="modalItem"
      :member="modalMember"
      :temp-musician="modalTemp"
      :member-setups="modalSetups"
      :setups="setups"
      :promoting="promoting"
      :open="!!modalItemId"
      @update:placement="onModalUpdate"
      @promote="emit('promote', $event)"
      @close="modalItemId = null"
    />

    <!-- ── QR code modal ──────────────────────────────────────────────── -->
    <Teleport to="body">
      <div
        v-if="qrItemId"
        class="fixed inset-0 z-50 flex items-center justify-center"
        style="background: var(--scrim)"
        @click.self="qrItemId = null"
      >
        <div class="bg-zinc-900 border border-zinc-700 rounded-card p-6 w-72 flex flex-col items-center gap-4 shadow-(--shadow-modal)">
          <div class="text-sm font-semibold text-white">{{ $t('rider.stagePlot.qrModalTitle') }}</div>
          <img
            v-if="qrDataUrl"
            :src="qrDataUrl"
            :alt="$t('rider.stagePlot.qrAlt')"
            class="w-48 h-48 rounded-lg"
          />
          <div v-else class="w-48 h-48 rounded-lg bg-zinc-800 flex items-center justify-center text-zinc-500 text-xs">
            {{ $t('rider.stagePlot.qrGenerating') }}
          </div>
          <div class="w-full">
            <p class="text-[length:var(--fs-2xs)] text-zinc-400 text-center mb-1">{{ $t('rider.stagePlot.qrHint') }}</p>
            <div class="bg-zinc-800 rounded px-2 py-1.5 text-[length:var(--fs-2xs)] text-zinc-300 break-all text-center font-mono select-all">
              {{ riderPublicUrl }}
            </div>
          </div>
          <div class="flex gap-2 w-full">
            <a
              :href="riderPublicUrl"
              target="_blank"
              rel="noopener"
              class="flex-1 py-1.5 text-xs font-medium text-center rounded-lg border border-zinc-600 text-zinc-300 hover:text-white transition-colors"
            >{{ $t('rider.stagePlot.openLink') }}</a>
            <button
              type="button"
              class="flex-1 py-1.5 text-xs font-medium rounded-lg bg-zinc-700 hover:bg-zinc-600 text-white transition-colors"
              @click="qrItemId = null"
            >{{ $t('common.actions.close') }}</button>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>
