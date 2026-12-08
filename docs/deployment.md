# Deploying to Hetzner

End-to-end runbook for a first production deployment. Follow it in order —
several steps only work if an earlier one has already happened (the workflow
fails if `/opt/bandms/.env` is missing, for example).

The target shape: one Hetzner Cloud VM running five containers behind Caddy.
Pushing to `main` runs the tests, builds three images, pushes them to GHCR, and
restarts the stack over SSH.

> Also available as a shareable page with a progress-saving verification
> checklist: **[BandMS Deploy Runbook](https://claude.ai/code/artifact/1573a8d4-01c1-4518-bf57-10e09edecf3b)** — handy on a second screen
> while you're SSH'd into the server.

```
                  ┌─────────── Hetzner VM ────────────┐
  :80 / :443 ───► │ caddy                             │
                  │   ├─ /api/*, /storage/*  → backend│
                  │   ├─ /admin*, /login,             │
                  │   │  /account*, /tickets/* → frontend (Vue SPA)
                  │   └─ everything else     → web (Astro SSG)
                  │ backend ──► mysql                 │
                  └───────────────────────────────────┘
```

---

## 1. Create the server

Hetzner Cloud console → **Add Server**.

| Setting | Value |
|---|---|
| Location | Nuremberg / Falkenstein / Helsinki (nearest your audience) |
| Image | **Ubuntu 24.04** |
| Type | **CX22** (2 vCPU / 4 GB) |
| Networking | IPv4 + IPv6 |
| SSH key | add your public key; do **not** use a root password |
| Firewall | create one now, see below |
| Name | `bandms-prod` |

CX22 is the realistic floor. The Astro site rebuilds itself on every deploy, and
during that build Node, MySQL and PHP-FPM are all resident — 2 GB gets tight.

**Firewall** (Hetzner Cloud Firewall, attached to the server):

| Direction | Port | Source | Why |
|---|---|---|---|
| Inbound | 22/tcp | your IP, ideally | SSH |
| Inbound | 80/tcp | any | HTTP + Let's Encrypt HTTP-01 challenge |
| Inbound | 443/tcp + 443/udp | any | HTTPS, HTTP/3 |

Nothing else. MySQL publishes no port and must never get one.

Note the server's IPv4 address — it is `YOUR_SERVER_IP` throughout.

---

## 2. Prepare the server

SSH in as root, then:

```bash
apt update && apt upgrade -y

# Docker, from Docker's own repository (Ubuntu's package is older)
curl -fsSL https://get.docker.com | sh

# Unattended security updates
apt install -y unattended-upgrades
dpkg-reconfigure -plow unattended-upgrades

# The deploy user the CI workflow logs in as
adduser --disabled-password --gecos "" deploy
usermod -aG docker deploy

# Application directory
mkdir -p /opt/bandms
chown deploy:deploy /opt/bandms
```

### Harden SSH — but not yet

Do this **after** step 3, once you have confirmed both `root` and `deploy` can
log in with keys. Turning off password authentication while a password is still
your only working credential locks you out, and the only way back is Hetzner's
rescue console.

When you get there, do **not** edit `/etc/ssh/sshd_config` directly. Ubuntu
cloud images ship `/etc/ssh/sshd_config.d/50-cloud-init.conf` containing
`PasswordAuthentication yes`, and `sshd` keeps the **first** value it finds for
a keyword — the opposite of most config systems. `Include` sits at line 12 of
`sshd_config`, so that drop-in beats anything written further down the main
file. Appending `PasswordAuthentication no` to the bottom leaves password auth
**enabled** while looking like it worked.

Write a drop-in that sorts *before* cloud-init's instead:

```bash
cat > /etc/ssh/sshd_config.d/10-hardening.conf <<'EOF'
# 10- so sshd reads this before 50-cloud-init.conf; first value wins.
PermitRootLogin prohibit-password
PasswordAuthentication no
KbdInteractiveAuthentication no
PubkeyAuthentication yes
EOF

chmod 600 /etc/ssh/sshd_config.d/10-hardening.conf
```

Check the syntax and the resulting values **before** restarting — a config error
plus a restart on a key-only box means the rescue console:

```bash
sshd -t && echo "config valid"
sshd -T | grep -iE '^(permitrootlogin|passwordauthentication|pubkeyauthentication)'
```

You want `permitrootlogin without-password` and `passwordauthentication no`. If
you see `passwordauthentication yes`, the drop-in is not winning — check its
filename sorts before `50-cloud-init.conf`. Only then:

```bash
systemctl restart ssh
```

Verify from your own machine, in a **new** terminal, keeping the current session
open as a safety net:

```bash
ssh -i ~/.ssh/bandms_admin  root@YOUR_SERVER_IP   "whoami"   # root
ssh -i ~/.ssh/bandms_deploy deploy@YOUR_SERVER_IP "whoami"   # deploy
ssh -o PubkeyAuthentication=no root@YOUR_SERVER_IP           # must be refused
```

The third must fail with `Permission denied (publickey)`. If it prompts for a
password, hardening did not take effect.

To undo, delete the file you added — `sshd_config` itself was never modified,
so there is nothing to restore:

```bash
rm /etc/ssh/sshd_config.d/10-hardening.conf && systemctl restart ssh
```

---

## 3. Give CI an SSH key

Generate a **dedicated** keypair for the workflow on your own machine — not the
key you use interactively:

```bash
ssh-keygen -t ed25519 -f ~/.ssh/bandms_deploy -C "github-actions@bandms" -N ""
```

Install the public half on the server. Easiest is to paste it in yourself:

```bash
cat ~/.ssh/bandms_deploy.pub        # copy this line

ssh root@YOUR_SERVER_IP
mkdir -p /home/deploy/.ssh
nano /home/deploy/.ssh/authorized_keys      # paste the line, save
chown -R deploy:deploy /home/deploy/.ssh
chmod 700 /home/deploy/.ssh
chmod 600 /home/deploy/.ssh/authorized_keys
```

Verify before going further — a broken key here fails the deploy job with a
message that does not say "wrong key":

```bash
ssh -i ~/.ssh/bandms_deploy deploy@YOUR_SERVER_IP "docker ps"
```

Both key logins are now proven, which is the precondition for hardening SSH.
Go back and do that now — see **Harden SSH** at the end of step 2. Leaving it
until later means running a publicly reachable server with password
authentication enabled.

---

## 4. A token for pulling images

The workflow pushes to GHCR using the automatic `GITHUB_TOKEN`, but the *server*
is not GitHub and needs its own credential.

GitHub → Settings → Developer settings → **Personal access tokens (classic)** →
Generate new token, scope **`read:packages`** only. Copy it.

---

## 5. Repository secrets

GitHub repo → Settings → Secrets and variables → Actions → New repository secret:

| Secret | Value |
|---|---|
| `SERVER_HOST` | `YOUR_SERVER_IP` |
| `SERVER_SSH_KEY` | contents of `~/.ssh/bandms_deploy` — the **private** key, including the BEGIN/END lines |
| `GHCR_TOKEN` | the `read:packages` token from step 4 |
| `PUBLIC_CARTO_KEY` | optional — the CARTO basemap key. Only needed if you want the *admin panel's* venue map keyed too; see the callout in step 6 for why this is a second place to put the same value. |
| `PUBLIC_GA_MEASUREMENT_ID` | optional — the GA4 Measurement ID (`G-…`). Unlike every other `PUBLIC_*` var, this one is **deploy-managed**: `deploy.yml` writes it into `/opt/bandms/.env` on every push to `main`, because without this secret there is no way to set it at all for anyone without server SSH access. See the callout in step 6. |
| `SITE_ADDRESS`, `APP_URL`, `FRONTEND_URL`, `APP_FRONTEND_URL`, `SITE_URL` | optional, also deploy-managed the same way as `PUBLIC_GA_MEASUREMENT_ID` — this is the "switch to a domain" move from step 11, done without needing SSH access. Set all five together (`SITE_ADDRESS=yourdomain.com, www.yourdomain.com`, the rest `https://yourdomain.com`) or none — a partial set leaves CORS/Stripe/email pointed at a different origin than Caddy serves. |
| `EPR_SITE_ADDRESS` | optional, deploy-managed the same way. A **second** hostname this Caddy serves, for the EPR Manager stack running on the same host (e.g. `178-104-25-255.sslip.io`, which needs no DNS record). Unset, that site is off: every request to it is aborted. See "EPR Manager on this Caddy" below. Independent of the five above. |

---

## 6. Write the production `.env`

**Do this before the first push.** `docker compose` reads `/opt/bandms/.env`, and
a missing file means every variable silently becomes an empty string — which
fails in confusing ways rather than loudly.

Generate the app key locally:

```bash
echo "base64:$(openssl rand -base64 32)"
```

Then on the server, as `deploy`, create `/opt/bandms/.env` from
[`.env.prod.example`](../.env.prod.example). Every value matters, but these are
the ones that break things quietly:

| Variable | Set it to | If you don't |
|---|---|---|
| `APP_KEY` | the generated `base64:…` | Laravel refuses to boot |
| `APP_URL`, `FRONTEND_URL`, `APP_FRONTEND_URL`, `SITE_URL` | `http://YOUR_SERVER_IP` — all four, identical | CORS rejects the browser; emailed links and Stripe redirects point at `localhost` |
| `SITE_ADDRESS` | `:80` for now | — |
| `DB_PASSWORD`, `DB_ROOT_PASSWORD` | two different strong random strings | — |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | **leave blank** | a seeded admin whose password you did not choose |
| `MAIL_*` | your SMTP provider's credentials | newsletter and contact form silently discard every message |
| `STRIPE_SECRET_KEY` | `sk_test_…` to start | checkout returns 503 |
| `PUBLIC_CARTO_KEY` | your CARTO basemap key (optional) | concert/venue map tiles render watermarked "API KEY REQUIRED" |
| `PUBLIC_GA_MEASUREMENT_ID` | leave as-is | overwritten from the GitHub secret on the next deploy, *if that secret is set* — an unset secret leaves this line untouched; see step 5 and the callout below |
| `ASSISTANT_TRANSLATOR` | `deepl` once you have a key, otherwise leave unset | the admin shows no Translate buttons (unset means *none*; a key on its own switches nothing on) |
| `DEEPL_API_KEY` | a DeepL API key — the free tier (500k chars/month, key ends in `:fx`) covers this site many times over | with `ASSISTANT_TRANSLATOR=deepl` and no key, the buttons stay hidden |
| `ASSISTANT_TEXT_MODEL_DRIVER` | `anthropic` once you have a key, otherwise leave unset | the admin shows no Enhance menu (unset means *none*) |
| `ANTHROPIC_API_KEY` | an Anthropic API key (console.anthropic.com → API keys) | with the driver set and no key, the menu stays hidden |
| `ASSISTANT_TEXT_MODEL`, `ASSISTANT_TRIAGE_MODEL` | leave the defaults (`claude-opus-5-5` for rewrites, `claude-haiku-5-5` for the crawler's triage) | — |
| `GOOGLE_API_KEY`, `GOOGLE_CSE_ID` | a Google Cloud API key with Custom Search (and Places) enabled, and a Programmable Search engine id | the crawler skips Google search; the settings page says *No API key* |
| `YOUTUBE_API_KEY` | a YouTube Data API v3 key (the same Google Cloud project is fine) | the crawler skips YouTube |
| `FACEBOOK_PAGE_ID`, `FACEBOOK_PAGE_ACCESS_TOKEN`, `INSTAGRAM_USER_ID` | the band Page's id and a long-lived Page token; the linked Instagram business account id | the crawler skips posts that tag the band. A Page token expires: the run then fails with "token expired" on the Assistant page — mint a new one |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `FACEBOOK_CLIENT_ID`, `FACEBOOK_CLIENT_SECRET` | the OAuth clients for fan sign-in — see *Fan sign-in with Google and Facebook* below. **Not** `GOOGLE_API_KEY` or the Page token; those are the crawler's | no *Continue with Google/Facebook* buttons. Each provider needs both of its two values; passwords and email links work regardless |
| `SETLISTFM_API_KEY` | a setlist.fm API key (free, setlist.fm → API) | the crawler skips the venues of the sibling bands picked in the crawler settings |
| `REDDIT_CLIENT_ID`, `REDDIT_CLIENT_SECRET`, `REDDIT_USERNAME` | a Reddit *script* app | Reddit is skipped (it is also off by default in the crawler settings) |

Lock it down — it holds every secret the stack has:

```bash
chmod 600 /opt/bandms/.env
```

> **`PUBLIC_*` and `VITE_*` frontend vars aren't just "another line in `.env`" —
> where you set them depends on *when* the service that reads them actually
> builds.**
>
> - **Public site (`web/`)** rebuilds itself at **container startup** —
>   `web/docker/start.sh` runs `astro build` then, not when the image is built.
>   So a `PUBLIC_*` var just needs to be in `/opt/bandms/.env` like everything
>   else on this page; recreate the container to pick it up:
>   ```bash
>   docker compose -f docker-compose.prod.yml up -d --no-deps web
>   ```
> - **Admin SPA (`app/`)** ships as a **prebuilt GHCR image** — Vite inlines its
>   `VITE_*` vars into the JS bundle when *CI* builds the image (`app/Dockerfile`),
>   and the server never runs that build. The equivalent value has to be a
>   **GitHub Actions repository secret** consumed by `deploy.yml`'s
>   `build-args:`, never anything in `/opt/bandms/.env` — the same rule
>   `ADMIN_PATH` follows (see `docs/claude/routing-and-deploy.md`, "Moving the admin panel").
>
> `PUBLIC_CARTO_KEY` needs *both*, under the identical name, because the two
> apps read it at two different times:
>
> | Where | Reaches | How |
> |---|---|---|
> | `/opt/bandms/.env` → `PUBLIC_CARTO_KEY` | `web` (public concert/venue maps) | read at container **startup**; recreate `web` to apply |
> | GitHub secret `PUBLIC_CARTO_KEY` → `VITE_CARTO_KEY` build-arg | `frontend` (admin panel) | baked at **CI build time**; needs a new push to `main` to apply |
>
> It's genuinely optional for the admin side today: `app/src/components/map/VenueMap.vue`
> currently renders plain OpenStreetMap tiles and doesn't read `VITE_CARTO_KEY`
> at all, even though it's wired all the way through `app/Dockerfile`. Setting
> the GitHub secret is future-proofing, not a fix for anything currently broken.
>
> `PUBLIC_GA_MEASUREMENT_ID` is neither of the above — it's a **third pattern**,
> deploy-managed rather than manually edited. `web/`'s own `.env` reasoning
> still applies (read at container startup), but there's no admin-side build-arg
> to fall back on here, and unlike a developer with `make`/`rebuild.sh`, someone
> operating this server may have no SSH key at all. So `deploy.yml`'s SSH step
> — which already authenticates via `SERVER_SSH_KEY` regardless of who
> triggered the deploy — syncs the GitHub secret into `/opt/bandms/.env` itself
> on every push to `main`, via a shared `sync_secret_env` shell function, then
> recreates whichever containers read the value:
>
> ```bash
> sync_secret_env() {
>   local key="$1" value="$2" status
>   [ -n "$value" ] || return 0
>   if [ -f .env ]; then
>     touch .env.tmp
>     chmod 600 .env.tmp
>     status=0
>     grep -v "^${key}=" .env > .env.tmp || status=$?
>     if [ "$status" -ge 2 ]; then
>       rm -f .env.tmp
>       echo "::error::sync_secret_env: grep exited ${status} reading .env; refusing to replace it" >&2
>       return 1
>     fi
>     mv .env.tmp .env
>   fi
>   echo "${key}=${value}" >> .env
>   chmod 600 .env
> }
> sync_secret_env PUBLIC_GA_MEASUREMENT_ID "$PUBLIC_GA_MEASUREMENT_ID"
> …
> unset PUBLIC_GA_MEASUREMENT_ID SITE_ADDRESS APP_URL FRONTEND_URL APP_FRONTEND_URL SITE_URL
> ```
>
> Filtering the old line out and re-appending the new one, rather than a sed
> substitution in place, is deliberate: a first version used `sed -i
> "s|^KEY=.*|KEY=${value}|"`, which corrupts any value containing `&`, `|`, or
> `\` (all special in sed's replacement text) — a URL with a query string is
> exactly the kind of value this function exists to write. An attempted fix
> that escaped those characters was *also* wrong (its own sed command didn't
> escape what it claimed to), caught only by actually running it, not by
> reasoning about it — sed replacement-text semantics are the wrong thing to
> get clever with here.
>
> The `chmod`s and the grep-status check are not decoration — they are the two
> things `sed -i` did for free and a filter-and-`mv` does not. `mv` hands
> `.env` the temp file's own umask-derived mode, so without them a deploy
> quietly turns the 0600 of step 8 into 0644 on a file holding `APP_KEY`,
> `DB_PASSWORD`, `STRIPE_SECRET_KEY` and `MAIL_PASSWORD`. And `grep -v` exits 1
> when it matches every line — harmless, but indistinguishable from a real
> failure if you write `|| true`: at exit ≥ 2 (read error, or a write error on
> a full disk, which has happened here) the temp file is empty or partial, and
> installing it destroys the only copy of those secrets. Hence the explicit
> `$status` check rather than a reliance on `set -e`, which the shell ignores
> inside any command that is part of an `&&`/`||` list — including a call to
> this function.
>
> **The `unset` at the end is load-bearing.** Compose resolves `${VAR}` from the
> shell environment *first* and `.env` only as a fallback, and every name listed
> in the step's `envs:` arrives on the server exported whether or not its secret
> exists — GitHub renders an unset secret as the empty string rather than
> omitting the variable, and `drone-ssh` exports every name it finds set, empty
> included. Compose treats set-but-empty as a value. So without the `unset`, a
> *missing* secret overrides a hand-edited `.env` at container level — the exact
> opposite of what the `[ -n "$value" ]` guard promises: `APP_URL` resolves to
> `""` (CORS rejects the browser, emailed and Stripe links break), and
> `${SITE_ADDRESS:-:80}` falls back to `:80`, silently returning a domain with a
> working certificate to plain HTTP. Verified both ways against this compose
> file. If you add a sixth deploy-managed var, add it to the `unset` too.
>
> **The GitHub secret is authoritative for this var, once set.** A manual edit
> to `.env` on the server survives only until the next deploy, then gets
> overwritten — the opposite of `PUBLIC_THEME`/`PUBLIC_CARTO_KEY`, which are
> never touched by CI and stay exactly as hand-edited. The `[ -n value ]` guard
> exists so an *unset* secret can never silently blank an existing value —
> caught in code review, since the secret was originally documented as
> optional while the sync ran unconditionally. To change the Measurement ID,
> update the `PUBLIC_GA_MEASUREMENT_ID` GitHub secret and push to `main` (or
> re-run the workflow); don't SSH in and edit `.env` directly for this one,
> it won't stick once the secret is set.
>
> `SITE_ADDRESS`, `APP_URL`, `FRONTEND_URL`, `APP_FRONTEND_URL` and `SITE_URL`
> use the same `sync_secret_env` function — see step 11 ("Switch to a
> domain"). Those five are additionally **all-or-nothing**: the deploy script
> counts how many of the five secrets are non-empty and aborts the whole
> deploy (`exit 1`, before any of those five reaches `.env`) if that count is
> neither 0 nor 5,
> rather than leaving a comment warning about it. Setting only `SITE_ADDRESS`
> would move Caddy to the new domain while `backend`'s CORS, Stripe redirect
> URLs, and outgoing-email links stayed on the old one — a broken state with
> nothing in the deploy output to say so, which is exactly what a partial-set
> guard is for.

> **On mail:** do not point `MAIL_HOST` at the server itself. Hetzner blocks
> outbound port 25 on new accounts, and their IP ranges carry enough spam history
> that direct-from-VM delivery lands in junk folders regardless. Use a provider
> (Mailgun, Postmark, Resend, Fastmail) over port 587.
>
> **Before you have a domain**, Gmail is the practical option — Postmark, Mailgun
> and Resend all want SPF/DKIM records on a domain you control. Use
> `smtp.gmail.com:587`, the full address as `MAIL_USERNAME`, and an **App
> Password** from
> [myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords)
> — not the account password, and it requires 2-Step Verification to be on. Set
> `MAIL_FROM_ADDRESS` to the same address: Gmail rewrites `From:` to the
> authenticating account, so a mismatch sends mail that appears to come from
> somewhere else. The cap is ~500 recipients/day, which the contact form will
> never reach and a growing newsletter eventually will.
>
> **`MAIL_SCHEME` must be empty for port 587.** Laravel maps an empty value to
> `smtp` (or `smtps` on port 465) before building the DSN; anything you do set
> is passed through untouched to Symfony's `EsmtpTransportFactory`, which
> supports exactly `smtp` and `smtps`. `tls` is what most tutorials show, and it
> throws `UnsupportedSchemeException` on the first send — long after the deploy
> looked successful.

---

## 7. First deploy

```bash
git push origin main
```

Watch the Actions tab. The run does: backend tests + frontend unit tests → build
and push three images → scp the compose file and Caddyfile → SSH in and start
everything.

The first run is the slow one — images build from scratch. Later runs hit the
layer cache. The backend's `composer install` uses `--prefer-dist` (release
archives); it used `--prefer-source` until Nov 2026, which git-cloned every
dependency and once filled a CI runner's disk.

If the deploy step hangs on `--wait backend`, the healthcheck is failing:

```bash
ssh deploy@YOUR_SERVER_IP
docker logs bandms-backend --tail 50
```

---

## 8. Create your admin account

Nothing can log in yet — that is deliberate. Create the first admin
interactively, so the password never touches a file or your shell history:

```bash
ssh deploy@YOUR_SERVER_IP
docker exec -it bandms-backend php artisan bandms:create-admin
```

It prompts for email and password, requires at least 12 characters with letters
and numbers, and assigns the `admin` role.

Then log in at `http://YOUR_SERVER_IP/login`.

---

## 9. Wire up Stripe

In the Stripe dashboard (**test mode** first):

1. Developers → Webhooks → **Add endpoint**
2. URL: `http://YOUR_SERVER_IP/api/webhooks/stripe`
3. Events: `checkout.session.completed`
4. Copy the **signing secret** (`whsec_…`)

Put it in `/opt/bandms/.env` as `STRIPE_WEBHOOK_SECRET`, alongside your
`sk_test_…` key, then recreate the backend — a plain restart is not enough,
because `php artisan optimize` in the entrypoint bakes env values into the
config cache:

```bash
cd /opt/bandms && docker compose -f docker-compose.prod.yml up -d --no-deps backend
```

Confirm the values actually arrived:

```bash
docker exec bandms-backend printenv STRIPE_SECRET_KEY APP_FRONTEND_URL FRONTEND_URL
```

Empty output means the variable never reached the container, whatever `.env`
says. See `docs/claude/docker-and-web-container.md`, "Setting a backend env var in `.env` alone does nothing".

---

## 10. Verify

```bash
curl -i  http://YOUR_SERVER_IP/api/health       # 200
curl -sI http://YOUR_SERVER_IP/       | head -1 # 200 — Astro public site
curl -sI http://YOUR_SERVER_IP/login  | head -1 # 200 — Vue SPA
```

Then in a browser:

- [ ] Home page renders with real content, not empty sections
- [ ] `/concerts`, `/releases`, `/merch` all load
- [ ] `/login` shows the SPA and your admin account logs in
- [ ] Admin: create a concert → `docker compose restart web` → it appears publicly
- [ ] `/merch/<item>` → add to cart → checkout → pay with `4242 4242 4242 4242`
- [ ] Stripe returns you to `/merch/success` showing the order, cart now empty
- [ ] Stripe dashboard shows the webhook delivered `200`
- [ ] Newsletter signup arrives by email and the confirm link works

If the public site is empty right after first boot, the Astro build ran while
migrations were still finishing. Restart `web` and it will refetch.

---

## 11. Switch to a domain (whenever you're ready)

1. Point an `A` record at `YOUR_SERVER_IP` (and `AAAA` at the IPv6). If you
   want `www` too, point it (an `A` record or a `CNAME` to the apex both
   work) — Caddy only answers for hostnames it's told about, so a `www` DNS
   record with no matching `SITE_ADDRESS` entry just fails to connect, and a
   `SITE_ADDRESS` entry with no matching DNS record never gets a certificate.
2. Wait for DNS to propagate — verify with `dig +short yourdomain.com`.
3. Set the five vars — **with server SSH access**, edit `/opt/bandms/.env`
   directly:

   ```diff
   -SITE_ADDRESS=:80
   +SITE_ADDRESS=yourdomain.com, www.yourdomain.com
   -APP_URL=http://YOUR_SERVER_IP
   +APP_URL=https://yourdomain.com
   ```

   …and the same `https://yourdomain.com` for `FRONTEND_URL`, `APP_FRONTEND_URL`
   and `SITE_URL`.

   **Without server SSH access**, set the five as GitHub repository secrets
   instead (see step 5) and push to `main` (or re-run the workflow) — the
   deploy job writes them into `/opt/bandms/.env` and recreates the affected
   containers itself. Set all five together; a partial set leaves some
   containers on the old origin and others on the new one.

4. If you edited `.env` by hand, recreate everything that reads those values
   yourself (the GitHub-secret path above does this automatically):

   ```bash
   cd /opt/bandms
   docker compose -f docker-compose.prod.yml up -d --no-deps backend caddy
   docker compose -f docker-compose.prod.yml up -d --no-deps --force-recreate web
   ```

Caddy obtains and renews the certificate itself — no certbot, no cron job, no
renewal to remember. Then update the Stripe webhook URL to the `https://` address
and swap `sk_test_` for `sk_live_`.

**This is also the fix if GA4 (or anything else needing a secure context) looks
broken on an HTTP-only deployment.** A page served over plain HTTP is not a
"secure context" — browsers silently refuse to set any cookie carrying the
`Secure` attribute on it, no error, nothing in the console. GA4's own
client-ID cookies (`_ga`, `_ga_*`) are among them, so `gtag.js` can load and
initialize perfectly normally and still never send a single hit or write a
cookie — confirmed directly (`document.cookie = "x=1; Secure"` silently drops
on an HTTP page, `window.isSecureContext` is `false`). If GA4's DebugView
shows nothing despite the banner working and the correct Measurement ID being
served, check `SITE_ADDRESS` before suspecting the analytics code.

---

## 12. Operating it

**Deploy** — push to `main`. That is the whole flow.

**Publish content changes** — the Astro site is static and built at container
start, so admin edits are invisible until:

```bash
docker compose -f docker-compose.prod.yml restart web
```

**Roll back** — every image is also tagged with its commit SHA:

```bash
# in /opt/bandms/.env
APP_VERSION=<the-good-commit-sha>

docker compose -f docker-compose.prod.yml up -d
```

**Logs**

```bash
docker logs -f bandms-backend      # Laravel → stderr
docker logs -f bandms-web          # Astro build output
docker logs -f bandms-caddy        # access log, TLS issuance
```

### The assistant's crawler

Everything is optional; each source runs only when its keys are in `.env`,
and *Admin → More → Assistant → Crawler settings* says which ones lack them.
After adding a key: `docker compose -f docker-compose.prod.yml up -d --no-deps backend`
(a restart is not enough — env is cached at start).

- **Google search + YouTube + Places** — in Google Cloud Console, in one
  project with billing on and a budget alert: *APIs & Services → Library* →
  enable *Custom Search API*, *YouTube Data API v3* and *Places API (New)*;
  *Credentials → Create credentials → API key* (restrict it to those three
  APIs). That key is `GOOGLE_API_KEY` and `YOUTUBE_API_KEY`. Then at
  programmablesearchengine.google.com create a search engine with *Search the
  entire web* on; its *Search engine ID* is `GOOGLE_CSE_ID`.
- **setlist.fm** — sign in at setlist.fm → *API* → apply for a key
  (non-commercial): `SETLISTFM_API_KEY`.
- **The band's Facebook Page and Instagram** — in developers.facebook.com
  create an app, add the Page, and generate a **long-lived Page access
  token** with `pages_read_engagement` and `instagram_basic`:
  `FACEBOOK_PAGE_ACCESS_TOKEN`. `FACEBOOK_PAGE_ID` is the Page's id;
  `INSTAGRAM_USER_ID` is the linked Instagram business account's id (Graph
  Explorer: `/{page-id}?fields=instagram_business_account`). When the token
  expires the source's run fails with *token expired* — mint a new one.
- **Reddit** — reddit.com/prefs/apps → *create another app* → type
  **script**: the id under the name is `REDDIT_CLIENT_ID`, *secret* is
  `REDDIT_CLIENT_SECRET`, your username `REDDIT_USERNAME`. Then switch
  Reddit on in Crawler settings (it is off by default — Reddit blocks many
  server IPs; a 403 in the run says so).
- **Triage and the digest** use the text model behind Enhance
  (`ASSISTANT_TEXT_MODEL_DRIVER=anthropic` + `ANTHROPIC_API_KEY`). The
  digest needs working `MAIL_*`.

`docker exec bandms-backend php artisan schedule:list` shows the crawl
(03:00), triage (03:40) and digest (Mon 08:00), all Warsaw time.
`docker exec bandms-backend php artisan assistant:digest --preview` prints the
digest as it would go out right now (later triage can still change Monday's).

### Fan sign-in with Google and Facebook

Optional. Fans can always sign in with a password or an emailed link; these
add the *Continue with Google* / *Continue with Facebook* buttons under news
posts and on `/account`. A provider's button appears only when **both** of its
values are in `/opt/bandms/.env`, and it is read at runtime, so no site rebuild
is needed.

1. **Register the two callback URLs** (the redirect URIs derive from
   `FRONTEND_URL`, so they must be the address the site is really served on).
   Both providers need an **https domain**; a bare IP address is refused:
   - `https://YOUR_DOMAIN/api/fan/auth/google/callback`
   - `https://YOUR_DOMAIN/api/fan/auth/facebook/callback`
2. **Google** — in Google Cloud Console: *APIs & Services -> OAuth consent
   screen*, set up and **publish** it (in *Testing* only the listed test users
   can sign in); *Credentials -> Create credentials -> OAuth client ID*, type
   *Web application*, with the Google callback URL above as an authorised
   redirect URI. The client id and secret are `GOOGLE_CLIENT_ID` and
   `GOOGLE_CLIENT_SECRET`. The scopes are only `openid` and `email`.
3. **Facebook** — in developers.facebook.com, an app with the *Facebook Login*
   product; the Facebook callback URL above as a valid OAuth redirect URI.
   **Add the `email` permission** to the Facebook Login use case (*Use cases ->
   Customize -> Permissions*); a new app does not have it, and without it
   Facebook shows every fan an error instead of the sign-in. In
   *Settings -> Basic* set the **Privacy Policy URL** and the **User data
   deletion** *instructions URL* to the site's privacy page
   (`https://YOUR_DOMAIN/en/privacy`; it says how to have an account removed).
   The *Privacy & cookies* module must be **on** in Website modules, or that
   URL is a 404. Then switch the app to **Live** — in Development mode only the app's own
   roles can sign in. Meta may ask for **business verification** before
   strangers can use a Live app. The app id and secret are
   `FACEBOOK_CLIENT_ID` and `FACEBOOK_CLIENT_SECRET`; this can be the same app
   as the crawler's Page token, but is a separate pair of values.
4. Put the four values in `/opt/bandms/.env`, then recreate the backend (env is
   cached at start, so a restart is not enough):
   `docker compose -f docker-compose.prod.yml up -d --no-deps backend`.
   `curl -s https://YOUR_DOMAIN/api/fan/auth/providers` should now list the
   providers you configured.

A fan's first sign-in with Facebook (and with Google for an address Google does
not host) costs one click in an emailed link; after that it is instant. Only
the email address and the provider's account id are kept.

### The welcome screen's near-a-gig targeting

Optional. The welcome screen works without this; the *near a gig* option
(*Website modules -> Welcome screen*) needs to know roughly where a visitor
is, which the backend works out on our own server from MaxMind's free
GeoLite2 City database. No visitor IP leaves the server and none is stored.

1. Create a free account at maxmind.com (GeoLite2 sign-up), then *Manage
   account ID* shows the **account ID** and *Manage license keys* -> *Generate
   new license key* gives the **licence key**.
2. In `/opt/bandms/.env` set `MAXMIND_ACCOUNT_ID` and `MAXMIND_LICENSE_KEY`,
   then `docker compose -f docker-compose.prod.yml up -d --no-deps backend`.
3. The backend downloads the database itself: at start when it is missing,
   then weekly (`geoip:update`). It lives on the storage volume, so it
   survives deploys. `docker exec -u www-data bandms-backend php artisan geoip:update`
   fetches it right now.

Without both values targeting stays off and every visitor gets the ordinary
welcome screen.

### Database backups

> Full detail — verification, restore procedure, rollback caveats and known
> gaps — lives in **[database-backup-and-recovery.md](database-backup-and-recovery.md)**.
> This section is the summary.
>
> To copy prod's data to your machine, or publish local content to prod, use
> **[prod-sync.md](prod-sync.md)** (`scripts/sync_db.py`). Every push it makes
> first takes a backup through the same `prod-backup-db.sh`.

**Every deploy takes one automatically**, immediately before the backend starts
— which is when migrations run. Everything else about a deploy is reversible by
retagging an image; a migration that drops a column is not. If the backup
cannot be written and verified, the deploy aborts rather than migrating.

Dumps land in `/opt/bandms/backups`, newest 20 retained. Backups taken by
`sync_db.py push` live apart in `/opt/bandms/backups/sync/`, newest 5 retained,
and never rotate deploy backups out:

```bash
ssh deploy@YOUR_SERVER_IP "ls -lh /opt/bandms/backups /opt/bandms/backups/sync"
```

Run one by hand any time:

```bash
ssh deploy@YOUR_SERVER_IP "cd /opt/bandms && ./scripts/prod-backup-db.sh"
```

#### Restoring

Restore into a scratch database first, so a bad backup cannot destroy a working
one:

```bash
PW=$(docker exec bandms-mysql printenv MYSQL_ROOT_PASSWORD)
BACKUP=/opt/bandms/backups/bandms-YYYYMMDD-HHMMSS.sql.gz

docker exec -e MYSQL_PWD="$PW" bandms-mysql mysql -u root -e "DROP DATABASE IF EXISTS restore_test; CREATE DATABASE restore_test;"
gzip -dc "$BACKUP" | docker exec -i -e MYSQL_PWD="$PW" bandms-mysql mysql -u root restore_test

docker exec -e MYSQL_PWD="$PW" bandms-mysql mysql -u root -e "SELECT COUNT(*) FROM restore_test.users; SELECT COUNT(*) FROM restore_test.migrations;"
```

Once satisfied, restore over the real database. Stop the backend first so
nothing writes mid-restore:

```bash
cd /opt/bandms
docker compose -f docker-compose.prod.yml stop backend

gzip -dc "$BACKUP" | docker exec -i -e MYSQL_PWD="$PW" bandms-mysql mysql -u root bandms

docker compose -f docker-compose.prod.yml start backend
docker compose -f docker-compose.prod.yml restart web   # republish the public site
```

#### What this does not cover

The pre-deploy dump is the **database only**. The `bandms-storage` volume holds
every uploaded poster and photo *and* Passport's signing keys. A deploy never
touches it — which is why it is out of scope above, and why it still needs its
own periodic backup:

```bash
docker run --rm -v bandms-storage:/data -v ~:/backup alpine tar czf /backup/bandms-storage-$(date +%F).tar.gz -C /data .
```

Dumps also sit on the same disk as the database they protect, so they survive a
bad migration but not a dead server. Copy them off the machine on a schedule,
and enable Hetzner's automated backups (+20% of server cost) for whole-disk
snapshots — the three cover different failures and none replaces the others.

---

## Watch out for

- **`docker compose build web` does not rebuild the site.** The Astro build runs
  in `start.sh` at container startup. Always `up -d` or `restart`.
- **`bandms-web` crash-loops silently if the Astro build fails.** One bad record
  takes down all 53 pages. Check
  `docker inspect bandms-web --format '{{.RestartCount}}'` if the site vanishes.
  This went undetected for two months once — see `docs/claude/docker-and-web-container.md`.
- **The rebuild webhook on port 3001 has no authentication.** It is not published
  to the host and not proxied by Caddy, so it is only reachable from inside the
  Docker network. Do not publish that port.

---

## EPR Manager on this Caddy

This host also runs the EPR Manager stack (a separate repository, `epr-manager`, in
`/opt/epr`). It has no ports 80/443 of its own, so this Caddy terminates HTTPS for it.

```
browser ──https──▶ bandms-caddy ──edge network──▶ epr-edge (TCP relay) ──▶ EPR backend
```

- **`edge`** is an external Docker network. Each project's deploy creates it when it is
  missing (`docker network inspect edge || docker network create edge`), and neither
  project's `docker compose down` removes it.
- **Only `caddy` joins `edge` from this project.** On the EPR side only `epr-edge` joins.
  Both projects call their API service `backend`, and compose registers that name on
  every network a service joins. If both backends shared a network with Caddy,
  `reverse_proxy backend:80` could reach the wrong project.
- **Off until `EPR_SITE_ADDRESS` is set.** While it is unset, or still the
  `http://epr.localhost` placeholder that compose fills in, the site block aborts every
  request. A forged `Host` header therefore cannot reach EPR over plain HTTP.
- **Turning it on:** set the `EPR_SITE_ADDRESS` secret and deploy, or put the line in
  `/opt/bandms/.env` and run `docker compose -f docker-compose.prod.yml up -d --no-deps
  --force-recreate caddy`. EPR needs its own `.env` change too; see its
  `docs/deployment.md`, "Serving it over HTTPS".

Verified locally with real containers, before shipping:
- this Caddyfile, a fake band backend, the relay and the real EPR image;
- the band site and its `/api` are unaffected in every state;
- the disabled state closes the connection;
- the enabled state serves EPR over HTTPS, with a 308 from HTTP.
