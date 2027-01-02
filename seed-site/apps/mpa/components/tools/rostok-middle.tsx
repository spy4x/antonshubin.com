// deno-lint-ignore-file ui-text/no-literal
import { Fragment, type JSX } from "preact"
import { eventAttrs } from "../../content/analytics.ts"
import { TOOL_PAGES } from "../../content/tool-page.ts"
import CopyButton from "../../islands/copy-button.tsx"
import { TEXT_LINK } from "../home-section.tsx"
import { catalogGroups, type RostokStack } from "./rostok-catalog.ts"

const SLUG = `rostok`
const OWN_TOOL_PAGES = new Set<string>(TOOL_PAGES)

/** README "Quick start": each command with its comment. */
const COMMANDS = [
  { command: `rostok`, text: `Wizard: init → server create → stack add` },
  { command: `rostok stack list`, text: `Browse the bundled catalog` },
  { command: `rostok deploy home`, text: `Deploy what you configured` },
]

/** README "What you get": the project folder after `rostok`, verbatim. */
const TREE = `.
├── deno.jsonc              # imports map for @rostok/cli
├── .gitignore              # ignores plaintext .env / .env.root
├── .env.root               # CLI-managed cross-server vars (gitignored)
├── .env.root.age           # encrypted — safe to commit
└── servers/
    └── home/
        ├── config.json     # which stacks (CLI-managed, committed)
        ├── .env            # per-server vars (gitignored)
        └── .env.age        # encrypted — safe to commit`

const CHIP = `rounded border border-subtle bg-canvas px-2 py-1 text-xs text-foreground break-all`

/**
 * The hidden separator between a category's label and its count, so a screen reader says
 * "Monitoring, 7 stacks".
 */
const HIDDEN_COMMA = `, `

/** "stack" or "stacks", for a count of `n`. */
function stackWord(n: number): string {
  return n === 1 ? `stack` : `stacks`
}

/** A list of variable keys as code chips, or "none". */
function Keys({ keys }: { keys: string[] }): JSX.Element {
  if (keys.length === 0) return <span class="text-muted">none</span>
  return (
    <span class="inline-flex flex-wrap gap-2 align-middle">
      {keys.map((k) => <code key={k} class={CHIP}>{k}</code>)}
    </span>
  )
}

/**
 * One stack as a native `<details>`: its name and description in the summary; open, the keys it
 * requires, its secrets, the command that adds it with a copy button, and a link to its page when
 * it is one of my tools. Opening works without JavaScript; the summary click sends `tool-try`.
 */
function Stack({ stack }: { stack: RostokStack }): JSX.Element {
  const id = `add-${stack.name}`
  const own = OWN_TOOL_PAGES.has(stack.name)
  const command = [`rostok`, `stack`, `add`, stack.name, `--server=home`]
  const addCommand = command.join(` `)
  return (
    <details
      data-stack={stack.name}
      class="rounded-lg border border-subtle bg-surface"
    >
      <summary
        {...eventAttrs(`tool-try`, {
          item: SLUG,
          part: `stack:${stack.name}`,
        })}
        class="cursor-pointer px-4 py-3 marker:text-muted"
      >
        <code class="font-semibold text-foreground">{stack.name}</code>
        <span class="block ps-4 text-sm leading-relaxed text-muted">
          {stack.description}
        </span>
      </summary>
      <div class="space-y-3 border-t border-subtle px-4 py-4 text-sm">
        <p class="text-muted">
          Asks for: <Keys keys={stack.required} />
        </p>
        <p class="text-muted">
          Secrets: <Keys keys={stack.secret} />
        </p>
        <div class="flex items-center gap-3 rounded-lg border border-subtle bg-canvas px-3 py-2">
          <code id={id} class="min-w-0 flex-1 text-foreground">
            {command.map((arg, i) => (
              <Fragment key={i}>
                {i > 0 && ` `}
                <span class="inline-block whitespace-nowrap">{arg}</span>
              </Fragment>
            ))}
          </code>
          <CopyButton
            textToCopy={addCommand}
            text="Copy"
            aria-label={`Copy the command to add ${stack.name}`}
            {...eventAttrs(`tool-install-copy`, {
              item: SLUG,
              part: `stack:${stack.name}`,
            })}
          />
        </div>
        {own && (
          <p>
            <a
              href={`/tools/${stack.name}`}
              {...eventAttrs(`cta`, { place: `body`, target: `/tools/${stack.name}` })}
              class={TEXT_LINK}
            >
              This tool's page<span class="sr-only">{` (${stack.name})`}</span>
            </a>
          </p>
        )}
      </div>
    </details>
  )
}

/** The three quick-start commands from rostok's README. */
export function ThreeCommands(): JSX.Element {
  return (
    <section aria-labelledby="commands">
      <h2 id="commands" class="text-2xl font-semibold tracking-tight text-foreground">
        Three commands
      </h2>
      <ol class="mt-6 grid gap-3 sm:grid-cols-3">
        {COMMANDS.map((c, i) => (
          <li
            key={c.command}
            class="rounded-lg border border-subtle bg-surface p-4"
          >
            <span aria-hidden="true" class="text-sm text-muted">
              {i + 1}
            </span>
            <code class="mt-1 block text-foreground">{c.command}</code>
            <p class="mt-2 text-sm leading-relaxed text-muted">{c.text}</p>
          </li>
        ))}
      </ol>
      <p class="mt-4 leading-relaxed text-muted">
        Run <code>rostok upgrade</code> to replace the binary with the latest release.{" "}
        <code>rostok llms</code> writes <code>llms.txt</code>{" "}
        for AI assistants. It lists your services, where they run and how an assistant may use them.
      </p>
    </section>
  )
}

/**
 * Every stack of the pinned catalog (`rostok-catalog.json`), grouped by category under an index of
 * anchor links. The index wraps as a chip row on a phone and is a sticky column from 1024px; it
 * needs no JavaScript and tracks nothing.
 */
export function RostokCatalog(): JSX.Element {
  const groups = catalogGroups()
  const total = groups.reduce((n, g) => n + g.stacks.length, 0)
  return (
    <section aria-labelledby="catalog" data-rostok-catalog>
      <h2 id="catalog" class="text-2xl font-semibold tracking-tight text-foreground">
        The catalog
      </h2>
      <p class="mt-3 max-w-2xl leading-relaxed text-muted">
        {total} stacks. Each is an ordinary Docker Compose file you can read and change.
      </p>
      <div class="mt-8 grid gap-8 lg:grid-cols-[12rem_minmax(0,1fr)] lg:gap-12">
        <nav
          aria-label="Jump to a category"
          class="lg:sticky lg:top-24 lg:self-start"
        >
          <ul class="flex flex-wrap gap-2 lg:flex-col lg:gap-1">
            {groups.map((g) => (
              <li key={g.id}>
                <a
                  href={`#stacks-${g.id}`}
                  class="flex min-h-11 items-center gap-2 rounded-lg border border-subtle px-3 text-sm text-foreground hover:border-strong hover:bg-surface lg:min-h-9 lg:justify-between lg:border-transparent"
                >
                  {g.label}
                  <span class="sr-only">{HIDDEN_COMMA}</span>
                  <span class="text-muted">{g.stacks.length}</span>
                  <span class="sr-only">
                    {` ${stackWord(g.stacks.length)}`}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div class="min-w-0 space-y-12">
          {groups.map((g) => (
            <section
              key={g.id}
              aria-labelledby={`stacks-${g.id}`}
            >
              <h3
                id={`stacks-${g.id}`}
                class="flex scroll-mt-8 items-baseline gap-3 text-xl font-semibold text-foreground"
              >
                {g.label}
                <span class="sr-only">{HIDDEN_COMMA}</span>
                <span class="font-sans text-sm font-normal text-muted">
                  {g.stacks.length} {stackWord(g.stacks.length)}
                </span>
              </h3>
              <ul class="mt-4 grid items-start gap-3 sm:grid-cols-2">
                {g.stacks.map((s) => (
                  <li key={s.name} class="min-w-0">
                    <Stack stack={s} />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </section>
  )
}

/** The project folder tree after running `rostok`, verbatim from the README. */
export function WhatYouGet(): JSX.Element {
  return (
    <section aria-labelledby="what-you-get">
      <h2 id="what-you-get" class="text-2xl font-semibold tracking-tight text-foreground">
        What you get
      </h2>
      <p class="mt-3 text-muted">After rostok, your project folder holds:</p>
      <pre
        tabIndex={0}
        role="region"
        aria-label="The project folder"
        class="mt-4 overflow-x-auto rounded-lg border border-subtle bg-surface p-4 text-sm leading-relaxed text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus"
      ><code>{TREE}</code></pre>
      <p class="mt-4 max-w-2xl leading-relaxed text-muted">
        Every <code>.env</code> mutation is auto-encrypted to <code>.env.age</code>{" "}
        once a key exists (<code>rostok env setup</code>), so secrets are safe to commit.
      </p>
    </section>
  )
}
