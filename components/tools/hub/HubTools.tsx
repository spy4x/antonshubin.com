import { Card } from "@spy4x/preact-ui/card"
import { StatusMark } from "@spy4x/preact-ui/status-mark"
import { FACT_LINK } from "../../FactCard.tsx"
import { Spotlight, ToolHubCard, ToolHubLine } from "./HubParts.tsx"
import { ARCHIVE, SECTIONS, SPOTLIGHT } from "./hub.ts"
import { eventAttrs, linkEvent } from "../../../lib/analytics.ts"
import { tool as toolBySlug } from "../../../lib/tools.ts"
import { type ToolsLive, withLiveVersion } from "../../../lib/tools-live.ts"

/**
 * The hub's tools (#456), from the spotlight to the archive, in the order of
 * `hub.ts`. Every entry is read with its live registry version, so an
 * install line shows the version the hourly refresh found.
 */
export function HubTools({ live }: { live: ToolsLive }) {
  const tool = (slug: string) => withLiveVersion(toolBySlug(slug), live)
  const archived = ARCHIVE.map(tool)
  return (
    <>
      <Spotlight tool={tool(SPOTLIGHT)} />

      {SECTIONS.map((section) => (
        <section
          key={section.id}
          aria-labelledby={`hub-${section.id}`}
          data-hub-section={section.id}
          class="mt-16"
        >
          <h2 id={`hub-${section.id}`} class="text-2xl text-parchment">
            {section.title}
          </h2>
          <ul
            class={section.entries.length > 2
              ? "mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3"
              : "mt-6 grid gap-6 sm:grid-cols-2"}
          >
            {section.entries.map((t) =>
              "kind" in t
                ? <ToolHubCard key={t.slug} tool={withLiveVersion(t, live)} />
                : (
                  <li key={t.slug} data-tool={t.slug}>
                    <Card class="flex flex-col gap-2 p-4 sm:p-5">
                      <h3 class="flex items-center gap-3 text-xl text-parchment">
                        <a
                          href={`https://github.com/${t.repo}`}
                          {...eventAttrs("outbound", {
                            to: "github",
                            item: t.slug,
                            place: "card",
                          })}
                          class={FACT_LINK}
                        >
                          {t.name}
                        </a>
                        <StatusMark status={t.status} />
                      </h3>
                      <p class="text-graphite leading-relaxed">{t.note}</p>
                    </Card>
                  </li>
                )
            )}
          </ul>
        </section>
      ))}

      <details data-hub-archive class="mt-12 border-t border-rule pt-4">
        <summary class="cursor-pointer text-parchment">
          Archived ({archived.length})
        </summary>
        <ul class="mt-2">
          {archived.map((t) => (
            <ToolHubLine key={t.slug} tool={t} text={`${t.job}.`}>
              {t.live && (
                <a
                  href={t.live.href}
                  {...linkEvent(t.live.href, { item: t.slug })}
                  class={`mt-1 inline-block text-sm ${FACT_LINK}`}
                >
                  {t.live.label}
                </a>
              )}
            </ToolHubLine>
          ))}
        </ul>
      </details>
    </>
  )
}
