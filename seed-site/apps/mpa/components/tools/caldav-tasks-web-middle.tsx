// deno-lint-ignore-file ui-text/no-literal
import type { JSX } from "preact"
import { IconCheck } from "@spy4x/preact-icons"
import { RadioChips } from "@spy4x/preact-ui/radio-chips"
import { eventAttrs } from "../../content/analytics.ts"
import { TEXT_LINK } from "../home-section.tsx"
import {
  BROWSERS,
  fieldOf,
  SERVERS,
  TASK_FIELDS,
  TASK_FILE,
  type TestedRow,
} from "./caldav-tasks-web-data.ts"

const SLUG = `caldav-tasks-web`
const COMPATIBILITY = `https://github.com/spy4x/caldav-tasks-web/blob/main/docs/compatibility.md`
const FIELDS_DOC = `${COMPATIBILITY}#which-tasksorg-fields-round-trip`

/**
 * A compatibility.md cell: text with its `backtick` spans as `<code>`. Plain
 * parts go in a `<span>` too: a bare string in a keyed list came out escaped
 * twice (`&amp;quot;`).
 */
function Cell({ text }: { text: string }): JSX.Element {
  return (
    <>
      {text.split("`").map((part, i) =>
        i % 2 ? <code key={i} class="text-foreground">{part}</code> : <span key={i}>{part}</span>
      )}
    </>
  )
}

/**
 * "Same file, two apps": the made-up "Buy seeds" task as Tasks.org
 * writes it, beside the fields Tasks.org shows. Picking a field lights its
 * lines in the file and shows what compatibility.md says about it. The
 * library's `RadioChips` (native radios) plus CSS `:has()` in `styles.css`,
 * so it works without JavaScript and without an inline `<style>`.
 */
export function SameFile(): JSX.Element {
  return (
    <section
      aria-labelledby="same-file"
      data-same-file
      class="max-w-6xl"
    >
      <h2 id="same-file" class="text-2xl font-semibold tracking-tight sm:text-3xl">
        Same file, two apps
      </h2>
      <p class="mt-3 max-w-2xl leading-relaxed text-muted">
        Both apps use the same task file on your CalDAV server. Edit the title in the browser and
        the app leaves the other fields, like priority and reminders, unchanged.
      </p>
      {
        /* On a phone the file follows the chips, so the lit lines show right under them, and the
          note comes after the file; from 1024px the note sits under the chips, beside the file. */
      }
      <div class="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:grid-rows-[auto_1fr]">
        <div class="min-w-0 lg:col-start-1 lg:row-start-1">
          <RadioChips
            legend="Pick a field Tasks.org shows"
            legendClass="font-semibold text-foreground"
            name="ctw-field"
            defaultValue={TASK_FIELDS[0].id}
            optionsClass="mt-3 lg:flex-col lg:items-start"
            options={TASK_FIELDS.map((f) => ({
              value: f.id,
              label: f.label,
              id: `ctw-field-${f.id}`,
              inputAttributes: eventAttrs(`tool-try`, {
                item: SLUG,
                part: `field:${f.id}`,
              }),
            }))}
          />
        </div>
        <figure class="min-w-0 lg:col-start-2 lg:row-start-1 lg:row-span-2">
          <figcaption class="text-sm text-muted">
            <code class="text-foreground">Buy seeds.ics</code>
            {` · a made-up task in Tasks.org's form`}
          </figcaption>
          <pre
            tabIndex={0}
            role="region"
            aria-label="Buy seeds.ics"
            class="mt-2 overflow-x-auto rounded-xl border border-subtle bg-canvas py-3 text-sm leading-6 text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus"
          ><code>{TASK_FILE.map((line) => (
            <span
              key={line}
              data-line={fieldOf(line)}
              class="block border-s-4 border-transparent px-4 text-muted"
            >
              {line}
            </span>
          ))}</code></pre>
        </figure>
        <div class="min-w-0 lg:col-start-1 lg:row-start-2">
          {TASK_FIELDS.map((f) => (
            <dl
              key={f.id}
              data-note={f.id}
              class="space-y-3 text-sm text-muted"
            >
              <div>
                <dt class="font-semibold text-foreground">In the file</dt>
                <dd class="mt-1">
                  <Cell text={f.inFile} />
                </dd>
              </div>
              <div>
                <dt class="font-semibold text-foreground">
                  Covered by the fixtures and tests
                </dt>
                <dd class="mt-1">
                  <Cell text={f.covered} />
                </dd>
              </div>
            </dl>
          ))}
        </div>
      </div>
      <p class="mt-6 max-w-2xl text-muted">
        {`An edit in the browser leaves the rest of the text as it was. `}
        <a
          href={FIELDS_DOC}
          {...eventAttrs(`outbound`, {
            to: `github`,
            item: SLUG,
            place: `body`,
          })}
          class={TEXT_LINK}
        >
          Every field
        </a>
      </p>
    </section>
  )
}

/**
 * One table of "What was tested": a name, its status word and the evidence.
 * Fixed layout and a set status column, so both tables put the status at the
 * same x; 11rem holds the longest word, "In daily use, not in CI".
 */
function Table(
  { caption, rows }: { caption: string; rows: readonly TestedRow[] },
): JSX.Element {
  return (
    <table class="w-full table-fixed bg-transparent text-start text-sm">
      <caption class="pb-2 text-start font-semibold text-foreground">
        {caption}
      </caption>
      <colgroup>
        <col />
        <col class="w-44" />
      </colgroup>
      <thead class="sr-only">
        <tr>
          <th scope="col">Name</th>
          <th scope="col">Status</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.name} data-tested={r.status} class="border-t border-subtle">
            <th scope="row" class="py-3 pe-4 text-start align-top font-normal">
              <span class="text-foreground">{r.name}</span>
              {r.version && <span class="text-muted">{` ${r.version}`}</span>}
              {r.evidence && <span class="mt-1 block text-muted">{r.evidence}</span>}
            </th>
            <td class="py-3 align-top whitespace-nowrap">
              <span
                class={r.status === `Untested`
                  ? `text-muted`
                  : `inline-flex items-center gap-2 text-foreground`}
              >
                {r.status === `Tested` && (
                  <IconCheck class="size-4 shrink-0 text-success" aria-hidden="true" />
                )}
                {r.status}
              </span>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/**
 * "What was tested": compatibility.md's servers and browsers tables,
 * where a row says "Tested" only when a test in the repository backs it.
 */
export function Tested(): JSX.Element {
  return (
    <section aria-labelledby="tested" class="max-w-2xl">
      <h2 id="tested" class="text-2xl font-semibold tracking-tight sm:text-3xl">
        What was tested
      </h2>
      <p class="mt-3 leading-relaxed text-muted">
        A row says "tested" only when a test in caldav-tasks-web's repository backs it. "In daily
        use" means the author runs it and no automated test does.
      </p>
      <div class="mt-6 space-y-8">
        <Table caption="CalDAV servers" rows={SERVERS} />
        <Table caption="Browsers" rows={BROWSERS} />
      </div>
      <p class="mt-6 text-muted">
        <a
          href={COMPATIBILITY}
          {...eventAttrs(`outbound`, {
            to: `github`,
            item: SLUG,
            place: `body`,
          })}
          class={TEXT_LINK}
        >
          The compatibility guide
        </a>
        {` has the evidence for each row.`}
      </p>
    </section>
  )
}
