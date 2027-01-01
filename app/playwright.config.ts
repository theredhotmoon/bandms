import { defineConfig, devices } from '@playwright/test'

// epk-versions/clips-surfaces publish EPK versions for real (epk-admin/epk-public
// below); band-profile-rider/epk-modal both write band_profiles.epk_tech_rider_id
// on the shared row (rider-link below). band-profile.spec.ts also touches that
// row: its whole-form Saves resend whatever epk_tech_rider_id the form loaded,
// which can stomp the rider specs' link mid-run or resend a deleted rider's id
// and 422 (band-profile-admin below). All five need to stay out of the
// parallel `chromium` pool.
const EPK_PUBLISHING_SPECS = [
  /epk-versions\.spec\.ts/,
  /clips-surfaces\.spec\.ts/,
  // Not an EPK spec, but it switches the releases module on and off as
  // clips-surfaces does, so it chains after it (videos-public below).
  /videos-page\.spec\.ts/,
  /epk-modal\.spec\.ts/,
  /band-profile-rider\.spec\.ts/,
  /band-profile\.spec\.ts/,
]

// about-section-visibility flips the About module's member pages and one
// member's opt-out, rebuilding the public site each time. The three specs that
// read that state run in their own project (member-pages-readers) and the
// writer chains after it (about-visibility), so the two never share a moment.
//
// Not `dependencies: ['chromium']`: Playwright runs a dependency project in
// full whatever files the command names, so asking for this one spec ran the
// entire suite — 16 minutes for six files, and the writer then skipped as
// "did not run" whenever anything unrelated in the pool failed.
//
// Member pages are built only while About's member_pages switch is on, and a
// prod-synced database may have it off. The readers therefore run behind
// member-pages-on, which turns it on for the run and has member-pages-off as
// its teardown, putting it back. Every spec that needs a built member page is
// a reader for that reason — the member-<section> specs included.
const MEMBER_PAGE_READERS = [
  /public[\\/]member-page\.spec\.ts/,
  /public[\\/]about\.spec\.ts/,
  /admin[\\/]member-public-page\.spec\.ts/,
  /public[\\/]member-(clips|gear|gigs|news|photos|press|releases|videos)\.spec\.ts/,
]
const ABOUT_VISIBILITY_SPEC = /about-section-visibility\.spec\.ts/
// Bakes Items per page into the served news and shows lists, which then hold
// six entries — hiding older posts and gigs that specs in the parallel pool
// look for. So it waits for the pool. The other chained projects (epk,
// rider-link, member pages, about-visibility) run beside it: none reads the
// news or shows list, and a rebuild they trigger bakes the same per_page.
// The cost: a failure anywhere in the pool reports this one as "did not run".
const LIST_PER_PAGE_SPEC = /list-per-page\.spec\.ts/
// Switches modules that the epk-public chain also switches: chained after it.
const ALBUM_LINKS_SPEC = /album-links\.spec\.ts/
// Both switch the photos module on for their run, as album-links does, so they
// chain after it, one by one: in the pool, one would turn the Gallery off
// under another.
const ALBUM_GALLERY_SPEC = /public[\\/]album-gallery\.spec\.ts/
const GALLERY_SPEC = /public[\\/]gallery\.spec\.ts/
// Both seed a catalogue and switch the releases module on for it
// (fixtures/releases.ts), so they chain after album-links, one by one.
const MUSIC_SPEC = /public[\\/]music\.spec\.ts/
const RELEASE_DETAIL_SPEC = /release-detail\.spec\.ts/
// Pins posts to the top of News, which a rebuild then bakes there — so it
// waits for the pool and for list-per-page, which asserts on that top post.
const POST_HIGHLIGHT_SPEC = /post-highlight\.spec\.ts/

// The welcome-screen admin spec writes the one welcome_settings row; the public
// spec (welcome-public) reads what it bakes, so they chain: admin, then public.
const WELCOME_ADMIN_SPEC = /admin[\\/]welcome-screen\.spec\.ts/
const WELCOME_PUBLIC_SPEC = /public[\\/]welcome-screen\.spec\.ts/
// Switches news comments off site-wide, which every other comment spec would
// trip over — so it runs alone and last: after the welcome chain and after
// every leaf in WELCOME_AFTER, so a chain added there is waited for too.
const COMMENTS_SWITCH_SPEC = /comments-switch\.spec\.ts/
// Every chain's final project. Both welcome specs stamp a campaign, so both
// wait for all of these; a new chain's leaf joins this list, or it can run
// while a stamped campaign re-arms its seeded visitors.
// Switches the homepage's scrolling bar off and on through a whole-form Save of
// the `home` module row, rebuilding the public site each time — a shared-row
// writer, so a single-file project of its own beside the pool (home-marquee).
const HOME_MARQUEE_SPEC = /home-marquee\.spec\.ts/
// Switches the public header's logo on and off and pins a logo on the shared
// band_profiles row, rebuilding each time: a single-file project (header-logo).
const HEADER_LOGO_SPEC = /header-logo\.spec\.ts/
const WELCOME_AFTER = ['post-highlight', 'about-visibility', 'rider-link-public', 'release-detail-public', 'gallery-public', 'home-marquee', 'header-logo']

export default defineConfig({
  testDir: './e2e/tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  /**
   * Two, not four — a smaller footprint, not a fix.
   *
   * Each worker costs a Chromium instance and a share of the Vite dev server's
   * heap, so halving them halves the peak. That is worth having: at four, a
   * busy machine fails two or three specs a run and a *different* set each
   * time, as 30-second timeouts and Chromium `GPU process launch failed`.
   *
   * But the failures are a symptom of the machine, not of the suite. Both
   * counts fall over when free RAM runs out — the dev server dies with
   * `FATAL ERROR: Zone Allocation failed - process out of memory`, which is the
   * OS refusing an allocation, not V8 hitting its heap cap. If that appears,
   * close some Chrome windows; no worker count survives it.
   *
   * Override per run when there is room: `pnpm test:e2e --workers=4`.
   */
  workers: process.env.CI ? 1 : 2,

  /**
   * Stop early locally, so a dead browser reads as a dead browser.
   *
   * When Chromium cannot start — Windows STATUS_DLL_INIT_FAILED, code
   * 3221225794, seen with ~7 GB of Chrome resident and under 2 GB physical
   * free — the first worker dies and every remaining spec is reported as
   * "worker process exited unexpectedly". A run in Sep 2026 produced 129 of
   * those in 60 seconds with 145 specs never started: a wall of red that looks
   * like 129 broken tests and is actually one broken process launch.
   *
   * Aborting at five keeps that signal legible. It costs nothing real: past
   * five genuine failures you are debugging, not gathering a full report.
   *
   * CI keeps 0 (unlimited) — there the complete list is the point, and CI is
   * not sharing a desktop with a browser.
   */
  maxFailures: process.env.CI ? 0 : 5,
  reporter: 'html',
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:5173',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'on-first-retry',
  },
  projects: [
    {
      name: 'setup',
      testMatch: /.*\.setup\.ts/,
      use: { storageState: undefined },
      // Runs once every project depending on 'setup' has finished — the only
      // safe moment to clear fixtures that are shared across parallel workers.
      teardown: 'cleanup',
    },
    {
      name: 'cleanup',
      testMatch: /.*\.teardown\.ts/,
      use: { storageState: undefined },
    },
    // Switches news comments on for the run and puts them back after: a
    // prod-synced database has them off, which fails every comment spec in the
    // pool with "Comments are closed". Off is comments-switch's to test.
    // Runs before the pool rather than as a dependency of single specs, so
    // naming one file still gets it — it is one GET when comments are on.
    {
      name: 'comments-on',
      testMatch: /setup[\\/]comments-on\.ts/,
      dependencies: ['setup'],
      teardown: 'comments-restore',
    },
    {
      name: 'comments-restore',
      testMatch: /setup[\\/]comments-restore\.ts/,
    },
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        storageState: 'e2e/.auth/admin.json',
      },
      dependencies: ['setup', 'comments-on'],
      testIgnore: [...EPK_PUBLISHING_SPECS, ...MEMBER_PAGE_READERS, ALBUM_LINKS_SPEC, ALBUM_GALLERY_SPEC, GALLERY_SPEC, MUSIC_SPEC, RELEASE_DETAIL_SPEC, ABOUT_VISIBILITY_SPEC, LIST_PER_PAGE_SPEC, POST_HIGHLIGHT_SPEC, WELCOME_ADMIN_SPEC, WELCOME_PUBLIC_SPEC, COMMENTS_SWITCH_SPEC, HOME_MARQUEE_SPEC, HEADER_LOGO_SPEC],
    },
    {
      name: 'home-marquee',
      testMatch: HOME_MARQUEE_SPEC,
      use: { ...devices['Desktop Chrome'], storageState: 'e2e/.auth/admin.json' },
      dependencies: ['setup'],
    },
    {
      name: 'header-logo',
      testMatch: HEADER_LOGO_SPEC,
      use: { ...devices['Desktop Chrome'], storageState: 'e2e/.auth/admin.json' },
      dependencies: ['setup'],
    },
    {
      name: 'welcome-admin',
      testMatch: WELCOME_ADMIN_SPEC,
      use: { ...devices['Desktop Chrome'], storageState: 'e2e/.auth/admin.json' },
      // Last in the run, like welcome-public: it presses *Show to everyone now*,
      // and a new campaign makes every other spec's seeded visitor (see
      // fixtures/visitor.ts) due for the welcome screen whenever the module is
      // on — as it is on a prod-synced DB. Both specs restore it in afterAll.
      dependencies: WELCOME_AFTER,
    },
    {
      name: 'welcome-public',
      testMatch: WELCOME_PUBLIC_SPEC,
      use: { ...devices['Desktop Chrome'], storageState: 'e2e/.auth/admin.json' },
      // Last in the run, after welcome-admin: it enables the module and stamps a
      // new campaign, which makes every other spec's seeded visitor due for the
      // welcome screen. So it waits for every chain's final project too.
      dependencies: ['welcome-admin', ...WELCOME_AFTER],
    },
    {
      name: 'comments-switch',
      testMatch: COMMENTS_SWITCH_SPEC,
      use: { ...devices['Desktop Chrome'], storageState: 'e2e/.auth/admin.json' },
      // comments-on too, directly: its teardown must wait for this spec, which
      // puts the switch back to on, not to the band's setting.
      dependencies: ['welcome-public', 'comments-on', ...WELCOME_AFTER],
    },
    {
      name: 'list-per-page',
      testMatch: LIST_PER_PAGE_SPEC,
      use: { ...devices['Desktop Chrome'], storageState: 'e2e/.auth/admin.json' },
      dependencies: ['chromium'],
    },
    {
      name: 'post-highlight',
      testMatch: POST_HIGHLIGHT_SPEC,
      use: { ...devices['Desktop Chrome'], storageState: 'e2e/.auth/admin.json' },
      dependencies: ['list-per-page'],
    },
    // The readers run beside the main pool (they only read member state, and
    // member-public-page seeds and deletes its own member); the writer waits
    // for them. See MEMBER_PAGE_READERS above.
    // Turns member_pages on for the readers (and the writer after them) and
    // puts it back once both are done. See MEMBER_PAGE_READERS above.
    {
      name: 'member-pages-on',
      testMatch: /setup[\\/]member-pages-on\.ts/,
      dependencies: ['setup'],
      teardown: 'member-pages-off',
    },
    {
      name: 'member-pages-off',
      testMatch: /setup[\\/]member-pages-off\.ts/,
    },
    {
      name: 'member-pages-readers',
      testMatch: MEMBER_PAGE_READERS,
      use: { ...devices['Desktop Chrome'], storageState: 'e2e/.auth/admin.json' },
      dependencies: ['member-pages-on'],
    },
    {
      name: 'about-visibility',
      testMatch: ABOUT_VISIBILITY_SPEC,
      use: { ...devices['Desktop Chrome'], storageState: 'e2e/.auth/admin.json' },
      // member-pages-on directly too, not only through the readers: a teardown
      // waits for the projects that depend on its setup, and this writer must
      // finish before member-pages-off restores the switch.
      dependencies: ['member-pages-readers', 'member-pages-on'],
    },
    // The two specs that publish EPK versions for real cannot share a moment:
    // /epk serves whichever version is live, and each asserts on its own. A
    // dependency chain runs them one after the other, alongside the rest of
    // the suite. If epk-versions fails, clips-surfaces is reported "did not
    // run" rather than failing on a half-restored state.
    {
      name: 'epk-admin',
      testMatch: /epk-versions\.spec\.ts/,
      use: { ...devices['Desktop Chrome'], storageState: 'e2e/.auth/admin.json' },
      dependencies: ['setup'],
    },
    {
      name: 'epk-public',
      testMatch: /clips-surfaces\.spec\.ts/,
      use: { ...devices['Desktop Chrome'], storageState: 'e2e/.auth/admin.json' },
      dependencies: ['epk-admin'],
    },
    // videos-page switches the videos and releases modules on for its run and
    // back off after, as clips-surfaces does for releases — run in parallel,
    // one would switch a module off under the other. Chained after it.
    {
      name: 'videos-public',
      testMatch: /videos-page\.spec\.ts/,
      use: { ...devices['Desktop Chrome'], storageState: 'e2e/.auth/admin.json' },
      dependencies: ['epk-public'],
    },
    // album-links switches the photos, posts, concerts, releases and merch
    // modules on for its run and back off after — releases and merch are
    // the ones clips-surfaces and videos-page switch too. Chained after them.
    {
      name: 'album-links',
      testMatch: ALBUM_LINKS_SPEC,
      use: { ...devices['Desktop Chrome'], storageState: 'e2e/.auth/admin.json' },
      dependencies: ['videos-public'],
    },
    {
      name: 'album-gallery',
      testMatch: ALBUM_GALLERY_SPEC,
      use: { ...devices['Desktop Chrome'], storageState: 'e2e/.auth/admin.json' },
      dependencies: ['album-links'],
    },
    {
      name: 'gallery-public',
      testMatch: GALLERY_SPEC,
      use: { ...devices['Desktop Chrome'], storageState: 'e2e/.auth/admin.json' },
      dependencies: ['album-gallery'],
    },
    // To run one of these alone, add `--no-deps` (after one normal run has
    // signed in): each seeds and cleans up for itself, and the chain in front
    // is only there to keep the module switch from being shared.
    {
      name: 'music-public',
      testMatch: MUSIC_SPEC,
      use: { ...devices['Desktop Chrome'], storageState: 'e2e/.auth/admin.json' },
      dependencies: ['album-links'],
    },
    {
      name: 'release-detail-public',
      testMatch: RELEASE_DETAIL_SPEC,
      use: { ...devices['Desktop Chrome'], storageState: 'e2e/.auth/admin.json' },
      dependencies: ['music-public'],
    },
    // band-profile.spec.ts performs several whole-form Saves against the same
    // band_profiles row the rider specs link, each resending whatever
    // epk_tech_rider_id the form loaded — a race with rider-link-admin/-public
    // if it ran in the parallel pool. Chained after epk-public and before the
    // rider specs, the same shape as everything else here.
    {
      name: 'band-profile-admin',
      testMatch: /band-profile\.spec\.ts/,
      use: { ...devices['Desktop Chrome'], storageState: 'e2e/.auth/admin.json' },
      dependencies: ['epk-public'],
    },
    // Both of these write band_profiles.epk_tech_rider_id and the public one
    // waits on a site rebuild in between, so they cannot share a moment with
    // each other either. A single project matching both files was tried
    // first (testMatch: [bandProfileRider, epkModal] with fullyParallel:
    // false) and does NOT serialise them: fullyParallel only governs tests
    // *within* one file, so with the default 2 workers Playwright still ran
    // the two files in different workers at the same time — reproducing
    // exactly the race this split exists to prevent (a form save in one spec
    // landed between the other spec's version-publish and its own link PUT,
    // tripping "Only a rider with a published version can be linked"). Two
    // single-file projects chained by `dependencies`, the same shape as
    // epk-admin/epk-public above, is what actually guarantees one file runs
    // at a time.
    {
      name: 'rider-link-admin',
      testMatch: /band-profile-rider\.spec\.ts/,
      use: { ...devices['Desktop Chrome'], storageState: 'e2e/.auth/admin.json' },
      dependencies: ['band-profile-admin'],
    },
    {
      name: 'rider-link-public',
      testMatch: /epk-modal\.spec\.ts/,
      use: { ...devices['Desktop Chrome'], storageState: 'e2e/.auth/admin.json' },
      dependencies: ['rider-link-admin'],
    },
  ],
  webServer: {
    command: 'pnpm dev',
    url: 'http://localhost:5173',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
})
