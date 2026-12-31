import { type JSX } from "preact"
import { eventAttrs } from "../../content/analytics.ts"
import { Card } from "@spy4x/preact-ui/card"
import { StatusMark } from "@spy4x/preact-ui/status-mark"
import { IconArrowUpRight } from "@spy4x/preact-icons"
import { TOOLS_WORDS } from "../../content/tools-page.ts"
import { TOOLS } from "../../content/tools.ts"
import { type ToolsLive, withLiveVersion } from "../../content/tools-live.ts"
import { firstSentence } from "../../content/work.ts"
import { ARROW, TEXT_LINK } from "../home-section.tsx"
import { capitalise, type HubTool, liveEvent, LONE_LINK, NameLink, type Slug } from "./links.tsx"
import CopyButton from "../../islands/copy-button.tsx"
import ToolClip from "../../islands/tool-clip.tsx"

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

/** One tool's card: picture, name, status, job, proof and its one action. */
export function ToolCard({ slug, live }: { slug: Slug; live: ToolsLive }): JSX.Element {
  const base: HubTool = TOOLS[slug]
  const tool = base.install ? withLiveVersion(slug, { ...base, install: base.install }, live) : base
  return (
    <li data-tool={slug} class="flex min-w-0">
      <Card class="flex w-full min-w-0 flex-col gap-4 p-4 sm:p-6">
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
