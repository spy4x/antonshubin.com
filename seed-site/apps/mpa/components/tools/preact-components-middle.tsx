// deno-lint-ignore-file ui-text/no-literal
import type { JSX } from "preact"
import { Card } from "@spy4x/preact-ui/card"
import { Kbd } from "@spy4x/preact-ui/kbd"
import { ThemePreview } from "@spy4x/preact-ui/theme-preview"
import { eventAttrs } from "../../content/analytics.ts"
import type { ToolEntry } from "../../content/tool-page.ts"
import PaletteDemo from "../../islands/palette-demo.tsx"
import { TEXT_LINK } from "../home-section.tsx"
import { PALETTE_COMPONENTS } from "./preact-components-index.ts"
import { LIBRARY_PACKAGES } from "./preact-components-packages.ts"
import { PREVIEW_THEME_NAME } from "./preact-components-palette.ts"

const ITEM = `preact-components`

/**
 * The island's `CommandPalette` call, as "Show the code" shows it: the lines
 * between `palette:start` and `palette:end` in islands/palette-demo.tsx, which
 * preact-components.test.tsx holds equal.
 */
export const PALETTE_SNIPPET = `<CommandPalette<Row>
  trigger="field"
  hotkeys={[\`mod+k\`, \`/\`]}
  search={async (query) => {
    lastQuery.current = query
    const rows = await loadRows()
    return query.trim() === \`\`
      ? [...commands, ...rows.filter((r) => r.group === \`Start here\`)]
      // Components first, so a tie goes to the component, not a
      // command, unless the query is one of the command's words.
      : commandWordFirst(
        matchOptions(
          [
            ...rows.filter((r) => r.group === \`Components\`),
            ...commands,
          ],
          query,
        ),
        query,
      )
  }}
  debounce={0}
  defaultQuery={chipQuery.value ?? \`\`}
  onSelect={pick}
  onOpenChange={(open) => !open && keepInView(root.current, pickedNow)}
  labels={{
    ...PALETTE_LABELS,
    placeholder: PALETTE_LABELS.placeholder(count),
  }}
  class="h-12! scroll-my-4 text-base!"
/>`

/** The keys line, in the library's `Kbd`: Ctrl K, or ⌘K once the demo knows it runs on Apple. */
function KeysLine(): JSX.Element {
  return (
    <>
      <span data-keys="ctrl">
        <Kbd keys="ctrl+k" />
      </span>
      <span data-keys="cmd">
        <Kbd keys="mod+k" apple />
      </span>{" "}
      or <Kbd keys="/" /> opens it. <Kbd keys="arrowup" /> <Kbd keys="arrowdown" /> moves,{" "}
      <Kbd keys="enter" /> picks, <Kbd keys="escape" /> closes.
    </>
  )
}

/**
 * "Search the library from the keyboard": the library's `CommandPalette`,
 * `Toastr` and `ThemePreview` running on this page, the demo's code in a
 * `<details>`, and the link to the live guide. Styles live in `styles.css`
 * (CSP `style-src 'self'`).
 */
export function PaletteSlice({ tool }: { tool: ToolEntry }): JSX.Element {
  const { live } = tool
  const guideHref = live?.href ?? ``
  return (
    <section aria-labelledby="palette-demo" data-palette-slice>
      <h2 id="palette-demo" class="text-2xl font-semibold tracking-tight sm:text-3xl">
        Search the library from the keyboard
      </h2>
      <p class="mt-3 text-muted">
        This search is the library's CommandPalette, running here over its own components. Type the
        way you do in a hurry: a typo, the wrong keyboard layout, or Russian.
      </p>
      <ThemePreview
        name={PREVIEW_THEME_NAME}
        labels={{ legend: `Theme of the preview` }}
        hideLegend
        class="mt-6"
        frameClass="p-3! sm:p-6!"
        inputAttributes={{
          dark: eventAttrs(`tool-try`, { item: ITEM, part: `theme-dark` }),
          light: eventAttrs(`tool-try`, { item: ITEM, part: `theme-light` }),
        }}
      >
        <PaletteDemo
          count={PALETTE_COMPONENTS.length}
          guideHref={guideHref}
          install={tool.install ?? ``}
        />
        <p data-palette-keys class="mt-4 text-sm text-muted pointer-coarse:hidden">
          <KeysLine />
        </p>
      </ThemePreview>
      <noscript>
        <p data-palette-noscript class="mt-4 text-foreground">
          The search needs JavaScript.{" "}
          <a href={guideHref} class={TEXT_LINK}>
            The live UI guide lists every component.
          </a>
        </p>
      </noscript>
      <p class="mt-4 text-muted">
        The search, the toast and both themes are the library's own components, running on this
        page.
      </p>
      <details class="mt-4 group" data-palette-code>
        <summary
          {...eventAttrs(`tool-try`, { item: ITEM, part: `code` })}
          class="cursor-pointer rounded text-foreground underline decoration-border-strong underline-offset-4 hover:decoration-current focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
        >
          Show the code
        </summary>
        <p class="mt-3 text-muted">This demo's search, in full:</p>
        <pre
          role="region"
          tabIndex={0}
          aria-label="The demo's code"
          class="mt-3 max-h-[28rem] overflow-auto rounded-lg border border-subtle bg-surface p-4 text-sm"
        ><code>{PALETTE_SNIPPET}</code></pre>
      </details>
      {live && (
        <p class="mt-4">
          <a
            href={live.href}
            {...eventAttrs(`outbound`, { to: `live`, item: ITEM, place: `body` })}
            class={TEXT_LINK}
          >
            {live.label}
          </a>
        </p>
      )}
    </section>
  )
}

/**
 * The column beside the facts card on /tools/preact-components: the twelve
 * packages with the README's line for each, where the library stands (the
 * README's status line, #210 as the one "not yet"), and Eirene's credit.
 */
export function LibraryDetails({ tool }: { tool: ToolEntry }): JSX.Element {
  const repo = tool.repo ? `https://github.com/${tool.repo}` : undefined
  return (
    <div class="space-y-12">
      <section aria-labelledby="packages" data-library-packages>
        <h2 id="packages" class="text-2xl font-semibold tracking-tight sm:text-3xl">
          Twelve packages, one version
        </h2>
        <dl class="mt-6 grid gap-x-8 gap-y-4 sm:grid-cols-2">
          {LIBRARY_PACKAGES.map((p) => (
            <div key={p.name}>
              <dt>
                <code class="text-sm text-foreground [overflow-wrap:anywhere]">
                  {p.name}
                </code>
              </dt>
              <dd class="mt-1 text-muted">{p.holds}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section aria-labelledby="standing">
        <h2 id="standing" class="text-2xl font-semibold tracking-tight sm:text-3xl">
          Where it stands
        </h2>
        <Card data-standing class="mt-6">
          <p class="p-6 text-foreground">
            Status: beta. Each breaking change bumps the major version.
          </p>
          {repo && (
            <p data-not-yet class="border-t border-subtle px-6 py-4 text-muted">
              No screen reader has been run against the components yet (
              <a
                href={`${repo}/issues/210`}
                {...eventAttrs(`outbound`, { to: `issues`, item: ITEM, place: `body` })}
                class={TEXT_LINK}
              >
                #210
              </a>
              ). What is not built yet is on the{" "}
              <a
                href={`${repo}/issues`}
                {...eventAttrs(`outbound`, { to: `issues`, item: ITEM, place: `body` })}
                class={TEXT_LINK}
              >
                open issues
              </a>.
            </p>
          )}
        </Card>
      </section>
      {tool.credit && (
        <p data-credit class="text-foreground">
          {tool.credit.text} {tool.credit.links.map((l, i) => (
            <span key={l.href}>
              {i > 0 && ` · `}
              <a href={l.href} class={TEXT_LINK}>{l.label}</a>
            </span>
          ))}
        </p>
      )}
    </div>
  )
}
