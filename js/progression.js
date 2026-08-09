/* Progression: XP, levels, badges, on-device weekly ladders, profile screen.
   Listens to the game events emitted by ui.js and never touches engine/ui
   internals. All data is local to this device (localStorage). */
(function () {
  'use strict';

  const KEY = 'euchre.web.progress.v1';
  const HISTORY_MAX = 8;
  const TOAST_MS = 3500;

  const AVATARS = ['🃏', '🎩', '🦉', '🌽', '🚜', '🏆', '🐻', '🌟'];

  /* ---------------- badge catalogue ----------------
     Every badge is a pure function of the persisted counters, so the same
     badges are earned no matter which event happens to trigger the check. */

  const BADGES = [
    // Skill
    { id: 'lone-ranger',   group: 'Skill',     name: 'Lone Ranger',        icon: '🤠', hint: 'Win a lone hand',                    test: (p) => p.lonesWon >= 1 },
    { id: 'lone-legend',   group: 'Skill',     name: 'Lone Legend',        icon: '🦅', hint: 'Win 10 lone hands',                  test: (p) => p.lonesWon >= 10, rare: true },
    { id: 'euchred',       group: 'Skill',     name: 'Euchred!',           icon: '✂️', hint: 'Euchre the opponents 10 times',      test: (p) => p.euchresDealt >= 10 },
    { id: 'perfect-game',  group: 'Skill',     name: 'Perfect Game',       icon: '💎', hint: 'Win a game without conceding a point', test: (p) => p.perfectGames >= 1 },
    { id: 'marching-band', group: 'Skill',     name: 'Marching Band',      icon: '🎺', hint: 'March — take all five tricks as maker', test: (p) => p.marches >= 1 },

    // Milestone — games played
    { id: 'first-deal',    group: 'Milestone', name: 'First Deal',         icon: '🎴', hint: 'Finish your first game',             test: (p) => p.gamesPlayed >= 1 },
    { id: 'regular',       group: 'Milestone', name: 'Regular',            icon: '📅', hint: 'Play 10 games',                      test: (p) => p.gamesPlayed >= 10 },
    { id: 'century',       group: 'Milestone', name: 'Century',            icon: '💯', hint: 'Play 100 games',                     test: (p) => p.gamesPlayed >= 100 },
    { id: 'grinder',       group: 'Milestone', name: 'Grinder',            icon: '⚙️', hint: 'Play 1,000 games',                   test: (p) => p.gamesPlayed >= 1000, rare: true },

    // Milestone — wins
    { id: 'first-win',     group: 'Milestone', name: 'First Win',          icon: '🥇', hint: 'Win a game',                         test: (p) => p.wins >= 1 },
    { id: 'wins-10',       group: 'Milestone', name: '10 Wins',            icon: '🏅', hint: 'Win 10 games',                       test: (p) => p.wins >= 10 },
    { id: 'wins-100',      group: 'Milestone', name: '100 Wins',           icon: '🏆', hint: 'Win 100 games',                      test: (p) => p.wins >= 100 },
    { id: 'wins-500',      group: 'Milestone', name: '500 Wins',           icon: '👑', hint: 'Win 500 games',                      test: (p) => p.wins >= 500, rare: true },

    // Streaks
    { id: 'on-a-roll',     group: 'Streaks',   name: 'On a Roll',          icon: '🔥', hint: 'Win 3 games in a row',               test: (p) => p.bestStreak >= 3 },
    { id: 'hot-table',     group: 'Streaks',   name: 'Hot Table',          icon: '🌋', hint: 'Win 5 games in a row',               test: (p) => p.bestStreak >= 5 },
    { id: 'weekly-player', group: 'Streaks',   name: 'Weekly Player',      icon: '📆', hint: 'Play on 3 different days in one week', test: (p) => p.weekly.days.length >= 3 },

    // Learning
    { id: 'student',       group: 'Learning',  name: 'Student of the Game', icon: '🎓', hint: 'Finish a campaign game',            test: (p) => p.campaignGames >= 1 },
    { id: 'honor-roll',    group: 'Learning',  name: 'Honor Roll',         icon: '📚', hint: 'Win a campaign game',                test: (p) => p.campaignWins >= 1 },
  ];

  const GROUP_ORDER = ['Skill', 'Milestone', 'Streaks', 'Learning'];

  /* ---------------- date helpers (all UTC) ---------------- */

  // ISO date (YYYY-MM-DD) of the Monday 00:00 UTC that starts this week.
  // getUTCDay(): 0 = Sunday … 6 = Saturday, so (day + 6) % 7 is the number of
  // days back to Monday (Mon 0, Tue 1 … Sat 5, Sun 6).
  function weekKey(now) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
    return d.toISOString().slice(0, 10);
  }

  function dayKey(now) {
    return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
      .toISOString().slice(0, 10);
  }

  function formatDay(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
    if (!m) return '—';
    const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    try {
      return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });
    } catch (e) {
      return iso;
    }
  }

  function formatStamp(ts) {
    if (!ts) return '';
    try {
      return new Date(ts).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
    } catch (e) {
      return '';
    }
  }

  /* ---------------- storage ---------------- */

  function defaults() {
    return {
      v: 1,
      profile: { name: 'Player', avatar: AVATARS[0] },
      xp: 0,
      gamesPlayed: 0,
      wins: 0,
      lonesWon: 0,
      euchresDealt: 0,
      perfectGames: 0,
      marches: 0,
      campaignGames: 0,
      campaignWins: 0,
      winStreak: 0,
      bestStreak: 0,
      lastWinDay: null,
      weekly: { weekKey: '', points: 0, games: 0, days: [] },
      weeklyHistory: [],
      badges: {},
      // Weekly-ladder bonuses banked during the current game and committed at
      // game over. Persisted so a mid-game reload doesn't lose them.
      pending: { lones: 0, euchres: 0 },
    };
  }

  function num(v, fallback) {
    return typeof v === 'number' && isFinite(v) ? v : fallback;
  }

  // Fill in anything a older/partial/corrupt record is missing.
  function migrate(raw) {
    const d = defaults();
    if (!raw || typeof raw !== 'object') return d;

    const p = raw.profile && typeof raw.profile === 'object' ? raw.profile : {};
    d.profile.name = typeof p.name === 'string' && p.name.trim() ? p.name.trim().slice(0, 18) : d.profile.name;
    d.profile.avatar = AVATARS.indexOf(p.avatar) >= 0 ? p.avatar : d.profile.avatar;

    const counters = ['xp', 'gamesPlayed', 'wins', 'lonesWon', 'euchresDealt', 'perfectGames',
      'marches', 'campaignGames', 'campaignWins', 'winStreak', 'bestStreak'];
    for (const k of counters) d[k] = Math.max(0, Math.floor(num(raw[k], 0)));

    d.lastWinDay = typeof raw.lastWinDay === 'string' ? raw.lastWinDay : null;

    const w = raw.weekly && typeof raw.weekly === 'object' ? raw.weekly : {};
    d.weekly.weekKey = typeof w.weekKey === 'string' ? w.weekKey : '';
    d.weekly.points = Math.max(0, Math.floor(num(w.points, 0)));
    d.weekly.games = Math.max(0, Math.floor(num(w.games, 0)));
    d.weekly.days = Array.isArray(w.days) ? w.days.filter((x) => typeof x === 'string').slice(0, 7) : [];

    d.weeklyHistory = Array.isArray(raw.weeklyHistory)
      ? raw.weeklyHistory
        .filter((h) => h && typeof h === 'object' && typeof h.weekKey === 'string')
        .slice(0, HISTORY_MAX)
        .map((h) => ({ weekKey: h.weekKey, points: Math.max(0, Math.floor(num(h.points, 0))), games: Math.max(0, Math.floor(num(h.games, 0))) }))
      : [];

    if (raw.badges && typeof raw.badges === 'object') {
      for (const b of BADGES) {
        const ts = raw.badges[b.id];
        if (typeof ts === 'number' && isFinite(ts)) d.badges[b.id] = ts;
      }
    }

    const pend = raw.pending && typeof raw.pending === 'object' ? raw.pending : {};
    d.pending.lones = Math.max(0, Math.floor(num(pend.lones, 0)));
    d.pending.euchres = Math.max(0, Math.floor(num(pend.euchres, 0)));

    return d;
  }

  function load() {
    let raw = null;
    try {
      const text = localStorage.getItem(KEY);
      if (text) raw = JSON.parse(text);
    } catch (e) { /* unreadable or corrupt — start fresh */ }
    const p = migrate(raw);
    rollWeek(p, new Date());
    return p;
  }

  function save(p) {
    try {
      localStorage.setItem(KEY, JSON.stringify(p));
    } catch (e) { /* storage full or unavailable — play on without saving */ }
  }

  // Lazy weekly reset: on any read/write, if the stored week is not the current
  // Monday-00:00-UTC week, archive it and start a clean tally.
  function rollWeek(p, now) {
    const key = weekKey(now);
    if (p.weekly.weekKey === key) return false;
    if (p.weekly.weekKey && (p.weekly.games > 0 || p.weekly.points > 0)) {
      p.weeklyHistory.unshift({ weekKey: p.weekly.weekKey, points: p.weekly.points, games: p.weekly.games });
      p.weeklyHistory = p.weeklyHistory.slice(0, HISTORY_MAX);
    }
    p.weekly = { weekKey: key, points: 0, games: 0, days: [] };
    return true;
  }

  /* ---------------- levels ----------------
     Level L costs 100 × (L-1) XP beyond level L-1, so the cumulative XP needed
     to reach level n is 100 × (n-1) × n / 2 → 0, 100, 300, 600, 1000, … */

  function xpForLevel(n) {
    return 50 * (n - 1) * n;
  }

  function levelFromXp(xp) {
    let level = 1;
    while (level < 999 && xpForLevel(level + 1) <= xp) level++;
    return level;
  }

  function levelInfo(xp) {
    const level = levelFromXp(xp);
    const base = xpForLevel(level);
    const next = xpForLevel(level + 1);
    const into = xp - base;
    const span = Math.max(1, next - base);
    return {
      level: level,
      into: into,
      span: span,
      remaining: Math.max(0, next - xp),
      pct: Math.max(0, Math.min(100, Math.round((into / span) * 100))),
    };
  }

  /* ---------------- badge awarding + toasts ---------------- */

  function checkBadges(p) {
    const now = Date.now();
    for (const b of BADGES) {
      if (p.badges[b.id]) continue;
      let earned = false;
      try { earned = !!b.test(p); } catch (e) { earned = false; }
      if (earned) {
        p.badges[b.id] = now;
        enqueueToast(b);
      }
    }
  }

  let toastBox = null;
  const toastQueue = [];
  let toastBusy = false;

  function toastContainer() {
    if (toastBox && toastBox.isConnected) return toastBox;
    if (!document.body) return null;
    toastBox = document.createElement('div');
    toastBox.className = 'prog-toasts';
    document.body.appendChild(toastBox);
    return toastBox;
  }

  function enqueueToast(badge) {
    toastQueue.push(badge);
    if (!toastBusy) nextToast();
  }

  function nextToast() {
    const badge = toastQueue.shift();
    if (!badge) { toastBusy = false; return; }
    const box = toastContainer();
    if (!box) { toastBusy = false; return; }
    toastBusy = true;

    const el = document.createElement('div');
    el.className = 'prog-toast' + (badge.rare ? ' rare' : '');
    el.setAttribute('role', 'status');
    el.innerHTML =
      '<span class="prog-toast-icon">' + badge.icon + '</span>' +
      '<span class="prog-toast-text">' +
      '<span class="prog-toast-kicker">🏅 Badge earned</span>' +
      '<span class="prog-toast-name">' + esc(badge.name) + '</span>' +
      '</span>';
    box.appendChild(el);

    requestAnimationFrame(() => el.classList.add('in'));
    setTimeout(() => {
      el.classList.remove('in');
      el.classList.add('out');
      setTimeout(() => {
        if (el.parentNode) el.parentNode.removeChild(el);
        nextToast();
      }, 320);
    }, TOAST_MS);
  }

  /* ---------------- game events ---------------- */

  // ui.js re-emits the end-of-hand events if a game is resumed while parked on
  // the hand-result overlay. Ignore an exact repeat so nothing is counted twice.
  let lastHandSig = '';
  let lastOverSig = '';

  function onGameStart() {
    const p = load();
    p.pending = { lones: 0, euchres: 0 };
    lastHandSig = '';
    lastOverSig = '';
    save(p);
  }

  function onHandEnd(detail) {
    const r = detail && detail.result;
    if (!r) return;
    const sig = JSON.stringify([r.team, r.points, r.kind, r.makerTeam, r.makerTricks, r.maker, r.alone, detail.score]);
    if (sig === lastHandSig) return;
    lastHandSig = sig;

    const p = load();
    const loneWin = r.maker === 0 && !!r.alone && r.team === 0;
    const euchre = r.kind === 'euchre' && r.team === 0;
    const march = (r.kind === 'march' || r.kind === 'alone-march') && r.team === 0;

    if (loneWin) {
      p.xp += 5;
      p.lonesWon++;
      p.pending.lones++;
    }
    if (euchre) {
      p.xp += 5;
      p.euchresDealt++;
      p.pending.euchres++;
    }
    if (march) p.marches++;

    checkBadges(p);
    save(p);
  }

  function onGameOver(detail) {
    if (!detail) return;
    const score = Array.isArray(detail.score) ? detail.score : [0, 0];
    const sig = JSON.stringify([detail.winner, detail.won, score]);
    if (sig === lastOverSig) return;
    lastOverSig = sig;
    lastHandSig = '';

    const now = new Date();
    const p = load();
    const won = !!detail.won;
    const today = dayKey(now);
    const campaign = !!(detail.config && detail.config.kind === 'campaign');

    // XP
    p.xp += 10;
    if (won) {
      p.xp += 15;
      if (p.lastWinDay !== today) {
        p.xp += 20;
        p.lastWinDay = today;
      }
    }

    // Lifetime counters
    p.gamesPlayed++;
    if (won) {
      p.wins++;
      p.winStreak++;
      if (p.winStreak > p.bestStreak) p.bestStreak = p.winStreak;
      if (num(score[1], 0) === 0) p.perfectGames++;
    } else {
      p.winStreak = 0;
    }
    if (campaign) {
      p.campaignGames++;
      if (won) p.campaignWins++;
    }

    // Weekly ladders (this device)
    rollWeek(p, now);
    p.weekly.games++;
    if (p.weekly.days.indexOf(today) < 0) p.weekly.days.push(today);
    const margin = won ? Math.max(0, num(score[0], 0) - num(score[1], 0)) : 0;
    p.weekly.points += (won ? 10 + 2 * margin : 0) + 5 * p.pending.lones + 5 * p.pending.euchres;
    p.pending = { lones: 0, euchres: 0 };

    checkBadges(p);
    save(p);
  }

  /* ---------------- profile screen ---------------- */

  function esc(s) {
    return String(s).replace(/[&<>"']/g, (c) => (
      { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
    ));
  }

  function ui() {
    return window.EuchreUI || null;
  }

  function go(screen) {
    const api = ui();
    if (api && typeof api.showScreen === 'function') api.showScreen(screen);
  }

  function badgeTile(b, earnedAt) {
    const earned = !!earnedAt;
    const cls = 'prog-badge' + (earned ? ' earned' : '') + (earned && b.rare ? ' rare' : '');
    const sub = earned ? formatStamp(earnedAt) : b.hint;
    const title = earned ? b.name + ' — earned ' + formatStamp(earnedAt) : b.name + ' — ' + b.hint;
    return '<button type="button" class="' + cls + '" title="' + esc(title) + '">' +
      '<span class="prog-badge-icon">' + (earned ? b.icon : '?') + '</span>' +
      '<span class="prog-badge-name">' + esc(b.name) + '</span>' +
      '<span class="prog-badge-sub">' + esc(sub) + '</span>' +
      '</button>';
  }

  function renderProfile() {
    const host = document.getElementById('screen-profile');
    if (!host) return;

    const p = load();
    save(p); // persist a lazy weekly roll-over the moment it is observed

    const lv = levelInfo(p.xp);
    const earnedCount = BADGES.filter((b) => p.badges[b.id]).length;

    const avatars = AVATARS.map((a) =>
      '<button type="button" class="prog-avatar-opt' + (a === p.profile.avatar ? ' selected' : '') +
      '" data-avatar="' + a + '" aria-label="Avatar ' + a + '">' + a + '</button>'
    ).join('');

    const groups = GROUP_ORDER.map((g) => {
      const tiles = BADGES.filter((b) => b.group === g)
        .map((b) => badgeTile(b, p.badges[b.id])).join('');
      return '<div class="prog-badge-group">' +
        '<div class="prog-group-title">' + g + '</div>' +
        '<div class="prog-badge-grid">' + tiles + '</div>' +
        '</div>';
    }).join('');

    const history = p.weeklyHistory.length
      ? '<div class="prog-history">' + p.weeklyHistory.map((h) =>
        '<div class="prog-history-row"><span>Week of ' + formatDay(h.weekKey) + '</span>' +
        '<b>' + h.points + ' pts</b><i>' + h.games + (h.games === 1 ? ' game' : ' games') + '</i></div>'
      ).join('') + '</div>'
      : '<p class="page-note">Past weeks will appear here once you finish a week of play.</p>';

    host.innerHTML =
      '<div class="page">' +
        '<div class="page-header">' +
          '<button type="button" class="hud-btn" id="prog-back" aria-label="Back">←</button>' +
          '<h2>Profile</h2>' +
        '</div>' +

        '<div class="prog-identity">' +
          '<div class="prog-identity-top">' +
            '<div class="prog-avatar-big">' + p.profile.avatar + '</div>' +
            '<div class="prog-identity-fields">' +
              '<label class="prog-label" for="prog-name">Display name</label>' +
              '<input id="prog-name" class="prog-name-input" type="text" maxlength="18" ' +
                'autocomplete="off" spellcheck="false" value="' + esc(p.profile.name) + '">' +
            '</div>' +
          '</div>' +
          '<div class="prog-avatar-row">' + avatars + '</div>' +
        '</div>' +

        '<div class="prog-level">' +
          '<div class="prog-level-top">' +
            '<span class="prog-level-tag">Level ' + lv.level + '</span>' +
            '<span class="prog-xp">' + lv.into + ' / ' + lv.span + ' XP</span>' +
          '</div>' +
          '<div class="prog-bar"><div class="prog-bar-fill" style="width:' + lv.pct + '%"></div></div>' +
          '<div class="prog-level-note">' + lv.remaining + ' XP to level ' + (lv.level + 1) +
            ' · ' + p.xp + ' XP total</div>' +
        '</div>' +

        '<div class="prog-section">' +
          '<h3 class="prog-h">This Week <small>this device</small></h3>' +
          '<div class="stats-list">' +
            '<div class="stat-row"><span>Points</span><b>' + p.weekly.points + '</b></div>' +
            '<div class="stat-row"><span>Games played</span><b>' + p.weekly.games + '</b></div>' +
            '<div class="stat-row"><span>Days played</span><b>' + p.weekly.days.length + '</b></div>' +
            '<div class="stat-row"><span>Week of</span><b>' + formatDay(p.weekly.weekKey) + '</b></div>' +
          '</div>' +
          history +
          '<p class="page-note">These ladders are local to this device and reset Monday 00:00 UTC. ' +
            'Global and friends leaderboards arrive with online play.</p>' +
        '</div>' +

        '<div class="prog-section">' +
          '<h3 class="prog-h">Badges <small>' + earnedCount + ' of ' + BADGES.length + '</small></h3>' +
          groups +
        '</div>' +

        '<div class="prog-section">' +
          '<h3 class="prog-h">Lifetime</h3>' +
          '<div class="stats-list">' +
            '<div class="stat-row"><span>Games played</span><b>' + p.gamesPlayed + '</b></div>' +
            '<div class="stat-row"><span>Games won</span><b>' + p.wins + '</b></div>' +
            '<div class="stat-row"><span>Current win streak</span><b>' + p.winStreak + '</b></div>' +
            '<div class="stat-row"><span>Best win streak</span><b>' + p.bestStreak + '</b></div>' +
            '<div class="stat-row"><span>Lone hands won</span><b>' + p.lonesWon + '</b></div>' +
            '<div class="stat-row"><span>Euchres dealt</span><b>' + p.euchresDealt + '</b></div>' +
          '</div>' +
        '</div>' +
      '</div>';

    bindProfile(host);
  }

  function bindProfile(host) {
    const back = host.querySelector('#prog-back');
    if (back) back.addEventListener('click', () => go('menu'));

    const nameInput = host.querySelector('#prog-name');
    if (nameInput) {
      const commit = () => {
        const p = load();
        const value = nameInput.value.trim().slice(0, 18);
        p.profile.name = value || 'Player';
        nameInput.value = p.profile.name;
        save(p);
      };
      nameInput.addEventListener('change', commit);
      nameInput.addEventListener('blur', commit);
      nameInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') nameInput.blur(); });
    }

    host.querySelectorAll('.prog-avatar-opt').forEach((btn) => {
      btn.addEventListener('click', () => {
        const choice = btn.dataset.avatar;
        if (AVATARS.indexOf(choice) < 0) return;
        const p = load();
        p.profile.avatar = choice;
        save(p);
        host.querySelectorAll('.prog-avatar-opt').forEach((b) => b.classList.toggle('selected', b === btn));
        const big = host.querySelector('.prog-avatar-big');
        if (big) big.textContent = choice;
      });
    });

    // Tap a badge to reveal its earned date / hint on touch devices.
    host.querySelectorAll('.prog-badge').forEach((tile) => {
      tile.addEventListener('click', () => tile.classList.toggle('revealed'));
    });
  }

  /* ---------------- wire up ---------------- */

  document.addEventListener('euchre:gameStart', () => onGameStart());
  document.addEventListener('euchre:handEnd', (e) => onHandEnd(e.detail));
  document.addEventListener('euchre:gameOver', (e) => onGameOver(e.detail));

  function init() {
    const btn = document.getElementById('btn-profile');
    if (btn) {
      btn.addEventListener('click', () => {
        renderProfile();
        go('profile');
      });
    }
    // Roll the week over (and archive) as soon as the app is opened, so the
    // profile is correct even if no game is played this session.
    save(load());
  }

  document.addEventListener('DOMContentLoaded', init);

  // Small read-only surface for other modules (campaign, future backend sync).
  window.EuchreProgress = {
    load: load,
    levelInfo: levelInfo,
    badges: BADGES.map((b) => ({ id: b.id, name: b.name, icon: b.icon, group: b.group, hint: b.hint, rare: !!b.rare })),
    renderProfile: renderProfile,
  };
})();
