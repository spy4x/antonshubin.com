import type { ComponentChildren, JSX } from "preact"
import { Button } from "@spy4x/preact-ui/button"
import { StatusMark } from "@spy4x/preact-ui/status-mark"
import { WindowFrame } from "@spy4x/preact-ui/window-frame"
import { eventAttrs } from "../../content/analytics.ts"
import {
  heroShot,
  TOOL_WORDS,
  type ToolEntry,
  type ToolLink,
  type ToolShot,
  type ToolSlug,
  toolText,
} from "../../content/tool-page.ts"
import ToolClip from "../../islands/tool-clip.tsx"
import { TEXT_LINK } from "../home-section.tsx"

/** A quiet link alone on its line, at least 44px tall. */
export const LINE_LINK = `inline-flex min-h-11 items-center ${TEXT_LINK}`

/**
 * The top line: name, job and status above a `headline`, else the status alone. It wraps like
 * text; the status stays with the job's last word, so no line starts with a separator alone.
 */
function TopLine({ tool }: { tool: ToolEntry }): JSX.Element {
  const separator = <span aria-hidden="true">{TOOL_WORDS.separator}</span>
  const words = tool.headline ? tool.job.split(` `) : []
  const last = words.pop()
  return (
    <p class="text-sm leading-relaxed text-muted">
      {last && (
        <>
          <span class="font-semibold text-foreground">{tool.name}</span> {separator}{" "}
          {words.map((word) => `${word} `).join(``)}
        </>
      )}
      <span class="whitespace-nowrap">
        {last && <>{last} {separator}{" "}</>}
        <span class="inline-flex align-middle">
          <StatusMark status={tool.status} />
        </span>
      </span>
    </p>
  )
}

/** The page's one eager, high-priority image, with the clip's caption under it. */
function HeroPicture({ shot, caption }: { shot: ToolShot; caption?: string }): JSX.Element {
  return (
    <WindowFrame variant="plain" caption={caption}>
      <img
        src={shot.src}
        srcset={shot.srcset}
        sizes={shot.srcset ? `(min-width: 1024px) 528px, calc(100vw - 2rem)` : undefined}
        alt={shot.alt}
        width={shot.width}
        height={shot.height}
        loading="eager"
        fetchpriority="high"
        data-tool-hero-shot
        class="block h-auto w-full"
      />
    </WindowFrame>
  )
}

/** The top line, the `<h1>`, the lede, the ways to the running thing and the code, the picture. */
export function ToolHero(
  { slug, tool, action, lineFirst = false, children }: {
    slug: ToolSlug
    tool: ToolEntry
    action?: (ToolLink & { to?: string }) | null
    lineFirst?: boolean
    children?: ComponentChildren
  },
): JSX.Element {
  const shot = heroShot(tool)
  const button = action === undefined ? (tool.live ? { ...tool.live, to: `live` } : null) : action
  const outbound = (to: string) => eventAttrs(`outbound`, { to, item: slug, place: `hero` })
  const line = children && (
    <div class="min-w-0 lg:col-start-1 lg:row-start-2 lg:self-start">
      {children}
    </div>
  )
  return (
    <header
      data-tool-hero=""
      class={shot
        ? `grid ${
          lineFirst ? `gap-x-8 gap-y-4 lg:gap-8` : `gap-8`
        } lg:grid-cols-[minmax(0,1fr)_minmax(0,33rem)] lg:items-center`
        : `max-w-2xl`}
    >
      <div class={`min-w-0 ${children ? `lg:col-start-1 lg:row-start-1 lg:self-start` : ``}`}>
        <TopLine tool={tool} />
        <h1 class="mt-4 text-3xl font-semibold text-balance sm:text-4xl">
          {tool.headline ?? `${tool.name}: ${tool.job}`}
        </h1>
        <p class={`${lineFirst ? `mt-4 sm:mt-6` : `mt-6`} text-lg leading-relaxed`}>
          {toolText(tool).lede}
        </p>
        <div
          class={`${
            lineFirst ? `mt-4 sm:mt-6` : `mt-6`
          } flex flex-col items-start gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-6`}
        >
          {button && (
            <Button
              href={button.href}
              variant="outline"
              size="lg"
              class="w-full justify-center sm:w-auto"
              {...outbound(button.to ?? `live`)}
            >
              {button.label}
            </Button>
          )}
          {tool.demo && (
            <a href={tool.demo.href} {...outbound(`demo-app`)} class={LINE_LINK}>
              {tool.demo.label}
            </a>
          )}
          {tool.repo && (
            <a href={`https://github.com/${tool.repo}`} {...outbound(`github`)} class={LINE_LINK}>
              {TOOL_WORDS.viewOnGitHub}
            </a>
          )}
        </div>
      </div>
      {lineFirst && line}
      {shot && (
        <div
          data-tool-media
          class={`min-w-0 ${children ? `lg:col-start-2 lg:row-start-1 lg:row-span-2` : ``}`}
        >
          {tool.clip?.video
            ? (
              <WindowFrame variant="plain" caption={tool.clip.caption}>
                <ToolClip
                  item={slug}
                  place="hero"
                  title={tool.clip.title ?? tool.name}
                  poster={tool.clip.poster}
                  eager
                />
              </WindowFrame>
            )
            : <HeroPicture shot={shot} caption={tool.clip?.caption} />}
        </div>
      )}
      {!lineFirst && line}
    </header>
  )
}
