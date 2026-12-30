<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { toast } from 'vue-sonner'
import AdminLayout from '@/components/admin/AdminLayout.vue'
import BandMemberForm from '@/components/admin/forms/BandMemberForm.vue'
import { useBandMembers } from '@/composables/useBandMembers'
import { useInstruments } from '@/composables/useInstruments'
import { useAuth } from '@/composables/useAuth'
import type { BandMember, BandMemberPayload } from '@bandms/rider-core'
import { reportSaveError } from '@/utils/formErrors'

const { t } = useI18n()
const { user } = useAuth()
const { query, update, uploadPhoto } = useBandMembers()
const { query: instrumentsQuery } = useInstruments()

const myMember = computed(() =>
  query.data.value?.find((m: BandMember) => m.id === user.value?.band_member_id) ?? null
)

const errors = ref<Record<string, string[]>>({})
const saving = ref(false)

async function handleSubmit(payload: BandMemberPayload) {
  if (!myMember.value) return
  errors.value = {}
  saving.value = true
  const id = myMember.value.id
  const photoFile = payload.photo_file ?? null
  const { photo_file: _, ...rest } = payload
  try {
    await update.mutateAsync({ id, payload: rest })
    if (photoFile) {
      await uploadPhoto.mutateAsync({ id, file: photoFile })
    }
    toast.success(t('band.myProfile.updated'))
  } catch (e) {
    reportSaveError(e, t('common.state.somethingWentWrong'), errors)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <AdminLayout>
    <div class="my-profile-shell">
      <div class="page-header">
        <div class="page-title">{{ $t('band.myProfile.title') }}</div>
        <div class="page-subtitle">{{ $t('band.myProfile.subtitle') }}</div>
      </div>

      <div v-if="query.isPending.value" class="state-msg">{{ $t('common.state.loading') }}</div>
      <div v-else-if="!myMember" class="state-msg">
        {{ $t('band.myProfile.notLinked') }}
      </div>
      <BandMemberForm
        v-else
        :initial="myMember"
        :loading="saving"
        :errors="errors"
        :available-instruments="instrumentsQuery.data.value ?? []"
        :instruments-loaded="instrumentsQuery.isSuccess.value"
        self-edit
        @submit="handleSubmit"
      />
    </div>
  </AdminLayout>
</template>

<style scoped>
.my-profile-shell {
  padding: 1.5rem;
  max-width: 52rem;
}
.page-header { margin-bottom: 1.5rem; }
.page-title    { font-size: var(--fs-lg); font-weight: 700; color: var(--c-e2e8f0); }
.page-subtitle { font-size: var(--fs-sm); color: var(--c-475569); margin-top: 0.25rem; }
.state-msg { padding: 2rem; color: var(--c-475569); font-size: var(--fs-base); }
</style>
