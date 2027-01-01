// deno-lint-ignore-file ui-text/no-literal
import type { JSX } from "preact"
import { IconChevronRight, IconLockClosed } from "@spy4x/preact-icons"
import { RadioChips } from "@spy4x/preact-ui/radio-chips"
import { eventAttrs } from "../../content/analytics.ts"
import CopyButton from "../../islands/copy-button.tsx"
import { TEXT_LINK } from "../home-section.tsx"
import {
  ANSWER_SHAPE,
  CLIENTS_GUIDE,
  DESKTOP_CONFIG,
  GROUPS,
  isToolOffered,
  MCP_TOOLS,
  type McpTool,
  MODES,
  splitDescription,
  type ToolMode,
} from "./caldav-mcp-data.ts"

const SLUG = `caldav-mcp`
const FILE = `claude_desktop_config.json`
const MODE_VALUES = MODES.map((m) => m.value)

/** The radio id of a mode; the switch's CSS in styles.css reads these. */
const modeId = (mode: ToolMode) => `mcp-mode-${mode}`

/** The modes that leave `name` out, space-separated, for `data-when` and `data-off`. */
function offIn(name: string): string {
  return MODE_VALUES.filter((m) => !isToolOffered(name, m)).join(` `)
}

/** One tool: a native `<details>` whose summary names it and gives its first sentence. */
function ToolRow({ tool }: { tool: McpTool }): JSX.Element {
  const { first, rest } = splitDescription(tool.description)
  const off = offIn(tool.name)
  const offered = MODE_VALUES.filter((m) => isToolOffered(tool.name, m))
  return (
    <details data-mcp-tool={tool.name} class="group border-t border-subtle">
      <summary
        {...eventAttrs(`tool-try`, { item: SLUG, part: `tool:${tool.name}` })}
        class="flex cursor-pointer list-none gap-2 py-3 [&::-webkit-details-marker]:hidden"
      >
        <IconChevronRight
          class="mt-1 size-4 shrink-0 text-muted transition-transform group-open:rotate-90"
          aria-hidden="true"
        />
        <span class="min-w-0">
          <span class="flex flex-wrap items-center gap-x-3 gap-y-1">
            <code
              data-off={off || undefined}
              class="whitespace-nowrap text-foreground"
            >
              {tool.name}
            </code>
            {off && (
              <span
                data-when={off}
                data-not-offered
                class="inline-flex items-center gap-1 text-sm text-muted"
              >
                <IconLockClosed class="size-3.5" aria-hidden="true" />
                Not offered
              </span>
            )}
          </span>
          <span class="mt-1 block text-sm text-muted">{first}</span>
        </span>
      </summary>
      <div class="space-y-3 pb-4 ps-6 text-sm text-muted">
        {rest && <p>{rest}</p>}
        {tool.example && (
          <div>
            <p class="font-semibold text-foreground">Example</p>
            <pre
              tabIndex={0}
              role="region"
              aria-label={`Example call of ${tool.name}`}
              class="mt-1 overflow-x-auto rounded-lg border border-subtle bg-canvas p-3 text-xs text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus"
            ><code>{tool.example}</code></pre>
          </div>
        )}
        <p>Offered with CALDAV_MCP_TOOLS set to {offered.join(`, `)}.</p>
      </div>
    </details>
  )
}

/**
 * The page's unique middle: all 13 MCP tools, grouped, under a three-way switch that
 * mirrors `CALDAV_MCP_TOOLS`. The tools the chosen mode leaves out stay in the list, marked
 * "Not offered", so a reader sees what is withheld. Uses `RadioChips` (native radios) and
 * `<details>`, so it works without JavaScript; the `:has()` CSS lives in `styles.css`.
 */
export function ToolReference({ summary }: { summary: string }): JSX.Element {
  return (
    <section aria-labelledby="mcp-tools" data-mcp-reference>
      <h2 id="mcp-tools" class="text-2xl font-semibold tracking-tight sm:text-3xl">
        What the assistant can do
      </h2>
      <p class="mt-3 max-w-2xl text-muted">{summary}</p>
      <RadioChips
        class="mt-6"
        legend="Which tools the server offers"
        legendClass="mb-3 text-foreground"
        name="mcp-mode"
        defaultValue="all"
        options={MODES.map((m) => ({
          value: m.value,
          label: m.label,
          id: modeId(m.value),
          inputAttributes: eventAttrs(`tool-try`, {
            item: SLUG,
            part: `mode:${m.value}`,
          }),
        }))}
      />
      <p aria-hidden="true" data-mode-echo class="mt-3 text-sm text-muted">
        {MODES.map((m) => (
          <code key={m.value} data-when={m.value}>
            CALDAV_MCP_TOOLS={m.value}
          </code>
        ))}
      </p>
      <p aria-live="polite" data-mode-note class="mt-2 max-w-2xl text-muted">
        {MODES.map((m) => <span key={m.value} data-when={m.value}>{m.note}</span>)}
      </p>
      <div class="mt-8 grid gap-8 lg:grid-cols-3 lg:gap-6">
        {GROUPS.map((group) => {
          const list = MCP_TOOLS.filter((t) => t.group === group)
          const id = `mcp-group-${group.toLowerCase()}`
          return (
            <section
              key={group}
              aria-labelledby={id}
              data-mcp-group={group}
              class="min-w-0 rounded-xl border border-subtle bg-surface px-4 pt-3"
            >
              <h3 id={id} class="flex items-baseline gap-3 pb-3 text-lg font-semibold">
                {group}
                <span class="font-sans text-sm font-normal text-muted">
                  {list.length}
                  {MODE_VALUES.filter((m) => m !== `all`).map((m) => (
                    <span key={m} data-when={m}>
                      {` · `}
                      {list.filter((t) => isToolOffered(t.name, m)).length} offered
                    </span>
                  ))}
                </span>
              </h3>
              {list.map((t) => <ToolRow key={t.name} tool={t} />)}
            </section>
          )
        })}
      </div>
    </section>
  )
}

/** "Answers an assistant can use": the `query_todos` answer, closed by default. */
export function AnswerShape(): JSX.Element {
  return (
    <details data-mcp-answer class="max-w-2xl">
      <summary class={`cursor-pointer text-foreground ${TEXT_LINK}`}>
        Answers an assistant can use
      </summary>
      <div class="mt-4 space-y-4 text-muted">
        <p>
          Task queries return totals, counts by status and priority and the number of overdue tasks
          next to the list, capped at 200 items with a <code>truncated</code> flag.
        </p>
        <pre
          tabIndex={0}
          role="region"
          aria-label="A query_todos answer"
          class="overflow-x-auto rounded-xl border border-subtle bg-surface p-4 text-sm text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus"
        ><code>{ANSWER_SHAPE}</code></pre>
        <ul class="list-disc space-y-2 ps-6">
          <li>
            <code>url</code> is the address the server gave the task, and <code>etag</code>{" "}
            is the server's value, quotes included. Pass both back unchanged to edit or delete.
          </li>
          <li>
            Dates keep their kind: <code>2026-10-12</code> (a whole day),{" "}
            <code>2026-10-12T09:00:00Z</code> (UTC), <code>2026-10-12T09:00:00</code>{" "}
            (floating wall-clock time) or <code>2026-10-12T09:00:00[Asia/Ho_Chi_Minh]</code>{" "}
            (wall-clock time in a zone). Tool arguments accept the same forms, plus an offset such
            as{" "}
            <code>2026-10-12T09:00+07:00</code>, which is stored as UTC. A whole day and a floating
            time are read in <code>CALDAV_MCP_TIME_ZONE</code>.
          </li>
        </ul>
      </div>
    </details>
  )
}

/**
 * "Add it to Claude Desktop": the README's quick start, its config block with a copy button
 * (`tool-install-copy`), and the one test question. The block's long `--allow-env` line scrolls
 * inside the block, never the page.
 */
export function DesktopConfig(): JSX.Element {
  return (
    <section aria-labelledby="mcp-desktop" data-mcp-config class="max-w-6xl">
      <h2 id="mcp-desktop" class="text-2xl font-semibold tracking-tight sm:text-3xl">
        Add it to Claude Desktop
      </h2>
      <p class="mt-3 max-w-2xl text-muted [&_code]:whitespace-nowrap">
        For a local connection, install Deno 2 and add this to <code>{FILE}</code>. Replace{" "}
        <code>cal.example.com</code> in <code>--allow-net</code> with the host of your{" "}
        <code>CALDAV_URL</code>.
      </p>
      <div class="mt-4 min-w-0 overflow-hidden rounded-xl border border-subtle bg-surface">
        <div class="flex items-center justify-between gap-3 border-b border-subtle px-4 py-1">
          <span class="font-mono text-sm text-muted">{FILE}</span>
          <CopyButton
            textToCopy={DESKTOP_CONFIG}
            text="Copy"
            aria-label={`Copy ${FILE}`}
            {...eventAttrs(`tool-install-copy`, { item: SLUG })}
          />
        </div>
        <pre
          tabIndex={0}
          role="region"
          aria-label={FILE}
          class="min-w-0 overflow-x-auto p-4 text-sm text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus"
        ><code id="mcp-desktop-config">{DESKTOP_CONFIG}</code></pre>
      </div>
      <p class="mt-4 max-w-2xl text-muted">
        Restart the app and ask "Which calendars do I have?". For other clients, see the{" "}
        <a
          href={CLIENTS_GUIDE}
          {...eventAttrs(`outbound`, {
            to: `github`,
            item: SLUG,
            place: `body`,
          })}
          class={TEXT_LINK}
        >
          clients guide
        </a>.
      </p>
    </section>
  )
}
