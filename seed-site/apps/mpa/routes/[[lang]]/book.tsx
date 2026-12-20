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
  CONTACT_HEADING,
  NEW_TAB_LABEL,
  TELEGRAM_URL,
} from "../../content/book.ts"
import { promise, ROLE, UPWORK_URL } from "../../content/home.ts"
import { EMAIL, SITE_JSON_LD } from "../../content/home-json-ld.ts"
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
 * it at 390 px, then "After the call" and one client quote. Without one the page says "Get in
 * touch" and offers the contact card alone: the written brief that the old page led with is not
 * on this site yet. Its words are in `content/book.ts`.
 */
export default define.page(function Book({ state }) {
  const scheduleUrl = state.scheduleUrl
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
        <div class="grid gap-x-10 gap-y-10 lg:grid-cols-[minmax(0,2fr)_minmax(17rem,1fr)] lg:items-start">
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
                : CONTACT_HEADING}
            </h1>
            {scheduleUrl
              ? (
                <>
                  <p class="mt-3 text-lg text-muted">No pitch, just advice.</p>
                  <section id="book" aria-label="Booking calendar" class="mt-6 scroll-mt-16">
                    <MeetEmbed scheduleUrl={scheduleUrl} />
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
                <p class="mt-3 max-w-2xl text-lg text-pretty">
                  Write to me by email or on Telegram: both are in the contact details.
                </p>
              )}
          </div>

          <div class="lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:sticky lg:top-24">
            <FactCard label="Contact details" data-contact-facts>
              <div class="mb-5 flex items-center gap-4">
                <img
                  src="/img/photo-mobile.webp"
                  srcset="/img/photo-mobile.webp 640w, /img/photo-big.webp 1200w"
                  sizes="64px"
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
            </div>
          )}
        </div>
      </Band>
    </SiteFrame>
  )
})
