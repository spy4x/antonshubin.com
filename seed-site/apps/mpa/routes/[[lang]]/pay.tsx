// deno-lint-ignore-file ui-text/no-literal
// The author's own payment page, English at every language's address (`oneLanguage`), so it is not translated.
import type { ComponentChildren } from "preact"
import { IconBuilding, IconCreditCard, IconWallet } from "@spy4x/preact-icons"
import { Button } from "@spy4x/preact-ui/button"
import { Band } from "../../components/band.tsx"
import { ARROW, TAP_AREA, TEXT_LINK } from "../../components/home-section.tsx"
import { NewTabHint } from "../../components/new-tab-hint.tsx"
import { INTERNATIONAL_BANK_LINE } from "../../content/about.ts"
import { BOOK_HREF } from "../../content/home.ts"
import { SITE_JSON_LD } from "../../content/home-json-ld.ts"
import CopyButton from "../../islands/copy-button.tsx"
import { siteBreadcrumbsJsonLd, SiteFrame } from "../../site.tsx"
import { define } from "../../utils.ts"

/** Where the card payment goes: Stripe's hosted checkout. */
const STRIPE_HREF = `https://buy.stripe.com/4gw171g4hcwC06IdQS`

/** The payment page's title and description: the old website's. It stays out of search. */
export const PAY_HEAD = {
  title: `Payment — Anton Shubin`,
  description: `Accepted payment methods: Stripe, SWIFT, BTC, ETH, Solana.`,
  noindex: true,
} as const

/** A value a client types into a wallet or a bank form, in a box that wraps long values. */
const VALUE = `min-w-0 break-all font-mono text-xs sm:text-sm`

/** One payment card: an icon, a title, a line about it and the details. */
function Card(
  { icon, title, lead, footer, children }: {
    icon: ComponentChildren
    title: string
    lead: string
    footer?: ComponentChildren
    children: ComponentChildren
  },
) {
  return (
    <div class="flex min-w-0 flex-col rounded-xl border border-subtle bg-surface">
      <div class="flex flex-col items-center p-4 text-center sm:p-6">
        <span class="mb-3 text-muted" aria-hidden="true">{icon}</span>
        <h2 class="mb-1 text-xl font-semibold">{title}</h2>
        <p class="mb-4 text-sm text-muted">{lead}</p>
        {children}
      </div>
      {footer && <div class="mt-auto px-4 pb-4 text-sm text-muted sm:px-6 sm:pb-6">{footer}</div>}
    </div>
  )
}

/** A crypto address in its own box, with the button that copies it. */
function Address({ network, value, copyLabel }: {
  network: string
  value: string
  copyLabel: string
}) {
  return (
    <div class="flex flex-col items-start gap-2">
      <p class="text-sm uppercase tracking-wide text-muted">{network}</p>
      <p class={`${VALUE} w-full rounded-md border border-subtle bg-background p-2`}>{value}</p>
      <CopyButton textToCopy={value} text={copyLabel} />
    </div>
  )
}

/** One line of the US bank details: its name, its value and, for a number, the copy button. */
function BankLine({ name, value, copyLabel, mono = true }: {
  name: string
  value: string
  copyLabel?: string
  mono?: boolean
}) {
  return (
    <div class="flex flex-col items-start gap-1">
      <p class="text-sm text-muted">{name}</p>
      <div class="flex w-full flex-wrap items-center gap-2">
        <p class={mono ? VALUE : `min-w-0 break-words text-sm`}>{value}</p>
        {copyLabel && <CopyButton textToCopy={value} text={copyLabel} />}
      </div>
    </div>
  )
}

/**
 * The payment page: crypto addresses, the US bank account and a card checkout, each with the
 * values a client copies. It carries no Book call to action and stays out of search, the sitemap
 * and `llms.txt` (`noindex`; it is not in `SITE_PAGES`). It needs no JavaScript except the copy
 * buttons.
 */
export default define.page(function Pay({ state }) {
  const head = {
    ...PAY_HEAD,
    oneLanguage: true,
    jsonLd: [...SITE_JSON_LD, siteBreadcrumbsJsonLd(state.webAppOrigin, `/pay`, `Payment`)],
  }
  return (
    <SiteFrame state={state} path="/pay" head={head}>
      <Band labelledBy="pay-title">
        <header class="mb-8 flex flex-col gap-2 text-center sm:mb-12">
          <h1
            id="pay-title"
            class="text-3xl font-semibold tracking-tight text-balance sm:text-4xl"
          >
            Choose Your Payment Method
          </h1>
          <p class="text-base text-muted sm:text-lg">
            Pay however works best for you — crypto, bank transfer, or card.
          </p>
        </header>

        <div class="grid items-stretch gap-6 sm:grid-cols-2 lg:grid-cols-3">
          <Card
            icon={<IconWallet class="size-9" />}
            title="Crypto"
            lead="Instant. No fees. Send from any wallet."
            footer="No minimum. Use only the networks listed above. Confirm with me after sending."
          >
            <div class="flex w-full flex-col gap-4 text-start">
              <Address
                network="ETH / Linea / Base / BNB / Polygon / OP / Arbitrum"
                value="0xDC68c304B29a85360E364Faf8b828b77a1B8439C"
                copyLabel="Copy EVM address"
              />
              <Address
                network="Bitcoin"
                value="bc1qlp05rhq99uhu6anzkzymeedgjsee605hp25knl"
                copyLabel="Copy Bitcoin address"
              />
              <Address
                network="Solana"
                value="J5dXRN3Rip1TuadSf8zAui72HY7osVvaMJZ7xXPmkuQo"
                copyLabel="Copy Solana address"
              />
            </div>
          </Card>

          <Card
            icon={<IconBuilding class="size-9" />}
            title="Bank Transfer"
            lead="USD via ACH or Fedwire from the US."
            footer={
              <a href={BOOK_HREF} class={`${TAP_AREA} ${TEXT_LINK} inline-flex items-center`}>
                From outside US? Contact me
                {ARROW}
              </a>
            }
          >
            <div class="flex w-full flex-col gap-3 text-start">
              <p class="text-xs font-medium uppercase tracking-wide text-muted">
                From US (ACH / Fedwire)
              </p>
              <BankLine name="Account holder" value="NEATSOFT PTE. LTD." mono={false} />
              <BankLine name="Account number" value="8331896611" copyLabel="Copy account number" />
              <BankLine name="Bank" value="Community Federal Savings Bank" mono={false} />
              <BankLine
                name="Bank address"
                value="5 Penn Plaza, 14th Floor, New York, NY 10001"
                copyLabel="Copy bank address"
                mono={false}
              />
              <BankLine name="ACH routing" value="026073150" copyLabel="Copy ACH routing" />
              <BankLine name="ABA / Fedwire" value="026073008" copyLabel="Copy ABA / Fedwire" />
              <p
                data-international-bank
                class="mt-1 border-t border-subtle pt-3 text-xs text-muted"
              >
                {INTERNATIONAL_BANK_LINE}
              </p>
            </div>
          </Card>

          <Card
            icon={<IconCreditCard class="size-9" />}
            title="Card Payment"
            lead="Fast checkout. Credit or debit card."
          >
            <Button
              href={STRIPE_HREF}
              target="_blank"
              rel="noopener noreferrer"
              variant="outline"
              size="lg"
            >
              Pay with Stripe
              {ARROW}
              <NewTabHint />
            </Button>
            <img
              class="mx-auto mt-6 w-full max-w-[200px]"
              src="/img/qr-stripe.svg"
              alt="QR-code to pay with Stripe"
              width="200"
              height="200"
              loading="lazy"
            />
          </Card>
        </div>
      </Band>
    </SiteFrame>
  )
})
