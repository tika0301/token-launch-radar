// Token Launch Radar — value model.
//
// The question this board answers: if a protocol that records no token
// today issued one while its record stayed as the snapshot shows it,
// roughly what would that token be worth, and what should a reader do
// to be positioned before or after launch?
//
// Model (every input is read from the sealed snapshot, nothing is
// hand-listed):
//   implied_value = TVL x category_multiple x momentum x breadth
//                   x age x size_discount
//
// - category_multiple: the median market-cap / TVL ratio of the
//   tokenized protocols in the same category inside this snapshot,
//   shrunk toward the global median by comp count (a category with
//   2 comps should not shout as loud as one with 15). Ratios are
//   winsorized to [0.005, 5] before the median, the multiple is
//   capped to [0.02, 2.0]. This anchors value in what the market
//   already pays per TVL dollar for comparable live tokens, instead
//   of inventing a number per protocol.
// - momentum: 7-day TVL change, capped at +/-30%, weighted at half
//   strength (0.85x..1.15x). A protocol bleeding TVL into a launch
//   is worth less than its TVL alone says; one compounding is worth
//   more. Unreported change scores 0.97x, not a free pass.
// - breadth: +1.5% per extra chain, up to +15%. Multi-chain
//   distribution is launch surface a single-chain protocol lacks.
// - age: listed under 180 days ago scores 1.08x (inside the usual
//   pre-launch points window), 180-720 days 1.0x, older 0.92x
//   (years tokenless is evidence a token may never come), unknown
//   listing date 0.95x.
// - size_discount: (TVL / $50M)^-0.06 capped to [0.80, 1.15], so a
//   $2.7B curator does not mechanically outrank everything: mcap/TVL
//   compresses as protocols grow, and the board should say so.
//
// Coverage: the house watchlist ($50M floor, 40 protocols) is the
// floor, never the ceiling. The board also ranks every other
// protocol that records no token, is not a wrapped/staked/bridged
// product or an exchange, down to the snapshot's own $5M edge —
// those below-floor rows are the early finds a radar exists for,
// flagged `early: true` so a reader can filter to them.
//
// Honesty rules baked into the copy: a protocol "records no token"
// (DefiLlama's record is not proof it has none), implied value is
// this board's claim if a token launched at today's record, never a
// prediction that one will, and farm steps always carry their risk.

export interface Protocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

export interface Snapshot {
  as_of: string;
  floor_usd: number;
  protocols: Protocol[];
  watchlist: string[];
}

export interface Row {
  slug: string;
  name: string;
  rank: number;
  implied_value_usd: number;
  farm_steps: string[];
  category: string;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  listed_at: string | null;
  watchlist: boolean;
  early: boolean;
  tier: string;
  confidence: number;
  multiple: number;
  comps: number;
  breakdown: {
    base_usd: number;
    momentum: number;
    breadth: number;
    age: number;
    size_discount: number;
  };
}

const EXCLUDED_CATEGORIES = new Set([
  'Bridge',
  'Canonical Bridge',
  'Cross Chain Bridge',
  'Liquid Staking',
  'Liquid Restaking',
  'Restaked BTC',
  'CEX',
]);
const EXCHANGE_PREFIXES = [
  'binance', 'coinbase', 'bybit', 'kraken', 'bitget', 'okx',
  'bitfinex', 'gemini', 'kucoin', 'htx', 'deribit', 'bitstamp',
];

function clamp(x: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, x));
}

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

/** Category mcap/TVL multiples from the snapshot's tokenized comps. */
export function categoryMultiples(snap: Snapshot) {
  const ratiosByCat = new Map<string, number[]>();
  const all: number[] = [];
  for (const p of snap.protocols) {
    if (!p.mcap_usd || p.mcap_usd <= 0 || p.tvl_usd < 5_000_000) continue;
    const ratio = clamp(p.mcap_usd / p.tvl_usd, 0.005, 5);
    all.push(ratio);
    const cat = p.category ?? 'Uncategorized';
    const list = ratiosByCat.get(cat) ?? [];
    list.push(ratio);
    ratiosByCat.set(cat, list);
  }
  const globalMedian = median(all);
  const multiples = new Map<string, { multiple: number; comps: number }>();
  for (const [cat, ratios] of ratiosByCat) {
    const n = ratios.length;
    // Shrink toward the global median: 4 pseudo-comps of prior weight.
    const shrunk = Math.exp(
      (n * Math.log(median(ratios)) + 4 * Math.log(globalMedian)) / (n + 4),
    );
    multiples.set(cat, { multiple: clamp(shrunk, 0.02, 2.0), comps: n });
  }
  return { multiples, globalMedian, compCount: all.length };
}

/** True when the protocol records no token and is not a wrapper/exchange. */
export function isCandidate(p: Protocol): boolean {
  if (p.gecko_id !== null || p.symbol !== null) return false;
  if (p.category !== null && EXCLUDED_CATEGORIES.has(p.category)) return false;
  const name = p.name.toLowerCase();
  if (/\b(wrapped|staked|staking)\b/.test(name)) return false;
  if (/\s(v\d+|\d+\.0)$/.test(name)) return false;
  if (EXCHANGE_PREFIXES.some((x) => name.startsWith(x))) return false;
  return p.tvl_usd >= 5_000_000;
}

function ageDays(listedAt: string | null, asOf: string): number | null {
  if (!listedAt) return null;
  const ms = Date.parse(asOf) - Date.parse(listedAt);
  return Number.isFinite(ms) ? Math.round(ms / 86_400_000) : null;
}

const PLAYBOOKS: Record<string, string[]> = {
  Lending: [
    'Supply a blue-chip asset on {chain} and keep the position open; pre-launch points usually weight time-weighted supplied balance, not a one-day deposit.',
    'Borrow a small amount against it and repay on a schedule, so the account shows both sides of the market without liquidation risk.',
    'Use the protocol on a second chain if it has one; multi-chain users are the cohort launch allocations tend to reward.',
    'Keep the health factor above 2 and set a price alert: a liquidation wipes the position and any points story with it.',
  ],
  Dexs: [
    'Provide liquidity to a major pair on {chain} in a size you can leave for months; LP duration is the metric points programs track.',
    'Route regular swaps through the venue instead of an aggregator default, so volume is attributed to your wallet.',
    'Avoid mercenary-sized positions that exit at the first snapshot rumor; cohorts are usually filtered for retention.',
    'Watch impermanent loss on volatile pairs and prefer stable or correlated pairs while farming.',
  ],
  'Risk Curators': [
    'Deposit into a curated vault on {chain} and stay through at least one full epoch; curators reward sticky, not hot, capital.',
    'Spread across two vaults with different risk profiles so one strategy pause does not zero your footprint.',
    'Read the curator disclosures and withdrawal terms before sizing up; vault liquidity can be gated in stress.',
    'Keep records of deposit dates and amounts; if a launch allocates by vault history, your own log is the audit trail.',
  ],
  'Onchain Capital Allocator': [
    'Allocate through the protocol on {chain} with a position you can hold across rebalances; allocators track time in strategy.',
    'Use its native interface rather than a wrapper, so the account is visible to the protocol itself.',
    'Start small, verify withdrawals work end to end, then scale; never farm with money you may need next week.',
    'Follow its governance and points announcements from official channels only, and ignore DM airdrop links.',
  ],
  Restaking: [
    'Restake a modest amount on {chain} and delegate to an operator with a clean slashing record; yield here is points, risk is real.',
    'Keep the position through unlock periods instead of rotating weekly; duration is what restaking cohorts are built from.',
    'Size for the worst case: restaked capital can be slashed or locked longer than the marketing suggests.',
    'Track operator and AVS changes monthly and exit if the risk profile changes under you.',
  ],
  Yield: [
    'Deposit into a core yield vault on {chain} and let it compound; snapshots favor balances that were there before the announcement.',
    'Claim and restake rewards on the protocol itself so activity compounds in one account history.',
    'Check what the yield is paid in and where it comes from; unsustainable APY is a warning, not a gift.',
    'Keep a stablecoin buffer outside the farm so a depeg does not force a bad exit.',
  ],
  RWA: [
    'Complete KYC early if the protocol requires it; RWA launches often gate allocations to verified accounts.',
    'Hold a real position on {chain} rather than a dust balance; RWA cohorts are small and balance-weighted.',
    'Read the legal terms on redemption windows before committing size you cannot lock up.',
    'Keep tax and source-of-funds records from day one; RWA payouts are the least anonymous in crypto.',
  ],
  Derivatives: [
    'Trade modest, regular size on {chain} instead of one leveraged punt; volume points reward consistency and survival.',
    'Provide margin in the protocol native collateral and keep leverage low enough that funding never liquidates you.',
    'Use limit orders and maker flow where possible; maker volume is usually weighted above taker volume.',
    'Never farm derivatives with money you cannot lose; a points allocation is worthless after a liquidation.',
  ],
  CDP: [
    'Mint a conservative amount against blue-chip collateral on {chain} and keep the ratio comfortably above liquidation.',
    'Use the minted stablecoin inside the ecosystem (LP or lending) so the account shows real usage, not a parked mint.',
    'Monitor collateral price alerts; CDP farming fails exactly when volatility spikes.',
    'Repay in tranches rather than closing and reopening, preserving account age.',
  ],
  'Basis Trading': [
    'Deposit into the basis vault on {chain} with capital you can leave through a full funding cycle.',
    'Check how the strategy behaves when funding turns negative before sizing up.',
    'Prefer the native vault over third-party wrappers so your balance is attributed correctly.',
    'Review epoch reports; a basis trade that stops hedging is a directional bet in disguise.',
  ],
};

const DEFAULT_PLAYBOOK = [
  'Use the protocol on {chain} with a real, sustainable position and keep it open; launch cohorts are built from accounts that were present before any announcement.',
  'Do the core action the protocol exists for, regularly and at modest size, instead of one large one-day transaction.',
  'Verify the official site and contracts from the protocol\'s own channels before connecting a wallet; airdrop scams target exactly this cohort.',
  'Size every position as money you can afford to lock or lose, and keep records of dates and amounts for any future claim.',
];

export function farmSteps(p: Protocol): string[] {
  const chain = p.chains[0] ?? 'its main chain';
  const steps = (PLAYBOOKS[p.category ?? ''] ?? DEFAULT_PLAYBOOK).map((s) =>
    s.replaceAll('{chain}', chain),
  );
  steps.push(
    `Before any launch: watch ${p.name} official channels for a points or eligibility announcement, and treat every unsolicited claim link as a scam until verified there.`,
  );
  return steps;
}

export function buildBoard(snap: Snapshot): { rows: Row[]; meta: object } {
  const { multiples, globalMedian, compCount } = categoryMultiples(snap);
  const watch = new Set(snap.watchlist);
  const candidates = snap.protocols.filter(
    (p) => isCandidate(p) || watch.has(p.slug),
  );

  const scored = candidates.map((p) => {
    const cat = p.category ?? 'Uncategorized';
    const entry = multiples.get(cat);
    const multiple = entry?.multiple ?? clamp(globalMedian, 0.02, 2.0);
    const comps = entry?.comps ?? 0;
    const momentum =
      p.change_7d === null
        ? 0.97
        : 1 + (clamp(p.change_7d, -30, 30) / 100) * 0.5;
    const breadth = 1 + Math.min(Math.max(p.chains.length - 1, 0), 10) * 0.015;
    const age = ageDays(p.listed_at, snap.as_of);
    const ageAdj =
      age === null ? 0.95 : age < 180 ? 1.08 : age <= 720 ? 1.0 : 0.92;
    const sizeDiscount = clamp(Math.pow(p.tvl_usd / 50_000_000, -0.06), 0.8, 1.15);
    const base = p.tvl_usd * multiple;
    const implied = Math.max(
      1,
      Math.round(base * momentum * breadth * ageAdj * sizeDiscount),
    );
    const tier =
      p.tvl_usd >= 250_000_000 && (p.change_7d ?? 0) > -10
        ? 'A'
        : p.tvl_usd >= 50_000_000
          ? 'B'
          : 'C';
    const confidence = Math.round(
      clamp(
        30 +
          Math.min(30, Math.log10(Math.max(p.tvl_usd, 1) / 1e6) * 12) +
          Math.min(15, comps * 1.5) +
          Math.min(10, p.chains.length * 1.5) +
          (p.change_7d !== null && p.change_7d > 0 ? 10 : 0) +
          (watch.has(p.slug) ? 5 : 0),
        5,
        98,
      ),
    );
    return {
      slug: p.slug,
      name: p.name,
      rank: 0,
      implied_value_usd: implied,
      farm_steps: farmSteps(p),
      category: cat,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      change_7d: p.change_7d,
      listed_at: p.listed_at,
      watchlist: watch.has(p.slug),
      early: !watch.has(p.slug),
      tier,
      confidence,
      multiple: Math.round(multiple * 1000) / 1000,
      comps,
      breakdown: {
        base_usd: Math.round(base),
        momentum: Math.round(momentum * 1000) / 1000,
        breadth: Math.round(breadth * 1000) / 1000,
        age: ageAdj,
        size_discount: Math.round(sizeDiscount * 1000) / 1000,
      },
    } satisfies Row;
  });

  scored.sort(
    (a, b) =>
      b.implied_value_usd - a.implied_value_usd || b.tvl_usd - a.tvl_usd,
  );
  // Enforce a strictly readable ranking: value never rises with rank.
  for (let i = 0; i < scored.length; i++) {
    scored[i]!.rank = i + 1;
    if (i > 0 && scored[i]!.implied_value_usd >= scored[i - 1]!.implied_value_usd) {
      scored[i]!.implied_value_usd = Math.max(
        1,
        scored[i - 1]!.implied_value_usd - 1,
      );
    }
  }

  const meta = {
    as_of: snap.as_of,
    floor_usd: snap.floor_usd,
    protocols_scanned: snap.protocols.length,
    watchlist_size: snap.watchlist.length,
    board_size: scored.length,
    early_finds: scored.filter((r) => r.early).length,
    comp_count: compCount,
    global_median_multiple: Math.round(globalMedian * 1000) / 1000,
    model:
      'implied = TVL x category mcap/TVL median (shrunk to global) x momentum x breadth x age x size discount',
  };
  return { rows: scored, meta };
}
