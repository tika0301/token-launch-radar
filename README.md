# Token Launch Radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/tika0301/token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/tika0301/token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

What would a protocol's token be worth if it launched today, at the
record the sealed snapshot shows — and what should a reader do to be
positioned before or after that launch?

## Coverage first

The house watchlist (40 protocols at or above the $50M floor) is the
floor, never the ceiling. This board ranks **197 protocols**: every
watchlist name plus 157 early finds below the floor that record no
token and are not a wrapped, staked, or bridged product or an
exchange. Early finds are flagged in the dashboard and filterable.

## The model

```
implied value = TVL x category multiple x momentum x breadth x age
                x size discount
```

- **Category multiple** — median market-cap / TVL of the tokenized
  protocols in the same category *inside this snapshot* (128 comps),
  shrunk toward the global median (0.214x) by comp count, so a
  category with two comps cannot shout as loud as one with fifteen.
  Value is anchored in what the market already pays per TVL dollar
  for comparable live tokens.
- **Momentum** — 7-day TVL change at half strength, capped at
  ±30%. Unreported change scores 0.97x, not a free pass.
- **Breadth** — +1.5% per extra chain, up to +15%.
- **Age** — listed under 180 days: 1.08x (pre-launch points window);
  over 720 days tokenless: 0.92x.
- **Size discount** — (TVL / $50M)^-0.06, capped, because mcap/TVL
  compresses as protocols grow.

Every row carries its breakdown, a confidence score, and concrete
farm steps from a category playbook (lending, curators, restaking,
RWA, derivatives, …) with the protocol's own chain named.

## Honesty

A protocol *records* no token; DefiLlama's record is not proof it
has none. Implied value is this board's claim if a token launched
at today's record — never a prediction that one will. Farm steps
are positioning ideas, not financial advice.

## Run

```sh
mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts --input /path/to/snapshot.json
# writes out/board.json, out/data.js, out/dashboard/, out/screenshots/,
# out/dossier.json; open out/dashboard/index.html
```

Node 22, standard library only, no network. `vendor/makefun-board.ts`
is the house dossier library from the bounty kit, shipped as the kit
intends.

## License

MIT — see `LICENSE`. Copyright (c) 2026 tika0301.
