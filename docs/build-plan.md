# Build Plan — Euchre Multiplayer Campaign Edition

**Companion to:** PRD v1.0 · Marketing Strategy · Sales & Monetization Plan
**Scope:** engineering execution plan bridging the PRD to the code that exists today
**Audience:** the 1–3 engineers who will actually build this
**Related:** [architecture.md](./architecture.md) (system design)

---

## 1. Where We Are

### 1.1 The codebase, honestly

| File | LOC | What it is |
|---|---|---|
| `js/engine.js` | 709 | **Pure rules engine + AI + coach explanations. Zero DOM.** UMD-ish export: `module.exports = api` *and* `root.Euchre = api`. Already `require()`-able from Node today. |
| `js/ui.js` | 831 | DOM renderer + flow controller (timers, AI turn scheduling, overlays). Emits `euchre:gameStart` / `euchre:handEnd` / `euchre:gameOver` and exposes `window.EuchreUI` for add-on modules. |
| `js/storage.js` | 77 | `localStorage` wrapper: settings, lifetime stats, resumable saved game. |
| `js/campaign.js`, `js/progression.js` | — | On this branch (parallel effort): campaign chapters, XP/badges, local profile. |
| `index.html` / `css/` | 248 | Screen-per-`<div>` SPA shell (menu, game, campaign, profile, settings, stats, help) + `learn/` hub. |
| `sw.js` + `manifest.webmanifest` | 49 | Service worker, cache-first app shell. **The game already plays fully offline.** |
| `.github/workflows/deploy.yml` | 42 | `upload-pages-artifact` of the repo root → GitHub Pages. No build step, no bundler, no npm. |

**The single most important fact in this document:** `engine.js` is a deterministic, DOM-free, serializable-state rules module. It is already the server's authoritative game logic; it just doesn't know it yet. See §3.3.

### 1.2 FR-by-FR inventory

Legend — **Done**: shipped in the static app today · **Branch**: delivered client-side (local-only) by the in-flight campaign/progression work · **Backend**: cannot exist without a server · **v2**: deliberately deferred.

| FR | Requirement | Status | Notes |
|---|---|---|---|
| FR-1 | Accounts (email + OAuth), guest play | **Backend** | Guest play exists by accident today (no accounts at all). |
| FR-2 | Profile: name, avatar, level, badges, points, W/L, maker/defender rates | **Branch** (local) | `progression.js` profile screen; `storage.js` already tracks `callsMade/callsWon/euchresDealt/lonersWon`. Not portable across devices until FR-1. |
| FR-3 | Friends list, invite links, online presence | **Backend** | Presence needs Redis; invite links need server-side table IDs. |
| FR-4 | Standard euchre, bowers, 4 players, first to 10; configurable options | **Done** (partial) | Rules complete and correct incl. left bower as trump, alone/`trickSize=3`, stick-the-dealer, target 5/10. **Gap:** Canadian Loner and Screw-the-Dealer variants not implemented → **v2** sub-scope. |
| FR-5 | Server-authoritative logic; client is display + input | **Backend** | Engine is ready to move; client flow control in `ui.js` is what must be rewritten. |
| FR-6 | Provably fair shuffle | **Backend** | Today `deal()` calls `shuffle(makeDeck())` with **no RNG argument** → `Math.random`. Fix is a 1-line signature change (§3.3). |
| FR-7 | Quick Match, ~30s, AI backfill labeled as bots | **Backend** | AI difficulty tiers (`DIFF.easy/normal/hard`) already exist and are reusable verbatim. |
| FR-8 | Private tables with shareable link/code | **Backend** | Highest-leverage growth feature per Marketing §3; build it *before* ranked matchmaking. |
| FR-9 | WebSocket sync, 60s reconnect grace, AI takeover, seat reclaim | **Backend** | — |
| FR-10 | Turn timer 15–45s, AI auto-play on timeout | **Backend** | No timer of any kind client-side today; `delay()`/`flowToken` is animation pacing, not a deadline. |
| FR-11 | Quick chat presets, emotes, report/block | **Backend** | Report/block is launch-blocking (safety). Emotes → **v2** sub-scope. |
| FR-12 | Campaign of themed chapters, 5–10 levels each | **Branch** | `startConfiguredGame(cfg)` hook in `ui.js` already parameterizes rules + seat names per level. |
| FR-13 | Per-level win conditions and modifiers | **Branch** | Driven off `euchre:handEnd` / `euchre:gameOver` events. |
| FR-14 | 1–3 stars, stars gate later chapters | **Branch** | Local only; server must become the source of truth at FR-1 (anti-tamper + cross-device). |
| FR-15 | Campaign teaches strategy; early levels are the tutorial | **Done** | `explainBid` / `explainPlay` / `explainTrick` / `suggestPlay` already ship a full coach mode. This is a real asset — competitors have nothing like it. |
| FR-16 | Chapter 1 free; campaign games count against the meter thereafter | **Branch** (local) | Local meter is advisory only; trivially bypassed via devtools. Be honest about this in beta. |
| FR-17 | XP-based player level, bonus XP for wins/lones/euchres/first-win-of-day | **Branch** | — |
| FR-18 | Badge categories (skill/milestone/streak/social) | **Branch** | Social badges need FR-3 → partially blocked. |
| FR-19 | Badges on profile and **at the table**; rare badges visually distinct | **Branch** (partial) | Profile display on branch; at-the-table flair requires multiplayer seats → Backend. |
| FR-20 | Points ladder (skill-weighted, opponent-adjusted) + Games Played ladder | **Backend** | Opponent-rating weighting is meaningless without server-known opponents. |
| FR-21 | Global / Friends / Weekly leaderboards, reset Mon 00:00 UTC | **Backend** | **The on-branch leaderboard is a local-device scoreboard.** See §2.3. |
| FR-22 | Hidden matchmaking rating (Elo/Glicko) separate from visible points | **Backend** | — |
| FR-23 | Anti-abuse: private games unranked, win-trading detection, rate caps | **Backend** | — |
| FR-24 | Visible weekly game counter | **Branch** (local) | Renders honestly; enforces nothing. |
| FR-25 | Soft-wall upgrade prompt with spectate / review-campaign escape hatches | **Branch** (partial) | Pricing preview page on branch; spectating needs FR-9 → Backend. |
| FR-26 | Stripe monthly + annual SKUs | **Backend** | Requires a server for webhooks and entitlement state. Full stop. |

**Counts: 2 Done · 10 Branch · 14 Backend · 0 whole FRs deferred to v2** (5 *sub-features* deferred: exotic rule variants in FR-4, emotes in FR-11, at-table badge flair in FR-19, friends-scoped leaderboard view in FR-21, spectating in FR-25).

### 1.3 NFR inventory

| NFR | Requirement | Status | Notes |
|---|---|---|---|
| NFR-1 | Move-to-update < 250ms p95 in-region | **Backend** | Drives multi-region game-server placement (§3.2). |
| NFR-2 | 5,000 concurrent games, horizontally scalable | **Backend**, **re-scope** | 5,000 concurrent games = 20,000 concurrent players. At 20k *WAU* (Sales §7) realistic peak is ~800–1,200 concurrent players ≈ 200–300 rooms. **Design for 500 concurrent rooms; architect so 5,000 is a scaling exercise, not a rewrite.** |
| NFR-3 | Responsive web, installable PWA, all major browsers | **Done** | Manifest + service worker + icons all present. Ship-quality already. |
| NFR-4 | WCAG 2.1 AA, colorblind-safe suits, keyboard play | **Gap — client-side work, unowned** | Today: card interaction is `click` listeners on `<div>`s, no `role`/`tabindex`, no focus management, no colorblind suit option, no ARIA live region for table messages. Not blocked on backend; **schedule it in Phase 1** before the surface area triples. |
| NFR-5 | GDPR/CCPA, COPPA-conscious 13+ gate | **Backend** | Trivially compliant today (zero PII collected). The moment FR-1 ships this becomes real work — see §6. |
| NFR-6 | 99.5% uptime for game services | **Backend** | GitHub Pages already exceeds this for static assets; that guarantee does not transfer to the game service. |

---

## 2. What Ships Without a Server vs. What Fundamentally Requires One

### 2.1 Genuinely shippable today (and worth shipping now)

These need no backend, no accounts, and keep working offline in the PWA:

- Full single-player euchre vs. AI at three difficulties (FR-4, FR-15)
- Campaign chapters and levels, stars, gating (FR-12/13/14)
- XP, player level, badges (FR-17/18) — device-local
- Local stats and profile (FR-2 subset)
- Learn/content hub — **the SEO engine from Marketing §3 needs zero backend and should ship first**, since content takes months to rank
- Pricing preview page (waitlist / "claim your founder spot" capture)

**Ship these to Pages now.** They compound: content ranks while the backend is built, and campaign+coach mode is a differentiator no competitor has.

### 2.2 Fundamentally requires a server

| Capability | Why a server is unavoidable |
|---|---|
| Accounts, cross-device persistence (FR-1/2/3) | Identity and durable state cannot live on the client. |
| Real multiplayer (FR-7–11) | Two browsers cannot see each other. WebRTC P2P would remove the authority the PRD explicitly demands in FR-5. |
| Server-authoritative play + provably-fair shuffle (FR-5/6) | If the client deals, the client can cheat, and "provably fair" becomes marketing fiction. Worse: the current `state` object contains **all four hands** — any naive peer-to-peer or client-hosted design leaks the entire deal. |
| Global leaderboards, ranked points, MMR (FR-20/21/22) | Ranking requires a trusted aggregator and trusted match results. |
| Anti-abuse (FR-23) | Detection needs cross-player data the client cannot see. |
| Metering + Stripe (FR-24/25/26) | An enforced meter is a server-side counter. Stripe requires a webhook endpoint with a secret. |

### 2.3 Be honest about the on-branch local versions

The campaign/progression work delivers real, valuable features — but three of them **look like** PRD features and are not:

| On branch | What it actually is | Honesty requirement |
|---|---|---|
| Leaderboard | A localStorage scoreboard of your own past runs. No other human is on it. | Label it **"Your Records"** or **"Local Best"** until FR-21 ships. Never call it "Global." Marketing must not screenshot it as a leaderboard. |
| Weekly meter / free-game counter | A localStorage counter. Clearing site data resets it; devtools bypasses it in 5 seconds. | Fine as a UX rehearsal and instrumentation target. **Do not gate anything of value on it, and do not take payment against it.** |
| Badges & campaign stars | Real progression, but device-local and forgeable. | At FR-1, migrate local state up to the server **once**, then make the server authoritative. Plan the merge conflict rules now (§4, Phase 3). |

Corollary: the pricing page must stay a *preview* (waitlist, no checkout) until FR-26. Charging for an unenforceable meter is the fastest way to burn the trust positioning the whole Sales Plan rests on.

---

## 3. Recommended Backend Stack

Sized to Sales Plan §7: infra must fit **$500–1,000/mo at 20k WAU**, against ~$3k MRR. That budget is generous for this workload — the binding constraint is **team size, not money**. Optimize for "two engineers can operate it at 2am," not for maximum elasticity.

### 3.1 Stack

| Layer | Choice | Reasoning |
|---|---|---|
| Language | **TypeScript on Node 22** | The engine is already JavaScript. Any other language means maintaining two implementations of euchre rules and guaranteeing they drift. This decision is effectively already made by `engine.js`. |
| Repo | **One repo, npm workspaces**: `packages/engine` (extracted from `js/engine.js`), `apps/api`, `apps/game`, `apps/web` | Shared engine package is the whole point. Single version bump propagates to client and server together. |
| API service | **Fastify**, stateless, horizontally scalable | Accounts, profiles, leaderboards, meter, Stripe webhooks, analytics ingest. Boring and fast. |
| Game service | **Node + `ws`**, stateful, room-sharded | Holds authoritative `state` objects in memory, runs `engine.js`, broadcasts deltas. Separate process from API so a game-server restart doesn't 500 the marketing site, and so the two scale on different axes (API on RPS, game on concurrent rooms). |
| DB | **Postgres 16** | Users, games, badges, ladders, subscriptions, meters. One boring database. |
| Cache/queues | **Redis 7** | Presence, matchmaking sorted sets, room→server routing, rate limits, ephemeral reconnect tokens, analytics buffer. |
| Auth | **Lucia-style sessions or Auth.js** + `argon2id` | Own the session table. Avoid a paid auth vendor whose per-MAU pricing scales exactly with the metric you can't monetize (free users). |
| Payments | **Stripe Checkout + Customer Portal** | Hosted checkout = minimal PCI surface; Portal = self-serve cancel, which Sales §9 lists as a trust signal. |
| Jobs | **pg-boss** (Postgres-backed) | Weekly ladder + meter reset Mon 00:00 UTC, badge sweeps, win-trading scans. Avoids introducing a separate scheduler service. |
| Analytics | Own `analytics_events` table + nightly rollups | §5. At this volume (~1–2M events/mo) Postgres is entirely sufficient; adding a vendor is premature. |
| Static/CDN | **Keep GitHub Pages initially**, move to app host at Phase 2 | See §3.4. |

**Deliberately not chosen:** Kubernetes (nothing here needs it); a serverless/edge runtime for the game service (WebSockets + in-memory rooms are the antithesis of serverless); a separate matchmaking microservice (a Redis sorted set and 200 lines is the whole feature); GraphQL; a heavy frontend framework rewrite (§7 of architecture.md).

### 3.2 Hosting comparison

Assumed shapes — **Beta:** ~1,000 accounts, ~40 concurrent players, 10 rooms. **20k WAU:** ~1,000 peak concurrent players, ~250 concurrent rooms, ~1M game-events/day.

| Option | Beta / mo | 20k WAU / mo | Verdict |
|---|---|---|---|
| **Fly.io** | ~$25–40 (2× shared-cpu-1x 512MB, Managed PG dev, Upstash Redis free tier) | **~$250–400** (3–4× 1GB game machines across ORD/EWR, 2× API, PG 2GB HA ~$100, Redis ~$25, egress ~$25) | **Recommended.** WebSockets are first-class, per-region placement directly serves NFR-1 (Midwest/Ontario → `ord`), machines scale to zero-ish in beta, `fly deploy` is a one-liner. |
| **Railway** | ~$20–40 | ~$300–450 | Best DX of the four; usage-based billing gets fuzzy at scale, and multi-region is weaker. Fine second choice. |
| **Render** | ~$30–45 ($7 web + $7 worker + $7 PG + $10 Redis) | ~$350–550 | Solid, but the free tier **spins services down** — fatal for persistent WebSocket rooms. Single-region for practical purposes. |
| **VPS (Hetzner CPX21 / DO $24)** | **~$12–30 all-in** (one box, docker compose, Caddy, PG + Redis local) | ~$150–250 (2× CCX23 + managed PG) | Cheapest and genuinely viable. Cost: you own backups, TLS renewal, kernel patches, and there's one region. Right answer if runway is the constraint and one engineer likes ops. |

**Recommendation:** start Phase 1 on a **single $20–40 VPS** (fastest to a working thing, zero vendor coupling), and cut over to **Fly.io before the Founders Beta** in Phase 4, when reconnect behavior, multi-region latency, and zero-downtime deploys start to matter. Both are Docker; the migration is a day. At 20k WAU, Fly lands at ~$300/mo — comfortably inside the $500–1,000 envelope with room for the 100k-WAU case in Sales §7 ("largely flat costs") to hold true.

Budget line items people forget: Postgres backups + PITR (~$20), error tracking (Sentry free→$26), uptime monitoring (free), transactional email for the Marketing §4 lifecycle sends (Postmark/Resend ~$15–50 at this list size), domain + a real TLS-terminating CDN if you leave Pages (Cloudflare free).

### 3.3 The key design bet: `engine.js` becomes the server

This is the leverage in the whole project. The engine is *already*:

- **DOM-free** — no `window`/`document` reference anywhere in the file
- **Node-importable** — `if (typeof module !== 'undefined' && module.exports) module.exports = api;` (line 707)
- **Serializable-state** — the entire game lives in one plain-object `state`, proven daily by `Storage.saveGame(state)` → `JSON.stringify` → resume
- **Command-shaped** — `deal`, `bidPass`, `bidOrderUp`, `bidCallSuit`, `dealerDiscard`, `playCard`, `collectTrick`, `nextHand` are exactly the server's intent handlers
- **Self-validating** — `legalPlays(hand, trick, trump)` is the server-side move validator, already written and already battle-tested against the UI

Per FR-5, the client becomes display + input. The server runs the same functions the browser runs today. **We do not write a second euchre implementation.**

**The refactor seam — four surgical changes, all backward-compatible:**

| # | Change | Where | Why |
|---|---|---|---|
| 1 | `deal(state)` → `deal(state, rng)`; pass `rng` through to `shuffle(makeDeck(), rng)` | `engine.js:525` — currently `shuffle(makeDeck())` drops the RNG on the floor, silently using `Math.random` | Without this there is no provably-fair shuffle. `shuffle(deck, rng)` **already accepts an RNG** (line 24); `deal` just never passes one. Single-line fix. |
| 2 | `newGame(settings, firstDealer, rng)` — replace `Math.floor(Math.random() * 4)` | `engine.js:494` | Last non-deterministic path in game setup. |
| 3 | Route AI jitter through an injected RNG | `engine.js:164`, `engine.js:186` (`Math.random() * 2 - 1`) | AI bidding jitter is currently non-deterministic → replays and server-side AI takeover aren't reproducible. Thread `state.rng` or an `rng` param. |
| 4 | Add `redactFor(state, seat)` returning a per-seat view | new export | **Critical.** `state.hands` holds all four hands and `state.kitty` holds the buried cards. Broadcasting `state` verbatim hands every player the whole deal. The server must project before it sends. |

Plus packaging, not logic: add `ENGINE_VERSION` to the exported api, extract to `packages/engine` with an `index.js` that keeps the current UMD tail so `<script src="js/engine.js">` keeps working unbundled on Pages.

**Non-goals of the refactor:** no rewrite to classes, no immutable state, no TypeScript port of the internals in Phase 1 (a `.d.ts` alongside is enough). Every change above is additive; the existing browser game must keep working the entire time, and the existing behavior is the regression test.

**Determinism test to write on day one:** given a fixed seed, a scripted sequence of intents must produce a byte-identical `JSON.stringify(state)` in the browser and in Node. Run it in CI on every commit. This test is what makes the "engine version pinned per room" risk (§6) manageable rather than terrifying.

### 3.4 What happens to GitHub Pages

`deploy.yml` uploads the repo root — no build step, no bundler. Keep it that way through Phase 1: the marketing site, `learn/` hub, and offline solo game are perfectly served by Pages, and it's free and fast.

At Phase 2 the client needs to talk to `wss://` on your own origin. Options: keep Pages and use CORS + a `wss://game.<domain>` subdomain (simplest, works fine, one extra DNS record), or move static hosting behind the same origin as the API. **Recommendation: keep Pages until Phase 4**, then move the app shell to the app host / Cloudflare Pages so cookies are first-party and there's one deploy pipeline. Keep `learn/` on Pages permanently — it's static SEO content with different uptime needs and zero reason to share a failure domain with the game service.

---

## 4. Phased Plan (re-scoped for a tiny team)

The PRD's 20 weeks assumes a staffed team. For 1–3 engineers, the realistic shape is **~28 weeks**, with a new Phase 0 and heavier overlap. Phase numbers below map to PRD §9.

### Phase 0 — Engine extraction & instrumentation (Weeks 1–2) *[not in PRD; add it]*

| Delivers | Exit criteria |
|---|---|
| npm workspace; `packages/engine` with `ENGINE_VERSION`; the four §3.3 seam changes; `redactFor()`; cross-runtime determinism test in CI; analytics events (§5) firing from the current client into a queue-locally + best-effort-POST shim; NFR-4 accessibility pass on the existing screens | `npm test` green; identical state hash browser vs. Node for a fixed seed; **the live Pages site is unchanged for players**; analytics events visible in a log |

*Do this first.* Every later phase is cheaper if the engine is already a package and events already flow.

### Phase 1 — Foundation (Weeks 3–10) *[PRD Phase 1]*

| Delivers | Exit criteria |
|---|---|
| API service + Postgres + migrations; accounts (email/password, Google OAuth; Apple deferred to Phase 4); sessions; profile read/write; local→server progression migration (one-time, server wins thereafter); analytics ingest endpoint + `analytics_events` table; AI difficulty tiers exposed as a parameter; server-side headless game harness (engine runs a full game in Node, no client) | A user signs up, campaign stars + badges + stats migrate off localStorage, and survive on a second device. Headless harness plays 10,000 games without throwing. Nightly PG backup restores verified. |

**Blocked by open questions:** none. **Start here regardless of §11 answers.**

### Phase 2 — Multiplayer (Weeks 9–18) *[PRD Phase 2]*

| Delivers | Exit criteria |
|---|---|
| Game service, room lifecycle, WebSocket protocol, intent validation via `legalPlays`, per-seat redaction, **private tables + invite links first** (FR-8), then Quick Match (FR-7); AI backfill (FR-7); reconnection grace + AI takeover + seat reclaim (FR-9); turn timers (FR-10); quick chat + report/block (FR-11); provably-fair commit-reveal + public verification page (FR-6) | Four browsers on three networks complete a full game to 10. Kill a client mid-hand: AI takes over within 2s, the player reclaims the seat within 60s, state is identical. p95 move-to-update < 250ms in-region. Deal verification page validates a real revealed seed. |

**Blocked by:** nothing in §11. **Sequencing note:** private tables before ranked is a growth decision (Marketing §3 calls invite links "the growth engine") *and* a technical one — private tables have no matchmaking, no rating, and no anti-abuse surface, so they de-risk the room lifecycle in isolation.

### Phase 3 — Progression, server-side (Weeks 17–22) *[PRD Phase 3]*

| Delivers | Exit criteria |
|---|---|
| Server-authoritative XP/levels/badges (FR-17/18/19); points engine (FR-20); Glicko-lite hidden rating (FR-22); weekly ladder + Mon 00:00 UTC reset job (FR-21); friends + presence (FR-3); campaign chapters 1–3 wired to server progression | Ladder resets correctly across a real week boundary (test with a fake clock *and* observe one real Monday). Badge awards are idempotent under replay. Rating converges sanely over 10k simulated matches. |

**Blocked by open question §11.3** (ladder length) — needs an answer *before* the ladder schema lands. See §4.6.

### Phase 4 — Monetization + Founders Beta (Weeks 21–26) *[PRD Phase 4]*

| Delivers | Exit criteria |
|---|---|
| Server meter (FR-24) + soft wall (FR-25); Stripe Checkout, Portal, webhooks, entitlements (FR-26); cohort-assignment infra for the N experiment; founder grants (badge + 4 weeks unlimited, no card); referral bonus games; Apple OAuth; move static hosting to app origin; closed beta with 500–1,000 existing users | Subscribe → cancel → resubscribe → refund all produce correct entitlement state. Webhooks replayed 3× cause no double-grants. A metered-out free user can still spectate and re-play campaign levels. Meter never burns a play on a disconnect or a game abandoned in hand 1. |

**Blocked by open questions §11.1, §11.2, §11.4** — all three shape the meter schema and entitlement model. See §4.6.

### Phase 5 — Launch (Weeks 25–28) *[PRD Phase 5]*

| Delivers | Exit criteria |
|---|---|
| Campaign chapters 4–5; seasonal badge framework; load test to 500 concurrent rooms; runbooks (game-server drain, room migration, incident on-call); status page; public launch per Marketing Stage 2 | 500 concurrent simulated rooms at p95 < 250ms with a game-server restart mid-test and zero lost games. 99.5% uptime observed over the 2 weeks preceding launch. |

### 4.6 Answers to PRD §11 open questions

| # | Question | **Recommendation** | Blocks | Rationale |
|---|---|---|---|---|
| 1 | Initial value of N | **Launch at N = 10, with A/B cohorts 7 / 10 / 15 assigned at signup from day one of beta** | Phase 4 | Sales §4 already reasons to 10. Build the *cohort assignment and reporting* in Phase 4 even if all cohorts get 10 initially — retrofitting experiment infra after launch means throwing away the first cohort. Store `meter_cohort` on the user at creation; N is config, not code. |
| 2 | Shared meter or separate pools | **One shared pool across all modes, with Campaign Chapter 1 fully exempt** | Phase 3 (schema), Phase 4 (enforcement) | Directly per Sales §2. Separate pools force the player to do arithmetic and give us two numbers to tune instead of one. Exemption is a per-game boolean at completion time (`metered: false`), not a second counter. |
| 3 | Seasonal ladder length | **Weekly ladder only at launch. Monthly seasons with placement rewards → v2.** | Phase 3 | Weekly reset is already the product's ritual (meter + ladder + email all land Monday 00:00 UTC — Sales §2, Marketing §4). Adding monthly seasons at launch doubles the ladder schema, the reward logic, and the reset-job blast radius for a population too small to fill a monthly board meaningfully. Design `ladder_weekly` with a generic `period_type`/`period_start` so monthly is an insert, not a migration. |
| 4 | Grandfather existing users | **Yes.** Permanent Founding Player badge + 4 weeks unlimited from public launch + one-time 40% off annual at expiry | Phase 4 | Marketing §3 Stage 1 and Sales §4 both assume it, and it seeds the leaderboard the cold-start risk depends on. **Engineering implication:** entitlements must not be Stripe-derived. Model entitlement as *its own* table with a `source` (`stripe` \| `grant` \| `trial`) and an `expires_at`; Stripe becomes one writer among several. Getting this wrong means hand-editing rows for 1,000 founders. |

---

## 5. Analytics Event Schema (PRD §8)

**Principle: start firing these from the current static client in Phase 0.** The N decision (Sales §4) and the conversion funnel (Sales §5) are unanswerable without weeks of baseline data, and the branch's campaign/progression work is generating exactly that behavior *right now*, unmeasured.

**Envelope** — attached to every event by the client:

| Field | Type | Notes |
|---|---|---|
| `event` | string | Name from the table below |
| `ts` | ISO 8601 | Client clock; server also stamps `received_at` |
| `anon_id` | uuid | localStorage, created on first visit, survives signup |
| `user_id` | uuid \| null | Null pre-account; join on `anon_id` at signup for funnel continuity |
| `session_id` | uuid | Per tab-load |
| `app_version` | string | Git SHA injected at deploy |
| `engine_version` | string | From `ENGINE_VERSION` — needed for the drift risk in §6 |
| `platform` | `web` | Plus UA-derived device class server-side |

**Events:**

| Event | Properties | Fires when |
|---|---|---|
| `game_started` | `mode` (`solo` \| `campaign` \| `quick_match` \| `private`), `config` (`{difficulty, targetScore, stickTheDealer, allowAlone, levelId?, chapterId?}`) | `euchre:gameStart` — hook exists today |
| `game_completed` | `won` (bool), `duration` (seconds), `mode`, plus `final_score`, `hands_played`, `stars` (campaign), `metered` (bool — did it consume a play) | `euchre:gameOver` — hook exists today |
| `badge_earned` | `id` (badge slug) | Progression module award |
| `meter_exhausted` | *(none required)*; add `mode_attempted`, `games_this_week` | Soft wall shown at 0 remaining |
| `upgrade_viewed` | `trigger` (`meter_exhausted` \| `meter_warning` \| `locked_stat` \| `season_start` \| `post_badge` \| `pricing_page`) | Any upgrade surface renders — one per view, respecting the Sales §5 frequency cap |
| `upgrade_completed` | `sku` (`monthly` \| `annual`), plus `trial` (bool), `trigger` (carried from the viewed event), `amount_cents` | **Server-side, from the Stripe webhook — never trusted from the client** |

**Supporting events worth adding now** (cheap, and they answer the questions the six above will immediately raise): `signup_started {method}` / `signup_completed {method}`, `level_completed {levelId, stars, attempts}`, `invite_sent {channel}` / `invite_accepted`, `session_start`.

**Transport for the static phase:** batch into a localStorage ring buffer, flush every 15s and on `pagehide` (the existing `save` handler is already wired to `pagehide`) via `navigator.sendBeacon` to `POST /v1/events` — a thin logging endpoint that does one thing: validate shape, write to `analytics_events`, return 202. When the client is offline (PWA solo play), events queue and flush on reconnect; drop the oldest beyond ~500 events. **Deliberately no third-party analytics SDK:** GDPR consent surface (NFR-5), adblock loss rates on this demographic, and the fact that the questions we care about are all SQL joins against our own game data.

Two guardrails: a consent gate before any event leaves the device in the EU/UK, and a dashboard on day one showing games/player/week distribution and meter-hit rate — the two numbers Sales §4 says decide the business.

---

## 6. Risks (extends PRD §10 with implementation-level risks)

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| **Engine determinism drift** — deployed client (cached by service worker) runs a different `engine.js` than the server; legal-play sets diverge, moves get rejected, or a "provably fair" reveal fails to verify | High | High | Ship `ENGINE_VERSION`; **pin it per room at creation** and refuse to seat a client whose version mismatches (prompt a reload instead); include `engine_version` in the deal-verification payload; cross-runtime determinism test in CI (§3.3); bump the `sw.js` cache name on every engine change — today it's a hardcoded `'euchre-v1'` that will happily serve a stale engine forever |
| **WebSockets on PaaS free/low tiers** — Render free spins down; some proxies idle-timeout at 55–60s; some corporate/hotel networks block `wss` upgrades | High | High | Never use a spin-down tier for the game service; app-level ping/pong every 25s; exponential-backoff reconnect with the 60s grace (FR-9) as the safety net; validate a fallback path (long-poll or SSE + POST) before beta rather than during it |
| **Stripe webhook idempotency** — retries or out-of-order `checkout.session.completed` / `invoice.paid` / `customer.subscription.updated` double-grant or wrongly revoke Club | Medium | High | Persist every `event.id` in a `stripe_events` table and no-op on duplicates; make entitlement writes idempotent upserts keyed on `(user_id, source, period_end)`; verify signatures; **never** grant entitlement from the client's redirect-success page; reconcile nightly against the Stripe API; replay-test 3× as a Phase 4 exit criterion |
| **GDPR data residency & subject rights** (NFR-5) | Medium | High | EU-region PG replica or EU-primary if EU traffic materializes; DPA with each subprocessor (host, Stripe, email); build **export + delete endpoints in Phase 1**, not after a request arrives — retrofitting deletion across games/ladders/analytics is far worse than designing for it; anonymize rather than delete completed `games` rows (opponents' match history must survive); 13+ age gate at signup (COPPA) |
| **Room state loss on deploy/crash** — in-memory rooms die with the process, killing live games | Medium | High | Snapshot room state to Redis after every completed trick (cheap — the state object is small and already serializable); drain-on-deploy (stop accepting new rooms, wait for in-flight games, 10-min ceiling); on crash, restore from snapshot and re-seat players via reconnect tokens |
| **`ui.js` flow-control rewrite blows up scope** — game flow, AI scheduling, and rendering are interleaved in one 831-line closure | Medium | Medium | Extract a transport-agnostic `GameClient` interface (architecture.md §7) with Local and Remote implementations; do **not** rewrite the renderer or adopt a framework in the same change; keep solo/campaign on the local implementation permanently so a multiplayer regression can never break offline play |
| **Cold start makes ranked feel empty** (PRD §10, sharpened) | High | Medium | AI backfill from day one (FR-7) clearly labeled; concentrate beta invites in one timezone band (Midwest/Ontario per Marketing §2) to thicken the queue; publish "peak hours"; private tables as the primary early loop |
| **Local→server progression migration conflicts** — user plays offline on two devices, then signs in | Medium | Medium | One-time merge at first login with explicit rules (max of counters, union of badges, max stars per level), audit-logged; server authoritative thereafter; show the user what merged |
| **Solo PWA offline play regresses** as the client gains network dependencies | Medium | Medium | Treat offline solo play as a **shipped feature with a test**, not a legacy behavior: automated check that a cold-cached client can start and finish a campaign level with the network disabled |
| **Accessibility debt compounds** (NFR-4) | High | Medium | Fix in Phase 0 while the surface is 7 screens; add axe checks to CI; colorblind suit option is a small CSS/glyph change that doubles as a differentiator for this demographic |
| **Meter feels punitive / is trivially bypassed pre-Phase-4** | Medium | Medium | Keep the local meter advisory and unmonetized (§2.3); enforce only server-side; never burn a play on a disconnect or a game abandoned before hand 2 (Sales §2) |
| **Win-trading and collusion at small scale** (FR-23) | Medium | Medium | Repeat-opponent rate caps, rating-delta anomaly flags, private games unranked — see architecture.md §6. At beta scale, a weekly manual review of the top 20 is genuinely the highest-value control |
| **Solo-founder bus factor / operational load** | High | Medium | Boring stack (§3.1); managed Postgres with verified restores; runbooks in Phase 5; alert on 4 things only (5xx rate, WS connect failures, room count anomaly, webhook failures) — more alerts than a human can triage is the same as none |

---

## 7. What to Do Monday Morning

1. Create the npm workspace; move `js/engine.js` to `packages/engine` with the UMD tail intact and `ENGINE_VERSION` added. Pages keeps serving a copy — nothing visible changes.
2. Make the four §3.3 seam changes and write the cross-runtime determinism test.
3. Wire the §5 analytics envelope + `game_started` / `game_completed` off the `euchre:gameStart` / `euchre:gameOver` events that already exist, queuing to localStorage.
4. Rename the on-branch "leaderboard" to "Your Records" (§2.3) before anyone screenshots it.
5. Bump the `sw.js` cache name to include the build SHA.

None of that requires a server, a hosting decision, or an answer to any open question — and all of it is on the critical path.
