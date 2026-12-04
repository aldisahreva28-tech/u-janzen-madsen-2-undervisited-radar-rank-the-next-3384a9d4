# Undervisited Radar: Rank the Next Roblox Breakout

[![Bounty](https://make.fun/badge/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4.svg)](https://make.fun/bounty/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4)
[![Rank](https://make.fun/badge/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4/aldisahreva28-tech/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4/rank.svg)](https://make.fun/bounty/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4)
[![Reward](https://make.fun/badge/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4/aldisahreva28-tech/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4/reward.svg)](https://make.fun/bounty/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4)

Entry for the [Undervisited Radar bounty](https://make.fun/bounty/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4): an offline program that reads one snapshot of Roblox game records and writes a ranked shortlist (at most 10) of the games under 25,000 visits most likely to pass 100,000 visits within the following 30 days.

## How it works

`main.ts` (Node.js 22, no dependencies, no network) runs as `node /bot/main.ts`, reads the snapshot from `/input/<id>.in`, and writes `{"ranked": [...]}` to `/output/<id>.out`.

The ranking was fitted on the kit's 12 public practice snapshots:

- **Winsorized series** — the single biggest daily value is capped at the second biggest, so a one-day spike cannot inflate a game's level or trend. Spikes fade within days and never break out.
- **Sustained, moderate climb (established games)** — log-slope over the last 5 days between 0.03 and 0.28 per day, and recent level 1.4x–6x the median of days 4–10. Too flat means fading; too steep is a burst that burns out.
- **New launches (≤ 5 days old)** — almost no history, so they are judged on level (≥ 15% of the daily visits still needed) and staying power (favorites share ≥ 4%, session ≥ 10 min), with at least 3 days of history.
- **Staying power** — favorites share and average session length are the tie-breaker: games whose players favorite them and stay keep growing.
- **Platform drift gate** — the mean daily visits of the second half of the window over the first half, over all games, tells the week kind. In a week where nothing breaks out the platform drifts at ~1.0 or below, while quiet weeks drift ~1.1 and viral weeks ~1.3–1.7. Below 1.07 the answer is the empty list, which is the only way to pass a no-breakout week.
- **Score floor** — only games scoring ≥ 0 are listed, so quiet weeks get short lists: with 2–4 breakouts a short list is worth far more than a padded one.

The program is fully deterministic (no randomness, no clock): two runs write byte-identical output, and one run takes ~0.14 s, far inside the 2-second cap.

## Local results (kit checker, dev bar 0.4)

| Case | Score | Result |
| --- | --- | --- |
| ex1 | 1.0000 | pass |
| p01 | 0.6131 | pass |
| p02 | 0.4693 | pass |
| p03 | 0.7654 | pass |
| p04 | 0.4351 | pass |
| p05 | 0.4197 | pass |
| p06 | 0.4663 | pass |
| p07 | 0.4865 | pass |
| p08 | 0.6212 | pass |
| p09 | 0.3636 | fail |
| p10 | 1.0000 | pass (empty list) |
| p11 | 1.0000 | pass (empty list) |
| p12 | 1.0000 | pass (empty list) |

12 of 13 dev cases pass (92 of 100 dev points).

## License

MIT — see [LICENSE](LICENSE).
