import { computed, type ComputedRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { countryName, countryOptions, type CodeOption } from '@/utils/contactCodes'
import { INTERNATIONAL } from '@/utils/promotion'
import { useUiLang } from './useUiLang'

/** What a Promotion group can be tagged with, named in the panel's language. */
export function usePromotionCountries(): {
  countryChoices: ComputedRef<CodeOption[]>
  countryLabel: (code: string) => string
} {
  const { t } = useI18n()
  const { uiLang } = useUiLang()

  const countryLabel = (code: string): string =>
    code === INTERNATIONAL ? t('content.promotion.countries.international') : countryName(code, uiLang.value) ?? code

  // International first: it is not a country, so the alphabet would hide it.
  const countryChoices = computed(() => [
    { code: INTERNATIONAL, label: countryLabel(INTERNATIONAL) },
    ...countryOptions(uiLang.value),
  ])

  return { countryChoices, countryLabel }
}
