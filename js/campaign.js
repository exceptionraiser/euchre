/* Campaign mode: themed chapters with star objectives and chapter gating.
   Add-on module: talks to the game only through window.EuchreUI and the
   document-level euchre:* events — never reaches into engine/ui internals.
   Owns #screen-campaign plus its own end-of-game overlay. */
(function () {
  'use strict';

  const KEY = 'euchre.web.campaign.v1';
  const UNLOCK_STARS = 8;          // stars needed in a chapter to open the next
  const CHAPTER_MAX = 15;          // 5 levels x 3 stars
  const $ = (id) => document.getElementById(id);

  /* ---------------- campaign data ---------------- */

  // Star conditions are computed from the final score plus per-game tallies
  // accumulated from euchre:handEnd events:
  //   winsAsMaker  — you (player 0) named trump and your team made the hand
  //   euchresDealt — opponents named trump and your team set them
  //   loneWins     — you went alone and swept all 5
  // Condition types: win | margin(n) | maker(n) | euchre(n) | lone(n) | holdUnder(n)

  function rules(difficulty, targetScore, stickTheDealer) {
    return {
      difficulty: difficulty,
      targetScore: targetScore,
      stickTheDealer: !!stickTheDealer,
      allowAlone: true,
    };
  }

  // names array order matches seats: [0 you, 1 west opp, 2 partner, 3 east opp]
  const CHAPTERS = [
    {
      id: 'c1',
      name: 'Kitchen Table',
      flavor: 'Sunday dinner is over and the cards come out. Learn the game the way everyone does — at the family table.',
      names: ['You', 'Aunt Carol', 'Grandpa Joe', 'Uncle Dale'],
      levels: [
        {
          id: 'c1l1', title: 'First Deal',
          blurb: 'One rule above all: follow the suit that was led whenever you can. Tip: turn on Coach mode in Settings and it will explain every card as it hits the table.',
          rules: rules('easy', 5, false),
          two: { type: 'margin', n: 2 }, three: { type: 'margin', n: 3 },
        },
        {
          id: 'c1l2', title: 'Order It Up',
          blurb: 'If the turned-up card makes your hand strong, order the dealer to pick it up — that suit becomes trump and your team must take 3 tricks.',
          rules: rules('easy', 5, false),
          two: { type: 'maker', n: 1 }, three: { type: 'maker', n: 2 },
        },
        {
          id: 'c1l3', title: 'Name Your Suit',
          blurb: 'When everyone passes on the upcard, you get a second chance: name any other suit as trump. Count your trump and your aces before you call.',
          rules: rules('easy', 5, false),
          two: { type: 'maker', n: 2 }, three: { type: 'margin', n: 3 },
        },
        {
          id: 'c1l4', title: 'Go It Alone',
          blurb: 'Holding a monster? Call trump and go alone — Grandpa Joe sits out and a sweep is worth 4 points. Watch for a hand with both bowers.',
          rules: rules('easy', 5, false),
          two: { type: 'margin', n: 2 }, three: { type: 'lone', n: 1 },
        },
        {
          id: 'c1l5', title: "Grandpa's House Rule",
          blurb: 'Stick the dealer: if everyone passes twice, the dealer must name trump. A preview of how the serious tables play it.',
          rules: rules('easy', 5, true),
          two: { type: 'maker', n: 2 }, three: { type: 'euchre', n: 1 },
        },
      ],
    },
    {
      id: 'c2',
      name: 'Church Basement',
      flavor: 'Folding chairs, weak coffee, and absolutely no mercy. The Thursday-night crowd has played together for forty years.',
      names: ['You', 'Miss Dottie', 'Deacon Ray', 'Earl'],
      levels: [
        {
          id: 'c2l1', title: 'Potluck Opener',
          blurb: 'Earl brought the casserole; Miss Dottie brought her A game. The easy tables are behind you now.',
          rules: rules('easy', 5, false),
          two: { type: 'margin', n: 2 }, three: { type: 'euchre', n: 1 },
        },
        {
          id: 'c2l2', title: 'Penny Ante',
          blurb: 'A nickel a point keeps everyone honest. Punish a thin call — setting the makers is worth two points and a lot of grumbling.',
          rules: rules('normal', 5, false),
          two: { type: 'euchre', n: 1 }, three: { type: 'margin', n: 4 },
        },
        {
          id: 'c2l3', title: 'The Long Game',
          blurb: 'Tonight they play to a full 10 points. Patience wins long games — call when the odds are with you, pass when they are not.',
          rules: rules('normal', 10, false),
          two: { type: 'margin', n: 3 }, three: { type: 'maker', n: 4 },
        },
        {
          id: 'c2l4', title: "Ray's Rally",
          blurb: 'Deacon Ray swears you two can run the table. Reward his faith — and if the spirit moves you, go alone.',
          rules: rules('normal', 10, false),
          two: { type: 'maker', n: 3 }, three: { type: 'lone', n: 1 },
        },
        {
          id: 'c2l5', title: 'Basement Finals',
          blurb: 'Winner takes the leftover pie. House rules tonight: stick the dealer is on, so somebody always has to call.',
          rules: rules('normal', 10, true),
          two: { type: 'margin', n: 3 }, three: { type: 'euchre', n: 2 },
        },
      ],
    },
    {
      id: 'c3',
      name: 'County Fair',
      flavor: 'The euchre tent sits between the livestock barn and the pie stand. Blue ribbon on the line, and the locals can flat-out play.',
      names: ['You', 'Big Ed', 'Sal', 'Wanda'],
      levels: [
        {
          id: 'c3l1', title: 'Midway Hustle',
          blurb: 'Big Ed runs the ring toss and counts cards like carnival tickets. Stick the dealer is standard from here on out.',
          rules: rules('normal', 10, true),
          two: { type: 'maker', n: 3 }, three: { type: 'margin', n: 4 },
        },
        {
          id: 'c3l2', title: 'Ring Toss',
          blurb: 'Step right up and set the makers. Defense wins ribbons — make their bad calls expensive.',
          rules: rules('normal', 10, true),
          two: { type: 'euchre', n: 1 }, three: { type: 'euchre', n: 2 },
        },
        {
          id: 'c3l3', title: 'Demolition Derby',
          blurb: 'Wanda plays like she drives in the derby: straight at you. Keep your foot down and do not let them back in the game.',
          rules: rules('normal', 10, true),
          two: { type: 'margin', n: 3 }, three: { type: 'holdUnder', n: 5 },
        },
        {
          id: 'c3l4', title: 'Grandstand Play',
          blurb: 'The bleachers fill up for the evening session. Give the crowd a show — a lone sweep gets a standing ovation.',
          rules: rules('normal', 10, true),
          two: { type: 'maker', n: 3 }, three: { type: 'lone', n: 1 },
        },
        {
          id: 'c3l5', title: 'Blue Ribbon',
          blurb: 'The fair championship, best table in the tent. Sal says you two were born for this.',
          rules: rules('normal', 10, true),
          two: { type: 'margin', n: 4 }, three: { type: 'euchre', n: 2 },
        },
      ],
    },
    {
      id: 'c4',
      name: 'Regional Championship',
      flavor: 'Hotel ballroom, seeded brackets, and score sheets in triplicate. Everyone here beat their whole county to get in.',
      names: ['You', 'Victor', 'Coach Kim', 'Elaine'],
      levels: [
        {
          id: 'c4l1', title: 'Qualifying Round',
          blurb: 'Coach Kim scouted every pair in the bracket. Her first note about Victor and Elaine: they never miss a mistake.',
          rules: rules('hard', 10, true),
          two: { type: 'maker', n: 2 }, three: { type: 'margin', n: 3 },
        },
        {
          id: 'c4l2', title: 'Bracket Play',
          blurb: 'Double elimination — every hand matters. Take control of the bidding and keep it.',
          rules: rules('hard', 10, true),
          two: { type: 'euchre', n: 1 }, three: { type: 'maker', n: 4 },
        },
        {
          id: 'c4l3', title: 'The Grinder',
          blurb: 'A four-hour session against the tightest defense in the region. Shut the door early and keep it shut.',
          rules: rules('hard', 10, true),
          two: { type: 'margin', n: 2 }, three: { type: 'holdUnder', n: 6 },
        },
        {
          id: 'c4l4', title: 'Semifinal',
          blurb: 'One table from the final. Coach Kim taps the felt: when the moment comes, do not be afraid to go alone.',
          rules: rules('hard', 10, true),
          two: { type: 'maker', n: 3 }, three: { type: 'lone', n: 1 },
        },
        {
          id: 'c4l5', title: 'Regional Final',
          blurb: 'Trophy on the head table, Nationals invite underneath it. Leave no doubt.',
          rules: rules('hard', 10, true),
          two: { type: 'margin', n: 3 }, three: { type: 'euchre', n: 2 },
        },
      ],
    },
    {
      id: 'c5',
      name: 'Nationals',
      flavor: 'The best euchre players in the country, under TV lights. Your partner Ace has been here before — and lost. Not this year.',
      names: ['You', 'The Shark', 'Ace', 'Diamond Lil'],
      levels: [
        {
          id: 'c5l1', title: 'Opening Table',
          blurb: 'First hand at Nationals and The Shark is already grinning. Set the tone — and set them if they reach.',
          rules: rules('hard', 10, true),
          two: { type: 'margin', n: 2 }, three: { type: 'euchre', n: 1 },
        },
        {
          id: 'c5l2', title: 'Card Sharks',
          blurb: 'Diamond Lil remembers every card since Tuesday. Out-call them and make your calls stick.',
          rules: rules('hard', 10, true),
          two: { type: 'maker', n: 3 }, three: { type: 'margin', n: 4 },
        },
        {
          id: 'c5l3', title: 'Pressure Cooker',
          blurb: 'Elimination round. The pairs that survive are the ones that defend — starve them of points.',
          rules: rules('hard', 10, true),
          two: { type: 'euchre', n: 1 }, three: { type: 'holdUnder', n: 5 },
        },
        {
          id: 'c5l4', title: 'The Gauntlet',
          blurb: 'Semifinal, best table in the building. Ace nods at you: if you ever had a lone hand in you, tonight is the night.',
          rules: rules('hard', 10, true),
          two: { type: 'maker', n: 3 }, three: { type: 'lone', n: 1 },
        },
        {
          id: 'c5l5', title: 'National Champion',
          blurb: 'The final. Every table you have ever sat at led here. Deal.',
          rules: rules('hard', 10, true),
          two: { type: 'margin', n: 3 }, three: { type: 'holdUnder', n: 4 },
        },
      ],
    },
  ];

  const TOTAL_MAX = CHAPTERS.length * CHAPTER_MAX;

  /* ---------------- persistence ---------------- */

  function freshTallies() {
    return { winsAsMaker: 0, euchresDealt: 0, loneWins: 0 };
  }

  function load() {
    let data = null;
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) data = JSON.parse(raw);
    } catch (e) { data = null; }
    if (!data || typeof data !== 'object') data = {};
    return {
      stars: (data.stars && typeof data.stars === 'object') ? data.stars : {},
      tallies: (data.tallies && typeof data.tallies === 'object') ? data.tallies : {},
    };
  }

  function save(prog) {
    try { localStorage.setItem(KEY, JSON.stringify(prog)); } catch (e) { /* play on */ }
  }

  /* ---------------- progress helpers ---------------- */

  function levelStars(prog, levelId) {
    const n = prog.stars[levelId];
    return typeof n === 'number' && n >= 0 ? Math.min(3, n) : 0;
  }

  function chapterStars(prog, chapter) {
    let sum = 0;
    for (const lvl of chapter.levels) sum += levelStars(prog, lvl.id);
    return sum;
  }

  function totalStars(prog) {
    let sum = 0;
    for (const ch of CHAPTERS) sum += chapterStars(prog, ch);
    return sum;
  }

  function chapterUnlocked(prog, chIdx) {
    if (chIdx <= 0) return true;
    return chapterStars(prog, CHAPTERS[chIdx - 1]) >= UNLOCK_STARS;
  }

  // Levels open in order within an unlocked chapter: the first is always
  // playable, each later one needs at least 1 star on the one before it.
  function levelUnlocked(prog, chIdx, lvlIdx) {
    if (!chapterUnlocked(prog, chIdx)) return false;
    if (lvlIdx === 0) return true;
    return levelStars(prog, CHAPTERS[chIdx].levels[lvlIdx - 1].id) >= 1;
  }

  function findLevel(id) {
    for (let c = 0; c < CHAPTERS.length; c++) {
      const ch = CHAPTERS[c];
      for (let l = 0; l < ch.levels.length; l++) {
        if (ch.levels[l].id === id) return { chapter: ch, level: ch.levels[l], chIdx: c, lvlIdx: l };
      }
    }
    return null;
  }

  function nextLevelOf(chIdx, lvlIdx) {
    const ch = CHAPTERS[chIdx];
    if (lvlIdx + 1 < ch.levels.length) return { chIdx: chIdx, lvlIdx: lvlIdx + 1 };
    if (chIdx + 1 < CHAPTERS.length) return { chIdx: chIdx + 1, lvlIdx: 0 };
    return null;
  }

  /* ---------------- star conditions ---------------- */

  function condLabel(c) {
    switch (c.type) {
      case 'win': return 'Win the game';
      case 'margin': return 'Win by ' + c.n + ' or more points';
      case 'maker': return 'Call trump and make it ' + (c.n === 1 ? 'once' : c.n + ' times');
      case 'euchre': return 'Euchre the opponents ' + (c.n === 1 ? 'once' : c.n + ' times');
      case 'lone': return 'Win a lone hand (all 5 tricks alone)';
      case 'holdUnder': return 'Hold the opponents under ' + c.n + ' points';
    }
    return '';
  }

  function condMet(c, info, tallies) {
    const margin = info.score[0] - info.score[1];
    switch (c.type) {
      case 'win': return !!info.won;
      case 'margin': return info.won && margin >= c.n;
      case 'maker': return tallies.winsAsMaker >= c.n;
      case 'euchre': return tallies.euchresDealt >= c.n;
      case 'lone': return tallies.loneWins >= c.n;
      case 'holdUnder': return info.score[1] < c.n;
    }
    return false;
  }

  // 1 star for the win; conditions only count on a win.
  function computeStars(level, info, tallies) {
    if (!info.won) return 0;
    let stars = 1;
    if (condMet(level.two, info, tallies)) stars++;
    if (condMet(level.three, info, tallies)) stars++;
    return stars;
  }

  /* ---------------- config for the game ---------------- */

  function isCampaignCfg(cfg) {
    return !!(cfg && cfg.kind === 'campaign' && typeof cfg.id === 'string');
  }

  function cfgFor(chapter, level) {
    return {
      id: level.id,
      kind: 'campaign',
      label: chapter.name + ' — ' + level.title,
      rules: {
        difficulty: level.rules.difficulty,
        targetScore: level.rules.targetScore,
        stickTheDealer: level.rules.stickTheDealer,
        allowAlone: level.rules.allowAlone,
      },
      names: chapter.names.slice(),
    };
  }

  function rulesLine(r) {
    const diff = r.difficulty.charAt(0).toUpperCase() + r.difficulty.slice(1);
    let s = diff + ' AI · First to ' + r.targetScore;
    if (r.stickTheDealer) s += ' · Stick the dealer';
    return s;
  }

  /* ---------------- campaign screen ---------------- */

  function starRow(n, max) {
    let html = '';
    for (let i = 0; i < (max || 3); i++) {
      html += '<span class="cmp-star' + (i < n ? ' on' : '') + '">★</span>';
    }
    return html;
  }

  function renderCampaign() {
    const root = $('screen-campaign');
    if (!root) return;
    const prog = load();

    let html =
      '<div class="page cmp-page">' +
      '<div class="page-header">' +
      '<button class="hud-btn" id="cmp-back" aria-label="Back">←</button>' +
      '<h2>Campaign</h2>' +
      '<div class="cmp-total"><span class="cmp-star on">★</span> ' + totalStars(prog) + '/' + TOTAL_MAX + '</div>' +
      '</div>';

    for (let c = 0; c < CHAPTERS.length; c++) {
      const ch = CHAPTERS[c];
      const open = chapterUnlocked(prog, c);
      const earned = chapterStars(prog, ch);
      html += '<div class="cmp-chapter' + (open ? '' : ' locked') + '">';
      html +=
        '<div class="cmp-chapter-head">' +
        '<div class="cmp-chapter-name"><span class="cmp-chapter-num">' + (c + 1) + '</span>' + ch.name + '</div>' +
        '<div class="cmp-chapter-stars"><span class="cmp-star on">★</span> ' + earned + '/' + CHAPTER_MAX + '</div>' +
        '</div>';
      html += '<p class="cmp-chapter-flavor">' + ch.flavor + '</p>';
      if (!open) {
        const need = UNLOCK_STARS - chapterStars(prog, CHAPTERS[c - 1]);
        html +=
          '<div class="cmp-locked-note">🔒 Earn ' + need + ' more star' + (need === 1 ? '' : 's') +
          ' in ' + CHAPTERS[c - 1].name + ' to unlock</div>';
      }
      html += '<div class="cmp-levels">';
      for (let l = 0; l < ch.levels.length; l++) {
        const lvl = ch.levels[l];
        const lvlOpen = open && levelUnlocked(prog, c, l);
        html +=
          '<button class="cmp-level' + (lvlOpen ? '' : ' locked') + '" data-level="' + lvl.id + '"' +
          (lvlOpen ? '' : ' disabled') + '>' +
          '<span class="cmp-level-num">' + (c + 1) + '–' + (l + 1) + '</span>' +
          '<span class="cmp-level-title">' + lvl.title + '</span>' +
          '<span class="cmp-level-stars">' + (lvlOpen || levelStars(prog, lvl.id) ? starRow(levelStars(prog, lvl.id)) : '🔒') + '</span>' +
          '</button>';
      }
      html += '</div></div>';
    }

    html += '<p class="page-note">Win a game for a star — hit the bonus objectives for two more. ' +
      UNLOCK_STARS + ' stars in a chapter unlock the next one.</p>';
    html += '</div>';
    root.innerHTML = html;

    const back = $('cmp-back');
    if (back) back.addEventListener('click', () => {
      closeModal();
      if (window.EuchreUI) window.EuchreUI.showScreen('menu');
    });
    root.querySelectorAll('.cmp-level:not(.locked)').forEach((btn) => {
      btn.addEventListener('click', () => {
        const found = findLevel(btn.dataset.level);
        if (found) openLevelIntro(found);
      });
    });
  }

  /* ---------------- overlay / modal ---------------- */

  let modal = null;

  function openModal(innerHtml) {
    closeModal();
    modal = document.createElement('div');
    modal.className = 'cmp-overlay';
    modal.innerHTML = '<div class="cmp-card">' + innerHtml + '</div>';
    document.body.appendChild(modal);
    return modal;
  }

  function closeModal() {
    if (modal && modal.parentNode) modal.parentNode.removeChild(modal);
    modal = null;
  }

  function addModalBtn(box, label, primary, fn) {
    const btn = document.createElement('button');
    btn.className = 'btn' + (primary ? ' btn-primary' : '');
    btn.textContent = label;
    btn.addEventListener('click', fn);
    box.appendChild(btn);
  }

  /* ---------------- level intro ---------------- */

  function openLevelIntro(found) {
    const ch = found.chapter;
    const lvl = found.level;
    const prog = load();
    const conds = [
      { stars: '★', label: condLabel({ type: 'win' }) },
      { stars: '★★', label: condLabel(lvl.two) },
      { stars: '★★★', label: condLabel(lvl.three) },
    ];
    let html =
      '<div class="cmp-tag">' + ch.name + ' · Level ' + (found.lvlIdx + 1) + '</div>' +
      '<div class="cmp-modal-title">' + lvl.title + '</div>' +
      '<div class="cmp-earned">' + starRow(levelStars(prog, lvl.id)) + '</div>' +
      '<p class="cmp-blurb">' + lvl.blurb + '</p>' +
      '<div class="cmp-rules-line">' + rulesLine(lvl.rules) + '</div>' +
      '<div class="cmp-table-line">Partner: <b>' + ch.names[2] + '</b> &nbsp;·&nbsp; vs <b>' +
      ch.names[1] + '</b> &amp; <b>' + ch.names[3] + '</b></div>' +
      '<div class="cmp-conds">' +
      conds.map((c) =>
        '<div class="cmp-cond"><span class="cmp-cond-stars">' + c.stars + '</span><span>' + c.label + '</span></div>'
      ).join('') +
      '</div>';
    if (window.Storage && Storage.loadGame()) {
      html += '<p class="cmp-warn">Dealing in will replace your game in progress.</p>';
    }
    html += '<div class="cmp-modal-buttons"></div>';

    const el = openModal(html);
    const box = el.querySelector('.cmp-modal-buttons');
    addModalBtn(box, 'Deal Me In', true, () => {
      closeModal();
      startLevel(ch, lvl);
    });
    addModalBtn(box, 'Not Yet', false, closeModal);
  }

  function startLevel(chapter, level) {
    if (!window.EuchreUI || typeof window.EuchreUI.startConfiguredGame !== 'function') return;
    window.EuchreUI.startConfiguredGame(cfgFor(chapter, level));
  }

  /* ---------------- game event tallies ---------------- */

  function onGameStart(e) {
    const cfg = e.detail && e.detail.config;
    if (!isCampaignCfg(cfg)) return;
    const prog = load();
    prog.tallies[cfg.id] = freshTallies();
    save(prog);
  }

  function onHandEnd(e) {
    const d = e.detail || {};
    if (!isCampaignCfg(d.config) || !d.result) return;
    const prog = load();
    const t = prog.tallies[d.config.id] || freshTallies();
    const r = d.result;
    if (r.maker === 0 && r.team === 0) t.winsAsMaker++;
    if (r.kind === 'euchre' && r.team === 0) t.euchresDealt++;
    if (r.maker === 0 && r.alone === true && r.team === 0) t.loneWins++;
    prog.tallies[d.config.id] = t;
    save(prog); // persist every hand so a mid-game reload keeps objective progress
  }

  /* ---------------- end of game ---------------- */

  function backToCampaign() {
    closeModal();
    renderCampaign();
    if (window.EuchreUI) window.EuchreUI.showScreen('campaign');
  }

  // Minimal result for configured games we don't recognize.
  function showFallbackResult(info) {
    const el = openModal(
      '<div class="cmp-modal-title">' + (info.won ? 'You win!' : 'You lose') + '</div>' +
      '<p class="cmp-blurb">Final score ' + info.score[0] + ' — ' + info.score[1] + '.</p>' +
      '<div class="cmp-modal-buttons"></div>'
    );
    addModalBtn(el.querySelector('.cmp-modal-buttons'), 'Back to Campaign', true, backToCampaign);
  }

  function showResult(found, info, tallies, stars) {
    const lvl = found.level;
    const checks = [
      { cond: { type: 'win' }, stars: '★' },
      { cond: lvl.two, stars: '★★' },
      { cond: lvl.three, stars: '★★★' },
    ];
    let html =
      '<div class="cmp-tag">' + found.chapter.name + ' · ' + lvl.title + '</div>' +
      '<div class="cmp-modal-title">' + (info.won ? (stars >= 3 ? 'Flawless!' : 'Victory!') : 'Set Back') + '</div>' +
      '<div class="cmp-result-stars">';
    for (let i = 0; i < 3; i++) {
      html += '<span class="cmp-big-star' + (i < stars ? ' earned s' + i : '') + '">★</span>';
    }
    html += '</div>' +
      '<div class="cmp-score-line">Final score ' + info.score[0] + ' — ' + info.score[1] + '</div>' +
      '<div class="cmp-checklist">' +
      checks.map((c) => {
        const met = info.won && condMet(c.cond, info, tallies);
        return '<div class="cmp-check' + (met ? ' met' : '') + '">' +
          '<span class="cmp-check-mark">' + (met ? '✓' : '✗') + '</span>' +
          '<span class="cmp-cond-stars">' + c.stars + '</span>' +
          '<span>' + condLabel(c.cond) + '</span></div>';
      }).join('') +
      '</div>' +
      '<div class="cmp-modal-buttons"></div>';

    const el = openModal(html);
    const box = el.querySelector('.cmp-modal-buttons');

    const prog = load(); // re-read: stars were just persisted
    const next = nextLevelOf(found.chIdx, found.lvlIdx);
    const hasNext = !!(next && levelUnlocked(prog, next.chIdx, next.lvlIdx));
    if (hasNext) {
      const nc = CHAPTERS[next.chIdx];
      addModalBtn(box, 'Next Level', true, () => {
        closeModal();
        startLevel(nc, nc.levels[next.lvlIdx]);
      });
    }
    addModalBtn(box, 'Replay', !hasNext, () => {
      closeModal();
      startLevel(found.chapter, lvl);
    });
    addModalBtn(box, 'Back to Campaign', false, backToCampaign);
  }

  function onConfiguredGameOver(info, fallthrough) {
    const cfg = info && info.config;
    if (!isCampaignCfg(cfg)) {
      // Not ours — hand off to any handler that was installed before us,
      // otherwise show a graceful minimal result.
      if (typeof fallthrough === 'function') { fallthrough(info); return; }
      showFallbackResult(info);
      return;
    }
    const prog = load();
    const tallies = prog.tallies[cfg.id] || freshTallies();
    delete prog.tallies[cfg.id]; // game concluded — clear in-progress tallies
    const found = findLevel(cfg.id);
    if (!found) {
      save(prog);
      showFallbackResult(info);
      return;
    }
    const stars = computeStars(found.level, info, tallies);
    prog.stars[cfg.id] = Math.max(levelStars(prog, cfg.id), stars); // best-of
    save(prog);
    showResult(found, info, tallies, stars);
  }

  /* ---------------- wire up ---------------- */

  function init() {
    const ui = window.EuchreUI;
    const btn = $('btn-campaign');
    if (btn) {
      btn.addEventListener('click', () => {
        if (!ui) return;
        renderCampaign();
        ui.showScreen('campaign');
      });
    }
    if (!ui) return;

    document.addEventListener('euchre:gameStart', onGameStart);
    document.addEventListener('euchre:handEnd', onHandEnd);

    const prev = ui.onConfiguredGameOver;
    ui.onConfiguredGameOver = (info) => onConfiguredGameOver(info, prev);
  }

  document.addEventListener('DOMContentLoaded', init);
})();
