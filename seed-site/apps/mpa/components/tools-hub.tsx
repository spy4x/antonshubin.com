import type { ComponentChildren, JSX } from "preact"
import { Button } from "@spy4x/preact-ui/button"
import { Card } from "@spy4x/preact-ui/card"
import { StatusMark } from "@spy4x/preact-ui/status-mark"
import { IconArrowUpRight } from "@spy4x/preact-icons"
import { eventAttrs } from "../content/analytics.ts"
import { type STATUS_MEANINGS, TOOLS_PATH, TOOLS_WORDS } from "../content/tools-page.ts"
import { ARCHIVE, SECTIONS, SPOTLIGHT, TOOLS } from "../content/tools.ts"
import { type ToolsLive, withLiveVersion } from "../content/tools-live.ts"
import { firstSentence } from "../content/work.ts"
import CopyButton from "../islands/copy-button.tsx"
import ToolClip from "../islands/tool-clip.tsx"
import { ARROW, TEXT_LINK } from "./home-section.tsx"

type Slug = keyof typeof TOOLS

/** The fields of a registry entry the hub draws. */
interface HubTool {
  name: string
  job: string
  status: keyof typeof STATUS_MEANINGS
  headline?: string
  lede?: string
  proof?: string
  live?: { label: string; href: string }
  registry?: string
  version?: string
  install?: string
  repo?: string
  repoUrl?: string
  credit?: { text: string; links: readonly { label: string; href: string }[] }
  media?: {
    src: string
    srcset?: string
    alt?: string
    title?: string
    sources?: readonly unknown[]
    width: number
    height: number
  }
}

/** A lone link is 44 px tall on a phone. */
const LONE_LINK = `inline-flex min-h-11 items-center gap-1 self-start sm:min-h-9 ${TEXT_LINK}`

/** The spotlight's clip: seven of twelve columns from 1024px. */
const SPOTLIGHT_SIZES = `(min-width: 1024px) 40rem, calc(100vw - 2rem)`

const capitalise = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

const toolPath = (slug: string) => `${TOOLS_PATH}/${slug}`

/** The event of a tool's live link: the booking page is `book`, another site `outbound`. */
function liveEvent(href: string, item: string, place: string) {
  return href.startsWith(`/`)
    ? eventAttrs(`book`, { place, item })
    : eventAttrs(`outbound`, { to: `live`, item, place })
}

function NameLink({ slug, place }: { slug: Slug; place: `card` | `body` }): JSX.Element {
  return (
    <a
      href={toolPath(slug)}
      {...eventAttrs(`cta`, { place, target: toolPath(slug) })}
      class={`inline-flex min-h-11 items-center sm:min-h-9 ${TEXT_LINK}`}
    >
      {TOOLS[slug].name}
    </a>
  )
}

/** The clip, else the still poster, at one 16:10 shape; nothing for a tool with no picture. */
function CardMedia({ slug, tool }: { slug: Slug; tool: HubTool }): JSX.Element | null {
  const media = tool.media
  if (!media) return null
  return (
    <div
      data-hub-media
      class="flex aspect-[16/10] w-full items-center overflow-hidden rounded-xl border border-subtle bg-surface"
    >
      {media.sources
        ? <ToolClip item={slug} place="card" title={media.title!} poster={media} />
        : (
          <img
            src={media.src}
            alt={media.alt}
            width={media.width}
            height={media.height}
            loading="lazy"
            fetchpriority="low"
            decoding="async"
            class="block h-full w-full object-cover object-top"
          />
        )}
    </div>
  )
}

/** A registry's pinned install command with its copy button. */
function InstallLine({ slug, tool }: { slug: Slug; tool: HubTool }): JSX.Element {
  const id = `install-${slug}`
  return (
    <div data-install>
      <p id={`${id}-label`} class="text-muted">{TOOLS_WORDS.install}</p>
      <div
        role="group"
        aria-labelledby={`${id}-label`}
        class="mt-1 flex flex-wrap items-center gap-x-3 gap-y-2"
      >
        <code class="wrap-anywhere">{tool.install}</code>
        <CopyButton
          textToCopy={tool.install!}
          text={TOOLS_WORDS.copy}
          aria-label={`${TOOLS_WORDS.copyName} ${tool.name}`}
          class="min-w-32"
          {...eventAttrs(`tool-install-copy`, { item: slug })}
        />
      </div>
      <p class="mt-1 text-muted">
        {`${TOOLS_WORDS.from} ${tool.registry}, ${TOOLS_WORDS.pinned} ${tool.version}.`}
      </p>
    </div>
  )
}

/** The one action of a card: the live link, else the install line, else the repository. */
function CardAction({ slug, tool }: { slug: Slug; tool: HubTool }): JSX.Element | null {
  if (tool.live) {
    const external = tool.live.href.startsWith(`http`)
    return (
      <a href={tool.live.href} {...liveEvent(tool.live.href, slug, `card`)} class={LONE_LINK}>
        {tool.live.label}
        {external ? <IconArrowUpRight class="size-4 shrink-0" aria-hidden="true" /> : ARROW}
      </a>
    )
  }
  if (tool.registry) return <InstallLine slug={slug} tool={tool} />
  const repo = tool.repoUrl ?? (tool.repo && `https://github.com/${tool.repo}`)
  if (!repo) return null
  return (
    <a
      href={repo}
      {...eventAttrs(`outbound`, { to: `github`, item: slug, place: `card` })}
      class={LONE_LINK}
    >
      {TOOLS_WORDS.github}
    </a>
  )
}

function ToolCard({ slug, live }: { slug: Slug; live: ToolsLive }): JSX.Element {
  const base: HubTool = TOOLS[slug]
  const tool = base.install ? withLiveVersion(slug, { ...base, install: base.install }, live) : base
  return (
    <li data-tool={slug} class="flex min-w-0">
      <Card class="flex w-full min-w-0 flex-col gap-4 p-4 sm:p-5">
        <CardMedia slug={slug} tool={tool} />
        <div class="flex flex-1 flex-col gap-2">
          <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h3 class="text-xl font-semibold">
              <NameLink slug={slug} place="card" />
            </h3>
            <StatusMark status={tool.status} />
          </div>
          <p class="leading-relaxed text-muted">{capitalise(tool.job)}.</p>
          {tool.proof && <p class="text-sm">{firstSentence(tool.proof)}</p>}
        </div>
        <div class="flex flex-col gap-2 text-sm">
          <CardAction slug={slug} tool={tool} />
          {tool.credit && (
            <p data-credit class="text-muted">
              {tool.credit.text} {tool.credit.links.map((link, i) => (
                <span key={link.href}>
                  {i > 0 && ` · `}
                  <a href={link.href} class={TEXT_LINK}>{link.label}</a>
                </span>
              ))}
            </p>
          )}
        </div>
      </Card>
    </li>
  )
}

/**
 * The launched tool: its top line, headline, clip (the page's one eager image), "See" and live
 * link, then its lede. On a phone the clip comes right after the heading.
 */
function Spotlight(): JSX.Element {
  const tool: HubTool = TOOLS[SPOTLIGHT]
  const live = tool.live!
  return (
    <section
      aria-labelledby="spotlight"
      data-tool={SPOTLIGHT}
      data-hub-spotlight
      class="mt-10 grid gap-6 rounded-xl border border-subtle bg-surface p-5 sm:p-8 lg:grid-cols-12 lg:grid-rows-[1fr_auto_auto_auto_1fr] lg:items-center lg:gap-x-10 lg:gap-y-0"
    >
      <div class="min-w-0 lg:col-span-5 lg:row-start-2">
        <p class="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
          <span class="font-semibold text-foreground">{tool.name}</span>
          <span aria-hidden="true">·</span>
          <span>{tool.job}</span>
          <span aria-hidden="true">·</span>
          <StatusMark status={tool.status} />
        </p>
        <h2
          id="spotlight"
          class="mt-3 text-2xl font-semibold leading-tight text-balance sm:text-3xl"
        >
          {tool.headline}
        </h2>
      </div>
      <div class="min-w-0 overflow-hidden rounded-xl border border-subtle lg:col-span-7 lg:col-start-6 lg:row-span-5 lg:row-start-1">
        <ToolClip
          item={SPOTLIGHT}
          place="hero"
          eager
          title={tool.media!.title!}
          poster={{ ...tool.media!, sizes: SPOTLIGHT_SIZES }}
        />
      </div>
      <div class="flex min-w-0 flex-wrap items-center gap-x-6 gap-y-4 lg:col-span-5 lg:row-start-4 lg:mt-6">
        <Button
          href={toolPath(SPOTLIGHT)}
          size="lg"
          {...eventAttrs(`cta`, { place: `hero`, target: toolPath(SPOTLIGHT) })}
        >
          {TOOLS_WORDS.see} {tool.name}
          {ARROW}
        </Button>
        <a href={live.href} {...liveEvent(live.href, SPOTLIGHT, `hero`)} class={LONE_LINK}>
          {live.label}
          <IconArrowUpRight class="size-4 shrink-0" aria-hidden="true" />
        </a>
      </div>
      <p class="min-w-0 leading-relaxed lg:col-span-5 lg:row-start-3 lg:mt-6">{tool.lede}</p>
    </section>
  )
}

/** A name, status and one sentence on a line of the archive. */
function ArchiveLine({ slug }: { slug: Slug }): JSX.Element {
  const tool: HubTool = TOOLS[slug]
  return (
    <li
      data-tool={slug}
      class="grid gap-x-6 gap-y-1 border-t border-subtle py-4 first:border-t-0 sm:grid-cols-[14rem_minmax(0,1fr)]"
    >
      <p class="flex flex-wrap items-center gap-x-3 gap-y-1">
        <NameLink slug={slug} place="body" />
        <StatusMark status={tool.status} />
      </p>
      <div class="flex flex-col leading-relaxed text-muted">
        <p>{capitalise(tool.job)}.</p>
        {tool.live && (
          <a
            href={tool.live.href}
            {...eventAttrs(`outbound`, { to: new URL(tool.live.href).hostname, item: slug })}
            class={`text-sm ${LONE_LINK}`}
          >
            {tool.live.label}
          </a>
        )}
      </div>
    </li>
  )
}

function Section(
  { id, title, wide, children }: {
    id: string
    title: string
    wide: boolean
    children: ComponentChildren
  },
): JSX.Element {
  return (
    <section aria-labelledby={`hub-${id}`} data-hub-section={id} class="mt-16">
      <h2 id={`hub-${id}`} class="text-2xl font-semibold">{title}</h2>
      <ul class={`mt-6 grid gap-6 sm:grid-cols-2 ${wide ? `lg:grid-cols-3` : ``}`}>{children}</ul>
    </section>
  )
}

/** The hub's tools, from the spotlight to the closed archive, in `content/tools.ts`'s order. */
export function ToolsHub({ live }: { live: ToolsLive }): JSX.Element {
  return (
    <>
      <Spotlight />
      {SECTIONS.map((section) => (
        <Section
          key={section.id}
          id={section.id}
          title={section.title}
          wide={`slugs` in section && section.slugs.length > 2}
        >
          {`slugs` in section
            ? section.slugs.map((slug) => <ToolCard key={slug} slug={slug} live={live} />)
            : section.rows.map((row) => (
              <li key={row.slug} data-tool={row.slug}>
                <Card class="flex flex-col gap-2 p-4 sm:p-5">
                  <h3 class="flex items-center gap-3 text-xl font-semibold">
                    <a
                      href={row.repoUrl}
                      {...eventAttrs(`outbound`, { to: `github`, item: row.slug, place: `card` })}
                      class={`inline-flex min-h-11 items-center sm:min-h-9 ${TEXT_LINK}`}
                    >
                      {row.name}
                    </a>
                    <StatusMark status={row.status} />
                  </h3>
                  <p class="leading-relaxed text-muted">{row.note}</p>
                </Card>
              </li>
            ))}
        </Section>
      ))}
      <details data-hub-archive class="mt-12 border-t border-subtle pt-4">
        <summary class="min-h-11 cursor-pointer sm:min-h-9">
          {TOOLS_WORDS.archived} ({ARCHIVE.length})
        </summary>
        <ul class="mt-2">
          {ARCHIVE.map((slug) => <ArchiveLine key={slug} slug={slug} />)}
        </ul>
      </details>
    </>
  )
}
