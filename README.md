# token-radar-01

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/hlm428/token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/hlm428/token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

LaunchWatch is a pre-token launch radar: a board of the protocols whose token does not exist yet, ranked by what a launch would be worth, each with the steps to farm it. It reads a sealed DefiLlama snapshot (as of 2026-11-14) and covers every genuine pre-token protocol in it — 198 rows: all 40 watchlist protocols, plus 20 more above the $50M floor that the same no-token, not-wrapped, not-staked rule finds but the watchlist does not name, plus 138 early ones below the floor. It shows a detail view, a live-token view, a model sandbox with a backtest, and the sources & methods page. Static files, no network requests, no account, nothing placeholder.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>
node serve.ts
```

Then open http://localhost:8080 — or just open `out/dashboard/index.html` in a browser. No build step, no network requests, no account.

---

<sub>Entered on [make.fun](https://make.fun/?ref=400yns85&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
