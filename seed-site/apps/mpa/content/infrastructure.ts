/**
 * The `/infrastructure` page's words and its one list: the boxes of the "how I run production" map,
 * the labelled arrows between them and the live links. The page, its `TechArticle` `mentions` and
 * its test all read it, so a box or an arrow is added in one place, and a lane that joins two boxes
 * with no arrow throws.
 *
 * Only arrows that are true today are listed, each taken from a repository's own description.
 * Public service names and URLs are shown; IP addresses, internal hostnames, ports and which server
 * runs what stay out. There is no probe-home: it answers 503 whenever a home-lab service is down.
 */
import { AUTHOR_URL } from "../brand.ts"

export const INFRASTRUCTURE_PATH = `/infrastructure`

/** The bare page name for the breadcrumb. */
export const INFRASTRUCTURE_NAME = `Infrastructure`

/** The `<title>`: the old one, shortened to the 60 characters a result shows. */
export const INFRASTRUCTURE_TITLE = `How I self-host production: Compose, Traefik — Anton Shubin`

/** The meta description: the old one, word for word. */
export const INFRASTRUCTURE_DESCRIPTION =
  `How Anton runs production: Docker Compose behind Traefik, Authelia sign-in, restic backups, Gatus checks and self-hosted CI, with the live services linked.`

export const INFRASTRUCTURE_H1 = `How I run production`

/** The founder sentence the page has always led with: the buyer's questions, not tool names. */
export const INFRASTRUCTURE_LEAD =
  `Founders should not need to manage infrastructure. They should know how product risk is controlled, what happens when something fails, and whether another team can take over cleanly.`

/** The three rows of "your cloud is fine too"; `example` adds the SmartLite case under it. */
export const WORKLOAD = [
  {
    title: `Self-hosted`,
    text:
      `Open-source and self-hostable by default, for cost discipline, performance, portability, and auditability. Dedicated hardware when the workload justifies it: single-tenant CPU, NVMe, predictable cost.`,
    example: false,
  },
  {
    title: `Managed cloud`,
    text:
      `AWS, GCP, Supabase, and friends when they remove meaningful operational risk, satisfy compliance needs, or let a small team move faster.`,
    example: true,
  },
  {
    title: `Hybrid`,
    text:
      `Managed services where they remove risk, stable workloads on dedicated hardware where control and capacity matter more.`,
    example: false,
  },
]

/** The cost post linked under the three rows. */
export const COST_POST = {
  href: `/blog/cost-optimization-laboratory`,
  label: `Managed cloud, dedicated, or hybrid: how I weigh the cost`,
}

/** The sentence above the map: "my own servers", said before the boxes. */
export const MAP_CAPTION =
  `My own servers run on reusable infrastructure as code, Deno deployment automation, Docker Compose, and Traefik for TLS and routing.`

/**
 * The few facts of the tools the map names, copied from the old site's tools data. #794 ports the
 * tools pages and replaces these with that data.
 */
const TOOL_JOBS = {
  mig: `tiny self-hosted meeting scheduler`,
  rostok: `one-command scaffolder for a self-hosted homelab`,
  zond: `internal health probe bridge for services behind SSO proxies`,
}
/** The pipeline list of mig, a public repository: the root of ci.antonshubin.com asks for a GitHub sign-in. */
const MIG_CI_URL = `https://ci.antonshubin.com/repos/12`

export interface InfraNode {
  id: string
  /** What the box says: a hostname or a tool name. */
  label: string
  /** One short line: what the box does. */
  job: string
  /** Where the box links: a public URL, the site or a `/tools/<slug>` page. */
  href: string
  /** True for a link that leaves this site. */
  external: boolean
  /** The tools page the box stands for, when there is one. */
  toolSlug?: string
}

export interface InfraEdge {
  from: string
  to: string
  /** The word on the arrow: "embeds", "runs", "draws". */
  verb: string
}

export interface LiveLink {
  id: string
  label: string
  href: string
  /** What a visitor sees there, in the words the page shows under the link. */
  shows: string
}

/** The three services a visitor can open, all answering 200 on 2026-09-30 (the date in the note). */
export const LIVE_LINKS: readonly LiveLink[] = [
  {
    id: `dash`,
    label: `dash.antonshubin.com`,
    href: `https://dash.antonshubin.com`,
    shows: `the status page of my servers`,
  },
  {
    id: `ci`,
    label: `ci.antonshubin.com`,
    href: MIG_CI_URL,
    shows: `the pipelines of a public repository`,
  },
  {
    id: `meet`,
    label: `meet.antonshubin.com`,
    href: `https://meet.antonshubin.com`,
    shows: `the booking page`,
  },
]

/** The note under the live links: where the claim comes from. */
export const LIVE_NOTE = {
  text:
    `All three answered when I checked. The CI link opens a public repository's pipelines, because the root asks for a GitHub sign-in.`,
  href: `https://dash.antonshubin.com`,
  checkedOn: `2026-09-30`,
}

/** The line under the live links. */
export const LIVE_LINE =
  `A red tile on the status page means something is down now, and you see it when I do.`

/** A live link's URL by id, so the layers and the first screen never disagree. */
export function liveHref(id: string): string {
  const link = LIVE_LINKS.find((l) => l.id === id)
  if (!link) throw new Error(`content/infrastructure.ts: no live link "${id}"`)
  return link.href
}

export const INFRA_NODES: readonly InfraNode[] = [
  { id: `site`, label: `antonshubin.com`, job: `This site`, href: `/`, external: false },
  {
    id: `meet`,
    label: `meet.antonshubin.com`,
    job: `The booking page`,
    href: `https://meet.antonshubin.com`,
    external: true,
  },
  {
    id: `dash`,
    label: `dash.antonshubin.com`,
    job: `The status page`,
    href: `https://dash.antonshubin.com`,
    external: true,
  },
  {
    id: `ci`,
    label: `ci.antonshubin.com`,
    job: `The pipelines`,
    href: MIG_CI_URL,
    external: true,
  },
  {
    id: `mig`,
    label: `mig`,
    job: TOOL_JOBS.mig,
    href: `/tools/mig`,
    external: false,
    toolSlug: `mig`,
  },
  {
    id: `oko`,
    label: `oko`,
    job: `Homelab service dashboard`,
    href: `/tools/oko`,
    external: false,
    toolSlug: `oko`,
  },
  {
    id: `woodpecker`,
    label: `Woodpecker`,
    job: `CI server and Docker agent, with GitHub sign-in`,
    href: `https://woodpecker-ci.org`,
    external: true,
  },
  {
    id: `rostok`,
    label: `rostok`,
    job: TOOL_JOBS.rostok,
    href: `/tools/rostok`,
    external: false,
    toolSlug: `rostok`,
  },
  {
    id: `stacks`,
    label: `Docker Compose stacks`,
    job: `Docker Compose, with Traefik for TLS and routing`,
    href: `https://docs.docker.com/compose/`,
    external: true,
  },
  {
    id: `repos`,
    label: `GitHub repositories`,
    job: `The code, on GitHub`,
    href: `https://github.com/spy4x`,
    external: true,
  },
  {
    id: `zond`,
    label: `Zond`,
    job: TOOL_JOBS.zond,
    href: `/tools/zond`,
    external: false,
    toolSlug: `zond`,
  },
  {
    id: `gatus`,
    label: `Gatus`,
    job: `Gatus checks service health`,
    href: `https://github.com/TwiN/gatus`,
    external: true,
  },
]

export const INFRA_EDGES: readonly InfraEdge[] = [
  { from: `site`, to: `meet`, verb: `embeds` },
  { from: `meet`, to: `mig`, verb: `runs` },
  { from: `oko`, to: `dash`, verb: `draws` },
  { from: `oko`, to: `gatus`, verb: `reads` },
  { from: `zond`, to: `gatus`, verb: `feeds` },
  { from: `rostok`, to: `stacks`, verb: `holds` },
  { from: `ci`, to: `woodpecker`, verb: `runs` },
  { from: `woodpecker`, to: `repos`, verb: `builds` },
]

export interface InfraLane {
  id: string
  /** The lane's heading. */
  title: string
  /** Box ids in drawing order. Neighbours must share an arrow, in either direction. */
  nodes: readonly string[]
  /** A post that covers the lane, linked under it. */
  post?: { href: string; label: string }
}

/**
 * The map's lanes, each a chain of two to four boxes. Builds and Deploys are separate lanes because
 * no arrow joins them: one lane would imply one.
 */
export const INFRA_LANES: readonly InfraLane[] = [
  {
    id: `booking`,
    title: `Booking`,
    nodes: [`site`, `meet`, `mig`],
    post: {
      href: `/blog/mig-tiny-self-hosted-scheduler`,
      label: `mig: the tiny scheduler behind the booking page`,
    },
  },
  { id: `monitoring`, title: `Monitoring`, nodes: [`zond`, `gatus`, `oko`, `dash`] },
  { id: `builds`, title: `Builds`, nodes: [`ci`, `woodpecker`, `repos`] },
  { id: `deploys`, title: `Deploys`, nodes: [`rostok`, `stacks`] },
]

/** A node by id; throws on a typo. */
export function infraNode(id: string): InfraNode {
  const node = INFRA_NODES.find((n) => n.id === id)
  if (!node) throw new Error(`content/infrastructure.ts: no node "${id}"`)
  return node
}

/**
 * The connector between each pair of neighbouring boxes of a lane. `forward` is true when the arrow
 * runs from the earlier box to the later one. Throws when two neighbours share no arrow, so a lane
 * can never draw a connection that is not true.
 */
export function laneConnections(lane: InfraLane): { edge: InfraEdge; forward: boolean }[] {
  return lane.nodes.slice(1).map((to, i) => {
    const from = lane.nodes[i]
    const edge = INFRA_EDGES.find((e) =>
      (e.from === from && e.to === to) || (e.from === to && e.to === from)
    )
    if (!edge) {
      throw new Error(`content/infrastructure.ts: lane ${lane.id} has no arrow ${from} - ${to}`)
    }
    return { edge, forward: edge.from === from }
  })
}

/** A place a visitor can check a layer: a link, or a sentence saying why there is none. */
export type LayerCheck = string | { label: string; href: string; external?: boolean }

export interface InfraLayer {
  id: string
  /** The job a founder cares about. The tools go on their own line. */
  title: string
  /** The tools behind it, so a search for a tool name still matches. */
  tools: string
  text: string
  checks: readonly LayerCheck[]
  /** A post that covers the layer. */
  post?: { href: string; label: string }
}

/** The four blocks of "How risk is controlled", in the order a founder fears them. */
export const INFRA_LAYERS: readonly InfraLayer[] = [
  {
    id: `handover`,
    title: `Handing it over`,
    tools: `Docker Compose, Traefik, Authelia, versioned config in git`,
    text:
      `Configuration and deployment logic stay versioned rather than living as undocumented server steps, so another team can take over without asking one operator. There are four machines: a Hetzner Cloud server in Germany for the public services, a home lab in Singapore, a mini PC that travels with me, and a Raspberry Pi in another country that keeps the offsite backups. Authelia provides centralized SSO and 2FA, and Traefik handles TLS and routing. Access stays explicit, with boundaries another team can read.`,
    checks: [
      { label: `rostok, the scaffolder I deploy with`, href: `/tools/rostok` },
      `Not public: the configuration names internal services.`,
    ],
    post: {
      href: `/blog/rostok-self-hosted-scaffolder`,
      label: `rostok: scaffold a self-hosted homelab`,
    },
  },
  {
    id: `backups`,
    title: `Backups I can restore`,
    tools: `restic`,
    text:
      `Restic backups run with integrity checks, retention policies, and a written restore procedure. Recovery is part of the system's design, not a command to research for the first time during an incident.`,
    checks: [
      `Not public: backups hold client and personal data. Restore last tested on 30 September 2026.`,
    ],
  },
  {
    id: `monitoring`,
    title: `Knowing when it breaks`,
    tools: `Gatus, zond, VictoriaMetrics`,
    text:
      `Gatus checks service health and VictoriaMetrics records operational signals. Zond lets Gatus check services that sit behind an SSO proxy. Customer-facing availability stays separate from the deeper measurements, so a failure arrives with diagnostic context.`,
    checks: [{ label: `The status page`, href: liveHref(`dash`), external: true }],
    post: {
      href: `/blog/zond-sso-probe-bridge`,
      label: `zond: a probe bridge so Gatus can see through your SSO proxy`,
    },
  },
  {
    id: `deploys`,
    title: `Deploys and builds`,
    tools: `Woodpecker, Docker Compose`,
    text:
      `A release follows a documented, repeatable path instead of one person's memory. Woodpecker builds the repositories, and the deploy is a versioned script.`,
    checks: [{ label: `The pipelines`, href: liveHref(`ci`), external: true }],
  },
]

/** The `@id` of a tool page's `SoftwareSourceCode` node, for the `TechArticle`'s `mentions`. */
export function toolNodeId(slug: string): string {
  return `${AUTHOR_URL}/tools/${slug}#tool`
}

/** The `@id`s of every node that has a tool page, without repeats. */
export function mentionedToolIds(): string[] {
  return [
    ...new Set(INFRA_NODES.filter((n) => n.toolSlug).map((n) => toolNodeId(n.toolSlug!))),
  ]
}

/** The "This site" card: what the page you are reading is built with and where it runs. */
export const COLOPHON = [
  { term: `Built with`, text: `Deno, Preact and Tailwind` },
  { term: `Runs in`, text: `Docker Compose behind Traefik on a Hetzner Cloud server in Germany` },
  { term: `Checked by`, text: `GitHub Actions and Woodpecker check every pull request` },
  { term: `Analytics`, text: `Umami, self-hosted` },
  { term: `Backups`, text: `A nightly restic job of the site's data` },
]

/** The repository of this site, for the card's "Source" row. */
export const SOURCE_URL = `https://github.com/spy4x/antonshubin.com`
