# Product Requirements Document
## Euchre Web App — Multiplayer Campaign Edition

**Version:** 1.0 (Draft)
**Date:** August 2026
**Status:** For review

---

## 1. Executive Summary

We are evolving our existing static-site euchre web app into a live, multiplayer, progression-driven game. Players will advance through a campaign of levels, earn badges as their skill and activity grow, and compete on global and social leaderboards for points and games played. Monetization follows a freemium model: free play up to N games per week, with a paid tier unlocking unlimited play (detailed in the companion Sales & Monetization Plan).

The euchre market validates this direction. Leading competitors (Euchre 3D, Euchre.com, Trickster Cards, Euchre Online) all combine live multiplayer, achievements, leaderboards, and ranked matchmaking — and report millions of players. However, most are mobile-first and lean heavily on casino-style token mechanics. Our differentiator is a clean, browser-first experience with a genuine skill-progression campaign rather than pay-to-play token grinding.

## 2. Problem Statement & Opportunity

**Current state:** Our app is a static, single-session euchre game. No accounts, no persistence, no social play, no reason to return.

**Problems this creates:**
- Zero retention loop — every visit starts from scratch
- No network effects — players can't bring friends
- No monetization surface — nothing to upgrade or unlock
- No skill expression — good players get nothing for being good

**Opportunity:** Euchre has a devoted, underserved audience concentrated in the US Midwest, Ontario, and parts of the UK/Australia/New Zealand. Players are social by nature (it's a 4-player partnership game) and skew toward an older, loyal demographic that values fairness and simplicity over flashy casino mechanics — exactly where incumbent apps are weakest per their own store reviews (complaints about ads, suspicious card distribution, and token paywalls).

## 3. Goals & Success Metrics

| Goal | Metric | Target (6 mo post-launch) |
|---|---|---|
| Retention | D7 retention | ≥ 25% |
| Engagement | Avg. games/player/week | ≥ 5 |
| Multiplayer adoption | % of games that are live multiplayer | ≥ 60% |
| Progression engagement | % of active players earning ≥1 badge/month | ≥ 50% |
| Monetization | Free → paid conversion | 3–5% |
| Growth | Weekly active players | 10x current unique visitors |

## 4. Target Users & Personas

**1. "League Night Linda" (55–70, Midwest US):** Plays euchre socially in person; wants to play with real people online when the group can't meet. Values: simplicity, fairness, playing with friends. Fears: complicated apps, feeling scammed.

**2. "Competitive Casey" (25–45):** Grew up playing with family, now wants ranked play and proof of skill. Values: leaderboards, stats, fair matchmaking. Will pay for unlimited play if the competition is real.

**3. "Lunch-break Lee" (30–55):** Plays a quick game or two against AI or in fast matchmaking. Values: fast game start, no friction, progress that accrues. The core free-tier user and the primary conversion target.

## 5. Scope

### In scope (this initiative)
1. Player accounts, profiles, and persistence
2. Real-time 4-player multiplayer (matchmaking + private tables)
3. Campaign mode: sequential levels with escalating challenge
4. Badge/achievement system
5. Points system and leaderboards (global, friends, weekly)
6. Free-tier game metering + paid subscription upgrade path
7. AI opponents/partners (needed for campaign and to backfill multiplayer seats)

### Out of scope (v1)
- Native mobile apps (responsive web + PWA only)
- Voice chat; in-game text chat limited to preset phrases ("quick chat") in v1
- Tournaments (v2 candidate)
- Cosmetic store / avatar customization (v2 candidate)
- Alternate rule variants beyond the standard options listed in §6.2

## 6. Functional Requirements

### 6.1 Accounts & Profiles
- **FR-1:** Email/password and OAuth (Google, Apple) sign-up. Guest play allowed for free-tier casual games but campaign progress, badges, and leaderboard placement require an account.
- **FR-2:** Profile shows display name, avatar (preset set in v1), level, badges, points, W/L record, games played, and win rate as maker/defender.
- **FR-3:** Friends list: add by username or invite link; see friends online.

### 6.2 Core Game (carried forward + hardened)
- **FR-4:** Standard 24-card euchre, right/left bower, 4 players in 2 partnerships, first to 10 points. Configurable options for private tables: Stick the Dealer, Canadian Loner, Screw the Dealer variants — these are table-stakes options in every leading competitor.
- **FR-5:** Server-authoritative game logic. All shuffling, dealing, and rule enforcement happen server-side to prevent cheating. Client is display + input only.
- **FR-6:** Provably fair shuffle (published RNG approach) — a direct answer to the most common complaint in competitor reviews ("rigged deals").

### 6.3 Multiplayer
- **FR-7:** Quick Match: matchmaking pairs players of similar rating within ~30 seconds; unfilled seats backfilled by AI at the appropriate difficulty (clearly labeled as bots).
- **FR-8:** Private tables: create a table with a shareable link/code; host picks rule options and can invite friends. Private games count toward games played but not ranked points.
- **FR-9:** Real-time sync via WebSockets, with reconnection grace (60s) — AI takes over a dropped seat and the player can reclaim it on reconnect.
- **FR-10:** Turn timer (configurable 15–45s in ranked; relaxed in private tables) with AI auto-play on timeout.
- **FR-11:** Quick-chat preset phrases and emotes; report/block controls; no free-text chat in v1 (safety + scope).

### 6.4 Campaign Mode (levels)
- **FR-12:** A structured single-player-vs-AI campaign of themed chapters (e.g., "Kitchen Table" → "Church Basement" → "County Fair" → "Regional Championship" → "Nationals"), each containing 5–10 levels.
- **FR-13:** Each level is a game (or short scenario) with defined win conditions and modifiers: beat harder AI, win by a margin, win as maker N times, successfully go alone, euchre the opponents, win with Stick the Dealer active, etc.
- **FR-14:** Levels award stars (1–3) based on performance; stars gate later chapters. Completing chapters awards badges and campaign points.
- **FR-15:** Campaign teaches strategy progressively — early levels double as an interactive tutorial (trump selection, ordering up, going alone), lowering the barrier for lapsed/new players.
- **FR-16:** Free tier includes the first chapter fully; campaign games count against the weekly free-game allotment thereafter (final metering rules in Sales Plan).

### 6.5 Badges & Progression
- **FR-17:** Player level (XP-based) separate from campaign progress: XP from any game played, bonus XP for wins, lones, euchres, and first-win-of-the-day.
- **FR-18:** Badge categories:
  - **Skill:** "Lone Ranger" (win a lone hand), "Euchred!" (euchre opponents 10 times), "Perfect Game" (win 10–0)
  - **Milestone:** games played (10/100/1,000), wins (10/100/500), campaign chapters completed
  - **Streaks & seasonal:** 5-win streak, weekly participation, seasonal event badges
  - **Social:** first friend game, hosted 10 private tables
- **FR-19:** Badges display on profile and next to name at the table; rare badges are visually distinct.

### 6.6 Points & Leaderboards
- **FR-20:** Two tracked ladders, as specified: **Points** (skill-weighted: base points per win, multipliers for lones/euchres/margin, adjusted by opponent rating) and **Games Played** (pure volume/participation).
- **FR-21:** Leaderboard views: Global, Friends, and Weekly (resets Monday 00:00 UTC). Weekly boards give newer players a real shot and drive the return habit.
- **FR-22:** Hidden matchmaking rating (Elo/Glicko-style) separate from visible points, so matchmaking stays fair even as points inflate.
- **FR-23:** Anti-abuse: private-table games excluded from points; win-trading detection; rate caps on points earned from repeatedly beating the same opponents.

### 6.7 Metering & Upgrade (integration points; full model in Sales Plan)
- **FR-24:** Weekly game counter visible in the header (e.g., "7 of 10 free games left"), resetting weekly.
- **FR-25:** Soft-wall upgrade prompt when the allotment is exhausted, with the option to spectate friends' games or review completed campaign levels for free (keep users in-app even when metered).
- **FR-26:** Payment via Stripe (web) with monthly and annual subscription SKUs.

## 7. Non-Functional Requirements
- **NFR-1:** Move-to-update latency < 250ms p95 for players in-region; playable experience up to 500ms.
- **NFR-2:** Support 5,000 concurrent games at launch scale; horizontally scalable game servers.
- **NFR-3:** Responsive web, installable PWA; works on desktop and mobile browsers (Chrome, Safari, Edge, Firefox).
- **NFR-4:** WCAG 2.1 AA accessibility targets (colorblind-safe suits option, keyboard play on desktop).
- **NFR-5:** GDPR/CCPA-compliant data handling; COPPA-conscious (13+ age gate).
- **NFR-6:** 99.5% uptime target for game services.

## 8. Technical Approach (high level)
- **Frontend:** Extend existing web client; migrate to a framework component structure if not already; WebSocket client with optimistic UI and server reconciliation.
- **Backend:** Stateless API (accounts, profiles, leaderboards, metering) + stateful real-time game service (authoritative game rooms). Redis for presence/matchmaking queues; Postgres for persistence; scheduled jobs for weekly leaderboard resets and meter resets.
- **AI:** Rules-based AI with difficulty tiers for campaign and seat backfill (existing single-player AI is the starting point; add difficulty parameterization).
- **Analytics:** Event pipeline from day one (game_started, game_completed, badge_earned, meter_exhausted, upgrade_viewed, upgrade_completed) — required to tune N and pricing.

## 9. Phasing & Milestones

**Phase 1 — Foundation (Weeks 1–6):** Accounts, profiles, server-authoritative game engine, AI difficulty tiers, analytics pipeline.

**Phase 2 — Multiplayer (Weeks 5–12):** Matchmaking, private tables, reconnection handling, quick chat, moderation basics.

**Phase 3 — Progression (Weeks 10–16):** Campaign chapters 1–3, XP/levels, badge system, points engine, leaderboards.

**Phase 4 — Monetization + Beta (Weeks 14–18):** Metering, paywall, Stripe integration, pricing experiment scaffolding; closed beta with existing users.

**Phase 5 — Launch (Weeks 18–20):** Campaign chapters 4–5, seasonal badge framework, public launch aligned with marketing plan.

## 10. Risks & Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Cold-start: not enough players for live matches | High | AI backfill in every mode from day one; friends/private tables as primary loop early; regional launch focus (Midwest US + Ontario) |
| Metering feels punitive and drives churn | High | Generous initial N, watch meter_exhausted → churn cohort data, soft-wall design, spectating stays free |
| Perceived unfair deals (top competitor complaint) | Medium | Provably fair shuffle + published methodology; surface deal statistics |
| Cheating/collusion in ranked | Medium | Server-authoritative logic, private games unranked, collusion detection heuristics |
| Scope creep (chat, tournaments, cosmetics) | Medium | Explicit v1 out-of-scope list above; v2 backlog |

## 11. Open Questions
1. Initial value of N (free games/week) — recommend launching at 10 and A/B testing 7 vs 10 vs 15 (see Sales Plan).
2. Do campaign vs multiplayer games draw from the same weekly meter or separate pools?
3. Seasonal ladder length — weekly only, or add monthly seasons with placement rewards?
4. Do we grandfather existing users with a founding-player badge and a temporary unlimited period? (Recommended: yes — see Marketing Plan.)

## 12. Companion Documents
- Marketing Strategy (marketing-strategy.md)
- Sales & Monetization Plan (sales-monetization-plan.md)
