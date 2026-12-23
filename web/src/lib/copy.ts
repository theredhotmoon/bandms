import {
  resolveCopy,
  resolveCountedCopy,
  CONTACT_COPY,
  MERCH_COPY,
  NEWSLETTER_COPY,
  POSTS_COPY,
  SITE_COPY,
  WELCOME_COPY,
  fillCopy,
  type CopyField,
  type CountedKeys,
  type ResolvedCopy,
} from '@bandms/site-copy'
import type { SiteConfig } from './cms'
import type { Locale } from '@/types/shared'
import { calendarNames } from './calendarNames'

/**
 * A module's copy for one locale: registry defaults overridden by whatever
 * the band saved in Website Modules. `module_config` is `{}` when the config
 * fails open, and a module absent from it has never saved a bag — both read
 * as "print the defaults", which is why the optional chain goes all the way.
 */
export function moduleCopy<F extends readonly CopyField[]>(
  siteConfig: SiteConfig,
  slug: string,
  fields: F,
  lang: string,
): ResolvedCopy<F> {
  const cfg = siteConfig.module_config?.[slug]
  return resolveCopy(fields, lang, cfg?.settings, cfg?.settings_fallback)
}

/**
 * A module's wording that depends on a count: `counted('clipsTitle',
 * clips.length)` prints "Video" over one clip and "Videos" over several,
 * `counted('photos', n)` the unit after a number ("1 photo", "2 zdjęcia",
 * "5 zdjęć"). The rule, and what the band's overrides do to it, is
 * `resolveCountedCopy()`.
 */
export function countedCopy<F extends readonly CopyField[]>(
  siteConfig: SiteConfig,
  slug: string,
  fields: F,
  lang: string,
): (key: CountedKeys<F>, count: number) => string {
  const cfg = siteConfig.module_config?.[slug]
  return (key, count) => resolveCountedCopy(fields, lang, key, count, cfg?.settings, cfg?.settings_fallback)
}

/**
 * Site-wide chrome strings — nav labels, the FAQ block, the 404 page. They
 * hang off the `site` row, which is chrome like `footer`: no route, no slug.
 */
export function siteCopy(siteConfig: SiteConfig, lang: string) {
  return moduleCopy(siteConfig, 'site', SITE_COPY, lang)
}

/**
 * What a list page needs for Website Modules → <module> → Items per page:
 * the batch size (null for "Default", show everything) and the site-wide
 * "Show more" label. Here rather than in showMore.ts, which islands import —
 * this pulls in the copy registry, which must stay out of client bundles.
 */
export function listPaging(siteConfig: SiteConfig, slug: string, lang: string): {
  perPage: number | null
  showMoreLabel: string
  showMoreLoading: string
  showMoreError: string
  listLoadError: string
  tryAgainLabel: string
} {
  const t = siteCopy(siteConfig, lang)
  return {
    perPage: siteConfig.module_config?.[slug]?.per_page ?? null,
    showMoreLabel: t.showMore,
    showMoreLoading: t.showMoreLoading,
    showMoreError: t.showMoreError,
    listLoadError: t.listLoadError,
    tryAgainLabel: t.tryAgain,
  }
}

/**
 * Props for `NewsletterSignup.vue`, which is embedded on three pages. The
 * form's own strings live on the `newsletter` module wherever the form is
 * rendered, so editing "Join the list" once changes every copy of the form —
 * only the heading and blurb around it belong to the host page.
 */
/**
 * The availability calendar's copy, from the Contact module. Shared because the
 * calendar is mounted on more than the contact page: the concerts page and the
 * homepage open it from their "Book us" button when no gigs are announced.
 */
export function availabilityCopy(siteConfig: SiteConfig, lang: Locale) {
  const t = moduleCopy(siteConfig, 'contact', CONTACT_COPY, lang)
  const calendar = calendarNames(lang)
  return {
    title: t.calTitle, subtitle: t.calSubtitle,
    open: t.calOpen, booked: t.calBooked, held: t.calHeld,
    request: t.calRequest, pickPrompt: t.calPickPrompt, close: t.calClose,
    prevMonth: t.calPrevMonth, nextMonth: t.calNextMonth,
    loadError: t.calLoadError, loading: t.calLoading,
    confirmTitle: t.calConfirmTitle, confirmBody: t.calConfirmBody,
    confirmYes: t.calConfirmYes, confirmNo: t.calConfirmNo,
    months: calendar.months, weekdays: calendar.weekdays,
  }
}

export function newsletterFormCopy(siteConfig: SiteConfig, lang: string) {
  const t = moduleCopy(siteConfig, 'newsletter', NEWSLETTER_COPY, lang)
  return {
    placeholder: t.placeholder,
    submitLabel: t.submit,
    sendingLabel: t.sending,
    doneLabel: t.done,
    errorLabel: t.error,
  }
}

/**
 * The welcome screen's copy, in the shape `WelcomeScreen.vue` takes. Mounted
 * by BaseLayout on every page, so the layout shapes it. `{band}` is filled
 * here; with no band name the placeholder is dropped rather than printed.
 */
export function welcomeCopy(siteConfig: SiteConfig, lang: string, bandName: string) {
  const t = moduleCopy(siteConfig, 'welcome', WELCOME_COPY, lang)
  return {
    heading: fillCopy(t.heading, { band: bandName }).trim(),
    intro: t.intro,
    gigsTitle: t.gigsTitle,
    gigsNearTitle: t.gigsNearTitle,
    newsTitle: t.newsTitle,
    newsletterTitle: t.newsletterTitle,
    newsletterBody: t.newsletterBody,
    newsletter: {
      placeholder: t.newsletterPlaceholder,
      submitLabel: t.newsletterSubmit,
      sendingLabel: t.newsletterSending,
      doneLabel: t.newsletterDone,
      errorLabel: t.newsletterError,
    },
    accountTitle: t.accountTitle,
    accountBody: t.accountBody,
    accountPlaceholder: t.accountPlaceholder,
    accountSubmit: t.accountSubmit,
    accountSending: t.accountSending,
    accountDone: t.accountDone,
    accountError: t.accountError,
    enter: t.enter,
    close: t.close,
  }
}

/** News copy in the shape the PostComments island takes (an island has no siteConfig). */
export function postCommentsCopy(siteConfig: SiteConfig, lang: string) {
  const t = moduleCopy(siteConfig, 'posts', POSTS_COPY, lang)
  return {
    title: t.commentsTitle, empty: t.commentsEmpty,
    signIn: {
      lead: t.commentsSignInLead, emailLabel: t.commentsEmailLabel,
      passwordLabel: t.commentsPasswordLabel, signIn: t.commentsSignIn, signingIn: t.commentsSigningIn,
      emailLinkInstead: t.commentsSendLink, sendingLink: t.commentsSendingLink, createAccount: t.commentsCreateAccount,
      createAccountSubmit: t.commentsCreateAccountSubmit, creatingAccount: t.commentsCreatingAccount, backToSignIn: t.commentsBackToSignIn,
      linkSent: t.commentsLinkSent, registerSent: t.commentsRegisterSent,
      loginFailed: t.commentsLoginFailed, loginLimit: t.commentsLoginLimit,
      passwordHint: t.commentsPasswordHint, failed: t.commentsSignInFailed,
      continueWith: t.commentsContinueWith, orDivider: t.commentsOrDivider,
    },
    nameLabel: t.commentsNameLabel, bodyLabel: t.commentsBodyLabel, submit: t.commentsSubmit,
    signedInAs: t.commentsSignedInAs, signOut: t.commentsSignOut,
    changeName: t.commentsChangeName, saveName: t.commentsSaveName,
    delete: t.commentsDelete, deleteConfirm: t.commentsDeleteConfirm,
    blocked: t.commentsBlocked, error: t.commentsError,
  }
}

/**
 * Merch-module copy in the shapes its islands take. The cart drawer and its
 * header icon are mounted by BaseLayout on every page, so they read the
 * module's copy from the layout rather than from a page that may not exist.
 */
export function merchCopy(siteConfig: SiteConfig, lang: string) {
  return moduleCopy(siteConfig, 'merch', MERCH_COPY, lang)
}

type MerchCopy = ResolvedCopy<typeof MERCH_COPY>

export function cartCopy(t: MerchCopy) {
  return {
    title: t.cartTitle,
    close: t.cartClose,
    decrease: t.cartDecrease,
    increase: t.cartIncrease,
    empty: t.cartEmpty,
    remove: t.remove,
    total: t.total,
    checkout: t.checkout,
    secureNote: t.secureNote,
    checkoutFailed: t.checkoutFailed,
  }
}

export function addToCartCopy(t: MerchCopy) {
  return {
    presale: t.presale,
    optionFallback: t.optionFallback,
    buyNow: t.buyNow,
    addToCart: t.addToCart,
    added: t.added,
    outOfStock: t.outOfStock,
    selectOption: t.selectOption,
    ships: t.ships,
  }
}

export function orderCopy(t: MerchCopy) {
  return {
    loading: t.orderLoading,
    title: t.orderTitle,
    unknown: t.orderUnknown,
    thanks: t.orderThanks,
    orderNumber: t.orderNumber,
    downloadTicket: t.downloadTicket,
    total: t.total,
    backToMerch: t.backToMerch,
  }
}
