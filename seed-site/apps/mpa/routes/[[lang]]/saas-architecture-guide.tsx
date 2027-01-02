// The author's own reading list, English at every language's address (`oneLanguage`), so it is not
// translated.
import { asset } from "@spy4x/preact-server"
import { Button } from "@spy4x/preact-ui/button"
import { Band } from "../../components/band.tsx"
import { TEXT_LINK } from "../../components/home-section.tsx"
import { listPosts } from "../../blog.ts"
import { eventAttrs } from "../../content/analytics.ts"
import { BOOK_HREF, BOOK_LABEL } from "../../content/home.ts"
import { SITE_JSON_LD } from "../../content/home-json-ld.ts"
import {
  guideSteps,
  SAAS_GUIDE_CTA,
  SAAS_GUIDE_DESCRIPTION,
  SAAS_GUIDE_LEAD,
  SAAS_GUIDE_NAME,
  SAAS_GUIDE_PATH,
  SAAS_GUIDE_TITLE,
} from "../../content/saas-architecture-guide.ts"
import { siteBreadcrumbsJsonLd, SiteFrame } from "../../site.tsx"
import { define } from "../../utils.ts"

/** The guide's title and description: the old website's, in English only. */
export const SAAS_GUIDE_HEAD = { title: SAAS_GUIDE_TITLE, description: SAAS_GUIDE_DESCRIPTION }

/** The day the page's content last changed: the sitemap's `lastmod`. Change it with it. */
export const SAAS_GUIDE_UPDATED = `2027-01-02`

/**
 * The guide for founders: four steps from idea to production, each a list of what to read and why,
 * then the call while booking is on. It needs no JavaScript.
 */
export const handler = define.handlers({
  async GET(ctx) {
    const posts = await listPosts(ctx.state.api)
    const { webAppOrigin: origin, scheduleUrl } = ctx.state
    return ctx.render(
      <SiteFrame
        state={ctx.state}
        path={SAAS_GUIDE_PATH}
        head={{
          ...SAAS_GUIDE_HEAD,
          oneLanguage: true,
          ogType: `article`,
          image: {
            url: `${origin}${asset(`/img/og/default.png`)}`,
            alt: SAAS_GUIDE_TITLE,
            width: 1200,
            height: 630,
          },
          jsonLd: [
            ...SITE_JSON_LD,
            siteBreadcrumbsJsonLd(origin, SAAS_GUIDE_PATH, SAAS_GUIDE_NAME),
          ],
        }}
      >
        <Band width="3xl" labelledBy="guide-title">
          <div class="mx-auto max-w-2xl">
            <h1 id="guide-title" class="mb-4 text-3xl font-bold tracking-tight sm:text-4xl">
              {SAAS_GUIDE_NAME}
            </h1>
            <p class="mb-8 text-lg leading-relaxed text-muted">{SAAS_GUIDE_LEAD}</p>

            <ol class="list-none p-0">
              {guideSteps(posts).map((step, i) => (
                <li key={step.id} data-guide-step={step.id} class="mb-8">
                  <h2 class="mb-4 text-2xl font-semibold tracking-tight">
                    <span class="text-muted">{i + 1}.</span> {step.title}
                  </h2>
                  <p class="mb-4 text-muted">{step.intro}</p>
                  <ul class="space-y-3">
                    {step.links.map((link) => (
                      <li key={link.href + link.label}>
                        <a
                          href={link.href}
                          {...eventAttrs(`cta`, { place: `body`, target: link.href })}
                          class={`${TEXT_LINK} font-semibold`}
                        >
                          {link.label}
                        </a>
                        {link.why && <p class="mt-1 text-sm text-muted">{link.why}</p>}
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ol>

            {scheduleUrl && (
              <div class="mt-12 rounded-xl border border-subtle bg-surface p-6 text-center">
                <h2 class="mb-3 text-xl font-semibold">{SAAS_GUIDE_CTA.heading}</h2>
                <p class="mb-6 text-muted">{SAAS_GUIDE_CTA.line}</p>
                <Button
                  href={BOOK_HREF}
                  size="lg"
                  {...eventAttrs(`book`, { place: `end` })}
                >
                  {BOOK_LABEL}
                </Button>
              </div>
            )}
          </div>
        </Band>
      </SiteFrame>,
    )
  },
})
