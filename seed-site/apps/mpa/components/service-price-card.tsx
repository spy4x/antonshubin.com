// deno-lint-ignore-file ui-text/no-literal
// The author's own services, English only (`oneLanguage`), so they are not translated.
import type { JSX } from "preact"
import { Button } from "@spy4x/preact-ui/button"
import { eventAttrs } from "../content/analytics.ts"
import {
  briefPath,
  type CatalogItem,
  catalogPromises,
  formatPrice,
  priceRows,
} from "../content/catalog.ts"
import { BOOK_HREF, BOOK_LABEL, BRIEF_LABEL, promise } from "../content/home.ts"
import { Fact, FactCard } from "./fact-card.tsx"

/**
 * A service page's price card: the price (one row, or "Hourly" and "Retainer") with its note, the
 * time, the stack and the promises that apply, then Book and the written brief with the service
 * chosen. With `promisesInBody` the page opens with the same promises, so the Promises row shows
 * from 1024px only, where the card sits beside them, never twice in a row on a phone.
 */
export function ServicePriceCard(
  { item, scheduleUrl, promisesInBody = false }: {
    item: CatalogItem
    scheduleUrl?: string
    promisesInBody?: boolean
  },
): JSX.Element {
  const promiseIds = catalogPromises(item.slug)
  return (
    <div data-service-card={item.slug}>
      <FactCard label="Price and booking">
        <dl class="space-y-2 text-sm">
          {priceRows(item).map((row) => (
            <Fact key={row.label} term={row.label}>
              <span class="block text-2xl font-semibold tabular-nums">
                {formatPrice(row.price)}
              </span>
              {row.note && <span class="mt-1 block text-muted">{row.note}</span>}
            </Fact>
          ))}
          <Fact term="Time">{item.delivery}</Fact>
          <Fact term="Stack">
            <span class="text-muted">{item.tech.join(" · ")}</span>
          </Fact>
          {promiseIds.length > 0 && (
            <Fact term="Promises" class={promisesInBody ? "max-lg:hidden" : undefined}>
              <ul class="space-y-1" data-service-promises>
                {promiseIds.map((id) => <li key={id}>{promise(id).title}</li>)}
              </ul>
            </Fact>
          )}
        </dl>
        <div class="mt-6 flex flex-col gap-3">
          {scheduleUrl && (
            <Button
              href={BOOK_HREF}
              class="w-full justify-center"
              {...eventAttrs("book", { place: "card", item: item.slug })}
            >
              {BOOK_LABEL}
            </Button>
          )}
          <Button
            href={briefPath(item.slug)}
            variant="outline"
            class="w-full justify-center"
            {...eventAttrs("brief", { place: "card", item: item.slug })}
          >
            {BRIEF_LABEL}
          </Button>
        </div>
      </FactCard>
    </div>
  )
}
