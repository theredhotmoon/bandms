# Admin assistant

> Moved out of the root `CLAUDE.md` to keep it under the size limit.
> "Above"/"below" cross-references may point to another file in
> `docs/claude/` — see the index in `CLAUDE.md`.

## The admin assistant — Translate buttons and the provider layer

Every translated text field in the admin is one component,
`app/src/components/admin/forms/TranslatedField.vue` (input, textarea or rich
editor per content locale), and that component is the **only** place the
Translate button exists. **A new hand-rolled `.trans-row` block in a form is a
regression** — it would be a translated field with no button, no
content-language `required` rule and no per-row error. Slugs are the one
exception (`TranslatedSlugInput`). `TranslateFormButton` ("Translate empty
fields") takes a form's bags keyed by each field's `fieldKey`; keyed any other
way, its requests and the rows' spinners stop sharing one pending state.

**The source of a translation is the first *filled* locale in content order,
not the primary.** A Polish-first band's backlog is English-only records
written before the switch, where PL is the empty row; a primary-only rule
would hide the button on exactly those rows (`utils/translationSource.ts`).
An empty row fills on one click; a filled row needs a second click within 3 s
(`utils/translateButton.ts`); the answer lands only if the row still holds
what it held at click time; the form-level fill never writes over a filled
locale and skips rows already in flight.

**Unset means off, not disabled.** `ASSISTANT_TRANSLATOR` (`none`|`deepl`,
`config/assistant.php`) picks the driver and `DEEPL_API_KEY` is its key; a key
alone enables nothing, in production too. `GET /api/admin/assistant/capabilities`
reports what exists and the admin renders a button **only** for that — a
disabled control nobody can enable from the UI is a control pretending to be
one (the `ALWAYS_ON_MODULES` rule). CI has no key: Pest fakes `Http`, and
`e2e/tests/admin/assistant-translate.spec.ts` serves both endpoints through
`page.route`. A spec that reaches DeepL is a bug.

**Provider language codes live in the registry, not the driver.** DeepL wants
`EN-GB`/`EN-US` as a *target* and deprecates bare `EN`; a `['en' => 'EN-GB']`
map inside the driver would be an `'en'` literal outside the three registry
files, so `config/locales.php` carries `translation.deepl` per locale, read
through `Locales::translationCode()`. **DeepL takes the region for `target_lang`
only** — its `source_lang` list is bare languages — so the driver strips it for
the source. A faked HTTP layer cannot see provider-side validation: the first
real EN→PL call after a new key is worth watching once.

**One request per field, all-or-nothing per request.** The form-level fill
issues them in parallel so a slow or failed field leaves the others filled,
and no request nears the 50-item cap. Translations are cached by text for 30
days (`Cache`), so dev and E2E pointed at a real key cost no quota on repeats.
The block editors append `useId()` to their `fieldKey` (`post.block.text#…`)
because several blocks render the same field; phase 2's style-example
resolver must strip that suffix.

## Who may spend the tokens — per-user access and superadmins

`users` carries `is_superadmin`, `can_translate`, `can_enhance` (all default
`false`). `User::mayTranslate()` / `mayEnhance()` are the rule: a superadmin
always may; anyone else only what a superadmin switched on. **Enforced on the
server, twice**: `capabilities` is per user (provider configured AND allowed),
so the admin never renders ↔/✦ for a disabled user — and `translate` /
`rewrite` 403 on their own, because hiding a button saves no tokens from
someone calling the API by hand. Only a superadmin may send the three flags
to `POST`/`PUT /api/users` (anyone else gets a 403, not a silent drop), and
the last superadmin can be neither demoted nor deleted (422). Only an `admin`
can be a superadmin (anyone else never reaches the Users page), and leaving
`admin` counts as a demotion; a superadmin's own account — password, email,
role, existence — is a superadmin's business only, or a regular admin could
reset a superadmin's password and sign in as them. The count runs under a
row lock inside the write's transaction. The migration made every existing
admin a superadmin; the seeder and `bandms:create-admin` flag the first admin
themselves, because on a fresh database the backfill runs on an empty table. Assistant tests act through
`actingAsAssistantUser()` — `actingAsUser()` now has neither feature. The
Users page reads "am I a superadmin" from the users list, not the stored auth
user: a session from before this feature carries no flags.

## Phase 2 — the Enhance menu and `TextModel`

The second provider, `App\Assistant\Text\TextModel`, is deliberately not
`Translator`: DeepL translates better and cheaper; the text model rewrites
(`rewrite()`, the Enhance menu) and classifies (`structured()`, the phase-3
crawler's triage — implemented and tested now so the interface does not
change under code built on it). `ASSISTANT_TEXT_MODEL_DRIVER=anthropic` +
`ANTHROPIC_API_KEY` switch it on; model ids are config
(`ASSISTANT_TEXT_MODEL` for rewrites, `ASSISTANT_TRIAGE_MODEL` for triage),
never literals. The call goes through the official `anthropic-ai/sdk`
behind one seam, `MessagesGateway`; tests stub the gateway
(`tests/Support/StubMessagesGateway`) or bind `tests/Support/FakeTextModel`
over the interface — **nothing in CI reaches Anthropic**. Every call:
`maxTokens` 16 000 (thinking tokens count against it), effort `medium`,
adaptive thinking (omitted = default), the server-side refusal fallback
(`betas: server-side-fallback-2026-07-01`, `fallbacks: 'default'`), and no
prompt cache — the system prompt is under the cacheable minimum.

**Length is a contract.** The request carries the field's `maxLength`, the
prompt states it, and a result over it or a `max_tokens` stop is a 503 —
never a cut-off paragraph in the band's field, never text that Save would
422. `RewritePrompt`'s facts line is the first thing to read when touching
the prompt: every mode keeps names, dates, times, places, prices, URLs and
numbers verbatim. `StyleExamples` is the "write like us" map from a
`fieldKey` to that field's recent values (the `#uid` suffix stripped) — the
same map phase 3's outreach draft will use. `RewriteResult::clean()` strips
the quotes or "Here is…:" line the prompt forbids — guarded by the original
text, so a heading the band wrote ("Support acts:") or quotes they wrapped
their own text in stay — and `isUnsafeHtml()` (called by the controller)
refuses script-capable and embedding tags, script/data URLs and inline
handlers in HTML. Both reviews of this phase found the same thing twice:
"facts survive" is a rule for our own post-processing as much as for the
model, and the prompt must say the examples show the *voice only* — the
other concerts' dates and prices are not facts for this one. nginx's
`fastcgi_read_timeout` is 120 s and the SDK call times out at 110 s with one
retry, so a long `longer` rewrite is a 503 the admin can show, not a 504.

## Phase 3 — the crawler

`assistant:crawl` dispatches one `CrawlSourceJob` per enabled source that
has its key; a source is a class implementing `App\Assistant\Crawler\Source`,
registered in `AssistantServiceProvider` and listed in
`CrawlerSettings::SOURCES` (its default caps and the free-tier ceiling a cap
may be raised to). `CapLedger` counts queries per **Pacific** day from
`assistant_runs` — when Google's and YouTube's free quotas reset; counted on
the band's Warsaw clock, the 03:00 run and a manual one the evening before
land in one quota day and spend the cap twice. Findings upsert on
`(source, external_key)`; a re-crawl refreshes only the text — status, kind,
triage and a known country or lead type are never reset, so a dismissed
finding stays dismissed. Settings are one JSON row
(`site_settings.assistant_crawler`), superadmin-only, normalised on every
read; `assistant_findings` and `assistant_runs` are prod-only in
`scripts/prodsync/tables.py`, because a push resetting the run ledger would
let the next run spend the day's cap again.

**Two ways to say no in the inbox.** *Not now* snoozes one finding
(`status = snoozed`, `snoozed_until` = 1, 3 or 6 months on) and
`AssistantFinding::wakeSnoozed()` puts it back to `new`, stamping `woke_at`,
when the inbox, the dashboard widget or the digest next reads — there is no
scheduled job, so a missed run cannot leave one asleep. The digest counts
`woke_at` beside its usual clock, so a woken finding is in the next Monday
mail although it was triaged months before. *Wrong* dismisses it and, with its checkbox, blocks
its **site**: `SiteKey::for()` — a website's host (a block covers its
subdomains), but on a platform the *account* (`instagram.com/<name>`,
`reddit.com/r/<sub>`, a YouTube channel id), because blocking a host there
would block every account on Facebook. A URL with no readable account (a
post permalink, a Maps link, setlist.fm) has no site and offers no checkbox.
`CrawlSourceJob::upsert()` skips a *new* finding from a blocked site; rows it
already had are refreshed as before. `assistant_blocked_sites` is prod-only
too — a push must not unblock what the band blocked.

**Every credential travels in a header** (`X-Goog-Api-Key`, `x-api-key`,
`Authorization: Bearer`, basic auth for Reddit's token), never the URL: a
Guzzle connection error prints the full URL, and that text lands in
`assistant_runs.error`, which admins read. Sources throw plain exceptions
and leave the catch to `CrawlSourceJob`. The registry is a singleton inside
a long-running queue worker, so anything a source caches between calls (the
Reddit token) must carry its own expiry.

**Run now** (`POST /api/admin/assistant/run`, 2/min) goes through
`CrawlDispatcher`, the same path as the nightly command; the jobs check the
caps, so pressing it spends nothing twice. `GET /runs` adds `remaining`
(today's cap left) and `failing_runs` (failed in a row — three is the
inbox's banner).

**Triage** (`TriageFindingsJob`, queued by `assistant:triage` at 03:40 when a
text model is configured) sends new findings to the triage model in
batches of 20, at most 200 a night. Two kinds never reach it: a lead whose
name matches a venue, band or contact already on file (`triage.known`,
`similar_text` ≥ 85 on an ASCII-folded name) and a page another finding
already has (`triage.duplicate_of`, by `GoogleCseSource::normaliseUrl`).
A batch is written whole or not at all: an answer off-schema, or one that
skips a finding, fails the job and leaves the rows for the next night.

**Save as… creates through the record's own endpoint, then links.** The
inbox opens the usual quick-add (venue, band, contact) prefilled from the
finding; on success it calls `POST /findings/{id}/saved {type, id}`, which
marks the finding saved and stamps `source = assistant:<id>` on the record
when it has none. So validation lives in one place — a duplicate venue name
is that form's 422 — and a failed create leaves the finding `new`.

**The digest** (`assistant:digest`, Monday 08:00 Warsaw) mails what
`DigestBuilder` returns: findings triaged since `site_settings.assistant_last_digest_at`
(`triaged_at`, so one scored after a Monday reaches the next digest) scoring
≥ 50 — ten best leads by country, twenty mentions, five news; the first
digest covers one week. One mail per recipient.
Nothing new means no mail and no stamp, never an empty Monday. Recipients are
`digest_to`, else every superadmin — **not** `ADMIN_EMAIL`, which production
leaves blank on purpose. Without a text model *bound* (`NullTextModel` —
which a driver set without its key also gives) nothing is ever scored, so the
floor is dropped and `found_at` is the clock; `assistant:triage` makes the
same check and does not queue. The inbox link uses
`config('assistant.admin_path')` (`ADMIN_PATH`, now also passed to the
backend), so a relocated panel still gets a working link. `--preview` prints
the HTML and changes nothing.

**Adding a source** is one class implementing `Source`, registered in
`AssistantServiceProvider`, plus its entry in `CrawlerSettings::SOURCES`
(default caps and the free-tier ceiling) and its key list in
`CrawlerSettings::KEYS`. Sources are declared APIs and feeds — never a
scraper, never a page body.

**The dev stack does not crawl on its own** (`ASSISTANT_CRAWL_SCHEDULED=false`
in `docker-compose.yml`): dev and prod keep separate ledgers, so a real key in
both would spend each provider's cap twice. `assistant:crawl --source=…` by
hand still runs.

**The schedule lives in `bootstrap/app.php`'s `withSchedule()`, not in
`routes/console.php`.** That file runs on *every* boot — each test, each
queue job — while `withSchedule` runs only when the console app starts
(`schedule:work`, `schedule:list`). A test reading the schedule must call
`Artisan::all()` first, or `events()` is empty. The times are fixed (crawl
03:00, triage 03:40, digest Monday 08:00, Warsaw) so building the schedule
never reads the database.

**The backend suite runs with `memory_limit=1G` (`phpunit.xml`).** It holds on
to memory per test: `main` already needed 200–256 MB at 1830 tests, and the
crawler branch tipped it over php.ini's 256 MB, which surfaced as a fatal
"Allowed memory size exhausted" in whatever file happened to be loading
(`routes/api.php`, dompdf). That is a budget, not a leak fix — a test that
suddenly needs far more is still worth a look.

Design and plans: `docs/superpowers/specs/2026-10-29-admin-assistant-design.md`
(umbrella), `…/2026-10-30-assistant-enhance-design.md` + `plans/2026-10-30-assistant-enhance.md`
(this phase), `…/2026-10-30-assistant-crawler-design.md` +
`plans/2026-10-30-assistant-crawler.md` (phase 3).

## The assistant's inbox and crawler settings

*More → Assistant* (`AssistantInboxView`) lists what the crawler found:
`FindingsFilters` (kind tabs, country chips — both counted within the
other filter, so the numbers match the list), `FindingRow` (Open only for an
http(s) URL; `SaveAsMenu` on new leads), `RunStatusBar` (last run per
source, today's remaining cap, the failing banner, Run now). *Crawler
settings* (`AssistantSettingsView` → `CrawlerSettingsForm`) is
superadmin-only on the server; an admin gets a sentence, not a form.

**Save as… never writes the finding until the record exists.** It opens the
usual quick-add (`VenueQuickAdd`, `BandQuickAdd`, `AuthorQuickAdd` with
`hide-button` + their exposed `open()`, prefilled through each form's
`prefill` prop — ignored when editing), and only on `created` calls
`POST /findings/{id}/saved`. A failed link keeps the record in the view's
`pendingLinks`, and the row offers *Mark as saved* instead of a second
create. Prefill logic is `utils/findingPrefill.ts` (spec'd): a website comes
from triage's contacts or a Places result's own site, never a Maps page or
an article.
