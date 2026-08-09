# Architecture — Euchre Multiplayer

**Companion to:** PRD v1.0 · [build-plan.md](./build-plan.md)
**Scope:** the multiplayer system design an engineer can start Phase 2 from
**Core bet:** `packages/engine` (extracted from `js/engine.js`) is the *same* code on client and server. The server runs it authoritatively (FR-5); the client runs it for solo/campaign and for optimistic rendering.

---

## 1. System Diagram

```mermaid
flowchart TB
  subgraph clients["Browser clients (PWA)"]
    C1["Client A<br/>engine.js + UI"]
    C2["Client B"]
    C3["Client C / AI seat"]
  end

  CDN["Static assets / CDN<br/>GitHub Pages → app origin at Phase 4<br/>app shell, engine.js, learn/ hub"]

  API["API service (stateless, N replicas)<br/>accounts · profiles · friends · ladders<br/>meter · Stripe webhooks · /v1/events"]
  GS["Game service (stateful, room-sharded)<br/>authoritative engine loop · WS rooms<br/>matchmaker · turn timers"]

  PG[("Postgres<br/>users · games · badges<br/>ladders · subscriptions · meters")]
  RD[("Redis<br/>presence · matchmaking queues<br/>room routing · room snapshots<br/>rate limits · event buffer")]

  JOBS["Scheduled jobs (pg-boss)<br/>weekly reset Mon 00:00 UTC<br/>ladder rollup · meter reset<br/>win-trading scan · analytics rollup"]

  STRIPE["Stripe<br/>Checkout · Portal · webhooks"]

  C1 & C2 & C3 -->|HTTPS: shell, assets| CDN
  C1 & C2 & C3 -->|HTTPS/JSON: auth, profile, ladders| API
  C1 & C2 & C3 <-->|WSS: intents ⇄ state deltas| GS

  API --> PG
  API --> RD
  GS --> RD
  GS -->|game results, XP, badges, meter| API
  GS -.->|direct writes: game rows| PG

  JOBS --> PG
  JOBS --> RD
  STRIPE -->|webhook| API
  API -->|Checkout session| STRIPE
```

**Why the split:** the API is stateless and scales on RPS; the game service is stateful (rooms live in memory) and scales on concurrent rooms. Separating them means a game-server deploy doesn't take down signup or the marketing site, and the marketing traffic spike at launch doesn't compete with the game loop for CPU.

**Routing:** `GET /v1/rooms/:id/route` (API) → Redis `room:{id}:server` → the client dials that game-server instance directly. One indirection, no sticky-session proxy needed.

---

## 2. Game Room Lifecycle

```mermaid
stateDiagram-v2
  [*] --> Created: matchmaker pop OR private-link create
  Created --> Seating: allocate room on a game server
  Seating --> Seating: humans join / seats reserved
  Seating --> Starting: 4 seats filled (humans + AI backfill)
  Seating --> Abandoned: host leaves before start
  Starting --> Playing: commit published, deal dealt
  Playing --> Playing: intent → validate → apply → broadcast delta
  Playing --> Paused: seat drops (grace window open)
  Paused --> Playing: reclaim ≤ 60s OR AI takes over
  Playing --> Completed: score ≥ targetScore
  Completed --> [*]: persist, award, meter, teardown
  Abandoned --> [*]
```

### 2.1 Created

Two entry paths, one room type:

| Path | How | Ranked? |
|---|---|---|
| **Quick Match** (FR-7) | Matchmaker pops 4 players from the Redis queue (§4) | Yes |
| **Private table** (FR-8) | `POST /v1/rooms` with host's rule options → returns `{roomId, joinCode, url}` | **No** (FR-23) |

Room record: `{roomId, serverId, mode, ranked, rules, engineVersion, seats[4], createdAt}`. `engineVersion` is **pinned at creation** — a client on a different engine build is refused with `ENGINE_MISMATCH` and prompted to reload (see build-plan §6). Never silently seat a mismatched client.

### 2.2 Seat filling

- Seats 0–3 map to the engine's existing seat indices; partnerships are `p % 2` (`teamOf`), unchanged from `engine.js`.
- Private tables: host assigns seats or first-come; free users can always *join* a Club host's table (Sales §3).
- **AI backfill (FR-7):** any seat unfilled when the start timer expires (30s quick match, host-triggered for private) gets an AI seat at the room's difficulty tier. AI seats are **labeled in the seat payload** (`{kind: "ai", difficulty, name}`) — the client must render the bot badge; the PRD requires bots be clearly labeled and the Sales positioning depends on not deceiving players.
- AI decisions come from the existing `aiBidRound1` / `aiBidRound2` / `aiChoosePlay` / `chooseDiscard` with the room's `DIFF` tier, driven by the room RNG so a game replays identically.

### 2.3 Authoritative loop

The server holds the canonical `state` object. Clients send **intents**, never state.

| Client → server intent | Validation | Engine call |
|---|---|---|
| `{t:"bid", pass:true}` | phase ∈ {bid1,bid2}, `state.bidTurn === seat`, not stuck-dealer | `bidPass(state, seat)` |
| `{t:"bid", orderUp:true, alone}` | phase = bid1, turn, `allowAlone` if `alone` | `bidOrderUp(state, seat, alone)` |
| `{t:"bid", suit, alone}` | phase = bid2, turn, `suit !== state.upcard.suit` | `bidCallSuit(state, seat, suit, alone)` |
| `{t:"discard", card}` | phase = discard, `seat === state.dealer`, card ∈ hand | `dealerDiscard(state, card)` |
| `{t:"playCard", card}` | phase = play, `state.turn === seat`, **`card ∈ legalPlays(state.hands[seat], state.trick, state.trump)`** | `playCard(state, seat, card)` |
| `{t:"quickChat", id}` | rate-limited, id ∈ preset list (FR-11) | — |

`legalPlays()` is the move validator and it already exists in `engine.js` — this is the payoff of the shared-engine bet. An illegal intent is answered with `{t:"reject", reason, resync: <redacted state>}`; the client snaps back. Every intent carries a monotonic `seq` per seat for idempotency on reconnect replay.

**Broadcast = per-seat deltas.** `state` contains **all four hands and the kitty**. Never broadcast it raw. `redactFor(state, seat)` (build-plan §3.3, change #4) strips other players' `hands`, keeps `hands[other].length` for card-back rendering, and hides `kitty` except the face-up `upcard` during bidding. Deltas are JSON patches against the last acked view; a full redacted snapshot is sent on join, resync, and every hand start.

**Turn timers (FR-10):** server-side only. `setTimeout` per turn, 15–45s configurable for ranked, relaxed/off in private tables. On expiry the server plays for the seat using the AI (`aiChoosePlay` / `aiBidRound1|2`) and broadcasts a `timeout` flag so the UI can show it. Client-side countdowns are cosmetic and derived from a server-sent `deadlineAt`.

### 2.4 Reconnection (FR-9)

```
disconnect → mark seat "away", start 60s grace, broadcast seat status
  ├─ turn arrives during grace → AI plays that turn (game does not stall)
  ├─ reconnect ≤ 60s with valid reclaim token → seat restored, full redacted snapshot sent, "away" cleared
  └─ grace expires → seat converts to AI for the remainder; seat can still be reclaimed until the game ends
```

Reclaim token: signed `{roomId, seat, userId, nonce}`, stored in Redis with the room, handed to the client at seat time and kept in `sessionStorage`. Guests (no account) get the same token — a dropped guest must be able to rejoin their friend's table.

Room state is snapshotted to Redis after every completed trick, so a game-server crash or deploy restores rooms rather than losing them.

### 2.5 Completion

On `gameOver` the server, in one transaction:

1. Persists `games` + 4 `game_players` rows (final score, seats, maker stats, AI flags, `engine_version`, `seed`, `commit`).
2. Awards XP and evaluates badges (FR-17/18) — **idempotent**, keyed on `(user_id, badge_id)` and `(user_id, game_id)`.
3. Updates ranked points and Glicko-lite rating (FR-20/22) — **only if `ranked = true`** (FR-23).
4. Upserts `ladder_weekly` for the current period.
5. **Decrements the meter** — per Sales §2, *only* if the game reached completion past the first hand and is not a Chapter-1 campaign game. Concretely: `metered = completed && hands_played >= 2 && !chapter1`. Disconnects and instant aborts never burn a play; this is a trust commitment, so it belongs in one place with a test, not scattered across handlers.
6. Emits `game_completed` (build-plan §5) server-side with `metered`.

Then reveals the shuffle seed (§3) and tears the room down.

---

## 3. Provably-Fair Shuffle (FR-6)

Goal: a player who suspects a rigged deal can verify, after the fact, that the server committed to the deck **before** seeing anyone's cards. Implementable in an afternoon; the marketing value (Marketing §1, differentiator #2) is large.

### 3.1 Protocol

```mermaid
sequenceDiagram
  participant S as Server
  participant P as Players
  S->>S: serverSeed = crypto.randomBytes(32)
  S->>P: commit = SHA256(serverSeed || ":" || gameId || ":" || handNumber)
  Note over P: commit is broadcast BEFORE any card exists
  P->>S: (optional) clientSeed per seat
  S->>S: finalSeed = HMAC-SHA256(serverSeed, gameId:handNumber:clientSeeds)
  S->>S: deck = fisherYates(makeDeck(), csprng(finalSeed))
  S->>P: deal (redacted per seat)
  Note over S,P: hand plays out
  S->>P: reveal serverSeed
  P->>P: verify SHA256(serverSeed...) == commit AND replay shuffle == observed deck
```

### 3.2 The RNG (specify it exactly — "we use a CSPRNG" is not verifiable)

```
csprng(seed):                       # HMAC-SHA256 counter stream, deterministic
  counter = 0
  buffer  = []
  next32():
    if buffer empty:
      block  = HMAC_SHA256(key = seed, msg = uint64_be(counter++))   # 32 bytes
      buffer = 8 × uint32_be words from block
    return buffer.shift()

  nextBelow(n):                     # unbiased — rejection sampling, no modulo bias
    limit = floor(2^32 / n) * n
    loop: x = next32(); if x < limit: return x % n

fisherYates(deck, rng):             # identical to engine.js shuffle(), seeded
  for i = deck.length - 1 down to 1:
    j = rng.nextBelow(i + 1)
    swap(deck[i], deck[j])
```

This is exactly `engine.js:shuffle(deck, rng)` (line 24) with an injected `rng` — the reason build-plan §3.3 change #1 (`deal(state, rng)`) is non-negotiable. Card order after shuffle maps to seats via the existing `deal()`: `hands[p] = deck.slice(p*5, p*5+5)`, `kitty = deck.slice(20)`, `upcard = kitty[0]`.

### 3.3 Verification surface

- `GET /v1/games/:id/fairness` → `[{handNumber, commit, serverSeed, clientSeeds, engineVersion, deck}]` for every completed hand.
- A static `/fair` page that takes a seed + gameId + handNumber, recomputes the commit and the deck **in the browser using the same `engine.js`**, and shows a green check. Publish the pseudocode above on it. Reddit's r/euchre will actually run this — that's the point (Marketing §3 Stage 2).
- Every hand's commit is shown in-game (truncated) and archived in `games.fairness`.

### 3.4 Honest limits (publish these too)

- **The server chooses when to commit.** A malicious operator could generate many candidate seeds and publish only a favorable commit. The commit proves *the deck wasn't changed after dealing*, not that the seed was chosen indifferently.
- **The client-entropy extension closes that gap** and is the reason to build it: with each seat contributing a `clientSeed` before the deal, the final deck depends on inputs the server cannot control. Make it opt-in at first (a "contribute entropy" toggle in table settings), default-on for ranked once it's proven — it costs one extra round trip during seating.
- Reveal happens **after the hand**, not after the game, so nothing about the current hand leaks; but a revealed seed for hand *k* tells nothing about hand *k+1* (independent seeds per hand).
- This proves shuffle integrity only. It does not prove the matchmaker, the AI, or the ratings are fair — don't overclaim.

---

## 4. Matchmaking (FR-7, FR-22)

### 4.1 Queue

Redis sorted set per bracket: `ZADD mm:ranked:{region} <rating> <userId>`, plus `mm:ranked:{region}:enqueued` (hash of enqueue timestamps). Region from the client's connect latency, defaulting to `na-central` (Midwest/Ontario focus, Marketing §2).

**Widening bands** — a single matchmaker tick (250ms) per region:

| Elapsed | Band | Behavior |
|---|---|---|
| 0–10s | ±75 rating | Tight — best match quality |
| 10–20s | ±200 | Widen |
| 20–30s | ±400 | Widen again |
| **30s** | any | **Form a room with whoever is queued; AI-backfill remaining seats** (FR-7) |

Pop 4 via `ZRANGEBYSCORE` around the oldest waiter's rating, remove atomically with a Lua script (prevents double-seating under multiple matchmaker instances), then allocate a room and push `match_found` over each player's WS.

**Partnering:** within a popped group, pair to minimize |teamRatingA − teamRatingB| — a 3-way comparison, negligible cost, materially better games. Duos who queue together are kept as partners.

### 4.2 Hidden rating (FR-22) — Glicko-lite

Visible **Points** (FR-20) inflate by design; **rating** must not. Store `rating` (µ, start 1500), `rd` (deviation, start 350, floor 60), and `last_rated_at` on `profiles`.

- Team game → compute an expected score from mean team ratings; update all four players toward the outcome, scaled by `rd`.
- RD inflates with inactivity (`rd = min(350, sqrt(rd² + c²·weeks))`) so returning players re-place quickly.
- **AI-backfilled games are unrated** — otherwise ratings are gameable by farming bots. They still count toward Games Played (FR-20's second ladder) and XP.
- Private tables are unrated and unranked (FR-23).

### 4.3 Private tables (FR-8, FR-23)

`POST /v1/rooms {rules, visibility:"private"}` → `{roomId, joinCode}` and a shareable `?join=CODE` URL. Bypasses the queue and rating entirely. `ranked=false` is set at creation and is **immutable** — no path exists to promote a private room to ranked, which removes an entire class of collusion exploits by construction. Guests may join with a display name and no account (Marketing §3: zero-friction invite is the growth engine); their results persist to the account only if they sign up in the same session (`anon_id` join, build-plan §5).

---

## 5. Data Model Sketch

Postgres. Columns and key indexes only — not full DDL.

| Table | Key columns | Indexes / notes |
|---|---|---|
| `users` | `id uuid pk`, `email citext unique`, `password_hash`, `oauth_provider`, `oauth_subject`, `birth_year` (13+ gate, NFR-5), `created_at`, `deleted_at` | `unique(oauth_provider, oauth_subject)`; soft delete for GDPR (anonymize, don't cascade — opponents' match history must survive) |
| `profiles` | `user_id pk fk`, `display_name citext unique`, `avatar_id`, `xp int`, `level int`, `rating real`, `rd real`, `points_lifetime int`, `games_played int`, `wins int`, `maker_wins`, `defender_wins`, `meter_cohort` (7/10/15, build-plan §4.6) | `unique(display_name)`; `idx(rating)` for matchmaking seeding |
| `friendships` | `user_id`, `friend_id`, `status` (`pending`\|`accepted`\|`blocked`), `created_at` | `pk(user_id, friend_id)`; `idx(friend_id, status)`; blocks are directional and enforced at matchmaking |
| `games` | `id uuid pk`, `mode`, `ranked bool`, `rules jsonb`, `engine_version`, `started_at`, `ended_at`, `winner_team`, `score_us`, `score_them`, `hands_played`, `fairness jsonb` (per-hand commit/seed), `room_id` | `idx(ended_at desc)`; `idx(mode, ranked, ended_at)`; partition by month once past ~10M rows |
| `game_players` | `game_id fk`, `seat int`, `user_id fk null`, `is_ai bool`, `ai_difficulty`, `team int`, `won bool`, `points_awarded`, `xp_awarded`, `rating_before`, `rating_after`, `left_early bool` | `pk(game_id, seat)`; `idx(user_id, game_id desc)` — the profile/history hot path; `idx(user_id, is_ai)` for anti-abuse scans |
| `badges` | `id text pk` (slug), `category`, `name`, `description`, `rarity`, `criteria jsonb` | Static-ish; seeded via migration so badge logic is versioned |
| `user_badges` | `user_id`, `badge_id`, `earned_at`, `game_id null` | `pk(user_id, badge_id)` — **the idempotency guarantee for award replay**; `idx(user_id, earned_at desc)` |
| `ladder_weekly` | `period_type` (`weekly`, room for `monthly` in v2 — build-plan §4.6), `period_start date`, `user_id`, `points int`, `games int`, `rank int null` | `pk(period_type, period_start, user_id)`; `idx(period_type, period_start, points desc)` — serves the global board; friends board = same index + join on `friendships` |
| `subscriptions` | `id`, `user_id fk`, `source` (`stripe`\|`grant`\|`trial`), `sku` (`monthly`\|`annual`), `status`, `current_period_end`, `stripe_customer_id`, `stripe_subscription_id`, `cancel_at_period_end` | `idx(user_id, status)`; `unique(stripe_subscription_id)`. **`source` is what makes founder grandfathering (PRD §11.4) a row insert instead of a Stripe hack** |
| `stripe_events` | `event_id text pk`, `type`, `received_at`, `processed_at` | Webhook idempotency ledger (build-plan §6) — insert-then-process, no-op on conflict |
| `meter_weeks` | `user_id`, `week_start date`, `games_used int`, `bonus_games int` (referrals, Marketing §3), `limit_snapshot int` | `pk(user_id, week_start)`; increment is `INSERT … ON CONFLICT DO UPDATE` so the reset job is optional, not load-bearing — a missed job degrades to "new week row starts at 0" |
| `analytics_events` | `id bigserial`, `event text`, `user_id null`, `anon_id`, `session_id`, `ts`, `received_at`, `app_version`, `engine_version`, `props jsonb` | `idx(event, ts)`; `idx(user_id, ts)`; GIN on `props` only if needed; partition by week, drop/rollup after 90 days |
| `reports` | `id`, `reporter_id`, `reported_id`, `game_id`, `reason`, `note`, `status`, `created_at` | `idx(reported_id, created_at desc)` — FR-11 |

**Entitlement rule (one place, one function):** a user is Club iff any `subscriptions` row has `status='active' AND current_period_end > now()`, regardless of `source`. Every meter check and Club-feature gate calls that function. Nothing else reads Stripe state.

---

## 6. Anti-Abuse (FR-23)

| Vector | Control | Where |
|---|---|---|
| Collusion / win-trading in ranked | **Private games are unranked by construction** (§4.3) — removes the easiest vector entirely | Room creation |
| Farming the same opponent | Diminishing points: 100% / 60% / 30% / 0% for the 1st–4th+ ranked win vs. the same opponent in a rolling 7 days | Completion pipeline |
| Farming AI seats | AI-backfilled games are unrated (§4.2) and award reduced ranked points | Completion pipeline |
| Rating manipulation | Nightly anomaly scan: rating delta > 3σ for the week, >70% of ranked games against ≤3 distinct opponents, improbable win/loss alternation between a pair, new-account rating spikes → flag for review, not auto-ban | `pg-boss` job → admin queue |
| Stalling / AFK | Server-side turn timers with AI auto-play (§2.3); 3 timeouts in a game → seat converted to AI and a soft strike recorded; repeated strikes → ranked cooldown | Game service |
| Client tampering | Server-authoritative engine (FR-5) + `legalPlays` validation + per-seat redaction — a tampered client cannot see or play what it shouldn't. Intent rate limits per seat per second | Game service |
| Multi-accounting | Rate-limit signups per IP/device fingerprint; unverified emails can't appear on ranked ladders; referral bonus requires the invitee to complete 3 games | API |
| Harassment (FR-11) | No free text in v1 (preset quick chat only) collapses the surface. **Report** → `reports` row with the `game_id` for context. **Block** → mutual matchmaking exclusion + hidden from friend search + quick chat suppressed | API + matchmaker |
| Leaderboard griefing | Ladder writes only from the completion pipeline (never from a client endpoint); flagged accounts excluded from public boards pending review | Completion pipeline |

**Scale note:** at beta and early-launch populations, a weekly human review of the top 20 ranked accounts plus the flag queue catches more than any heuristic. Build the flags and the admin list; don't build auto-banning until the population justifies the false-positive cost.

---

## 7. Migration Path — How the Static Client Evolves

**The rule: solo and campaign never stop working offline.** The PWA playing a full campaign level on a plane is a genuine differentiator (every major competitor is an online-first mobile app) and a hedge against every backend risk in build-plan §6. It stays.

### 7.1 The seam: one `GameClient` interface, two implementations

Today `js/ui.js` calls the engine directly and schedules AI turns with `delay()`/`flowToken`. Introduce a transport-agnostic interface between them:

```js
// GameClient
//   on(event, cb)              'state' | 'message' | 'seat' | 'ended' | 'error'
//   send(intent)               {t:'bid'|'playCard'|'discard'|'quickChat', ...}
//   getView()                  redacted state for seat 0 (or full state, locally)
//   dispose()
```

| Implementation | Backs | Behavior |
|---|---|---|
| `LocalGameClient` | Solo, **campaign**, tutorial, offline | Wraps `engine.js` in-process — this is today's `ui.js` flow logic (AI scheduling, `step()`, `delay()`) moved behind the interface. **No network. Ships in the service worker cache. Works forever.** |
| `RemoteGameClient` | Quick Match, private tables, spectating | Opens `wss://`, sends intents, applies deltas, handles reconnect/resync. Same event surface, so the renderer doesn't know the difference. |

`ui.js` keeps its renderer (`render`, `renderHand`, `renderBidPanel`, `cardEl`, overlays) essentially unchanged — it renders a *view*, and a redacted server view has the same shape as a local state (`hands[0]` is your hand; other seats already render as `state.hands[p].length` card backs, which is exactly what redaction preserves). This is why the existing renderer survives the transition intact.

### 7.2 Sequence

| Step | Change | Player-visible? |
|---|---|---|
| 1 | Extract `LocalGameClient` from `ui.js`; keep solo/campaign on it; ship to Pages | No — pure refactor, existing behavior is the regression test |
| 2 | Add `RemoteGameClient` + WS layer behind a feature flag; new menu entries "Play Online" / "Private Table" | New modes appear; old modes untouched |
| 3 | Accounts land; local progression migrates up once (build-plan §6); server becomes authoritative for badges/stars | Sign-in appears; progress becomes cross-device |
| 4 | Move app shell to the app origin (Phase 4) so session cookies are first-party; `learn/` stays on Pages | No |
| 5 | Meter and Club gates read server entitlement instead of localStorage | Meter becomes real |

### 7.3 Offline behavior after multiplayer ships

| Mode | Offline |
|---|---|
| Solo vs. AI | **Works** |
| Campaign | **Works** — progress queues locally, syncs on reconnect |
| Coach/tutorial (`explainBid`/`suggestPlay`) | **Works** |
| Profile, badges (read) | Works from last-synced cache |
| Quick Match, private tables, spectate, ladders | Requires network — show a clear offline state, offer solo/campaign instead |

Service-worker discipline: cache name must include the build SHA (today it's a hardcoded `'euchre-v1'` in `sw.js` that will serve a stale engine indefinitely — see build-plan §6), and `engine.js` must be revalidated on activate so the client's engine version can't silently drift from the server's.

### 7.4 What we are explicitly *not* doing

- **No framework rewrite.** PRD §8 says "migrate to a framework component structure if not already" — for this team and this UI (one table, seven screens, an 831-line renderer that works), that's cost with no payoff. Revisit only if the component count actually explodes.
- **No bundler on the critical path.** Plain `<script>` tags keep the Pages deploy a zero-build artifact upload; add a bundler only when the API client's dependency footprint demands it.
- **No second euchre implementation.** Ever. If server logic and client logic disagree, one of them is a bug in a shared package — not a protocol negotiation.
