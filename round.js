/* Cheese Pull: the rules of one round, in fixed ticks. Pure code (UMD): no DOM, no clock, no Math.random; only + - * /
   so every phone gets the same answer. A round is decided by the seed, config.game and its log.
   Log entry: [tick, v]. v >= 0: the thumb asks for a fork height of v half-centimetres. v = -1: the thumb lets go.
   Damora, 2026-12-31. */
(function (root) {
  'use strict';
  const DG = (typeof module !== 'undefined' && module.exports) ? require('./kit/seed.js') : root.DGSeed;
  const TPS = 120, DT = 1 / TPS, SECONDS = 60, LAST = 10;
  const ROUND_TICKS = SECONDS * TPS, LAST_TICKS = LAST * TPS;
  const VMAX = 120, VDOWN = 60;          // fork speed limits, cm/s
  const FOLLOW = 14;                     // how hard the fork chases the thumb, 1/s
  const LEN_K = 0.66, SPEED_K = 1 / 175; // strain from length and from speed
  const EASE = 9;                        // how fast strain builds and settles, 1/s
  const GRACE = 1.2, COOL = 0.14;        // seconds before it cools, share of stretch lost per second after
  const MINPULL = 10;                    // cm: anything shorter is a nibble, not a pull
  const SWAP = Math.round(0.55 * TPS), SNAPWAIT = Math.round(0.95 * TPS), NIBBLE = Math.round(0.2 * TPS);
  const GOOD = 0.55;                     // strain that counts as a real stretch: only these build the streak, a safe little pull ends it
  const GOLD = 0.86, GOLD_PTS = 20, LEVEL_PTS = 4, MAXV = 200;
  const STEPS = [0, 4, 9, 15];           // pulls banked to reach each heat level
  const TIGHT = [1, 0.95, 0.9, 0.85];    // stretch left at each level
  const MAX_LOG = ROUND_TICKS + 10;
  const REVIEW_GOLD = 0.93;

  function validate(g) {
    const out = [];
    if (!g || typeof g !== 'object') return ['game is missing'];
    const M = g.macs;
    if (!Array.isArray(M) || M.length < 4 || M.length > 10) out.push('game.macs must list 4 to 10 dishes.');
    (Array.isArray(M) ? M : []).forEach((m, i) => {
      const w = 'mac ' + (i + 1);
      if (!m || typeof m.name !== 'string' || !m.name.trim()) out.push(w + ' needs a name.');
      else if (m.name.length > 24) out.push(w + ': the name "' + m.name + '" is over 24 characters.');
      if (!m || !Array.isArray(m.bits) || m.bits.length > 4) out.push(w + ' needs a bits list (0 to 4).');
      else for (const b of m.bits) if (!b || !/^(chunk|slice|curd|leaf|ring|crumb)$/.test(b.shape || '') || !/^#[0-9a-fA-F]{6}$/.test(b.colour || '')) out.push(w + ': each bit needs a shape (chunk, slice, curd, leaf, ring, crumb) and a colour.');
      if (m && m.drizzle && !/^#[0-9a-fA-F]{6}$/.test(m.drizzle)) out.push(w + ': drizzle must be a colour like #C8321E.');
      if (!m || !/^#[0-9a-fA-F]{6}$/.test(m.wall || '')) out.push(w + ': wall must be a colour like #C4227A.');
    });
    if (!Array.isArray(g.levels) || g.levels.length !== 4 || g.levels.some((l) => typeof l !== 'string' || !l.trim() || l.length > 14)) out.push('game.levels must be 4 short names.');
    if (!out.length && g.tuned !== tuneHash(g)) out.push('The prize scores were set for a different menu. Run node bot.mjs --write.');
    return out;
  }
  function tuneHash(g) { return 'cp1-' + DG.hash([((g && g.macs) || []).length, LEN_K, SPEED_K, COOL, GOOD, GOLD].join('|')).toString(36); }

  const levelOf = (banked) => { let l = 0; for (let i = 0; i < STEPS.length; i++) if (banked >= STEPS[i]) l = i; return l; };
  function cheese(R) { const cap = 40 + R.rnd() * 20; return cap * TIGHT[levelOf(R.banked)]; }   // this pull's stretch, cm
  function create(seed, g) {
    const R = { seed: seed >>> 0, g, rnd: DG.rng(seed >>> 0), n: 0, left: SECONDS, over: false, score: 0, banked: 0, snaps: 0, golds: 0, streak: 0, bestStreak: 0,
      longest: 0, total: 0, k: 0, start: (seed >>> 0) % g.macs.length, phase: 'wait', readyN: 0, L: 0, v: 0, S: 0, want: 0, since: 0, cap: 0, log: [], pend: [], lastV: null };
    R.cap = cheese(R);
    return R;
  }
  const macAt = (R, k) => R.g.macs[(R.start + k) % R.g.macs.length];
  const mac = (R) => macAt(R, R.k);
  const canGrab = (R) => !R.over && R.phase === 'wait' && R.n >= R.readyN;

  function input(R, v) {
    if (R.over || !Number.isInteger(v) || v < -1 || v > MAXV) return false;
    if (v === -1) { if (R.phase !== 'pull') return false; R.log.push([R.n, -1]); R.lastV = null; letGo(R, R.pend); return true; }
    if (R.phase === 'wait') { if (R.n < R.readyN) return false; R.phase = 'pull'; R.L = 0; R.v = 0; R.S = 0; R.since = 0; R.lastV = null; R.pend.push({ type: 'grab' }); }
    else if (R.phase !== 'pull') return false;
    if (R.lastV === v) return false;
    R.lastV = v; R.want = v / 2; R.log.push([R.n, v]);
    return true;
  }
  function next(R, wait) { R.phase = 'wait'; R.readyN = R.n + wait; R.L = 0; R.v = 0; R.S = 0; R.want = 0; }
  function letGo(R, out) {
    const L = R.L, S = R.S;
    if (L < MINPULL) { next(R, NIBBLE); out.push({ type: 'nibble', L }); return; }
    const last = R.n >= ROUND_TICKS - LAST_TICKS, heat = R.streak >= 3, gold = S >= GOLD, lvl = levelOf(R.banked), cm = Math.floor(L + 0.5);
    const pts = (cm + lvl * LEVEL_PTS + (gold ? GOLD_PTS : 0)) * (heat ? 2 : 1) * (last ? 2 : 1);
    R.score += pts; R.total += cm; R.banked++; if (gold) R.golds++;
    const good = S >= GOOD, was = R.streak; R.longest = Math.max(R.longest, cm); R.streak = good ? R.streak + 1 : 0; R.bestStreak = Math.max(R.bestStreak, R.streak);
    out.push({ type: 'bank', L, cm, pts, gold, good, heat, last, S, k: R.k });
    if (R.streak === 3) out.push({ type: 'heat' }); else if (!good && was >= 3) out.push({ type: 'cool' });
    const l2 = levelOf(R.banked); if (l2 !== lvl) out.push({ type: 'level', level: l2, name: R.g.levels[l2] });
    R.k++; next(R, SWAP); R.cap = cheese(R);
  }
  function tick(R) {
    const out = R.pend; R.pend = [];
    if (R.over) return out;
    if (R.phase === 'pull') {
      let v = (R.want - R.L) * FOLLOW; v = v > VMAX ? VMAX : v < -VDOWN ? -VDOWN : v;
      R.v = v; R.L += v * DT; if (R.L < 0) R.L = 0;
      R.since += DT;
      const cold = R.since > GRACE ? 1 - (R.since - GRACE) * COOL : 1, cap = R.cap * (cold < 0.3 ? 0.3 : cold), q = R.L / cap;
      const aim = q * q * LEN_K + (v > 0 ? v * SPEED_K : 0);
      R.S += (aim - R.S) * EASE * DT;
      if (R.S >= 1) {
        out.push({ type: 'snap', L: R.L, k: R.k, heat: R.streak >= 3 });
        R.snaps++; R.streak = 0; R.k++; next(R, SNAPWAIT); R.cap = cheese(R);
      }
    }
    R.n++;
    R.left = (ROUND_TICKS - R.n) / TPS; if (R.left < 0) R.left = 0;
    if (R.n >= ROUND_TICKS) {
      if (R.phase === 'pull') { R.n = ROUND_TICKS - 1; letGo(R, out); R.n = ROUND_TICKS; }   // the pull on the fork still counts
      R.over = true; out.push({ type: 'buzzer' }); out.push({ type: 'end' });
    }
    return out;
  }
  function replay(seed, log, g) {
    const bad = validate(Object.assign({}, g, { tuned: tuneHash(g) }));
    if (bad.length) return { ok: false, why: 'menu: ' + bad[0] };
    if (!Array.isArray(log) || log.length > MAX_LOG) return { ok: false, why: 'the log is not a list of moves' };
    const R = create(seed, g); let i = 0;
    while (!R.over) {
      while (i < log.length && Array.isArray(log[i]) && log[i][0] === R.n) {
        if (log[i].length !== 2 || !input(R, log[i][1])) return { ok: false, why: 'move ' + i + ' is not allowed at this moment' };
        i++;
      }
      if (i < log.length && (!Array.isArray(log[i]) || !Number.isInteger(log[i][0]))) return { ok: false, why: 'move ' + i + ' is not [tick, height]' };
      if (i < log.length && log[i][0] < R.n) return { ok: false, why: 'move ' + i + ' is out of order' };
      tick(R);
    }
    if (i !== log.length) return { ok: false, why: 'move ' + i + ' is after the buzzer' };
    const review = R.banked >= 12 && R.golds / R.banked > REVIEW_GOLD;
    return { ok: true, score: R.score, longest: R.longest, golds: R.golds, banked: R.banked, snaps: R.snaps, bestStreak: R.bestStreak, total: R.total, review };
  }
  const api = { TPS, DT, SECONDS, LAST, ROUND_TICKS, GOOD, GOLD, MINPULL, STEPS, MAXV, REVIEW_GOLD, validate, tuneHash, create, input, tick, replay, mac, macAt, canGrab, levelOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Round = api;
})(this);
