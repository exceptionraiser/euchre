# Sales & Monetization Plan
## Euchre Multiplayer Campaign Edition

**Companion to:** PRD v1.0 · Marketing Strategy
**Model:** Freemium — free access up to N games/week, subscription for unlimited play

---

## 1. Monetization Philosophy

We sell **more of the thing people already love** (game plays), never gameplay advantage. No pay-to-win, no tokens, no energy timers dressed up as fun. This is both an ethical stance and our sharpest competitive positioning: the major euchre apps monetize via ads, chip purchases, and casino-style token economies — the exact things their own reviews complain about.

Rule of thumb for every future monetization idea: *Would a league player consider it fair?* If not, it's out.

## 2. The Free Tier (the product's top of funnel)

**Included free, every week:**
- **N game plays per week** (launch recommendation: **N = 10**, see §4) across all modes (quick match, private tables, campaign) from a single shared meter — simple to understand, simple to display
- Campaign Chapter 1 games are **exempt from the meter** (it's the tutorial; never meter learning)
- Full access to profile, badges already earned, stats, leaderboards, friends
- **Spectating friends' games is always free and unmetered** — keeps metered-out players in the app and socially engaged
- Meter resets Monday 00:00 UTC alongside the weekly leaderboard (one ritual moment per week)

**Meter UX principles:**
- Always-visible counter ("7 of 10 games left this week") — no surprise walls
- Warning at 2 remaining; soft wall at 0 with three options: upgrade, invite a friend (+5 bonus games for both — a growth loop, not just a paywall), or spectate/review for free
- A game only consumes a play if it reaches completion past the first hand (disconnects and instant aborts don't burn plays — critical for trust)

## 3. The Paid Tier — "Club Membership"

**Single subscription (keep it simple at launch):**

| SKU | Price | Notes |
|---|---|---|
| Monthly | **$4.99/mo** | Impulse-friendly; below the streaming-service mental threshold |
| Annual | **$39.99/yr** (~$3.33/mo, 33% off) | Push this at every upgrade moment; annuals stabilize revenue and reduce churn |

**Club Membership includes:**
- **Unlimited game plays** (the headline benefit)
- Ad-free forever (if/when free tier carries light ads — see §6)
- Club badge + name flair at the table (visible status, zero gameplay advantage)
- Extended stats: hand history, per-position win rates, bid analysis
- Early access to seasonal events and new campaign chapters (1 week early)
- Create private tables with full rule customization (free users can *join* any table — never let the paywall break a friend group; only the *host* needs Club for exotic rule sets)

**Explicit non-benefits (published):** no gameplay advantages, no better cards, no matchmaking favoritism. State this on the pricing page — it's a selling point.

## 4. Choosing and Tuning N

N is the single most important number in the business. Framework:

- **Too high** → nobody hits the wall → no conversions
- **Too low** → casual players feel punished → churn before habit forms
- **Right** → habitual players (the ones who love it) hit the wall in week 2–4, *after* the habit exists

**Launch at N = 10** (≈ 1–2 games/day of the average casual pattern; a nightly player burns through in 3–4 days). Instrument from day one:

1. Distribution of games/player/week for free users
2. % of weekly actives hitting the meter (healthy target: **15–25%**)
3. Conversion rate of meter-hitters within 14 days (target: **15–20%** of that group)
4. Churn rate of meter-hitters who don't convert (watch for > free-user baseline)

**A/B plan (Phase 4 beta + first 8 weeks):** test N = 7 / 10 / 15 by cohort. Decision rule: pick the N that maximizes (conversions × LTV) − (meter-driven churn × avg free-user referral value). Revisit quarterly.

**Grandfathering:** Founding beta players get unlimited play for 4 weeks post-launch, then a one-time 40% off annual offer. (Coordinated with Marketing Stage 1.)

## 5. Conversion Funnel & Sales Motions

This is a self-serve consumer product; "sales" = conversion architecture.

**Moment-of-desire upgrade prompts (the only places we sell):**
1. **Meter exhausted** (primary) — soft wall, annual-first framing
2. **Meter warning at 2 left** on a win streak — "Don't let the streak end"
3. **Locked stat tap** — a free user tapping extended stats sees a preview + upgrade
4. **Season/event start** — Club gets early access
5. **Post-badge high** — occasional, capped frequency

**Frequency guardrails:** max 1 interstitial upgrade prompt per session; never interrupt an active game; every prompt has a one-tap dismiss. Pushy paywalls burn the trust positioning that the whole strategy rests on.

**Trial:** 7-day free trial on annual SKU only (trial→annual converts better and self-selects committed players). One trial per account.

**Win-back:** cancelled subscribers keep Club through the paid period, then get a 3-month 30% offer at day 30 post-lapse.

**Payments:** Stripe on web (full margin — a structural advantage over app-store competitors paying 15–30% platform fees). If/when native apps ship, keep web checkout as the promoted path where policy allows.

## 6. Secondary Revenue (later, carefully)

- **Light ads for free tier (post-launch, only if needed):** banner between games only — never mid-game, never forced video. Also makes "ad-free" a real Club benefit. Decision gate: only if subscription revenue alone can't cover infra by month 6.
- **Cosmetics (v2):** card backs, table felts, avatar frames. Sold à la carte or earned via play; Club members get a monthly cosmetic drop.
- **Tournaments (v2):** free entry weekly tournament for all; premium tournaments (bigger badge prestige) for Club.
- **Gifting:** gift a month/year of Club — natural fit for a family game (grandkids gifting grandparents is a real vector in this demographic).

**Never:** loot boxes, chip/token economies, paid rating boosts, selling extra plays à la carte (à la carte plays would cannibalize subscriptions and recreate the token feel we're positioned against).

## 7. Financial Model (illustrative, 6-month horizon)

Assumptions: 20,000 WAU by month 6 · 20% hit meter · 17% of those convert · 60/40 monthly/annual mix.

| Line | Value |
|---|---|
| Weekly actives (mo. 6) | 20,000 |
| Paying subscribers | ~680 (3.4% of WAU) |
| Blended ARPU (paying) | ~$4.40/mo |
| MRR (mo. 6) | **~$3,000** |
| Infra cost estimate | $500–1,000/mo at this scale |

Not a rocket ship at month 6 — this is a compounding retention business. The levers that matter: WAU growth (marketing plan), meter-hit rate (N tuning), and conversion rate (funnel work). At 100k WAU with the same rates, MRR ≈ $15k with largely flat costs.

**Break-even guardrail:** subscription revenue should cover infrastructure + payment fees by month 4–5 at projected growth; if not, pull the ads lever (§6) before touching N downward.

## 8. Pricing Page Copy (draft)

> **Play free, forever.** 10 games every week, the full first campaign chapter, badges, leaderboards, and friends — on the house.
>
> **Club Membership — $4.99/mo or $39.99/yr.** Unlimited games. Full stats. Early seasons. Your name in club colors at the table. And our promise: membership never buys better cards or easier opponents. Just more euchre.

## 9. Risks

| Risk | Mitigation |
|---|---|
| Meter suppresses the viral loop (free users are the invite engine) | Invitee bonus games; spectating free; never meter joining a friend's table if host has Club (evaluate in beta) |
| Price anchoring vs. "free" competitors | Positioning: they pay with ads, tokens, and rigged-feeling deals; we don't. Publish the fairness promise |
| Conversion below model | Trial introduction, annual discounting, N reduction test — in that order |
| Refund/chargeback friction | Generous 14-day refund policy, self-serve cancel (also a trust signal) |
