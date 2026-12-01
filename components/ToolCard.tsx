import type { Tool } from "../lib/tools.ts"
import { StatusMark } from "@spy4x/preact-ui/status-mark"
import { eventAttrs } from "../lib/analytics.ts"
import { upperFirst } from "../lib/case-page.ts"

/**
 * One tool in a tool page's "More tools" strip: the name linking its page,
 * the job line and the status, the same fields for every tool. The status
 * sits at the card's bottom, so the three marks line up when one job line
 * wraps (#757). The name's
 * link is stretched over the card (#336). A tool's `credit` shows on its own
 * page and on the `/tools` hub's card (`components/tools/hub/`), not here
 * (#676).
 */
export function ToolCard({ tool }: { tool: Tool }) {
  return (
    <li
      data-tool={tool.slug}
      class="relative flex flex-col bg-paper border border-rule rounded-xl p-5 transition-colors hover:border-rule-strong focus-within:border-rule-strong"
    >
      <h3 class="text-xl text-parchment">
        <a
          href={`/tools/${tool.slug}`}
          {...eventAttrs("cta", {
            place: "body",
            target: `/tools/${tool.slug}`,
          })}
          class="underline-offset-4 hover:underline after:absolute after:inset-0 after:rounded-xl"
        >
          {tool.name}
        </a>
      </h3>
      <p data-tool-job class="mt-1 text-graphite">{upperFirst(tool.job)}.</p>
      <div
        data-tool-status
        class="mt-auto pt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-graphite"
      >
        <StatusMark status={tool.status} />
      </div>
    </li>
  )
}
