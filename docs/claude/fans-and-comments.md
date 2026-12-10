# Fans and comments

> Moved out of the root `CLAUDE.md` to keep it under the size limit.
> "Above"/"below" cross-references may point to another file in
> `docs/claude/` — see the index in `CLAUDE.md`.

## Fan sign-in — email is proven first, the password second

A fan signs in with the emailed link or with email + password. **Sessions live
in `fan_sessions`**, keyed by the SHA-256 of the token (a database leak hands
out nothing). They last 180 days *of use*: `config/fan_auth.php`
`session_days`, slid forward on use but written at most once a day.
`App\Support\FanSession` is the one answer to "who is this request" —
`FanAuth` and the public comments list both go through it.

**Sessions used to be 30-day cache entries (`fan_session:{token}`).**
`FanSession::migrateLegacy()` still honours one on first use and moves it into
the table, so deploying signed nobody out. It can be **deleted 30 days after
this shipped (2026-11-24)**, when every legacy entry has expired. The migrated
row is **backdated** 30 days: stamped "now" it would look like a link opened a
moment ago, and (below) could change a password without the current one.
`fan_legacy_revoked:{id}` (31 days) is how a password change signs out a
fan's legacy sessions too, since they are not rows to delete. The marker is
written **before** the rows are deleted and read again after a legacy row is
inserted, so a session moving at that moment cannot survive the change.

**Two addresses are the same only when `FanEmail::same()` says so — MySQL's
answer does not count.** `fan_accounts.email`, `orders.email` and
`tickets.holder_email` are `utf8mb4_unicode_ci`: `á` equals `a`, a control or
zero-width character equals nothing. Whoever owns `gmáil.com` can receive mail
at `victim@gmáil.com`, which the database calls equal to `victim@gmail.com` —
and a session shows its address's orders and tickets. So:

- **Magic-link and register take printable ASCII only** (`FanEmail::rules()`);
  login answers any other address with the ordinary `login_failed`.
- **Every lookup is `FanAccount::findByEmail()`** (or `findOrCreateByEmail()`),
  which drops a row that is not exactly equal; a raw `where('email', …)` on
  these columns brings back both the read and the bypass of the login limit,
  which is counted per spelling. When a lookalike holds the unique key, the
  request is answered as usual, nothing is mailed and the log names the fan id.
- `/fan/tickets` and `/fan/orders` filter the query's rows again, and a
  transfer compares owner and recipient the same way. Checkout keeps the
  address **as typed**, so a plain `===` refuses a buyer who typed capitals.
- `normalise()` lowercases ASCII only: `mb_strtolower()` folds the Kelvin sign
  into "k".

SQLite compares bytes, so `FanEmailTest` gives those columns a collation that
folds as MySQL's does; without that, these tests pass on broken code.

**The email is proven before the password is trusted.** `POST
/api/fan/auth/register` never signs anyone in and never sets anything: it
hashes the password and parks it, with the claim hash, in the link's
`FanMagicToken`; `verifyMagicLink` applies it. It answers identically for a
known and an unknown address, and `login` does too — a wrong password, no
account and no password all return `login_failed`, and a miss hashes against
`DUMMY_HASH` so it costs the same time. **That hash is fixed at bcrypt cost
12: changing `BCRYPT_ROUNDS` means regenerating it**, or a miss turns visibly
faster than a hit. Ten failures per address per 15 minutes is a 429
(`login_limit`). `current_password` has the same limit **per fan id**
(`fan-current-password:{id}`, cleared by a change), or a stolen session would
be a way to guess the password. It answers with the same code and its own
sentence. Only a wrong guess counts, not a missing one, and a fresh link
session (below) never reaches it.

**A password is checked and acted on under one row lock.** `setPassword` re-reads
the fan and the session inside its transaction before it decides, and `login`
opens its session only if the hash it verified is still the one stored;
otherwise a session could be opened on, or a password set over, a change that
landed in between. The mail goes out after the commit. **Both transactions are
retried (3 attempts) and so may run twice**: two fans signing in at once can
deadlock, because `FanSession::open()`'s delete of expired rows holds a gap lock
until its insert. Nothing that would double belongs inside — no mail, no
`RateLimiter::hit`; `setPassword`'s closure returns an outcome and acts on it
after. `rerunTransactions()` (`tests/Pest.php`) plays the retry, because the
suite's own outer transaction stops Laravel from doing it.

**The claim stops planting a password on someone else's account.** Without it,
anyone could register `victim@x.com` with a password they chose, and when the
victim opened the mail their account would carry the attacker's password. The
browser that registers keeps a random value under `fan_claim`, sends only its
SHA-256, and presents the value when the link is opened; a mismatch signs the
fan in and leaves the password unset (and only onto an account with none —
the conditional `UPDATE` is the check). **The consequence is deliberate:
register on a laptop, open the mail on a phone, and you are signed in with no
password.** `fan_claim` is one key mirrored by `web/src/lib/fanAuth.ts` and
`app/src/utils/fanClaim.ts`; keep them in step. Do not trust the URL for it.
A second registration replaces the claim, so only the newest mail can set its
password — unless the server **refuses** it: nothing was mailed, so
`withNewClaim()` (both apps) puts the earlier claim back. No answer, or a
gateway's 502/504, means a mail may have gone out, and the new claim stays (our
own 503, mail not sent, is a refusal). `/account` takes the claim before
the exchange and puts it back after anything but a success or a 401
(`linkWasRefused()`): a throttle, a 5xx, a page that is not JSON or no answer
may leave the link good.

**A provider button borrows the claim, and gives it back.** It makes a claim of
its own (`newProviderClaim()`, both apps) and puts the one it replaced aside
under `fan_claim_kept`, as `{own, earlier}`; a second press keeps the first
press's `earlier`. `/account` settles it: `auth_notice=confirm_email` drops it
(a mail now waits on the button's claim), and so does an exchange that set a
password or linked an identity; `auth_error`, a 401, and an exchange that did
neither put `earlier` back. It only ever goes back over `own`, so a claim made
since is never replaced.

**A `link` session under 15 minutes old may change the password without the
current one.** That *is* forgot-password: opening the mailed link proves the
mailbox. It is why a session records the **method its token carried**
(`FanSession::METHODS`) and why `created_at` must stay honest — see the
backdating above. `FanPayload::needsCurrent()` is the one rule, served as
`password_needs_current`. A password change signs out **every other session**
and emails the fan (`FanPassword::notify()`); a mail failure never fails it.

`FanPassword` is the one definition of the rules (8+ characters, **72 bytes**
max — bcrypt ignores the rest, and "ż" is two bytes, so going over has its own
sentence rather than a character count — and no NUL byte, which it refuses to
hash); `FanEmail` is the one definition of the address.
`FanMagicToken` is the one reader of `fan_magic:{token}`; a
token mailed before it carried an array holds a bare id and still works.

**The stored fan in `localStorage` is stale by design** (`password_needs_current`
flips with the clock; fans stored before this have neither flag), so `/account`
refetches `/api/fan/me` before showing the password form. Any answer carries
the token it was asked with, and **a late answer for an old token is
ignored**: it must not rewrite, or sign out, a newer session. The password
form and the comments island's profile and write requests go through an
`asSession()` helper for that (`FanSignInOptions.vue`;
`web/src/lib/comments.ts`). The rest have their own guard:

- **The fan's ticket and order lists** are `fanListQuery()`
  (`app/src/utils/fanQueries.ts`): keyed by the fan **id** (a token in a query
  key shows in the devtools) and asked with the token taken when the key was
  built. `setSession()` drops every fan list when the token changes, and the
  lists and the options section are keyed by the token, so a new session loads
  its own. A ticket transfer has no guard of its own: it is sent with the token
  of the moment, and its answer lands in the list it was sent from, which is
  gone once the session changes. `useFanNotices` clears the page's one-off
  messages the same way.
- **The comment list** goes through `commentListLoader()`
  (`web/src/lib/commentList.ts`): only the newest load applies, and an answer
  older than the session, or than a comment posted, deleted or renamed here, is
  asked for again. A new local change to the list must call `list.changed()`.
- **Unsent text under a post** goes on an explicit sign-out. A lapsed session (a
  401) keeps it for the fan who wrote it, and it is cleared if another signs in.

Test ids differ by surface: `fan-signin-*` on the public site
(`FanSignIn.vue`), `fan-login-*` on `/account`. E2E gets a fan from
`php artisan e2e:seed-fan-session --password=…`; without it the account is
link-only.

## Google and Facebook — a provider's word about an address is not proof

`FanSocialAuthController` (Socialite, stateless), `FanProviders`,
`FanIdentity` (`fan_identities`, unique on provider + provider user id). The
buttons are `ProviderButtons.vue` (under a post) and `FanProviderButtons.vue`
(`/account`); both are plain links to
`/api/fan/auth/{provider}/redirect`, so a middle click works, and a plain left
click first makes this browser's claim (below) and adds `claim_hash`.

**Which provider vouches for an address is config**
(`config('fan_auth.providers.<p>.trust_email')`), because an email here opens
tickets and orders:

| Provider | Vouches? | Why |
|---|---|---|
| Google | only for `@gmail.com` / `@googlemail.com`, or when the address's domain equals the account's `hd` claim, **and** `email_verified` is true | `email_verified` alone means "proven once": a Google account can be made on any address and keeps saying verified after the mailbox changed hands or its domain was sold |
| Facebook | never | Meta does not promise the address it returns is verified |

An address that is not vouched for takes the **mail path**: the fan is mailed
the usual sign-in link and lands on `/account?auth_notice=confirm_email`. So a
fan's *first* Facebook sign-in costs one mail click; later ones are instant,
because the identity is then linked. Flipping Facebook to `trust_email => true`
removes that click and lets anyone whose Facebook account carries your address
into your account — the band's call, not a default.

- **The state cookie plus the cache entry is the login-CSRF defence.** Socialite
  runs stateless and checks no `state` of its own. `redirect` stores
  `{provider, return_to, lang, claim_hash}` in the cache under a random state
  (10 min) and sets the same value in an HttpOnly `fan_oauth_state` cookie scoped to
  `/api/fan/auth`; the callback requires both, single use, **before** it calls
  `user()`. Drop that and anyone can sign a visitor in as themselves.
- **`setScopes()`, not `scopes()`.** `scopes()` merges into the driver's
  defaults and kept Google's `profile`; `setScopes()` replaces them (Google
  `openid email`, Facebook `email`).
- **A parked identity needs the claim**, exactly like a parked password. On the
  mail path the identity rides the link's token with the browser's
  `claim_hash`, and `verifyMagicLink` links it only when the exchange presents
  the matching claim. Otherwise an attacker whose Facebook account carries your
  address presses the button and you click a routine-looking mail. The notice
  therefore says to open the link in this browser, and a fan who opens mail on
  another device gets the sign-in with nothing linked.
- **An identity is never re-pointed.** `FanIdentity::linkTo()` returns the
  existing row when one holds the provider id, and the caller signs in as
  *that* fan; a second callback racing the first lands on the same row. A linked
  identity signs in as its fan whatever address the provider reports today.
- **The callback is always a 302 to `/account`**, never JSON: a person arrives
  from Google or Facebook, so every failure is `?auth_error=cancelled|no_email|failed`
  and nothing escapes as an exception, from the redirect either (the log gets
  the exception class, plus the provider's HTTP status and its OAuth `error`
  code when that is a plain `[a-z_]` word — never the message or the rest of
  the answer, which can hold a token or an address). **Both legs' limiters answer with
  the same redirect** rather than the framework's JSON 429:
  `fan-social-redirect` (20/min per IP) and `fan-social-callback` (60/min, a
  backstop behind it) are named limiters with a bucket each.
  `FanAccountView` shows the message, drops it from the URL together with the
  `#_=_` Facebook appends, and settles the claim (above). The message outlives
  a stored session that turns out to have lapsed; a new session, a sign-out or
  another sign-in attempt clears it.
- **`/account`'s buttons send `lang` only when the fan chose it**
  (`chosenFanLocale()`): it comes back as `?lang=`, which `useFanLocale` stores
  as a choice. The public site's is the page's own language, which is one.
- **The callback clears the state cookie only when it is its own.** A browser
  has one such cookie, so a second tab's sign-in replaces it; clearing it
  because the *first* tab's return failed would kill the second. The returned
  state's cache entry is spent either way.
- **No key, no button — read at runtime, nothing baked.** `GET /api/fan/auth/providers`
  lists only providers whose `services.<p>.client_id` and `client_secret` are
  both set, and both UIs fetch it when a signed-out form shows. A key added
  later needs no site rebuild; a failed request means no buttons and a
  working password form. The redirect of an unconfigured provider is
  `/account?auth_error=failed`; only a provider name the route constraint does
  not know is a 404.
- **Redirect URIs derive from `FRONTEND_URL`** (`services.<p>.redirect`,
  `…/api/fan/auth/{provider}/callback`; Caddy already sends `/api/*` to the
  backend). A wrong `FRONTEND_URL` is a provider error page, not a code bug.
- **`services.google` and `services.facebook` are shared.** The crawler
  (`api_key`, `cse_id`) and the Facebook page sync (`app_id`, `page_access_token`,
  …) already live under those keys; fan sign-in only adds `client_id`,
  `client_secret`, `redirect` and `guzzle` (the timeouts) beside them. A second `'facebook' => [...]`
  entry in `config/services.php` silently *replaces* the first — it happened
  while this was built, and nothing errored. Add keys inside the existing array.
- **What we keep:** the email address and the provider's account id
  (`fan_identities`). Never the provider's display name, photo or friends — a
  new account's `name` is the email's local part and the first comment still
  asks for a display name. `FanIdentity` is on `ActivityRecorder::PERSONAL`
  (field names only). The privacy copy says so (`socialSignInBody`).
- E2E: `e2e/tests/public/fan-social-login.spec.ts` serves the provider list
  through `page.route` and stubs the redirect; **nothing reaches a provider and
  the dev stack has no keys**.

## News comments are read and written at runtime — nothing about them is baked

A signed-in fan comments under a news post; the comment is public at once, in
a flat list. `post_comments` (`PostCommentController`, moderation in
`AdminCommentController`), rendered by the `PostComments.vue` island that
`PostDetail.astro` mounts in `#comments`.

**The build never fetches comments.** The island calls
`GET /api/posts/{post}/comments` in the browser, so a comment, a hide, a
delete or a block needs no rebuild and marks nothing dirty. The one baked bit
is `posts.comments_enabled` — it decides whether the island is mounted at
all, and rides the post save's own `posts` dirty mark. The API enforces it
regardless (`enabled: false`, and a 403 on write), so a post switched off
since the last build shows no block rather than a dead form. The page gates
on `!== false`, for the same fail-open reason as the module map.

**Above the post's flag sits a site-wide switch: the `comments` module.** A
post takes comments only when `CommentSwitch::on()` (the `comments`
`website_modules` row; a missing row counts as on) **and** its own
`comments_enabled` are both true — `PostCommentController::open()` is the one
check, for the list and the write. It is the band's brake for a spam wave and
its setup choice for a site with no comments, so switching it off takes effect
on the **next page view**, not the next build: the island hides itself on
`enabled: false`. **The module is deliberately not a build gate** —
`PostDetail` mounts the island on the post's own flag alone. Gating the build
on it too was the first cut, and review caught the asymmetry: a rebuild while
off baked every article without an island, so switching back on brought
nothing back until someone rebuilt again (`comments-switch.spec.ts` pins it:
off, rebuild, on). What the build knew is passed as the island's
`initiallyEnabled`, so a page built while off bakes no form (no flash, nothing
for crawlers) yet still asks and reappears when switched on — which needs the
island's always-rendered `.pc-root`: `<astro-island>` is `display: contents`,
so without a box `client:visible` would never fire. Off never writes a post's
flag, so on again restores every post as it was, and the post editor hides its
checkbox while off. A content push carries the switch — see `docs/prod-sync.md`. Admins flip it from Website modules or the top of the Comments page
(`CommentSwitchCard`, `PUT /api/admin/modules/comments`); publishers edit
posts but cannot read `/api/admin/modules`, so the editor asks
`GET /api/admin/comment-switch` (`useCommentSwitch()`, fail-open while
loading). `comments-switch.spec.ts` runs in its own Playwright project, last,
because switching comments off would fail every other comment spec beside it.

**E2E runs with comments on, whatever the database says.** Production keeps the
module off (Dec 2026), so after a `sync_db.py pull` the dev DB has it off too,
and every comment spec in the pool failed with "Comments are closed" (403) —
four of them in the #280 run. The `comments-on` project
(`e2e/tests/setup/comments-on.ts`) turns it on before the pool and records
whether it did; its teardown `comments-restore` turns it off again only then,
same shape as `member-pages-on/off`. It rebuilds after flipping, and that is
not optional despite the island asking the API itself: an article built while
off has no `post-comments` element until the island hydrates on scroll, and the
comment specs wait for that element directly. A killed run leaves the state
file saying "turned on"; the next setup keeps that rather than overwriting it
with "found it on" (member-pages-on does the same). `chromium` and `comments-switch` both
depend on it directly, so the restore waits for the switch spec. Off is still
tested: `comments-switch.spec.ts` turns it off itself and checks the admin, the
API, the post editor, a visitor, and that existing comments can still be
moderated while off. Don't "fix" a failing comment spec by writing the module
in that spec's `beforeAll`: specs in the pool run in parallel, and one spec's
`afterAll` restoring "off" would close comments under another mid-test.

**"Verified" is the fan account** — the session `FanAuth` checks (link or password; see *Fan sign-in*).
The island reads the `fan_token` / `fan` keys the SPA's `/account` page writes
to `localStorage`; same origin behind Caddy, so one sign-in serves both. The
sign-in form on a post sends `return_to`, and the emailed link carries it as
`&return=`. `ReturnPath::clean()` (API), `app/src/utils/returnPath.ts` and
`cleanReturnPath` in `web/src/lib/comments.ts` are three copies of one rule —
a site-relative path, no `//`, no backslash — and must stay in step: the
value arrives in a URL anyone can write.

**`/account` follows `return` only in the browser that asked.** The island
stores the path under `fan_return_to` when the link is requested, and
`consumeReturnPath()` honours the link's `return` only when it matches (once).
Without that, a sign-in link is a quiet login-CSRF: send someone your own
link with a `return` and they land on an article already signed in as *you*,
never having seen the account page. A browser that did not ask — another
device, or someone else's link — stops on `/account`, as it always did. Do not
"simplify" this to trusting the URL.

**The public name is `fan_accounts.display_name`, never `name`.** `name`
defaults to the email's local part, so printing it would publish half of the
fan's address. The first comment asks for a display name; `PUT /api/fan/me`
changes it. The public list carries no email and no fan id — `mine` is all
the page needs. `App\Support\DisplayName` is the one definition of the name
rule for both write paths. It refuses the band's own name (ignoring spacing
and invisible characters) **and nothing else**: names are not unique, so a
member's name, another commenter's, or a look-alike letter all pass — Block
fan is the answer. It strips a fixed list of invisible characters, not all of
`\p{Cf}`: ZWJ/ZWNJ hold emoji sequences and Persian/Indic spellings together.
A comment body that shows nothing (zero-width characters only) is a 422.

**The public list takes an optional fan token, and a bad one is not an
error.** It is not behind `fan.auth`: `FanSession::fan()` returns null for a
stale token and the reader is simply anonymous. `FanAuth` uses the same
helper, so "what is a valid session" has one answer.

**Hidden, or written by a blocked fan, means gone for everyone** — the author
included (`PostComment::scopeVisible()`). Moderation is `role:admin`, not
publisher: every row of the admin list carries the fan's email.

**The band is mailed two minutes after a post's first new comment, once.**
Nothing is held for approval, so the mail is the band's only prompt to look —
but one mail per comment let any fan flood the superadmins' inboxes. The
first comment on a post sets a cache marker and dispatches
`SendCommentDigest` with a delay (`config('comments.mail_delay_seconds')`);
comments arriving meanwhile find the marker and schedule nothing; the job
clears the marker and mails everything from that first comment on. It carries
ids, not models, so a comment deleted during the wait is just absent. It
clears the marker *before* reading — the other order loses a comment that
lands in between. Scheduling sits in a try/catch: a queue failure never costs
the fan their comment. **With `QUEUE_CONNECTION=sync` (the dev stack) the
delay is ignored** and each comment mails at once; the two-minute gathering
only happens under a real queue worker.

**How much one fan may post is the band's setting** — *Comments → Limit per
fan*, `App\Support\CommentSettings`, one JSON row in `site_settings`
(default 5 comments in 10 minutes). It is counted per fan **account** with
`RateLimiter`, not per address like the route throttle, which a shared
connection trips for everyone. Over the limit is a 429 carrying
`code: comment_limit` and a message worded for the fan; that code is how the
island tells it from the route throttle's 429, whose message is a framework
string in English and is never shown. The route's own `throttle:30,1` is only
a backstop behind it. A rejected comment does not count.

`PostComment` is on `ActivityRecorder::PERSONAL` and `post_comments` is
prod-only in `scripts/prodsync/tables.py`. E2E gets a fan session from
`php artisan e2e:seed-fan-session` (`seedFanSession()`), because the backend
runs with debug off and the emailed link cannot be followed from a test.

Spec: `docs/superpowers/specs/2026-11-18-news-comments-design.md`.
