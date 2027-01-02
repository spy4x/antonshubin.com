// deno-lint-ignore-file ui-text/no-literal
import { Fragment, type JSX } from "preact"
import { IconChevronDown } from "@spy4x/preact-icons"
import { Card } from "@spy4x/preact-ui/card"
import { eventAttrs } from "../../content/analytics.ts"
import CopyButton from "../../islands/copy-button.tsx"
import { TEXT_LINK } from "../home-section.tsx"
import {
  TS_LIBS_QUICK_START,
  type TsLibsPackage,
  tsLibsPackages,
  tsLibsReasons,
} from "./ts-libs-data.ts"

const SLUG = `ts-libs`

/** `text` with each `backticked` span as `<code>`, the way the README renders it. */
export function WithCode({ text }: { text: string }): JSX.Element {
  return (
    <>
      {text.split("`").map((part, i) =>
        i % 2
          ? <code key={i} class="text-[0.9em] text-foreground">{part}</code>
          : <Fragment key={i}>{part}</Fragment>
      )}
    </>
  )
}

/**
 * A block of code that scrolls sideways inside itself instead of wrapping,
 * focusable so the keyboard can scroll it too.
 */
function CodeBlock({ code, label }: { code: string; label: string }): JSX.Element {
  return (
    <pre
      tabIndex={0}
      aria-label={label}
      class="overflow-x-auto rounded-lg border border-subtle bg-surface p-4 text-sm leading-relaxed text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus"
    ><code>{code}</code></pre>
  )
}

/**
 * "Run the example": the README's quick start with a copy button
 * (`tool-install-copy`), and a link to the example it runs. `id` must be
 * unique on the page; the hero and the band each show one.
 */
export function RunExample({ id, repo }: { id: string; repo: string }): JSX.Element {
  return (
    // Its own width never stretches a grid column: the band's columns have
    // no min-w-0, and the commands' long lines would widen the page.
    <div data-run-example class="contain-inline-size min-w-0">
      <p id={`${id}-label`} class="text-sm text-muted">
        Run the example
      </p>
      <div
        role="group"
        aria-labelledby={`${id}-label`}
        class="mt-2 flex items-start gap-3 rounded-lg border border-subtle bg-surface px-3 py-2.5"
      >
        {
          /* Each line wraps inside the box with a 2ch hanging indent, like a
          blog code block, and a long token breaks anywhere, so nothing hides
          past the right edge. The "\n" between the line spans keeps the
          copied text; a flex column draws nothing for it. */
        }
        <pre class="min-w-0 flex-1 whitespace-pre-wrap py-1.5 text-sm leading-relaxed text-foreground [overflow-wrap:anywhere]"><code id={id} class="flex flex-col">{TS_LIBS_QUICK_START.split("\n").map((line, i) => (
          <Fragment key={i}>
            {i > 0 && "\n"}
            <span class="pl-[2ch] -indent-[2ch]">{line}</span>
          </Fragment>
        ))}</code></pre>
        <CopyButton
          textToCopy={TS_LIBS_QUICK_START}
          text="Copy"
          aria-label="Copy the commands"
          {...eventAttrs(`tool-install-copy`, { item: SLUG })}
        />
      </div>
      <p class="mt-2 text-sm text-muted">
        main.ts is the example at the top of the{" "}
        <a
          href={`${repo}#readme`}
          {...eventAttrs(`outbound`, {
            to: `github`,
            item: SLUG,
            place: `body`,
          })}
          class={TEXT_LINK}
        >
          README
        </a>.
      </p>
    </div>
  )
}

/** One package's disclosure: its name, line and where it runs; open, its example, install line and JSR link. */
function PackageItem({ pkg, open }: { pkg: TsLibsPackage; open: boolean }): JSX.Element {
  const full = `@spy4x/${pkg.name}`
  const install = `deno add jsr:${full}`
  const installId = `ts-libs-install-${pkg.name}`
  return (
    <details
      name="ts-libs-package"
      open={open}
      id={`package-${pkg.name}`}
      data-package={pkg.name}
      class="group/pkg scroll-mt-24"
    >
      {
        /* Umami counts a click on the element that carries the event, so the
        summary's children let clicks through to it: a click on the name or
        the chevron still counts as the summary's. -mx-2 px-2 keeps the
        text where it was and the focus ring 8px clear of the name. */
      }
      <summary
        {...eventAttrs(`tool-try`, { item: SLUG, part: pkg.name })}
        class="-mx-2 flex cursor-pointer list-none items-start gap-4 rounded-md px-2 py-4 [&::-webkit-details-marker]:hidden [&>*]:pointer-events-none focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-focus"
      >
        <h3 class="min-w-0 flex-1 text-base">
          <code class="block text-foreground [overflow-wrap:anywhere]">
            {full}
          </code>
          <span class="mt-1 block font-sans text-sm font-normal text-muted">
            <WithCode text={pkg.holds} />
          </span>
        </h3>
        <span class="max-w-[32%] shrink-0 pt-0.5 text-sm text-muted">
          {pkg.runsOn}
        </span>
        <IconChevronDown
          class="mt-0.5 size-5 shrink-0 text-muted motion-safe:transition-transform group-open/pkg:rotate-180"
          aria-hidden="true"
        />
      </summary>
      <div class="space-y-4 pb-6">
        {pkg.name === `integrations` && (
          <p class="text-sm text-muted">
            Import <code>createFilePushSubscriptionStore</code> from{" "}
            <code>@spy4x/integrations/push-file-store</code>.
          </p>
        )}
        {pkg.name === `bank-statements` && (
          <p class="text-sm text-muted">
            Import <code>extractPdfLines</code> from <code>@spy4x/bank-statements/pdf</code>{" "}
            and pass the PDF bytes as{" "}
            <code>upload</code>. Give Deno read access to the bundled worker.
          </p>
        )}
        <CodeBlock code={pkg.example} label={`${full} example`} />
        <div class="flex flex-wrap items-center gap-x-3 gap-y-2">
          <code id={installId} class="text-sm text-foreground">{install}</code>
          <CopyButton
            textToCopy={install}
            text="Copy"
            aria-label={`Copy the install command for ${full}`}
            class="min-w-32"
            {...eventAttrs(`tool-install-copy`, { item: SLUG })}
          />
        </div>
        <p>
          <a
            href={`https://jsr.io/${full}`}
            {...eventAttrs(`outbound`, {
              to: `registry`,
              item: SLUG,
              place: `body`,
            })}
            class={TEXT_LINK}
          >
            On JSR<span class="sr-only">: {full}</span> <span aria-hidden="true">→</span>
          </a>
        </p>
      </div>
    </details>
  )
}

/**
 * "Pick a package": one native `<details>` per package, in one exclusive
 * group (`name`), so opening one closes the others with no JavaScript;
 * `@spy4x/validation`, the README example's first import, opens on load.
 */
export function PackagePicker(): JSX.Element {
  return (
    <section aria-labelledby="pick" class="max-w-6xl">
      <h2 id="pick" class="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
        Pick a package
      </h2>
      <p class="mt-3 max-w-2xl text-muted">
        {tsLibsPackages.length}{" "}
        packages on JSR, each installed on its own. Each opens to an example from its documentation.
      </p>
      <div class="mt-6 divide-y divide-subtle border-y border-subtle">
        {tsLibsPackages.map((pkg, i) => <PackageItem key={pkg.name} pkg={pkg} open={i === 0} />)}
      </div>
    </section>
  )
}

/** "Why ts-libs": four of the README's points as cards, two by two from 640px. */
export function Reasons(): JSX.Element {
  return (
    <section aria-labelledby="why">
      <h2 id="why" class="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
        Why ts-libs
      </h2>
      <ul class="mt-6 grid gap-5 sm:grid-cols-2">
        {tsLibsReasons.map((r) => (
          <li key={r.title}>
            <Card data-reason class="h-full p-6">
              <h3 class="text-lg font-semibold text-foreground">{r.title}</h3>
              <p class="mt-2 leading-relaxed text-muted">
                <WithCode text={r.text} />
              </p>
            </Card>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** One project that imports ts-libs, with the file that proves it. */
export interface TsLibsUse {
  text: string
  proof: { label: string; href: string }
}

/** "Where I use it": each line links the import list that proves it. */
export function WhereIUseIt({ uses }: { uses: TsLibsUse[] }): JSX.Element {
  return (
    <section aria-labelledby="use" class="max-w-2xl">
      <h2 id="use" class="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
        Where I use it
      </h2>
      <ul class="mt-4 space-y-3">
        {uses.map((u) => (
          <li key={u.text} class="border-s-2 border-border-strong ps-4">
            <p class="text-foreground">{u.text}</p>
            <a
              href={u.proof.href}
              {...eventAttrs(`outbound`, {
                to: `github`,
                item: SLUG,
                place: `body`,
              })}
              class={`text-sm ${TEXT_LINK}`}
            >
              {u.proof.label}
            </a>
          </li>
        ))}
      </ul>
    </section>
  )
}
