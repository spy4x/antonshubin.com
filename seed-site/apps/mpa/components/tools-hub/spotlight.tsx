import { type JSX } from "preact"
import { eventAttrs } from "../../content/analytics.ts"
import { Button } from "@spy4x/preact-ui/button"
import { StatusMark } from "@spy4x/preact-ui/status-mark"
import { IconArrowUpRight } from "@spy4x/preact-icons"
import { TOOLS_WORDS } from "../../content/tools-page.ts"
import { SPOTLIGHT, TOOLS } from "../../content/tools.ts"
import { ARROW } from "../home-section.tsx"
import { type HubTool, liveEvent, LONE_LINK, toolPath } from "./links.tsx"
import ToolClip from "../../islands/tool-clip.tsx"

/**
 * The spotlight's clip: seven of twelve columns from 1024px. Phones below 640px declare 320px so
 * DPR 1.75–2.0 screens fetch the 640w poster (~14 KB) instead of the 1280w poster (~35 KB).
 */
const SPOTLIGHT_SIZES = `(min-width: 1024px) 40rem, (min-width: 640px) calc(100vw - 4rem), 320px`

/**
 * The launched tool: its top line, headline, clip (the page's one eager image), "See" and live
 * link, then its lede. On a phone the clip comes right after the heading.
 */
export function Spotlight(): JSX.Element {
  const tool: HubTool = TOOLS[SPOTLIGHT]
  const live = tool.live!
  return (
    <section
      aria-labelledby="spotlight"
      data-tool={SPOTLIGHT}
      data-hub-spotlight
      class="mt-12 grid gap-6 rounded-xl border border-subtle bg-surface p-4 sm:p-8 lg:grid-cols-12 lg:grid-rows-[1fr_auto_auto_auto_1fr] lg:items-center lg:gap-x-8 lg:gap-y-0"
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
          variant="outline"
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
