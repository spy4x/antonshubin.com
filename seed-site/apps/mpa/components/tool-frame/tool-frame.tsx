import type { ComponentChildren, JSX } from "preact"
import { breadcrumbListJsonLd } from "@spy4x/platform/universal/seo"
import { SITE_JSON_LD } from "../../content/home-json-ld.ts"
import {
  heroShot,
  TOOL_WORDS,
  toolEntry,
  toolHead,
  toolJsonLd,
  type ToolLink,
  type ToolSlug,
} from "../../content/tool-page.ts"
import { withLiveVersion } from "../../content/tools-live.ts"
import ToolZoom from "../../islands/tool-zoom.tsx"
import { StatusMark } from "@spy4x/preact-ui/status-mark"
import { SITE_NAME, SiteFrame } from "../../site.tsx"
import type { State } from "../../utils.ts"
import { Band } from "../band.tsx"
import { ToolBand, ToolMore } from "./tool-band.tsx"
import { ToolDetails } from "./tool-details.tsx"
import { ToolHero } from "./tool-hero.tsx"
import { ToolMiddle } from "./tool-middle.tsx"

/** The frame of a `/tools/<slug>` page: head and JSON-LD, hero, middle, facts and closing band. */
export function ToolFrame(
  {
    state,
    slug,
    heroAction,
    heroLineFirst,
    bandInstallMethod,
    bandInstall,
    bandYourself,
    bandBuildLine,
    bandBuildLinks,
    heroChildren,
    beside,
    children,
  }: {
    state: State
    slug: ToolSlug
    heroAction?: (ToolLink & { to?: string }) | null
    heroLineFirst?: boolean
    bandInstallMethod?: string
    bandInstall?: ComponentChildren
    bandYourself?: ComponentChildren
    bandBuildLine?: string
    bandBuildLinks?: ComponentChildren
    heroChildren?: ComponentChildren
    beside?: ComponentChildren
    children?: ComponentChildren
  },
): JSX.Element {
  const origin = state.webAppOrigin
  const base = toolEntry(slug)
  const live = state.toolsLive()
  const tool = base.install ? withLiveVersion(slug, { ...base, install: base.install }, live) : base
  const found = live.snapshot.repos[tool.repo ?? ``]?.licence
  const licence = found && found !== `NOASSERTION` ? found : undefined
  const path = `/tools/${slug}`
  const head = {
    ...toolHead(slug),
    fullTitle: true,
    oneLanguage: true,
    ogType: `article` as const,
    image: { url: `${origin}/img/og/tools/${slug}.png`, alt: tool.name, width: 1200, height: 630 },
    jsonLd: [
      ...SITE_JSON_LD,
      ...toolJsonLd(slug, origin, licence, tool.version),
      breadcrumbListJsonLd(`${origin}${path}`, [
        { name: SITE_NAME, href: `${origin}/` },
        { name: TOOL_WORDS.crumb, href: `${origin}/tools` },
        { name: tool.name },
      ]),
    ],
  }
  const back = (
    <a
      href="/tools"
      class="inline-flex min-h-11 items-center text-muted underline underline-offset-4 hover:text-foreground"
    >
      {TOOL_WORDS.back}
    </a>
  )
  if (tool.kind === `workflow`) {
    return (
      <SiteFrame state={state} path={path} head={head}>
        <Band label={tool.name}>
          <div class="flex items-center justify-between gap-4 text-sm">
            <nav aria-label={TOOL_WORDS.crumb}>{back}</nav>
            <StatusMark status={tool.status} />
          </div>
          {children}
        </Band>
      </SiteFrame>
    )
  }
  return (
    <SiteFrame state={state} path={path} head={head}>
      <Band label={tool.name}>
        <nav aria-label={TOOL_WORDS.crumb} class="mb-4 text-sm">
          {back}
        </nav>
        <div data-lightbox class="space-y-16">
          <ToolHero slug={slug} tool={tool} action={heroAction} lineFirst={heroLineFirst}>
            {heroChildren}
          </ToolHero>
          {children ?? <ToolMiddle tool={tool} />}
        </div>
        <ToolDetails slug={slug} tool={tool} live={live} licence={licence} beside={beside} />
      </Band>
      <ToolBand
        slug={slug}
        tool={tool}
        licence={licence}
        scheduleUrl={state.scheduleUrl}
        installMethod={bandInstallMethod}
        bandInstall={bandInstall}
        yourself={bandYourself}
        buildLine={bandBuildLine}
        buildLinks={bandBuildLinks}
      />
      <Band labelledBy="more">
        <ToolMore slug={slug} />
      </Band>
      {heroShot(tool) && (
        <ToolZoom
          item={slug}
          labels={{
            zoom: TOOL_WORDS.zoom,
            viewer: TOOL_WORDS.viewer,
            close: TOOL_WORDS.close,
            previous: TOOL_WORDS.previous,
            next: TOOL_WORDS.next,
          }}
        />
      )}
    </SiteFrame>
  )
}
