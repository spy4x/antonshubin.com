#!/usr/bin/env -S deno run -A
/**
 * What a weekly limit of a coding-agent plan is worth at API list prices.
 *
 * Reads the local logs of Claude Code, Codex and the Antigravity CLI and
 * prints, per weekly window, the tokens per model and kind, their cost at the
 * list prices in `--prices`, the share of the weekly limit that stretch used,
 * and value = cost / share: what one full weekly limit would cost on the API.
 *
 * Usage:
 *   deno task plan-value [--json] [--since <ISO>] [--only claude,codex,antigravity]
 *     [--claude-projects <dir>] [--claude-plan <label>=<desktop app dir>]...
 *     [--claude-skip <desktop app dir>]... [--claude-sessions <file>]
 *     [--codex <dir>]... [--antigravity <dir>]...
 *     [--agy-usage <file> [--agy-at <ISO>]]
 *     [--agy-reading <bucket>@<ISO>=<remaining fraction>/<reset ISO>]...
 *     [--prices <file>]
 *
 * Where the weekly percentage comes from:
 * - Claude: the desktop app's `plan-usage-history.json` in each
 *   `--claude-plan` directory (default `~/.config/Claude`). A request belongs to
 *   a plan through its session id: the app's own session files, or
 *   `--claude-sessions`, a JSON object of session id to plan label, for
 *   sessions started outside the app. Sessions of a `--claude-skip` app
 *   directory, an account outside the comparison, are left out entirely.
 * - Codex: the `token_count` events of every rollout file, which carry the
 *   weekly percentage (`rate_limits.primary`). Sum every rollout, subagent
 *   rollouts included: `codex exec --json` output misses their tokens.
 *   Name every Codex home you use with its own `--codex` (each one's
 *   `sessions` and `archived_sessions`): the default covers `CODEX_HOME` or
 *   `~/.codex` only, and a home left out makes the plan look smaller.
 * - Antigravity: readings of `agy usage --json`, saved to a file
 *   (`--agy-usage`) or typed in (`--agy-reading`). A weekly window starts 7
 *   days before its reset time. Reading its databases needs `sqlite3`; how
 *   many could not be read is warned on stderr.
 *
 * A stretch that starts at 0% and reaches 100% is measured; anything else is a
 * projection of its stretch to a full week.
 */

import { join } from "@std/path"

const WEEK_MS = 7 * 24 * 60 * 60 * 1000
const DEFAULT_PRICES = new URL(
  "../content/blog/data/claude-codex-antigravity-200-plans.json",
  import.meta.url,
)

/** Tokens of one request; `thinking` is a part of `output`, kept apart for reports. */
export interface Usage {
  input: number
  cacheWrite5m: number
  cacheWrite1h: number
  cacheRead: number
  output: number
  thinking: number
}

/** One model request, counted once. */
export interface Request {
  id: string
  /** Milliseconds since the epoch. */
  at: number
  model: string
  usage: Usage
  /** Claude Code session id, for matching a request to its plan. */
  session?: string
}

/** USD per million tokens for one model; a missing kind has no published price. */
export interface Price {
  /** A model id prefix: `gemini-4-carbon` prices `gemini-4-carbon-high`. */
  model: string
  /** First day this price applies, `YYYY-MM-DD` (UTC). */
  from?: string
  /** This price applies only when the whole prompt is longer than this. */
  promptOver?: number
  input: number
  cacheWrite5m?: number
  cacheWrite1h?: number
  cacheRead: number
  output: number
}

/** One reading of a weekly meter. */
export interface Sample {
  at: number
  /** Share of the weekly limit used, 0 to 100. */
  percent: number
  /** When the window resets, seconds since the epoch, when the log says. */
  resetsAt?: number
}

/** The part of a window between its first reading and the first at 100%. */
export interface Stretch {
  start: number
  end: number
  startPercent: number
  endPercent: number
  measured: boolean
}

/** Token totals and cost of one model in a stretch. */
export interface ModelTotals extends Usage {
  requests: number
  /** USD; null when the model or one of its token kinds has no price. */
  cost: number | null
  /** USD if thinking were billed on top of output. */
  costThinkingOnTop: number | null
}

/** What a stretch cost and what a full week of it is worth. */
export interface Summary extends Stretch {
  share: number
  requests: number
  /** USD for the priced models only. */
  cost: number
  costThinkingOnTop: number
  valuePerWeek: number | null
  /** Value when the meter's rounding moved each end by `resolution` points. */
  valueRange: [number, number] | null
  outputPerWeek: number | null
  unpriced: string[]
  lastRequestAt: number | null
  models: Record<string, ModelTotals>
}

/** Ends the id of a fast-mode request, whose higher prices are not in the file. */
const FAST = ":fast"

const EMPTY: Usage = {
  input: 0,
  cacheWrite5m: 0,
  cacheWrite1h: 0,
  cacheRead: 0,
  output: 0,
  thinking: 0,
}

/**
 * Picks the price for a model at a time: the longest matching id prefix, the
 * latest `from` on or before `at`, and the highest `promptOver` the prompt
 * (input plus cache reads and writes) passes. A fast-mode request has none.
 */
export function findPrice(
  prices: Price[],
  model: string,
  usage: Usage,
  at: number,
): Price | undefined {
  const prompt = usage.input + usage.cacheWrite5m + usage.cacheWrite1h +
    usage.cacheRead
  const fits = prices.filter((p) =>
    model.startsWith(p.model) && !model.endsWith(FAST) &&
    (!p.from || Date.parse(`${p.from}T00:00:00Z`) <= at) &&
    (!p.promptOver || prompt > p.promptOver)
  )
  const rank = (p: Price) => [
    p.model.length,
    p.from ? Date.parse(p.from) : 0,
    p.promptOver ?? 0,
  ]
  return fits.sort((a, b) => {
    const [x, y] = [rank(a), rank(b)]
    return y[0] - x[0] || y[1] - x[1] || y[2] - x[2]
  })[0]
}

/**
 * USD for one request. Thinking is part of output and priced with it, unless
 * `thinkingOnTop` adds it again. Undefined when a used token kind has no price.
 */
export function requestCost(
  usage: Usage,
  price: Price,
  thinkingOnTop = false,
): number | undefined {
  const kinds: [number, number | undefined][] = [
    [usage.input, price.input],
    [usage.cacheWrite5m, price.cacheWrite5m],
    [usage.cacheWrite1h, price.cacheWrite1h],
    [usage.cacheRead, price.cacheRead],
    [usage.output + (thinkingOnTop ? usage.thinking : 0), price.output],
  ]
  let usd = 0
  for (const [tokens, rate] of kinds) {
    if (!tokens) continue
    if (rate === undefined) return undefined
    usd += tokens * rate / 1_000_000
  }
  return usd
}

/**
 * Splits time-ordered readings into weekly windows: a new window starts where
 * the percentage drops, or where the reset time moves by more than an hour
 * (Codex reports it with a few seconds of jitter).
 */
export function splitWindows(samples: Sample[]): Sample[][] {
  const windows: Sample[][] = []
  let current: Sample[] = []
  for (const s of [...samples].sort((a, b) => a.at - b.at)) {
    const first = current[0]
    const last = current.at(-1)
    const newReset = first?.resetsAt !== undefined &&
      s.resetsAt !== undefined && Math.abs(s.resetsAt - first.resetsAt) > 3600
    const dropped = last && s.resetsAt === undefined && s.percent < last.percent
    if (last && (newReset || dropped)) {
      windows.push(current)
      current = []
    }
    current.push(s)
  }
  if (current.length) windows.push(current)
  return windows
}

/** The stretch of one window from its first reading to the first at 100%. */
export function stretchOf(window: Sample[]): Stretch {
  const first = window[0]
  const last = window.find((s) => s.percent >= 100) ?? window.at(-1)!
  return {
    start: first.at,
    end: last.at,
    startPercent: first.percent,
    endPercent: last.percent,
    measured: first.percent === 0 && last.percent >= 100,
  }
}

/**
 * Sums the requests made in a stretch (after its start, up to its end) per
 * model, prices them, and projects the cost to a full weekly limit.
 */
export function summarise(
  requests: Request[],
  stretch: Stretch,
  prices: Price[],
  resolution = 0,
): Summary {
  const models: Record<string, ModelTotals> = {}
  const unpriced = new Set<string>()
  let cost = 0
  let costThinkingOnTop = 0
  let count = 0
  let output = 0
  let lastRequestAt: number | null = null
  for (const r of requests) {
    if (r.at <= stretch.start || r.at > stretch.end) continue
    count++
    output += r.usage.output
    lastRequestAt = Math.max(lastRequestAt ?? 0, r.at)
    const m = models[r.model] ??= {
      ...EMPTY,
      requests: 0,
      cost: 0,
      costThinkingOnTop: 0,
    }
    m.requests++
    for (const k of Object.keys(EMPTY) as (keyof Usage)[]) m[k] += r.usage[k]
    const price = findPrice(prices, r.model, r.usage, r.at)
    const usd = price && requestCost(r.usage, price)
    const usdOnTop = price && requestCost(r.usage, price, true)
    if (usd === undefined || usdOnTop === undefined || m.cost === null) {
      unpriced.add(r.model)
      m.cost = null
      m.costThinkingOnTop = null
      continue
    }
    m.cost += usd
    m.costThinkingOnTop! += usdOnTop
  }
  for (const m of Object.values(models)) {
    cost += m.cost ?? 0
    costThinkingOnTop += m.costThinkingOnTop ?? 0
  }
  const share = (stretch.endPercent - stretch.startPercent) / 100
  const span = resolution / 100
  return {
    ...stretch,
    share,
    requests: count,
    cost,
    costThinkingOnTop,
    valuePerWeek: share > 0 ? cost / share : null,
    valueRange: share > span
      ? [cost / (share + span), cost / (share - span)]
      : null,
    outputPerWeek: share > 0 ? Math.round(output / share) : null,
    unpriced: [...unpriced].sort(),
    lastRequestAt,
    models,
  }
}

/** Reads one Claude Code transcript line; undefined unless it is a model reply. */
export function claudeRequest(line: string): Request | undefined {
  if (!line.includes(`"usage"`) || !line.includes(`"assistant"`)) return
  let j
  try {
    j = JSON.parse(line)
  } catch {
    return
  }
  const m = j.message
  const u = m?.usage
  if (j.type !== "assistant" || !m.id || !u || m.model === "<synthetic>") return
  const writes = u.cache_creation ?? {}
  const hour = writes.ephemeral_1h_input_tokens ?? 0
  return {
    id: m.id,
    at: Date.parse(j.timestamp),
    model: u.speed === "fast" ? m.model + FAST : m.model,
    session: j.sessionId,
    usage: {
      input: u.input_tokens ?? 0,
      cacheWrite5m: writes.ephemeral_5m_input_tokens ??
        (u.cache_creation_input_tokens ?? 0) - hour,
      cacheWrite1h: hour,
      cacheRead: u.cache_read_input_tokens ?? 0,
      output: u.output_tokens ?? 0,
      thinking: u.output_tokens_details?.thinking_tokens ?? 0,
    },
  }
}

/**
 * Reads one Codex rollout: a request per `token_count` event whose running
 * total moved (Codex repeats an event when only the rate limits change), and
 * every weekly-limit reading. Codex counts cached tokens inside
 * `input_tokens` and reasoning inside `output_tokens`.
 */
export function codexRequests(
  file: string,
  lines: string[],
): { requests: Request[]; samples: Sample[] } {
  const requests: Request[] = []
  const samples: Sample[] = []
  let model = "unknown"
  let total = -1
  for (const line of lines) {
    if (!line.includes("turn_context") && !line.includes("token_count")) {
      continue
    }
    let j
    try {
      j = JSON.parse(line)
    } catch {
      continue
    }
    if (j.type === "turn_context") model = j.payload?.model ?? model
    const p = j.payload
    if (p?.type !== "token_count") continue
    const at = Date.parse(j.timestamp)
    const primary = p.rate_limits?.primary
    // Some events carry a reading of another window (0 minutes long, seen on
    // 2026-12-16), whose reset time would split the week in two.
    if (primary?.window_minutes === WEEK_MS / 60_000) {
      samples.push({
        at,
        percent: primary.used_percent,
        resetsAt: primary.resets_at,
      })
    }
    const u = p.info?.last_token_usage
    const t = p.info?.total_token_usage?.total_tokens
    if (!u || t === total) continue
    total = t
    const cached = u.cached_input_tokens ?? 0
    requests.push({
      id: `${file}#${t}`,
      at,
      model,
      usage: {
        input: u.input_tokens - cached,
        cacheWrite5m: u.cache_write_input_tokens ?? 0,
        cacheWrite1h: 0,
        cacheRead: cached,
        output: u.output_tokens,
        thinking: u.reasoning_output_tokens ?? 0,
      },
    })
  }
  return { requests, samples }
}

/** Every file under `dir` whose name passes `test` and that changed since `since`. */
async function* filesUnder(
  dir: string,
  test: (name: string) => boolean,
  since: number,
): AsyncGenerator<string> {
  let entries
  try {
    entries = [...Deno.readDirSync(dir)]
  } catch {
    return
  }
  for (const e of entries) {
    const path = join(dir, e.name)
    if (e.isDirectory) yield* filesUnder(path, test, since)
    else if (e.isFile && test(e.name)) {
      const mtime = (await Deno.stat(path)).mtime?.getTime() ?? 0
      if (mtime >= since) yield path
    }
  }
}

/** The lines of a file, streamed, so a large transcript never sits in memory. */
async function* linesOf(path: string): AsyncGenerator<string> {
  const file = await Deno.open(path)
  let rest = ""
  for await (
    const chunk of file.readable.pipeThrough(new TextDecoderStream())
  ) {
    const parts = (rest + chunk).split("\n")
    rest = parts.pop()!
    yield* parts
  }
  if (rest) yield rest
}

function readJson(path: string) {
  try {
    return JSON.parse(Deno.readTextFileSync(path))
  } catch {
    return undefined
  }
}

interface ClaudePlan {
  label: string
  dir: string
}

/** Session ids the desktop app in `dir` started, from its session files. */
async function desktopSessions(dir: string): Promise<string[]> {
  const ids: string[] = []
  for (const sub of ["claude-code-sessions", "local-agent-mode-sessions"]) {
    for await (
      const f of filesUnder(join(dir, sub), (n) => n.startsWith("local_"), 0)
    ) {
      const j = readJson(f) ?? {}
      for (
        const k of [
          "cliSessionId",
          "lastAssistantCliSessionId",
          "priorCliSessionIds",
          "cliSessionIdsLeftSinceAnswer",
        ]
      ) {
        ids.push(...[j[k]].flat().filter((v) => typeof v === "string"))
      }
    }
  }
  return ids
}

/** One weekly window of one plan, summarised. */
export interface PlanWindow extends Summary {
  plan: string
  /** Claude only: the stretch's cost of requests matched to no plan. */
  unattributed?: number | null
}

/**
 * Summarises each weekly window of each Claude plan. A request belongs to the
 * plan whose desktop app or `sessionsFile` (session id → plan label) names its
 * session; requests of the `skip` profiles' sessions are dropped, and the rest
 * are reported per window as `unattributed`, a cost either plan may own.
 */
async function claudeWindows(
  projects: string,
  plans: ClaudePlan[],
  skip: string[],
  sessionsFile: string | undefined,
  since: number,
  prices: Price[],
): Promise<{ windows: PlanWindow[]; unmatched: Summary }> {
  const planOf = new Map<string, string>(
    Object.entries(sessionsFile ? readJson(sessionsFile) ?? {} : {}),
  )
  for (const p of plans) {
    for (const id of await desktopSessions(p.dir)) planOf.set(id, p.label)
  }
  const skipped = new Set<string>()
  for (const dir of skip) {
    for (const id of await desktopSessions(dir)) skipped.add(id)
  }
  const byId = new Map<string, Request>()
  for await (
    const f of filesUnder(projects, (n) => n.endsWith(".jsonl"), since)
  ) {
    for await (const line of linesOf(f)) {
      const r = claudeRequest(line)
      if (!r || r.at < since) continue
      const seen = byId.get(r.id)
      if (!seen || r.usage.output > seen.usage.output) byId.set(r.id, r)
    }
  }
  const byPlan = new Map<string, Request[]>()
  const unmatched: Request[] = []
  for (const r of byId.values()) {
    const plan = planOf.get(r.session ?? "")
    if (plan) {
      const own = byPlan.get(plan)
      if (own) own.push(r)
      else byPlan.set(plan, [r])
    } else if (!skipped.has(r.session ?? "")) unmatched.push(r)
  }
  const windows: PlanWindow[] = []
  for (const p of plans) {
    const history = readJson(join(p.dir, "plan-usage-history.json"))
    const samples: Sample[] = (history?.samples ?? [])
      .filter((s: { t: number; u?: { sd?: number } }) =>
        s.u?.sd !== undefined && s.t >= since
      )
      .map((s: { t: number; u: { sd: number } }) => ({
        at: s.t,
        percent: s.u.sd,
      }))
    for (const w of splitWindows(samples)) {
      const stretch = stretchOf(w)
      const summary = summarise(byPlan.get(p.label) ?? [], stretch, prices, 1)
      const unattributed = summarise(unmatched, stretch, prices).cost
      windows.push({ plan: p.label, ...summary, unattributed })
    }
  }
  const rest = summarise(
    unmatched,
    {
      start: since - 1,
      end: Infinity,
      startPercent: 0,
      endPercent: 0,
      measured: false,
    },
    prices,
  )
  return { windows, unmatched: rest }
}

async function codexWindows(
  dirs: string[],
  since: number,
  prices: Price[],
): Promise<PlanWindow[]> {
  // One log can sit in two folders, one copy cut short. The logs are
  // append-only, so the larger file is the more complete one.
  const copies = new Map<string, { path: string; size: number }>()
  for (const dir of dirs) {
    for await (
      const f of filesUnder(dir, (n) => /^rollout-.*\.jsonl$/.test(n), since)
    ) {
      const name = f.split("/").at(-1)!
      const { size } = await Deno.stat(f)
      if (size > (copies.get(name)?.size ?? -1)) {
        copies.set(name, { path: f, size })
      }
    }
  }
  const requests: Request[] = []
  const samples: Sample[] = []
  for (const [name, { path }] of copies) {
    const lines: string[] = []
    for await (const line of linesOf(path)) lines.push(line)
    const read = codexRequests(name, lines)
    requests.push(...read.requests)
    samples.push(...read.samples.filter((s) => s.at >= since))
  }
  return splitWindows(samples).map((w) => ({
    plan: "Codex",
    ...summarise(requests, stretchOf(w), prices, 1),
  }))
}

/** Decodes one protobuf message into its fields: varints and byte strings. */
function protoFields(b: Uint8Array): Map<number, (bigint | Uint8Array)[]> {
  const out = new Map<number, (bigint | Uint8Array)[]>()
  let i = 0
  const varint = () => {
    let r = 0n
    let shift = 0n
    while (true) {
      const c = b[i++]
      r |= BigInt(c & 0x7f) << shift
      shift += 7n
      if (!(c & 0x80)) return r
    }
  }
  while (i < b.length) {
    const key = varint()
    const field = Number(key >> 3n)
    const wire = Number(key & 7n)
    let value: bigint | Uint8Array
    if (wire === 0) value = varint()
    else if (wire === 2) {
      const len = Number(varint())
      value = b.subarray(i, i + len)
      i += len
    } else if (wire === 1 || wire === 5) {
      i += wire === 1 ? 8 : 4
      continue
    } else break
    out.set(field, [...out.get(field) ?? [], value])
  }
  return out
}

const num = (f: Map<number, (bigint | Uint8Array)[]>, n: number) =>
  Number(f.get(n)?.[0] ?? 0n)
const sub = (f: Map<number, (bigint | Uint8Array)[]>, n: number) =>
  protoFields((f.get(n)?.[0] as Uint8Array) ?? new Uint8Array())
const text = (f: Map<number, (bigint | Uint8Array)[]>, n: number) =>
  new TextDecoder().decode((f.get(n)?.[0] as Uint8Array) ?? new Uint8Array())

/**
 * Reads the model calls of one Antigravity conversation database. Each
 * generation-metadata row is one call: field 1 holds the model enum (3), the
 * usage (4) and the model id (19); field 4 is the turn, which spans many
 * calls. Usage field 2 is uncached input, 3 output (thinking 9 plus reply
 * 10), 5 cache reads and 7 the response id, which the call's step repeats with
 * its time. A call without a step takes the time of its turn's last step. A
 * row without a model id takes the one `enumNames` learned for its enum,
 * across databases; an enum still unknown is left as `enum:<n>`.
 */
export function antigravityCalls(
  gens: Uint8Array[],
  steps: Uint8Array[],
  enumNames: Map<number, string>,
): Request[] {
  const timeOf = new Map<string, number>()
  for (const s of steps.map(protoFields)) {
    const at = num(sub(s, 1), 1) * 1000
    const response = text(sub(s, 9), 7)
    if (response) timeOf.set(response, at)
    const turn = text(s, 12)
    if (turn && at > (timeOf.get(turn) ?? 0)) timeOf.set(turn, at)
  }
  const byId = new Map<string, Request>()
  for (const g of gens.map(protoFields)) {
    const call = sub(g, 1)
    const u = sub(call, 4)
    const id = text(u, 7)
    if (!id || byId.has(id)) continue
    const model = text(call, 19)
    const modelEnum = num(call, 3) || num(u, 1)
    if (model) enumNames.set(modelEnum, model)
    byId.set(id, {
      id,
      at: timeOf.get(id) ?? timeOf.get(text(g, 4)) ?? 0,
      model: model || enumNames.get(modelEnum) || `enum:${modelEnum}`,
      usage: {
        ...EMPTY,
        input: num(u, 2),
        cacheRead: num(u, 5),
        output: num(u, 3),
        thinking: num(u, 9),
      },
    })
  }
  return [...byId.values()]
}

/** The raw protobuf rows of one Antigravity conversation database. */
interface Conversation {
  gens: Uint8Array[]
  steps: Uint8Array[]
}

/**
 * Reads one conversation database with the `sqlite3` command; undefined when
 * it cannot be read.
 */
async function readConversation(
  path: string,
): Promise<Conversation | undefined> {
  const { stdout, success } = await new Deno.Command("sqlite3", {
    args: [
      "-readonly",
      path,
      "select 't', count(*) from sqlite_master;" +
      "select 'g', hex(data) from gen_metadata;" +
      "select 's', hex(metadata) from steps where metadata is not null",
    ],
    stdout: "piped",
    stderr: "null",
  }).output()
  const lines = new TextDecoder().decode(stdout).split("\n")
  const gens: Uint8Array[] = []
  const steps: Uint8Array[] = []
  // A database the CLI is still creating has no tables yet.
  if (!success) return lines[0] === "t|0" ? { gens, steps } : undefined
  for (const line of lines) {
    const [kind, hex] = line.split("|")
    if (kind === "g") gens.push(Uint8Array.fromHex(hex))
    else if (kind === "s") steps.push(Uint8Array.fromHex(hex))
  }
  return { gens, steps }
}

/** Databases read at the same time. */
const DATABASES_AT_ONCE = 4

/**
 * Reads the model calls in the Antigravity conversation databases, a few at a
 * time. The calls are taken in the order of `files`, never in the order the
 * reads finish: a model name learned in one database fills in later ones, and
 * the first copy of a repeated call wins.
 */
export async function antigravityRequests(
  files: string[],
  read: (path: string) => Promise<Conversation | undefined> = readConversation,
): Promise<Request[]> {
  const byId = new Map<string, Request>()
  const enumNames = new Map<number, string>()
  let unread = 0
  for (let i = 0; i < files.length; i += DATABASES_AT_ONCE) {
    const batch = files.slice(i, i + DATABASES_AT_ONCE)
    for (const conversation of await Promise.all(batch.map(read))) {
      if (!conversation) {
        unread++
        continue
      }
      const { gens, steps } = conversation
      for (const r of antigravityCalls(gens, steps, enumNames)) {
        if (!byId.has(r.id)) byId.set(r.id, r)
      }
    }
  }
  if (unread > 0) {
    console.error(
      `Antigravity: ${unread} of ${files.length} databases could not be read; the Antigravity numbers are too small.`,
    )
  }
  return [...byId.values()].map((r) => {
    const known = enumNames.get(Number(r.model.split(":")[1]))
    return r.model.startsWith("enum:") && known ? { ...r, model: known } : r
  })
}

/** One `agy usage` reading of a weekly bucket. */
interface AgyReading {
  bucket: string
  at: number
  remaining: number
  reset: number
}

/** Parses `<bucket>@<ISO>=<remaining fraction>/<reset ISO>`. */
function parseAgyReading(s: string): AgyReading {
  const m = s.match(/^([\w-]+)@([^=]+)=([\d.]+)\/(.+)$/)
  if (!m) throw new Error(`Bad --agy-reading: ${s}`)
  return {
    bucket: m[1],
    at: Date.parse(m[2]),
    remaining: Number(m[3]),
    reset: Date.parse(m[4]),
  }
}

/** The weekly buckets of a saved `agy usage --json` output. */
function agyUsageReadings(path: string, at: number): AgyReading[] {
  const groups = readJson(path)?.command?.data?.groups ?? []
  return groups.flatMap((g: { buckets: Record<string, unknown>[] }) =>
    g.buckets.filter((b) => b.window === "weekly").map((b) => ({
      bucket: String(b.id),
      at,
      remaining: Number(b.remaining_fraction),
      reset: Date.parse(String(b.reset_time)),
    }))
  )
}

/** The Gemini models share one weekly bucket; Claude and GPT models the other. */
const agyBucket = (model: string) =>
  /^(claude|gpt)/.test(model) ? "3p-weekly" : "gemini-weekly"

function antigravityWindows(
  requests: Request[],
  readings: AgyReading[],
  prices: Price[],
): PlanWindow[] {
  const windows = new Map<string, Sample[]>()
  for (const r of readings) {
    const key = `${r.bucket} ${r.reset}`
    const samples = windows.get(key) ??
      [{ at: r.reset - WEEK_MS, percent: 0 }]
    samples.push({ at: r.at, percent: (1 - r.remaining) * 100 })
    windows.set(key, samples)
  }
  return [...windows].map(([key, samples]) => {
    const bucket = key.split(" ")[0]
    return {
      plan: `Antigravity ${bucket}`,
      ...summarise(
        requests.filter((r) => agyBucket(r.model) === bucket),
        stretchOf(samples.sort((a, b) => a.at - b.at)),
        prices,
      ),
    }
  })
}

interface Args {
  json: boolean
  since: number
  only: string[]
  claudeProjects: string
  claudePlans: ClaudePlan[]
  claudeSkip: string[]
  claudeSessions?: string
  codex: string[]
  antigravity: string[]
  agyReadings: AgyReading[]
  prices: string
}

/** Parses the command line; each default is a path a stock install uses. */
export function parseArgs(argv: string[], env = Deno.env.toObject()): Args {
  const home = env.HOME ?? ""
  const codexHome = env.CODEX_HOME ?? join(home, ".codex")
  const many: Record<string, string[]> = {}
  const one: Record<string, string> = {}
  let json = false
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === "--json") json = true
    else if (a.startsWith("--")) {
      const v = argv[++i]
      if (v === undefined) throw new Error(`${a} needs a value`)
      ;(many[a] ??= []).push(v)
      one[a] = v
    } else throw new Error(`Unknown argument: ${a}`)
  }
  const agyUsage = one["--agy-usage"]
  const agyAt = one["--agy-at"]
    ? Date.parse(one["--agy-at"])
    : agyUsage && Deno.statSync(agyUsage).mtime?.getTime()
  return {
    json,
    since: one["--since"]
      ? Date.parse(one["--since"])
      : Date.now() - 5 * WEEK_MS,
    only: (one["--only"] ?? "claude,codex,antigravity").split(","),
    claudeProjects: one["--claude-projects"] ??
      join(home, ".claude", "projects"),
    claudePlans: (many["--claude-plan"] ?? [
      `Claude=${join(home, ".config", "Claude")}`,
    ]).map((p) => {
      const [label, ...dir] = p.split("=")
      return { label, dir: dir.join("=") }
    }),
    claudeSkip: many["--claude-skip"] ?? [],
    claudeSessions: one["--claude-sessions"],
    codex: many["--codex"] ?? [
      join(codexHome, "sessions"),
      join(codexHome, "archived_sessions"),
    ],
    antigravity: many["--antigravity"] ?? [
      join(home, ".gemini", "antigravity-cli", "conversations"),
      join(home, ".gemini", "antigravity", "conversations"),
    ],
    agyReadings: [
      ...(agyUsage ? agyUsageReadings(agyUsage, agyAt || Date.now()) : []),
      ...(many["--agy-reading"] ?? []).map(parseAgyReading),
    ],
    prices: one["--prices"] ?? DEFAULT_PRICES.pathname,
  }
}

const iso = (ms: number) => new Date(ms).toISOString().slice(0, 16) + "Z"
const usd = (n: number | null) => n === null ? "unpriced" : `$${n.toFixed(2)}`

function print(w: PlanWindow) {
  const range = w.valueRange
    ? ` (${usd(w.valueRange[0])} to ${usd(w.valueRange[1])})`
    : ""
  console.log(
    `\n${w.plan}: ${iso(w.start)} (${w.startPercent.toFixed(1)}%) to ${
      iso(w.end)
    } (${w.endPercent.toFixed(1)}%), ${
      w.measured ? "measured" : "projection"
    }, ${w.requests} requests`,
  )
  console.log(
    `  cost ${usd(w.cost)}, value per full week ${
      usd(w.valuePerWeek)
    }${range}, output per week ${w.outputPerWeek ?? "-"}`,
  )
  if (w.unpriced.length) console.log(`  unpriced: ${w.unpriced.join(", ")}`)
  if (w.unattributed) {
    console.log(`  matched to no plan: ${usd(w.unattributed)}`)
  }
  printModels(w)
}

/** The token counts of a stretch, a line per model. */
function printModels(w: Summary) {
  for (const [model, m] of Object.entries(w.models)) {
    console.log(
      `  ${model}: input ${m.input}, cache write ${
        m.cacheWrite5m + m.cacheWrite1h
      } (1h ${m.cacheWrite1h}), cache read ${m.cacheRead}, output ${m.output} (thinking ${m.thinking}), ${m.requests} requests, ${
        usd(m.cost)
      }`,
    )
  }
}

if (import.meta.main) {
  const args = parseArgs(Deno.args)
  const prices: Price[] = JSON.parse(await Deno.readTextFile(args.prices))
    .prices
  const windows: PlanWindow[] = []
  let unmatchedClaude: Summary | undefined
  if (args.only.includes("claude")) {
    const c = await claudeWindows(
      args.claudeProjects,
      args.claudePlans,
      args.claudeSkip,
      args.claudeSessions,
      args.since,
      prices,
    )
    windows.push(...c.windows)
    unmatchedClaude = c.unmatched
  }
  if (args.only.includes("codex")) {
    windows.push(...await codexWindows(args.codex, args.since, prices))
  }
  if (args.only.includes("antigravity")) {
    const files: string[] = []
    for (const dir of args.antigravity) {
      const isDatabase = (name: string) => name.endsWith(".db")
      files.push(
        ...(await Array.fromAsync(filesUnder(dir, isDatabase, args.since)))
          .sort(),
      )
    }
    const requests = await antigravityRequests(files)
    windows.push(...antigravityWindows(requests, args.agyReadings, prices))
  }
  if (args.json) {
    console.log(JSON.stringify({ windows, unmatchedClaude }, null, 2))
  } else {
    windows.forEach(print)
    if (unmatchedClaude) {
      console.log(
        `\nClaude requests matched to no plan: ${usd(unmatchedClaude.cost)}`,
      )
      if (unmatchedClaude.unpriced.length) {
        console.log(`  unpriced: ${unmatchedClaude.unpriced.join(", ")}`)
      }
      printModels(unmatchedClaude)
    }
  }
}
