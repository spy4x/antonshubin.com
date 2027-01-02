import { Fragment } from "preact"
import CopyButton from "../islands/CopyButton.tsx"
import type { Tool, ToolRegistry } from "../lib/tools.ts"
import { eventAttrs } from "../lib/analytics.ts"

/**
 * The start of every install command's copy-button name; each button adds
 * what it installs, so a page with several names each apart.
 */
export const COPY_INSTALL_TITLE = "Copy the install command"

/**
 * Holds the width of the widest label, "Copy failed", on a "Copy" button in a
 * wrapping row, so a press never moves the button to another line.
 */
export const COPY_LABEL_WIDTH = "min-w-32"

/**
 * Splits an install command at clean line-break points (`://`, standalone `/`,
 * and before standalone `:` not part of `://`) so narrow screens wrap between
 * segments instead of inside words.
 */
export function installBreakParts(install: string): string[] {
  return install
    .split(/(?<=:\/\/)|(?<=(?<!\/)\/)(?!\/)|(?<!:)(?=:(?!\/\/))/)
    .filter(Boolean)
}

/**
 * A tool's install command, pinned to a version, with the registry named
 * (#189), under a visible "Install" label that names it (#507). While
 * `registry.published` is false the command is shown marked "Not yet
 * available" and gets no copy button, so nobody copies a command that cannot
 * work yet. `id` must be unique on the page: the copy button reads the
 * command's text through it.
 */
export function InstallLine(
  { tool, id, registry = tool.registry, method }: {
    tool: Tool
    id: string
    method?: string
    registry?: Pick<ToolRegistry, "name" | "version" | "published" | "install">
  },
) {
  if (!registry) return null
  return (
    <div data-install={registry.published ? "available" : "not-yet"}>
      <p id={`${id}-label`} class="text-sm text-graphite">Install</p>
      <div
        role="group"
        aria-labelledby={`${id}-label`}
        class="mt-1 flex flex-wrap items-center gap-x-3 gap-y-2"
      >
        <code
          id={id}
          class={`text-sm break-words ${
            registry.published ? "text-parchment" : "text-graphite"
          }`}
        >
          {installBreakParts(registry.install).map((part, i) => (
            <Fragment key={i}>
              {i > 0 && <wbr />}
              {/\s/.test(part)
                ? part
                : <span class="whitespace-nowrap">{part}</span>}
            </Fragment>
          ))}
        </code>
        {registry.published && (
          <CopyButton
            elementId={id}
            label="Copy"
            title={`${COPY_INSTALL_TITLE} for ${tool.name}${
              method ? ` using ${method}` : ""
            }`}
            class={COPY_LABEL_WIDTH}
            analytics={eventAttrs("tool-install-copy", { item: tool.slug })}
          />
        )}
      </div>
      <p class="mt-1 text-sm text-graphite">
        {registry.published
          ? `From ${registry.name}, pinned to ${registry.version}.`
          : `Not yet available: ${registry.version} is being published to ${registry.name} now.`}
      </p>
    </div>
  )
}
