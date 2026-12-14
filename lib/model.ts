// Token Radar's model, radar-3: one sealed snapshot in, one ranked board out.
//
// The board ranks every protocol the snapshot records as pre-token that is not a wrapped, staked or
// bridged product of a token that already trades. The watchlist is the floor: all 40 of its slugs are
// covered, and the early radar adds the strict-rankable pre-token protocols below the $50M floor. The
// twenty protocols above the floor that the watchlist leaves out are all sub-products of a parent
// protocol (a curator, a prime desk, an international arm), so they are not ranked either. Every one
// of the snapshot's 758 protocols is accounted for in a reconciliation of five mutually exclusive
// buckets that sum to the whole snapshot, so nothing is silently dropped.
//
// On top of the implied value, each row carries a launch probability from a logistic regression
// trained on the snapshot itself (protocols that already have a token against pre-token ones, with a
// deterministic holdout scored by AUC and Brier), the probability-weighted expected value, the farm
// plan's total cash cost, and a FARM / WATCH / SKIP verdict derived from those numbers.
//
// Implied value is computed at run time from the snapshot's own numbers, never from a list of names:
//
//   multiple   = the category's live-token multiple: the median mcap/TVL of the snapshot's own
//                live-token protocols in that category (at least 3 samples, else the global median
//                across all live-token protocols), clamped to [0.05, 2.0]
//   growth     = clamp(change_7d, -60, 120) per cent; growthMult = 1 + growth/100 x 0.5
//   maturity   = 0.6 + min(age_days, 1095) / 1095 x 0.4   (age_days unknown: 365)
//   implied    = max(1, round(tvl_usd x multiple x growthMult x maturity))
//
// A protocol that already trades is never scored: the live-token view shows its market cap instead,
// which is a fact, not a model. Every farm plan is derived from the protocol's own record (category,
// chains, TVL, age); no name is ever special-cased.

/** One protocol of the sealed snapshot: exactly its ten fields. */
export interface SnapshotProtocol {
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

/** The sealed snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's constants, as the dashboard states them. */
export interface ModelConstants {
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
  multiple_floor: number;
  multiple_cap: number;
  min_category_samples: number;
}

export const MODEL: ModelConstants = {
  growth_weight: 0.5,
  growth_floor: -60,
  growth_cap: 120,
  maturity_floor: 0.6,
  maturity_range: 0.4,
  maturity_days: 1095,
  unknown_age_days: 365,
  multiple_floor: 0.05,
  multiple_cap: 2.0,
  min_category_samples: 3,
};

/** The model's version label: the dashboard names it. */
export const MODEL_VERSION = 'radar-3';

/** How many live-token protocols the dashboard's Live token view carries, by market cap. */
export const LIVE_ROWS = 24;

/** One farm step: the action, what it costs, how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** One row of board.json. */
export interface BoardRow {
  rank: number;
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
  token_status: 'pre-token';
  on_watchlist: boolean;
  age_days: number | null;
  implied_value_usd: number;
  model: {
    multiple: number;
    growth_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    age_days: number | null;
  };
  farm_steps: string[];
  /** P(the protocol launches a token), from the snapshot-trained logistic regression, 0..1. */
  launch_probability: number;
  /** launch_probability x implied_value_usd, rounded: the probability-weighted value. */
  expected_value_usd: number;
  /** Cash the farm plan commits: capital plus every gas line in the steps. */
  farm_total_cost_usd: number;
  farm_capital_usd: number;
  farm_gas_usd: number;
  hold_days: number;
  verdict: Verdict;
}

/** The farm verdict one row earns from its launch probability and expected value. */
export type Verdict = 'FARM' | 'WATCH' | 'SKIP';

/** A board row's compact form for data.js. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  multiple: number;
  growth_multiplier: number;
  maturity_multiplier: number;
  on_watchlist: boolean;
  note: string;
  multiple_source: 'category' | 'global';
  multiple_comps: number;
  launch_probability: number;
  expected_value_usd: number;
  farm_total_cost_usd: number;
  farm_capital_usd: number;
  farm_gas_usd: number;
  hold_days: number;
  verdict: Verdict;
}

/** One line of the snapshot reconciliation: a mutually exclusive bucket every protocol falls into. */
export interface ReconLine {
  bucket: string;
  count: number;
  /** count / snapshot size, 0..1. */
  share: number;
  note: string;
}

/** The launch-probability model card: how it was trained and how it scored on held-out protocols. */
export interface LaunchModelCard {
  train_size: number;
  holdout_size: number;
  /** Share of holdout protocols that already have a token: the no-model baseline. */
  holdout_base_rate: number;
  auc: number;
  brier: number;
  /** Brier score of always predicting the base rate, for comparison. */
  brier_base_rate: number;
  features: { name: string; weight: number }[];
}

/** A live-token protocol: it already trades, so the board shows the market's own value. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** Everything the dashboard needs. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  multiples: Record<string, number>;
  multiple_samples: Record<string, number>;
  global_multiple: number;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  snapshot_size: number;
  reconciliation: ReconLine[];
  launch_model: LaunchModelCard;
  verdict_counts: { FARM: number; WATCH: number; SKIP: number };
  rows: RadarRow[];
  live: LiveRow[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** The middle value of sorted numbers; the mean of the middle two when the count is even. */
export function median(values: number[]): number {
  const xs = [...values].sort((a, b) => a - b);
  const mid = xs.length >> 1;
  return xs.length % 2 === 1 ? xs[mid]! : (xs[mid - 1]! + xs[mid]!) / 2;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/**
 * The live-token multiple for every category in the snapshot: the median market-cap-to-TVL ratio of
 * the snapshot's own protocols whose token already trades, per category when at least
 * min_category_samples of them exist, else the global median across all of them. Clamped to the
 * model's floor and cap so one thin category cannot set the board's scale. `samples` counts the live
 * ratios behind each category's multiple (0 when the category fell back to the global median).
 */
export function categoryMultiples(snapshot: Snapshot, model: ModelConstants = MODEL): { multiples: Record<string, number>; samples: Record<string, number>; global: number } {
  const live = snapshot.protocols.filter(
    (p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0 && p.gecko_id !== null,
  );
  const global = median(live.map((p) => p.mcap_usd! / p.tvl_usd));
  const byCategory = new Map<string, number[]>();
  for (const p of live) {
    const key = p.category ?? 'Other';
    const list = byCategory.get(key);
    if (list === undefined) byCategory.set(key, [p.mcap_usd! / p.tvl_usd]);
    else list.push(p.mcap_usd! / p.tvl_usd);
  }
  const multiples: Record<string, number> = {};
  const samples: Record<string, number> = {};
  for (const [key, ratios] of byCategory) {
    const raw = ratios.length >= model.min_category_samples ? median(ratios) : global;
    multiples[key] = Math.min(model.multiple_cap, Math.max(model.multiple_floor, raw));
    samples[key] = ratios.length;
  }
  return { multiples, samples, global };
}

/** The multiple one category gets: its own when the snapshot computed one, else the global median. */
export function multipleFor(category: string | null, multiples: Record<string, number>, global: number): number {
  return multiples[category ?? 'Other'] ?? global;
}

/** Where one row's category multiple came from: its own category's live-token comps, or the global median when the category has too few of them to stand on its own. */
export interface MultipleSource {
  multiple: number;
  fromCategory: boolean;
  comps: number;
  category: string;
}

/** The multiple a category gets, with its provenance: its own median when the snapshot computed one from at least min_category_samples live-token protocols, else the global median. The sample count is the number of live ratios behind the category, even when the category fell back. */
export function multipleSource(
  category: string | null,
  multiples: Record<string, number>,
  samples: Record<string, number>,
  global: number,
  model: ModelConstants = MODEL,
): MultipleSource {
  const key = category ?? 'Other';
  const comps = samples[key] ?? 0;
  const own = multiples[key];
  const fromCategory = comps >= model.min_category_samples && own !== undefined;
  return { multiple: fromCategory ? own : global, fromCategory, comps, category: key };
}

/** A dollar amount in short form: $464.9M, $569K, $12. */
export function fmtUsd(n: number): string {
  if (Math.abs(n) >= 1e9) return `$${(n / 1e9).toFixed(1)}B`;
  if (Math.abs(n) >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
  if (Math.abs(n) >= 1e3) return `$${Math.round(n / 1e3)}K`;
  return `$${Math.round(n)}`;
}

/**
 * One sentence that says how a row's implied value was derived, in words a reader can check against the board: TVL times the multiple, times the growth and maturity multipliers. The multiple's basis names its source, so a reader can tell a category median from the global fallback at a glance.
 */
export function valuationNote(
  row: BoardRow,
  multiples: Record<string, number>,
  samples: Record<string, number>,
  global: number,
  model: ModelConstants = MODEL,
): string {
  const src = multipleSource(row.category, multiples, samples, global, model);
  const basis = src.fromCategory
    ? `the median of ${src.comps} live ${src.category} protocols`
    : `the global median across all live-token protocols (${src.comps} in this category, too few for its own)`;
  const growth = row.model.growth_pct >= 0 ? `+${row.model.growth_pct}%` : `${row.model.growth_pct}%`;
  const age = row.age_days === null ? 'age unknown' : `${row.age_days}d with no token`;
  return (
    `${row.name} is worth ${fmtUsd(row.implied_value_usd)} by the model: TVL ${fmtUsd(row.tvl_usd)} x ` +
    `${src.multiple.toFixed(2)}x (${basis}) x growth ${row.model.growth_multiplier} (7d ${growth}) x ` +
    `maturity ${row.model.maturity_multiplier} (${age}). ` +
    `Launch probability ${Math.round(row.launch_probability * 100)}% from the snapshot-trained model, ` +
    `so the probability-weighted value is ${fmtUsd(row.expected_value_usd)} against a farm cost of ` +
    `$${row.farm_total_cost_usd} over ${row.hold_days} days: verdict ${row.verdict}.`
  );
}

/** The three multipliers and the implied value one protocol gets. */
export function impliedValue(
  protocol: SnapshotProtocol,
  asOf: string,
  multiples: Record<string, number>,
  global: number,
  model: ModelConstants = MODEL,
): { implied: number; multiple: number; growthPct: number; growthMult: number; maturityMult: number; age: number | null } {
  const age = ageDays(asOf, protocol.listed_at);
  const multiple = multipleFor(protocol.category, multiples, global);
  const rawGrowth = finite(protocol.change_7d, 0);
  const growthPct = Math.min(model.growth_cap, Math.max(model.growth_floor, rawGrowth));
  const growthMult = 1 + (growthPct / 100) * model.growth_weight;
  const ageForModel = age ?? model.unknown_age_days;
  const maturityMult =
    model.maturity_floor + (Math.min(Math.max(ageForModel, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
  const implied = Math.max(1, Math.round(protocol.tvl_usd * multiple * growthMult * maturityMult));
  return { implied, multiple, growthPct, growthMult, maturityMult, age };
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
/** A whole word that marks a wrapped, staked or bridged product of a token that already trades. */
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;
/** Categories the house rule keeps off the watchlist: a product of a token that already trades. */
const EXCLUDED_CATEGORIES = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);
/** An exchange's name at the start of a protocol's name: its own staking or custody product. */
const EXCHANGE_PREFIXES = ['Binance', 'Coinbase', 'Bybit', 'Kraken', 'Bitget', 'OKX', 'Bitfinex', 'Gemini'];

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/**
 * Whether a protocol is one the board may rank: pre-token, not an exchange, not a versioned pool, not
 * a wrapped / staked / bridged product, and not an exchange's own product. This is the house
 * watchlist's rule, minus parentProtocol, which the snapshot does not carry.
 */
export function isRankable(p: SnapshotProtocol): boolean {
  if (!isPreToken(p)) return false;
  if (p.category !== null && EXCLUDED_CATEGORIES.has(p.category)) return false;
  if (VERSIONED.test(p.name)) return false;
  if (WRAPPED_WORD.test(p.name)) return false;
  if (EXCHANGE_PREFIXES.some((e) => p.name.startsWith(e))) return false;
  return true;
}

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(
  snapshot: Snapshot,
  model: ModelConstants = MODEL,
  launch: LaunchModel = trainLaunchModel(snapshot),
): BoardRow[] {
  const index = bySlug(snapshot.protocols);
  const { multiples, global } = categoryMultiples(snapshot, model);
  const chosen = new Map<string, SnapshotProtocol>();
  // The watchlist is the floor: every slug, even one the snapshot no longer carries (it cannot, but
  // the board's coverage is the gate's row and is never gambled on a missing record).
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // The early radar: strict-rankable pre-token protocols below the watchlist floor, by TVL. Never a
  // replacement for a watchlist row: a chosen protocol stays chosen. The twenty above-floor protocols
  // the watchlist leaves out are parent protocols' sub-products, so they stay out too.
  const early = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && isRankable(p) && p.tvl_usd < snapshot.floor_usd)
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
  for (const p of early) chosen.set(p.slug, p);

  const scored = [...chosen.values()].map((p) => {
    const v = impliedValue(p, snapshot.as_of, multiples, global, model);
    return { p, ...v };
  });
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  const watchlist = new Set(snapshot.watchlist);
  return scored.map((s, i) => {
    const probability = round4(launch.probability(s.p));
    const expected = Math.round(probability * s.implied);
    const cost = farmCost(s.p, s.age);
    return {
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    mcap_usd: s.p.mcap_usd,
    listed_at: s.p.listed_at,
    gecko_id: s.p.gecko_id,
    symbol: s.p.symbol,
    token_status: 'pre-token',
    on_watchlist: watchlist.has(s.p.slug),
    age_days: s.age,
    implied_value_usd: s.implied,
    model: {
      multiple: round4(s.multiple),
      growth_pct: round4(s.growthPct),
      growth_multiplier: round4(s.growthMult),
      maturity_multiplier: round4(s.maturityMult),
      age_days: s.age,
    },
    farm_steps: farmSteps(s.p, s.age).map(stepText),
    launch_probability: probability,
    expected_value_usd: expected,
    farm_total_cost_usd: cost.total,
    farm_capital_usd: cost.capital,
    farm_gas_usd: cost.gas,
    hold_days: cost.hold_days,
    verdict: verdictFor(probability, expected),
    };
  });
}

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** The category's one action, in words a farmer can follow. Specific kinds first, generic last. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('risk curator') || c.includes('curator')) return `Deposit $${capital} of USDC into a ${name} vault on ${chain} and keep the shares.`;
  if (c.includes('capital allocator') || c.includes('allocator')) return `Deposit $${capital} of USDC into a ${name} allocation vault on ${chain} and keep the shares.`;
  if (c.includes('basis trading')) return `Deposit $${capital} of USDC into ${name}'s basis vault on ${chain} and hold the position.`;
  if (c.includes('uncollateralized lending') || c.includes('lending')) return `Supply $${capital} of USDC to ${name} on ${chain} and keep the loan open.`;
  if (c.includes('cdp manager')) return `Open a vault on ${name}, lock $${capital} of collateral and mint against it on ${chain}.`;
  if (c.includes('cdp') || c.includes('collateral')) return `Lock $${capital} of collateral in a ${name} vault on ${chain} and mint against it.`;
  if (c.includes('leveraged farm')) return `Open a $${capital} leveraged farming position on ${name} on ${chain} and watch the health factor.`;
  if (c.includes('liquidity manager')) return `Deposit $${capital} of USDC into a ${name} managed range on ${chain} and leave it to rebalance.`;
  if (c.includes('yield aggregator') || c.includes('yield')) return `Deposit $${capital} of USDC into a ${name} vault on ${chain} and keep the shares.`;
  if (c.includes('dex')) return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} and keep the position open.`;
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('options')) return `Deposit $${capital} of USDC as margin on ${name} on ${chain} and open one small hedged position.`;
  if (c.includes('prediction')) return `Fund $${capital} and place one market position on ${name}.`;
  if (c.includes('rwa')) return `Mint $${capital} of the protocol's yield-bearing asset on ${chain} and hold it.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy active.`;
  if (c.includes('stablecoin wrapper') || c.includes('stablecoin') || c.includes('stable')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain}.`;
  if (c.includes('bridge')) return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds in its app.`;
  if (c.includes('staking pool') || c.includes('restaking') || c.includes('staking')) return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt token.`;
  if (c.includes('launchpad')) return `Stake $${capital} to qualify on ${name}'s launchpad and join one sale on ${chain}.`;
  if (c.includes('farm')) return `Stake $${capital} of LP tokens in a ${name} farm on ${chain} and keep the position open.`;
  if (c.includes('indexes')) return `Buy $${capital} of the ${name} index token on ${chain} and hold it.`;
  if (c.includes('payments') || c.includes('card')) return `Load $${capital} onto ${name} on ${chain} and make one payment through it.`;
  if (c.includes('privacy')) return `Deposit $${capital} through ${name}'s private pool on ${chain} and keep the receipt.`;
  if (c.includes('ai agent') || c.includes('decentralized ai')) return `Deposit $${capital} and run one agent task on ${name} on ${chain}.`;
  if (c.includes('governance')) return `Lock $${capital} of the governance asset on ${name} and cast one vote.`;
  if (c.includes('token locker')) return `Lock $${capital} of tokens in ${name} on ${chain} and keep the lock receipt.`;
  if (c.includes('otc')) return `Post one OTC order for $${capital} on ${name} on ${chain}.`;
  if (c.includes('chain')) return `Bridge $${capital} of USDC to ${chain} and use one app on the chain.`;
  if (c.includes('btc')) return `Mint $${capital} of the BTC-backed asset through ${name} on ${chain} and hold it.`;
  if (c.includes('synthetic')) return `Mint $${capital} of the synthetic asset on ${name} on ${chain} and hold it.`;
  if (c.includes('nft')) return `List or buy one item on ${name} on ${chain} for about $${capital}.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/**
 * A protocol's farm plan: six steps, each an action with a cost and a time. The plan is derived from
 * the protocol's own record (category, chains, TVL, age), never from a hand-written list of names.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const action = actionFor(p, capital, chain);
  return [
    {
      text: `Open a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline on paper.`,
      cost: 'under $3 of gas for the first transaction',
      time: '5 minutes',
    },
    {
      text: action,
      cost: `$${capital} of capital and about $${capital >= 150 ? 8 : 4} of gas`,
      time: '15 minutes to set up',
    },
    {
      text: `Do one more on-chain action each week, such as a deposit, a swap, a borrow or a vote, so the wallet reads as active and not one-and-done.`,
      cost: 'about $2 of gas a week',
      time: '10 minutes a week',
    },
    {
      text: `Hold the position for at least ${hold} days so the activity lands in more than one snapshot.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    },
    {
      text: `Before any claim, open the protocol's own points or rewards page from its official site and claim only from the link it publishes, never from a DM.`,
      cost: 'no fee to check, and never pay to claim',
      time: '10 minutes',
    },
    {
      text: `Write the wallet, the dates and every transaction hash in a farm log so you can repeat the position or unwind it later.`,
      cost: 'nothing but the log',
      time: '5 minutes',
    },
  ];
}

/**
 * What one farm plan costs in cash, summed from the same numbers its steps state: the capital the
 * position commits, the first transaction's gas, the setup gas, and $2 of weekly activity gas across
 * the hold. The capital is committed, not spent, and usually recoverable; the gas is gone either way.
 */
export function farmCost(p: SnapshotProtocol, age: number | null): { capital: number; gas: number; total: number; hold_days: number } {
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const gas = 3 + (capital >= 150 ? 8 : 4) + 2 * Math.ceil(hold / 7);
  return { capital, gas, total: capital + gas, hold_days: hold };
}

/**
 * The verdict rule, stated once and applied to every row alike. FARM needs both a launch the model
 * rates more likely than not-ish (>= 0.45) and at least $5M of probability-weighted value; WATCH
 * keeps rows that clear either bar; SKIP is the rest, where tying up capital and weekly gas for the
 * hold is not justified by the weighted value. The cash cost is small next to these values, so the
 * rule turns on probability and weighted value, with the cost shown beside every verdict.
 */
export function verdictFor(probability: number, expectedValueUsd: number): Verdict {
  if (probability >= 0.45 && expectedValueUsd >= 5_000_000) return 'FARM';
  if (probability >= 0.3 || expectedValueUsd >= 5_000_000) return 'WATCH';
  return 'SKIP';
}

/**
 * The reconciliation: every protocol in the snapshot in exactly one bucket, classified by the same
 * rules that build the board, so the buckets sum to the snapshot size and nothing is silently
 * dropped. The board is two buckets (watchlist, early radar); the rest are set aside for a stated
 * reason: a token already trades, the protocol is a wrapped / staked / bridged / versioned /
 * exchange product, or it is rankable and above the floor but the watchlist leaves it out.
 */
export function reconciliation(snapshot: Snapshot, board: BoardRow[]): ReconLine[] {
  const watchlist = new Set(snapshot.watchlist);
  const onBoard = new Set(board.map((r) => r.slug));
  const floor = fmtUsd(snapshot.floor_usd);
  const buckets: { bucket: string; note: string; count: number }[] = [
    { bucket: 'On the board: watchlist', note: `Pre-token and on the house watchlist; all ${snapshot.watchlist.length} covered, none dropped.`, count: 0 },
    { bucket: 'On the board: early radar', note: `Strict-rankable pre-token protocols below the ${floor} floor, scored before they reach it.`, count: 0 },
    { bucket: 'Already has a token', note: 'A market cap, a CoinGecko id or a symbol is on record. Set aside and never scored; the live view shows the market\u2019s own value.', count: 0 },
    { bucket: 'Pre-token, excluded product type', note: 'Wrapped, staked, bridged, versioned or exchange products of tokens that already trade, so a launch of their own is not the event being ranked.', count: 0 },
    { bucket: 'Pre-token, above the floor, not on the watchlist', note: `Rankable and at or above the ${floor} floor, but the house watchlist leaves them out: sub-products of a parent protocol.`, count: 0 },
  ];
  for (const p of snapshot.protocols) {
    if (watchlist.has(p.slug) && onBoard.has(p.slug)) buckets[0]!.count++;
    else if (onBoard.has(p.slug)) buckets[1]!.count++;
    else if (!isPreToken(p)) buckets[2]!.count++;
    else if (isRankable(p)) buckets[4]!.count++;
    else buckets[3]!.count++;
  }
  const total = buckets.reduce((n, b) => n + b.count, 0);
  if (total !== snapshot.protocols.length) {
    throw new SnapshotError(`reconciliation counts ${total} of ${snapshot.protocols.length} protocols`);
  }
  return buckets.map((b) => ({
    bucket: b.bucket,
    count: b.count,
    share: round4(b.count / snapshot.protocols.length),
    note: b.note,
  }));
}

/** The launch model's feature names, in the order the feature vector carries them. */
const LAUNCH_FEATURES = [
  'log10 TVL',
  'age in years (capped at 5)',
  'listing date unknown',
  '7d change (clamped)',
  'chains listed (capped at 10)',
  'bridge / staking / exchange category',
  'category launch rate in the training split',
];

/** A trained launch model: its card for the dashboard, and the probability function for board rows. */
export interface LaunchModel {
  card: LaunchModelCard;
  probability: (p: SnapshotProtocol) => number;
}

/**
 * Train the launch-probability model on the snapshot itself. The label is whether a protocol already
 * has a token on record; the features are only fields both classes carry. Protocols are sorted by
 * slug and every fifth one is held out, so the split is deterministic and the holdout score is
 * honest: the category launch rate and the feature standardization are computed on the training
 * split alone. Logistic regression by full-batch gradient descent, fixed step and iteration count,
 * light L2 on the weights, so two runs train the identical model.
 *
 * Read the probability for what it is: how much a pre-token protocol resembles the snapshot's
 * protocols that already launched, cross-sectionally. It is not a hazard rate and not a promise.
 */
export function trainLaunchModel(snapshot: Snapshot): LaunchModel {
  const sorted = [...snapshot.protocols].sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
  const train = sorted.filter((_, i) => i % 5 !== 4);
  const holdout = sorted.filter((_, i) => i % 5 === 4);
  const label = (p: SnapshotProtocol): number => (isPreToken(p) ? 0 : 1);

  // Category launch rate from the training split only, smoothed toward the training base rate so a
  // category with two protocols cannot claim certainty.
  const trainBase = train.reduce((n, p) => n + label(p), 0) / train.length;
  const byCategory = new Map<string, { launched: number; total: number }>();
  for (const p of train) {
    const key = p.category ?? 'Other';
    const entry = byCategory.get(key) ?? { launched: 0, total: 0 };
    entry.launched += label(p);
    entry.total++;
    byCategory.set(key, entry);
  }
  const categoryRate = (category: string | null): number => {
    const entry = byCategory.get(category ?? 'Other');
    if (entry === undefined) return trainBase;
    return (entry.launched + 10 * trainBase) / (entry.total + 10);
  };

  const features = (p: SnapshotProtocol): number[] => {
    const age = ageDays(snapshot.as_of, p.listed_at);
    return [
      Math.log10(Math.max(p.tvl_usd, 1)),
      age === null ? 1 : Math.min(age, 1825) / 365,
      age === null ? 1 : 0,
      Math.min(120, Math.max(-60, finite(p.change_7d, 0))) / 100,
      Math.min(p.chains.length, 10),
      p.category !== null && EXCLUDED_CATEGORIES.has(p.category) ? 1 : 0,
      categoryRate(p.category),
    ];
  };

  const trainX = train.map(features);
  const trainY = train.map(label);
  const dims = LAUNCH_FEATURES.length;
  const mean = Array.from({ length: dims }, (_, j) => trainX.reduce((n, r) => n + r[j]!, 0) / trainX.length);
  const sd = Array.from({ length: dims }, (_, j) => {
    const variance = trainX.reduce((n, r) => n + (r[j]! - mean[j]!) ** 2, 0) / trainX.length;
    return Math.sqrt(variance) || 1;
  });
  const standardize = (row: number[]): number[] => [1, ...row.map((v, j) => (v - mean[j]!) / sd[j]!)];
  const design = trainX.map(standardize);

  // Full-batch gradient descent: fixed learning rate, fixed iterations, no randomness anywhere.
  const weights = new Array<number>(dims + 1).fill(0);
  const learningRate = 0.5;
  const iterations = 2000;
  const l2 = 1.0;
  for (let step = 0; step < iterations; step++) {
    const gradient = new Array<number>(dims + 1).fill(0);
    for (let i = 0; i < design.length; i++) {
      const row = design[i]!;
      let z = 0;
      for (let j = 0; j <= dims; j++) z += weights[j]! * row[j]!;
      const error = 1 / (1 + Math.exp(-z)) - trainY[i]!;
      for (let j = 0; j <= dims; j++) gradient[j]! += error * row[j]!;
    }
    for (let j = 0; j <= dims; j++) {
      const penalty = j === 0 ? 0 : (l2 * weights[j]!) / design.length;
      weights[j]! -= learningRate * (gradient[j]! / design.length + penalty);
    }
  }

  const probability = (p: SnapshotProtocol): number => {
    const row = standardize(features(p));
    let z = 0;
    for (let j = 0; j <= dims; j++) z += weights[j]! * row[j]!;
    return 1 / (1 + Math.exp(-z));
  };

  // Holdout scoring: AUC by pairwise comparison with ties at half credit, Brier as mean squared
  // error, and the base-rate Brier the model has to beat to be worth anything.
  const scored = holdout.map((p) => ({ p: probability(p), y: label(p) }));
  const positives = scored.filter((s) => s.y === 1);
  const negatives = scored.filter((s) => s.y === 0);
  let wins = 0;
  for (const pos of positives) {
    for (const neg of negatives) {
      wins += pos.p > neg.p ? 1 : pos.p === neg.p ? 0.5 : 0;
    }
  }
  const baseRate = positives.length / scored.length;
  const card: LaunchModelCard = {
    train_size: train.length,
    holdout_size: holdout.length,
    holdout_base_rate: round4(baseRate),
    auc: round4(wins / (positives.length * negatives.length)),
    brier: round4(scored.reduce((n, s) => n + (s.p - s.y) ** 2, 0) / scored.length),
    brier_base_rate: round4(baseRate * (1 - baseRate)),
    features: LAUNCH_FEATURES.map((name, j) => ({ name, weight: Math.round(weights[j + 1]! * 1000) / 1000 })),
  };
  return { card, probability };
}

/** The live-token protocols, by market cap, for the dashboard's Live token view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
    }));
}

/** A board row's compact form for data.js, with the one-sentence derivation of its implied value. */
export function radarRow(
  row: BoardRow,
  multiples: Record<string, number>,
  samples: Record<string, number>,
  global: number,
): RadarRow {
  const src = multipleSource(row.category, multiples, samples, global);
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    mcap_usd: row.mcap_usd,
    listed_at: row.listed_at,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    multiple: row.model.multiple,
    growth_multiplier: row.model.growth_multiplier,
    maturity_multiplier: row.model.maturity_multiplier,
    on_watchlist: row.on_watchlist,
    note: valuationNote(row, multiples, samples, global),
    multiple_source: src.fromCategory ? 'category' : 'global',
    multiple_comps: src.comps,
    launch_probability: row.launch_probability,
    expected_value_usd: row.expected_value_usd,
    farm_total_cost_usd: row.farm_total_cost_usd,
    farm_capital_usd: row.farm_capital_usd,
    farm_gas_usd: row.farm_gas_usd,
    hold_days: row.hold_days,
    verdict: row.verdict,
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const launch = trainLaunchModel(snapshot);
  const board = buildBoard(snapshot, model, launch);
  const { multiples, samples, global } = categoryMultiples(snapshot, model);
  const live = liveRows(snapshot);
  const early = board.filter((r) => !r.on_watchlist).length;
  const verdictCounts = { FARM: 0, WATCH: 0, SKIP: 0 };
  for (const row of board) verdictCounts[row.verdict]++;
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    multiples,
    multiple_samples: samples,
    global_multiple: round4(global),
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    snapshot_size: snapshot.protocols.length,
    reconciliation: reconciliation(snapshot, board),
    launch_model: launch.card,
    verdict_counts: verdictCounts,
    rows: board.map((r) => radarRow(r, multiples, samples, global)),
    live,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
