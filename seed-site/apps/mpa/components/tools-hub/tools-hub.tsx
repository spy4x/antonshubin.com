import { type ComponentChildren, type JSX } from "preact"
import { eventAttrs } from "../../content/analytics.ts"
import { Card } from "@spy4x/preact-ui/card"
import { StatusMark } from "@spy4x/preact-ui/status-mark"
import { TOOLS_WORDS } from "../../content/tools-page.ts"
import { ARCHIVE, SECTIONS, TOOLS } from "../../content/tools.ts"
import { type ToolsLive } from "../../content/tools-live.ts"
import { TEXT_LINK } from "../home-section.tsx"
import { capitalise, type HubTool, LONE_LINK, NameLink, type Slug } from "./links.tsx"
import { Spotlight } from "./spotlight.tsx"
import { ToolCard } from "./tool-card.tsx"

/** A name, status and one sentence on a line of the archive. */
function ArchiveLine({ slug }: { slug: Slug }): JSX.Element {
  const tool: HubTool = TOOLS[slug]
  return (
    <li
      data-tool={slug}
      class="grid gap-x-6 gap-y-1 border-t border-subtle py-4 first:border-t-0 sm:grid-cols-[14rem_minmax(0,1fr)] sm:items-baseline"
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
                <Card class="flex flex-col gap-2 p-4 sm:p-6">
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
        <summary class="min-h-11 cursor-pointer rounded-sm py-2.5 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-focus sm:min-h-9 sm:py-1.5">
          {TOOLS_WORDS.archived} ({ARCHIVE.length})
        </summary>
        <ul class="mt-2">
          {ARCHIVE.map((slug) => <ArchiveLine key={slug} slug={slug} />)}
        </ul>
      </details>
    </>
  )
}
