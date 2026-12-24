import { defineCopy } from '../resolve'

/** The About page: bio column, stats band, line-up grid and press & booking. */
export const ABOUT_COPY = defineCopy([
  // ── Page header ─────────────────────────────────────────────────────
  {
    key: 'title', label: 'Page title', group: 'Page header', maxLength: 60,
    help: 'Shown as the H1 at the top of the page header.',
    defaults: { en: 'About', pl: 'O nas' },
  },
  {
    key: 'lead', label: 'Wording below title', group: 'Page header', type: 'textarea', maxLength: 400,
    help: 'Sits under the title in the page header.',
    defaults: {
      en: 'Six players, one upbeat. The story behind the band — and the people who make the room move.',
      pl: 'Sześciu muzyków, jeden upbeat. Historia zespołu — i ludzie, którzy rozruszają każdą salę.',
    },
  },

  // ── Bio ─────────────────────────────────────────────────────────────
  {
    key: 'formed', label: '"Formed" label', group: 'Biography', maxLength: 30,
    help: 'Before the formation year.',
    defaults: { en: 'Formed', pl: 'Powstali' },
  },
  {
    key: 'based', label: '"Based in" label', group: 'Biography', maxLength: 30,
    help: 'Before the hometown.',
    defaults: { en: 'Based in', pl: 'Z miasta' },
  },
  {
    key: 'forFans', label: '"For fans of" heading', group: 'Biography', maxLength: 40,
    help: 'Above the list of comparable artists.',
    defaults: { en: 'For fans of', pl: 'Dla fanów' },
  },
  {
    key: 'noBio', label: 'No biography yet', group: 'Biography', maxLength: 80,
    defaults: { en: 'Biography coming soon.', pl: 'Biografia wkrótce.' },
  },

  // ── Stats ───────────────────────────────────────────────────────────
  {
    key: 'stats', label: 'Heading', group: 'Band in numbers', maxLength: 60,
    defaults: { en: 'By the numbers', pl: 'W liczbach' },
  },
  {
    key: 'statMonthly', label: 'Monthly listeners label', group: 'Band in numbers', maxLength: 40,
    defaults: { en: 'Monthly listeners', pl: 'Słuchaczy mies.' },
  },
  {
    key: 'statInsta', label: 'Instagram label', group: 'Band in numbers', maxLength: 40,
    defaults: { en: 'Instagram', pl: 'Instagram' },
  },
  {
    key: 'statYoutube', label: 'YouTube label', group: 'Band in numbers', maxLength: 40,
    defaults: { en: 'YouTube', pl: 'YouTube' },
  },
  {
    key: 'statShows', label: 'Shows played label', group: 'Band in numbers', maxLength: 40,
    defaults: { en: 'Shows played', pl: 'Zagranych koncertów' },
  },
  {
    key: 'statShowsOne', label: 'Shows played label: when there is only one', group: 'Band in numbers', maxLength: 40,
    help: 'Shown in place of the field above when it stands over exactly one item.',
    defaults: { en: 'Show played', pl: 'Zagrany koncert' },
  },
  {
    key: 'statShowsFew', label: 'Shows played label: for 2, 3 or 4 (Polish)', group: 'Band in numbers', maxLength: 40,
    help: 'Polish has its own form for counts ending in 2, 3 or 4: "2 zdjęcia", but "5 zdjęć". English never uses this field.',
    defaults: { en: 'Shows played', pl: 'Zagrane koncerty' },
  },
  {
    key: 'statYears', label: 'Years on stage label', group: 'Band in numbers', maxLength: 40,
    defaults: { en: 'Years on stage', pl: 'Lat na scenie' },
  },
  {
    key: 'statYearsOne', label: 'Years on stage label: when there is only one', group: 'Band in numbers', maxLength: 40,
    help: 'Shown in place of the field above when it stands over exactly one item.',
    defaults: { en: 'Year on stage', pl: 'Rok na scenie' },
  },
  {
    key: 'statYearsFew', label: 'Years on stage label: for 2, 3 or 4 (Polish)', group: 'Band in numbers', maxLength: 40,
    help: 'Polish has its own form for counts ending in 2, 3 or 4: "2 zdjęcia", but "5 zdjęć". English never uses this field.',
    defaults: { en: 'Years on stage', pl: 'Lata na scenie' },
  },

  // ── Members ─────────────────────────────────────────────────────────
  {
    key: 'members', label: 'Heading', group: 'Band members', maxLength: 60,
    defaults: { en: 'The line-up', pl: 'Skład' },
  },
  {
    key: 'membersSub', label: 'Subtitle', group: 'Band members', maxLength: 200,
    defaults: { en: 'Tap a player to read their story.', pl: 'Kliknij muzyka, by poznać jego historię.' },
  },
  {
    key: 'membersEmpty', label: 'No members yet', group: 'Band members', maxLength: 80,
    defaults: { en: 'Line-up coming soon.', pl: 'Skład wkrótce.' },
  },
  {
    key: 'former', label: '"Past members" heading', group: 'Band members', maxLength: 40,
    defaults: { en: 'Past members', pl: 'Byli członkowie' },
  },
  {
    key: 'plays', label: '"Plays" label', group: 'Band members', maxLength: 30,
    help: 'Before the list of instruments in a member card.',
    defaults: { en: 'Plays', pl: 'Gra na' },
  },
  {
    key: 'view', label: '"View" button', group: 'Band members', maxLength: 30,
    defaults: { en: 'View', pl: 'Zobacz' },
  },
  {
    key: 'close', label: '"Close" button', group: 'Band members', maxLength: 30,
    defaults: { en: 'Close', pl: 'Zamknij' },
  },

  // ── Line-up timeline ────────────────────────────────────────────────
  {
    key: 'timeline', label: 'Heading', group: 'Line-up timeline', maxLength: 60,
    help: 'Above the timeline of who played what, and when.',
    defaults: { en: 'Members through the years', pl: 'Skład na przestrzeni lat' },
  },
  {
    key: 'timelineSub', label: 'Subtitle', group: 'Line-up timeline', maxLength: 200,
    defaults: {
      en: 'Every member, coloured by instrument, with our records marked along the way.',
      pl: 'Każdy członek zespołu w kolorze swojego instrumentu, z naszymi płytami po drodze.',
    },
  },
  {
    key: 'timelinePresent', label: '"Present" (still in the band)', group: 'Line-up timeline', maxLength: 30,
    help: 'Ends the years of a current member, as in "2015 – present".',
    defaults: { en: 'present', pl: 'obecnie' },
  },
  {
    key: 'timelineAlbums', label: 'Legend: albums', group: 'Line-up timeline', maxLength: 40,
    defaults: { en: 'Albums', pl: 'Albumy' },
  },
  {
    key: 'timelineEps', label: 'Legend: EPs', group: 'Line-up timeline', maxLength: 40,
    defaults: { en: 'EPs', pl: 'EP-ki' },
  },
  {
    key: 'timelineOther', label: 'Legend: no instrument set', group: 'Line-up timeline', maxLength: 40,
    help: 'For a member with no instrument on their profile.',
    defaults: { en: 'Other', pl: 'Inne' },
  },

  // ── Member page ─────────────────────────────────────────────────────
  // `memberPage` is retired: it labelled a "Full page" link inside the member
  // modal, gone since a card with a page links straight to it. A band that
  // customised it still holds that override in website_modules.settings, so
  // never reuse the key — a new field under it would print the stale text.
  {
    key: 'memberBack', label: 'Back link', group: 'Member page', maxLength: 40,
    defaults: { en: 'All members', pl: 'Wszyscy członkowie' },
  },
  {
    key: 'memberSince', label: 'Current member: joined', group: 'Member page', maxLength: 40,
    help: 'Takes {year}.',
    defaults: { en: 'In the band since {year}', pl: 'W zespole od {year}' },
  },
  {
    key: 'memberWas', label: 'Former member: years', group: 'Member page', maxLength: 40,
    help: 'Takes {from} and {to}.',
    defaults: { en: 'In the band {from}–{to}', pl: 'W zespole {from}–{to}' },
  },
  {
    key: 'memberGear', label: 'Instruments & gear heading', group: 'Member page', maxLength: 40,
    defaults: { en: 'Instruments & gear', pl: 'Instrumenty i sprzęt' },
  },
  {
    key: 'memberGearSoon', label: 'Instruments & gear: placeholder', group: 'Member page', maxLength: 120,
    help: 'Shown while the member has no gear listed in the admin.',
    defaults: { en: 'The full rig is coming soon.', pl: 'Pełna lista sprzętu już wkrótce.' },
  },
  {
    key: 'memberPhotos', label: 'Photos heading', group: 'Member page', maxLength: 40,
    help: 'Above the photos the member is tagged in. Hidden when there are none.',
    defaults: { en: 'Photos', pl: 'Zdjęcia' },
  },
  {
    key: 'memberPhotosOne', label: 'Photos heading: when there is only one', group: 'Member page', maxLength: 40,
    help: 'Shown in place of the field above when it stands over exactly one item.',
    defaults: { en: 'Photo', pl: 'Zdjęcie' },
  },
  {
    key: 'memberPhotoPrev', label: 'Photo viewer: "previous" label', group: 'Member page', maxLength: 40,
    defaults: { en: 'Previous photo', pl: 'Poprzednie zdjęcie' },
  },
  {
    key: 'memberPhotoNext', label: 'Photo viewer: "next" label', group: 'Member page', maxLength: 40,
    defaults: { en: 'Next photo', pl: 'Następne zdjęcie' },
  },
  {
    key: 'memberNews', label: 'News heading', group: 'Member page', maxLength: 40,
    help: 'Above the news linked to the member. Hidden when there is none.',
    defaults: { en: 'News', pl: 'Aktualności' },
  },
  {
    key: 'memberGigs', label: 'Gigs heading', group: 'Member page', maxLength: 40,
    help: 'Above the concerts the member played. Hidden when there are none.',
    defaults: { en: 'Gigs', pl: 'Koncerty' },
  },
  {
    key: 'memberGigsOne', label: 'Gigs heading: when there is only one', group: 'Member page', maxLength: 40,
    help: 'Shown in place of the field above when it stands over exactly one item.',
    defaults: { en: 'Gig', pl: 'Koncert' },
  },
  {
    key: 'memberClips', label: 'Videos heading', group: 'Member page', maxLength: 40,
    help: 'Above the videos the member appears in. Hidden when there are none.',
    defaults: { en: 'Videos', pl: 'Wideo' },
  },
  {
    key: 'memberClipsOne', label: 'Videos heading: when there is only one', group: 'Member page', maxLength: 40,
    help: 'Shown in place of the field above when it stands over exactly one item.',
    defaults: { en: 'Video', pl: 'Wideo' },
  },
  {
    key: 'memberReleases', label: 'Releases heading', group: 'Member page', maxLength: 40,
    help: 'Above the releases the member played on. Hidden when there are none.',
    defaults: { en: 'Discography', pl: 'Dyskografia' },
  },
  {
    key: 'memberPress', label: 'Press coverage heading', group: 'Member page', maxLength: 40,
    help: 'Above the articles about the member. Hidden when there are none.',
    defaults: { en: 'In the press', pl: 'W prasie' },
  },
  {
    key: 'memberFollow', label: 'Social links heading', group: 'Member page', maxLength: 40,
    defaults: { en: 'Follow', pl: 'Obserwuj' },
  },
  {
    key: 'memberShare', label: '"Share" button', group: 'Member page', maxLength: 30,
    defaults: { en: 'Share', pl: 'Udostępnij' },
  },
  {
    key: 'memberCopied', label: '"Link copied" confirmation', group: 'Member page', maxLength: 40,
    defaults: { en: 'Link copied', pl: 'Link skopiowany' },
  },

  // ── Press & booking ─────────────────────────────────────────────────
  {
    key: 'press', label: 'Heading', group: 'Press & booking', maxLength: 60,
    defaults: { en: 'Press & booking', pl: 'Prasa i booking' },
  },
  {
    key: 'pressSub', label: 'Subtitle', group: 'Press & booking', maxLength: 200,
    defaults: {
      en: 'Everything press and promoters need — in one place.',
      pl: 'Wszystko, czego potrzebuje prasa i organizatorzy — w jednym miejscu.',
    },
  },
  {
    key: 'epk', label: 'EPK card: title', group: 'Press & booking', maxLength: 60,
    defaults: { en: 'Press kit (EPK)', pl: 'Press kit (EPK)' },
  },
  {
    key: 'epkSub', label: 'EPK card: subtitle', group: 'Press & booking', maxLength: 100,
    defaults: { en: 'Bio, photos, stats & logos', pl: 'Bio, zdjęcia, statystyki i loga' },
  },
  {
    key: 'photos', label: 'Photos card: title', group: 'Press & booking', maxLength: 60,
    defaults: { en: 'Press photos', pl: 'Zdjęcia prasowe' },
  },
  {
    key: 'photosSub', label: 'Photos card: subtitle', group: 'Press & booking', maxLength: 100,
    defaults: { en: 'Hi-res, print-ready', pl: 'Hi-res, gotowe do druku' },
  },
  {
    key: 'open', label: '"Open" button', group: 'Press & booking', maxLength: 30,
    defaults: { en: 'Open', pl: 'Otwórz' },
  },
  {
    key: 'booking', label: 'Booking email label', group: 'Press & booking', maxLength: 30,
    defaults: { en: 'Booking', pl: 'Booking' },
  },
  {
    key: 'pressLabel', label: 'Press email label', group: 'Press & booking', maxLength: 30,
    defaults: { en: 'Press', pl: 'Prasa' },
  },
])
