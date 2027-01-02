// deno-lint-ignore-file ui-text/no-literal
// The author's own booking page, English at every language's address (`oneLanguage`), so it is not translated.
import { Head } from "@spy4x/preact-server"
import { Band } from "../../components/band.tsx"
import { Fact, FactCard } from "../../components/fact-card.tsx"
import { TAP_AREA, TEXT_LINK } from "../../components/home-section.tsx"
import { NewTabHint } from "../../components/new-tab-hint.tsx"
import { TestimonialCard } from "../../components/testimonial-card.tsx"
import { INVOICE_NOTE, TIMEZONE_LABEL } from "../../content/about.ts"
import { eventAttrs } from "../../content/analytics.ts"
import {
  BOOK_HEADING,
  BOOK_PATH,
  bookHead,
  BOOKING_FACTS,
  bookTestimonial,
  NEW_TAB_LABEL,
  TELEGRAM_URL,
} from "../../content/book.ts"
import {
  BRIEF_PROMISE,
  SESSION_HEADING,
  sessionPrice,
  sessionPromise,
} from "../../content/brief.ts"
import { BRIEF_LABEL, leadService, promise, ROLE, UPWORK_URL } from "../../content/home.ts"
import { EMAIL, SITE_JSON_LD } from "../../content/home-json-ld.ts"
import LeadForm from "../../islands/lead-form.tsx"
import { MeetEmbed } from "../../islands/meet-embed.tsx"
import { AUTHOR_URL, siteBreadcrumbsJsonLd, SiteFrame } from "../../site.tsx"
import { define } from "../../utils.ts"

/**
 * The page's structured data: the site's graph, then the one `ContactPage` of the website, about
 * the person, and its breadcrumb. No review or rating of Anton's own work.
 */
function bookJsonLd(origin: string, title: string): readonly unknown[] {
  const breadcrumb = siteBreadcrumbsJsonLd(origin, BOOK_PATH, `Contact`)
  return [
    ...SITE_JSON_LD,
    {
      "@type": `ContactPage`,
      "@id": `${AUTHOR_URL}${BOOK_PATH}#webpage`,
      url: `${AUTHOR_URL}${BOOK_PATH}`,
      name: title,
      isPartOf: { "@id": `${AUTHOR_URL}/#website` },
      about: { "@id": `${AUTHOR_URL}/#person` },
      breadcrumb: { "@id": breadcrumb["@id"] },
    },
    breadcrumb,
  ]
}

/** The heading around "30-minute", which stays whole instead of breaking at its hyphen. */
const [HEADING_BEFORE, HEADING_AFTER] = BOOK_HEADING.split(`30-minute`)

/** The style of a link inside a sentence: underlined, with a 44 px tap area. */
const LINK = `${TAP_AREA} ${TEXT_LINK}`

/**
 * The booking page. Every Book link ends here. With a scheduler (`SCHEDULE_URL`) the heading
 * names the call and the calendar follows it, with a contact card beside it from 1024 px and after
 * it at 390 px, then "After the call", one client quote and the written brief (`#brief`). Without
 * one the page leads with the brief. `?service=<slug>` starts the brief with that service; any
 * other value is ignored. Its words are in `content/book.ts` and `content/brief.ts`.
 */
export default define.page(function Book({ state, url }) {
  const scheduleUrl = state.scheduleUrl
  const service = leadService(url.searchParams.get(`service`))
  const price = sessionPrice(service?.slug)
  const briefPromise = price ? sessionPromise(price) : BRIEF_PROMISE
  const head = {
    ...bookHead(Boolean(scheduleUrl)),
    oneLanguage: true,
    ogType: `website` as const,
  }
  const milestone = promise(`first-milestone`)
  const ownership = promise(`ownership`)
  return (
    <SiteFrame
      state={state}
      path={BOOK_PATH}
      head={{ ...head, jsonLd: bookJsonLd(state.webAppOrigin, head.title) }}
    >
      {scheduleUrl && (
        <Head>
          <link rel="preconnect" href={new URL(scheduleUrl).origin} />
        </Head>
      )}
      <Band labelledBy="book-title">
        <div class="grid gap-12 lg:grid-cols-[minmax(0,2fr)_minmax(17rem,1fr)] lg:items-start">
          <div class="min-w-0 lg:col-start-1 lg:row-start-1">
            <h1
              id="book-title"
              class="text-4xl font-bold tracking-tight text-balance sm:text-5xl"
            >
              {scheduleUrl
                ? (
                  <>
                    {HEADING_BEFORE}
                    <span class="whitespace-nowrap">30-minute</span>
                    {HEADING_AFTER}
                  </>
                )
                : price
                ? SESSION_HEADING
                : BRIEF_LABEL}
            </h1>
            {scheduleUrl
              ? (
                <>
                  <p class="mt-3 text-lg text-muted">No pitch, just advice.</p>
                  <p class="mt-2 text-muted">
                    Rather write?{" "}
                    <a href="#brief" {...eventAttrs(`brief`, { place: `top` })} class={LINK}>
                      {BRIEF_LABEL}
                    </a>{" "}
                    <span aria-hidden="true">↓</span>
                  </p>
                  {/* Read by a screen reader, and shown while it has the focus. */}
                  <a
                    href="#brief"
                    data-contact-skip
                    class={`sr-only focus:not-sr-only focus:mt-3 focus:inline-block ${TEXT_LINK}`}
                  >
                    Skip the calendar
                  </a>
                  <section id="book" aria-label="Booking calendar" class="mt-6 scroll-mt-16">
                    <MeetEmbed scheduleUrl={scheduleUrl} briefHref="#brief" />
                    <p class="mt-3 text-sm">
                      <a
                        href={scheduleUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        data-calendar-newtab="true"
                        {...eventAttrs(`book`, { place: `calendar` })}
                        class={`inline-flex min-h-11 items-center sm:min-h-9 ${TEXT_LINK}`}
                      >
                        {NEW_TAB_LABEL}
                        <NewTabHint />
                      </a>
                    </p>
                    <p data-booking-facts class="mt-3 text-sm text-muted">{BOOKING_FACTS}</p>
                  </section>
                </>
              )
              : (
                <>
                  <p class="mt-3 text-lg text-muted">{briefPromise}</p>
                  <section id="brief" aria-label="Written brief" class="below-header mt-6">
                    <LeadForm
                      emailAddress={EMAIL}
                      service={service}
                      sessionPrice={price}
                      intro={false}
                    />
                  </section>
                </>
              )}
          </div>

          <div class="lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:sticky lg:top-24">
            <FactCard label="Contact details" data-contact-facts>
              <div class="mb-4 flex items-center gap-4">
                <img
                  src="/img/photo-192.webp"
                  alt="Photo of Anton Shubin"
                  width="64"
                  height="64"
                  class="size-16 rounded-full border border-subtle object-cover"
                />
                <p>
                  <span class="block font-semibold">Anton Shubin</span>
                  <span class="block text-sm text-muted">{ROLE}</span>
                </p>
              </div>
              <dl class="flex flex-col gap-2 text-sm">
                <Fact term="Time zone">{TIMEZONE_LABEL}</Fact>
                <Fact term="Email">
                  <a
                    href={`mailto:${EMAIL}`}
                    {...eventAttrs(`outbound`, { to: `email` })}
                    class={`${LINK} whitespace-nowrap`}
                  >
                    {EMAIL}
                  </a>
                </Fact>
                <Fact term="Telegram">
                  <a
                    href={TELEGRAM_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    {...eventAttrs(`outbound`, { to: `telegram` })}
                    class={LINK}
                  >
                    @spy4x
                    <NewTabHint />
                  </a>
                </Fact>
              </dl>
              <p class="mt-4 text-sm text-muted">
                Found me on Upwork?{" "}
                <a
                  href={UPWORK_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  {...eventAttrs(`outbound`, { to: `upwork` })}
                  class={LINK}
                >
                  Hire me there
                  <NewTabHint />
                </a>
              </p>
              <p class="mt-4 text-sm text-muted">{INVOICE_NOTE}</p>
            </FactCard>
          </div>

          {scheduleUrl && (
            <div class="flex min-w-0 flex-col gap-12 lg:col-start-1 lg:row-start-2">
              <section aria-labelledby="after-call">
                <h2 id="after-call" class="mb-4 text-2xl font-semibold tracking-tight">
                  After the call
                </h2>
                <ol data-after-call class="flex flex-col gap-4 border-s-2 border-subtle ps-6">
                  <li>
                    <h3 class="text-lg font-semibold">We talk</h3>
                    <p class="mt-1 text-muted">
                      We talk about what you are building and whether I can help.
                    </p>
                  </li>
                  {[milestone, ownership].map((item) => (
                    <li key={item.id}>
                      <h3 class="text-lg font-semibold">{item.title}</h3>
                      <p class="mt-1 text-muted">{item.desc}</p>
                    </li>
                  ))}
                </ol>
              </section>
              <div data-contact-quote>
                <TestimonialCard t={bookTestimonial()} />
              </div>
              <section id="brief" aria-labelledby="brief-heading" class="below-header">
                <h2
                  id="brief-heading"
                  class="mb-3 scroll-mt-16 text-2xl font-semibold tracking-tight"
                >
                  {price ? SESSION_HEADING : `Prefer writing?`}
                </h2>
                <p class="mb-6 text-muted">{briefPromise}</p>
                <LeadForm
                  emailAddress={EMAIL}
                  scheduleUrl={price ? undefined : scheduleUrl}
                  calendarAbove="#book"
                  service={service}
                  sessionPrice={price}
                  intro={false}
                />
              </section>
            </div>
          )}
        </div>
      </Band>
    </SiteFrame>
  )
})
