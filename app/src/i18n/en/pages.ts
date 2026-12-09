/**
 * The Page Configuration nav group: website modules, hero images and FAQs.
 *
 * These three screens configure what the *public* site shows rather than what
 * it contains, which is why they sit apart from the content areas. Every one
 * of them ends in "…after a rebuild", because none of it reaches a visitor
 * until the static build runs again.
 */
export default {
  modules: {
    contentLanguages: {
      title: 'Content languages',
      lead: 'The order you write in. The first language comes first in every form and its fields are required; the others are translations you can fill in later. This does not change which language the public site opens in.',
      primary: 'Written first',
      moveUp: 'Move {name} up',
      moveDown: 'Move {name} down',
      saveFailed: 'Could not save the language order',
    },
    title: 'Website Modules',
    lead: 'Drag rows to set the nav order. Order takes effect after a rebuild.',
    loadFailed: 'Failed to load modules. Check the API connection.',
    saveFailed: 'Could not save the module',
    live: 'Live',
    off: 'Off',
    enabled: 'Enabled',
    disabled: 'Disabled',
    /** Carries `{name}` — the module's display name. */
    editSettings: 'Edit {name} settings',
    customName: 'Custom name',
    chromeNote: 'This module is site chrome, not a page — it has no URL. Switching it off hides it from the public site.',
    welcome: {
      title: 'Welcome screen',
      lead: 'The card a first-time (or returning) visitor sees on arrival. The Enabled switch above is the master switch.',
      loadFailed: 'Could not load the welcome screen settings.',
      saved: 'Welcome screen saved',
      failed: 'That did not work. Please try again.',
      blocks: 'What it shows, in order',
      blocksHint: 'Untick a block to leave it out. Use the arrows to reorder.',
      block: { concerts: 'Upcoming gigs', news: 'Latest news', newsletter: 'Newsletter sign-up', account: 'Fan account' },
      /** Carries `{name}` - the block's name. */
      moveUp: 'Move {name} up',
      moveDown: 'Move {name} down',
      concertCount: 'Gigs to show',
      frequency: 'How often it returns',
      /** `{days}` is the number input. */
      frequencyInterval: 'Again after {days} days',
      reshowDays: 'Days before it shows again',
      frequencyOnce: 'Only once per visitor',
      campaign: 'Show again to everyone',
      campaignAsk: 'Show again to everyone?',
      confirm: 'Confirm',
      cancel: 'Cancel',
      campaignDone: 'Everyone will see the welcome screen again',
      campaignLast: 'Last pressed:',
      campaignNever: 'never',
      campaignHint: 'Ignores earlier dismissals, so every visitor sees the screen once more.',
      campaignRebuild: 'Visitors see it after the next rebuild of the public site.',
      geo: 'Nearby gigs',
      geoEnabled: 'Only promote gigs near the visitor',
      geoRadius: 'Radius (km)',
      farHideGigs: 'Far-away visitors: leave the gigs out',
      farNoScreen: 'Far-away visitors: skip the welcome screen',
      geoActive: 'Location lookup is active.',
      geoInactive: 'Inactive - no location database. The settings are saved and apply once one is installed.',
      save: 'Save welcome screen',
    },
    urlSlug: 'URL slug',
    // `{path}` is a <code> element, so this is an <i18n-t> keypath rather than
    // a parameter — a slot renders markup, an interpolation escapes it.
    slugHint: 'Lowercase letters, numbers and dashes. Leave empty to serve under {path}. Changing this moves the page — old links stop working.',
    fieldCount: '{n} field | {n} fields',
    pageCopy: 'Page copy',
    pageCopyHint: 'The greyed text in each box is what the site shows now. Type to replace it; leaving a box empty keeps the default for that language. Where there is no default at all, the other language’s text is used. Changes appear on the public site after a rebuild.',
    visibility: 'Section visibility',
    rebuildNote: 'Changes appear on the public site after a rebuild.',
    perPage: 'Items per page',
    contentWidth: 'Content width',
    contentWidthFull: 'Full width',
    contentWidthLimited: 'Limited width',
    contentWidthHelp: 'Limited caps the page content to the site’s reading width and centres it; backgrounds still run edge to edge. Show, release, member and shop item pages follow their section; news articles keep their own reading column.',
    perPageDefault: 'Default',
  },

  heroImages: {
    title: 'Hero Images',
    lead: 'Pictures shown behind a page’s title. With more than one active picture, one is chosen at random on each visit. A page with none of its own uses Main. Uploaded here directly — never from the photo gallery.',
    loadFailed: 'Could not load hero images.',
    empty: 'No pictures yet.',
    usesMain: 'This page uses the Main set.',
    noFile: 'no file',
    caption: 'Caption (optional)',
    moveEarlier: 'Move earlier',
    moveLater: 'Move later',
    active: 'Active',
    weight: 'How often',
    weightHint: 'Lower it for a picture you like less — it still shows, just more rarely.',
    weightNormal: 'Normal',
    weightOften: 'Often (75%)',
    weightSometimes: 'Sometimes (50%)',
    weightRarely: 'Rarely (25%)',
    weightVeryRarely: 'Very rarely (10%)',
    weightCustom: 'Custom ({n}%)',
    remove: 'Remove',
    uploading: 'Uploading…',
    upload: '+ Upload pictures',
    rebuildNote: 'The public site is static — hero changes appear after a rebuild.',
    // Scope list
    scopeMain: 'Main',
    scopeMainHint: 'Used by every page that has none of its own',
    scopeHome: 'Homepage',
    scopeOffHint: 'module currently switched off',
    // Summaries beside each scope
    noneSet: 'none set',
    inheritsMain: 'inherits Main',
    pictureCount: '{n} picture | {n} pictures',
    uploaded: '{n} picture uploaded | {n} pictures uploaded',
    uploadFailed: 'Upload failed',
    captionFailed: 'Could not save caption',
    updateFailed: 'Could not update',
    reorderFailed: 'Could not reorder',
    removed: 'Picture removed',
    removeFailed: 'Could not remove picture',
  },

  faqs: {
    title: 'FAQ',
    lead: 'Questions are grouped by the subpage they appear on. A page with no questions shows no FAQ block at all.',
    add: '+ Add question',
    loadFailed: 'Failed to load questions. Check the API connection.',
    newQuestion: 'New question',
    emptyGroup: 'No questions for this subpage yet. Add one and it will appear in an FAQ block at the bottom of that page.',
    untitled: '(untitled)',
    missingTranslations: 'Missing: {langs}',
    live: 'Live',
    draft: 'Draft',
    hideFromSite: 'Hide from the public site',
    showOnSite: 'Show on the public site',
    /** Both carry `{n}` — the row's position, which is what the icons sit beside. */
    editQuestion: 'Edit question {n}',
    deleteQuestion: 'Delete question {n}',
    added: 'Question added',
    saved: 'Question saved',
    saveFailed: 'Could not save the question',
    /** Stands in for the question when it has no text in either language. */
    thisQuestion: 'this question',
    /** Carries `{title}`. */
    deleteAsk: 'Delete “{title}”? This cannot be undone.',
    deleted: 'Question deleted',
    deleteFailed: 'Could not delete the question',
    // Editor
    /** Marks a subpage whose module is switched off, in the picker. */
    moduleOff: '(off)',
    subpage: 'Subpage',
    published: 'Published',
    question: 'Question',
    answer: 'Answer',
    editorHint: 'A question with only one language filled in still shows on the other — the public site falls back rather than rendering an empty row. Changes appear after a rebuild.',
  },

  /**
   * MODULE_VISIBILITY_SCHEMA's labels, keyed by `<module>.<field>`.
   *
   * They live here rather than in config/moduleSettings.ts because they are
   * form copy, not shape — the schema keeps the keys and the default, this
   * keeps the words.
   */
  visibility: {
    home: {
      show_marquee: 'Scrolling bar',
      show_marquee_help: 'The bar of scrolling text under the homepage hero. Edit its text under Page copy → Scrolling bar.',
    },
    about: {
      show_stats: 'Band in numbers',
      show_stats_help: 'The stats grid (monthly listeners, shows played, years on stage…) on the public About page. Still hidden automatically when there is nothing to show.',
      show_members: 'Band members',
      show_members_help: 'The line-up grid on the public About page.',
      show_timeline: 'Line-up timeline',
      show_timeline_help: 'The chart of who played what, and when, with albums and EPs marked — under the line-up on the public About page. Needs join dates on members, or a formation year.',
      member_pages: 'Member pages',
      member_pages_help: 'Give each member their own page, linked from their card in the line-up. Off: the card opens a details window instead and no member page is built. A member can still hide their own page from their profile.',
    },
  },
}
