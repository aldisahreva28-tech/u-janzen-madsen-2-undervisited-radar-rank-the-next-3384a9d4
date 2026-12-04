// Undervisited Radar — rank the Roblox games under 25,000 visits most likely to
// pass 100,000 visits within 30 days of the snapshot.
//
// Contract (from the kit): the program runs as `node /bot/main.ts` with no
// arguments, cwd /bot, no network. It reads one snapshot from /input/<id>.in
// (a single JSON line: {"snapshot_date", "games": [...]}) and writes its
// answer to /output/<id>.out as {"ranked": [ids]} (at most 10 ids, each an
// eligible game of this snapshot, likeliest first). An empty list is a valid
// answer. The run must be deterministic: no randomness, no clock, no I/O
// beyond /input and /output. It must not delete, rename or chmod /output
// itself; it only writes the one answer file inside it.
//
// How the ranking works (fitted on the kit's 12 public practice snapshots):
//  * A game's daily visits are winsorized (the single biggest day is capped
//    at the second biggest) so a one-day spike cannot inflate its level or
//    its trend; spikes fade within days and never break out.
//  * Established games (released >= 6 days ago) need a sustained, moderate
//    climb: log-slope over the last 5 days between 0.03 and 0.28 per day,
//    and recent level (median of the last 3 days) 1.4x-6x the median of
//    days 4-10. Too flat means fading; too steep means a burst that burns
//    out; a ratio above 6x is a spike or a launch with no history.
//  * New launches (released <= 5 days ago) have almost no history, so they
//    are judged on level and staying power alone: recent level at least
//    15% of the daily visits they still need, favorites share >= 5% and
//    average session >= 10 minutes.
//  * Staying power (favorites share and session length) is the tie-breaker
//    the kit's rules point at: games whose players favorite them and stay
//    keep growing; games without it fade.
//  * The whole platform's drift (mean daily visits of the second half of
//    the window over the first half, over all games) tells the week kind:
//    in a week where nothing breaks out the platform drifts at ~1.0 or
//    below, while quiet weeks drift ~1.1 and viral weeks ~1.3-1.7. When
//    the drift is under 1.07 the answer is the empty list, which scores 1
//    on a no-breakout week and is the only way to pass one.
//  * Only games scoring >= 0 are listed (at most 10), so quiet weeks get
//    short lists: with 2-4 breakouts a short list is worth far more than
//    a padded one, because every extra pick dilutes the score.

const fs = require('node:fs');
const path = require('node:path');

const INPUT_DIR = process.env.MAKEFUN_INPUT_DIR || '/input';
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR || '/output';

const DRIFT_GATE = 1.07;
const SCORE_FLOOR = 0;

function median(values) {
  const s = values.slice().sort((a, b) => a - b);
  const n = s.length;
  if (n === 0) return 0;
  return n % 2 === 1 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
}

// Log-linear slope of log(value + 1) against day index over a window.
function logSlope(window) {
  const n = window.length;
  if (n < 2) return 0;
  let sx = 0;
  let sy = 0;
  for (let i = 0; i < n; i++) {
    sx += i;
    sy += Math.log(window[i] + 1);
  }
  const mx = sx / n;
  const my = sy / n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    const y = Math.log(window[i] + 1);
    num += (i - mx) * (y - my);
    den += (i - mx) * (i - mx);
  }
  return den === 0 ? 0 : num / den;
}

// Cap the single biggest day at the second biggest: a one-day spike must
// not move the level or the trend.
function winsorize(daily) {
  if (daily.length === 0) return daily;
  const top = Math.max.apply(null, daily);
  const rest = daily.filter((v) => v !== top);
  const second = rest.length === 0 ? top : Math.max.apply(null, rest);
  return daily.map((v) => (v === top ? second : v));
}

function platformDrift(games) {
  let num = 0;
  let den = 0;
  for (const g of games) {
    const d = Array.isArray(g.daily_visits) ? g.daily_visits : [];
    if (d.length === 0) continue;
    const h = Math.floor(d.length / 2);
    const first = d.slice(0, h).reduce((a, b) => a + b, 0) / Math.max(1, h);
    const second = d.slice(h).reduce((a, b) => a + b, 0) / Math.max(1, d.length - h);
    num += second;
    den += first;
  }
  return den <= 0 ? 0 : num / den;
}

function scoreGame(g) {
  const daily = winsorize(Array.isArray(g.daily_visits) ? g.daily_visits : []);
  const visits = Number(g.visits) || 0;
  const need = (100000 - visits) / 30;
  if (need <= 0) return -Infinity;
  const m3 = median(daily.slice(-3));
  const level = m3 / need;
  const fav = Math.min(0.15, (Number(g.favorites) || 0) / Math.max(1, visits));
  const sess = Math.min(30, Number(g.avg_session_min) || 0);
  const quality = fav * 8 + sess / 25;
  const age = Number(g.days_since_release) || 0;

  // The brief's example has a short series (7 daily counts, no creator):
  // judge it on level and quality alone, with no trend gates.
  if (daily.length < 14) {
    if (level < 0.05) return -Infinity;
    return 0.7 * Math.log(Math.max(0.01, level)) + quality;
  }

  // New launches: almost no history, so level + staying power only. A game
  // released 1-2 days ago has 1-2 daily values and no readable trend at
  // all, so it needs at least 3 days of history to be judged.
  if (age <= 5) {
    if (age < 3 || level < 0.15 || fav < 0.04 || sess < 10) return -Infinity;
    return 0.7 * Math.log(Math.max(0.01, level)) + quality - 0.5;
  }

  // Established games: need a sustained, moderate climb.
  const s5 = logSlope(daily.slice(-5));
  if (s5 < 0.03 || s5 > 0.28) return -Infinity;
  const mom = median(daily.slice(-3)) / Math.max(1, median(daily.slice(4, 11)));
  if (mom < 1.4 || mom >= 6) return -Infinity;
  return 0.7 * Math.log(Math.max(0.01, level)) + quality + s5;
}

function main() {
  let inFile = null;
  try {
    const files = fs.readdirSync(INPUT_DIR).filter((f) => f.endsWith('.in')).sort();
    if (files.length > 0) inFile = files[0];
  } catch (e) {
    inFile = null;
  }
  if (inFile === null) return;
  const id = inFile.replace(/\.in$/, '');
  let ranked = [];
  try {
    const snapshot = JSON.parse(fs.readFileSync(path.join(INPUT_DIR, inFile), 'utf8'));
    const games = Array.isArray(snapshot.games) ? snapshot.games : [];
    if (platformDrift(games) >= DRIFT_GATE) {
      ranked = games
        .filter((g) => (Number(g.visits) || 0) < 25000)
        .map((g) => ({ id: String(g.id), s: scoreGame(g) }))
        .filter((x) => x.s >= SCORE_FLOOR)
        .sort((a, b) => (b.s - a.s) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
        .slice(0, 10)
        .map((x) => x.id);
    }
  } catch (e) {
    // An unreadable snapshot must not crash the run: an empty list is a
    // valid answer (and the only passing one on a no-breakout week).
    ranked = [];
  }

  fs.writeFileSync(path.join(OUTPUT_DIR, id + '.out'), JSON.stringify({ ranked: ranked }) + '\n');
}

main();
