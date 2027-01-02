// deno-lint-ignore-file ui-text/no-literal
// The author's own policy, English at every language's address (`oneLanguage`), so it is not translated.
import type { ComponentChildren } from "preact"
import { Band } from "../../components/band.tsx"
import { TEXT_LINK } from "../../components/home-section.tsx"
import { EMAIL, SITE_JSON_LD } from "../../content/home-json-ld.ts"
import AnalyticsOptOut from "../../islands/analytics-opt-out.tsx"
import { siteBreadcrumbsJsonLd, SiteFrame } from "../../site.tsx"
import { define } from "../../utils.ts"

/** The privacy page's title, summary and the date its text last changed: the old website's. */
export const PRIVACY_HEAD = {
  title: `Privacy — Anton Shubin`,
  description:
    `What antonshubin.com collects when you send the brief form, subscribe to the newsletter or just read: what is stored, where, and how to be removed.`,
  updated: `2027-01-02`,
} as const

/** One titled section of the policy. */
function Section({ title, children }: { title: string; children: ComponentChildren }) {
  return (
    <section class="mt-8 flex flex-col gap-3">
      <h2 class="text-xl font-semibold sm:text-2xl">{title}</h2>
      {children}
    </section>
  )
}

/**
 * What the site collects. Every sentence is something the site's code shows, except "How
 * long things are kept" and the mail-server line, which are Anton's own rule and setup. Change a
 * sentence only together with the code or the rule it describes.
 */
export default define.page(function Privacy({ state }) {
  const head = {
    ...PRIVACY_HEAD,
    oneLanguage: true,
    jsonLd: [...SITE_JSON_LD, siteBreadcrumbsJsonLd(state.webAppOrigin, `/privacy`, `Privacy`)],
  }
  return (
    <SiteFrame state={state} path="/privacy" head={head}>
      <Band width="3xl" labelledBy="privacy-title">
        <div class="flex flex-col gap-4 text-pretty">
          <h1
            id="privacy-title"
            class="text-4xl font-bold tracking-tight text-balance sm:text-5xl"
          >
            Privacy
          </h1>
          <p>
            This page lists what this site collects and where it goes. It was checked against the
            site's code on 2 January 2027. How long things are kept is my own rule, stated below.
          </p>
        </div>

        <Section title="The brief form">
          <p>
            The form asks for your name, your email address and a description of your tech stack,
            and it can carry the service you chose and where you found me, if you say. The site
            first saves them in its database, so a brief is not lost, then emails them to me and
            deletes that copy once my mail server has accepted the mail. If the mail cannot be sent,
            the copy stays and the site keeps trying. The site's log does not record your answers.
          </p>
          <p>
            So that one brief does not reach me twice, the site keeps a scrambled fingerprint of it
            (not your answers) and its time for about two days.
          </p>
        </Section>

        <Section title="The newsletter">
          <p>
            Entering your address sends one email to it with a confirmation link. Your address waits
            in the site's database until that email is sent, and for about two days at most. The
            link works for three days. Your address and the time you subscribed go on the list, in
            the same database, only when you open the link and press the button on the page it
            shows, together with a scrambled fingerprint of the address. Your unsubscribe link
            carries that fingerprint, never the address, so the site can find your entry. Then the
            site emails you a welcome message. The list is backed up nightly.
          </p>
          <p>
            Every newsletter carries an unsubscribe link. Opening it shows a confirmation page, and
            pressing the button on that page removes your address from the list. The server also
            records a scrambled fingerprint of the address (not the address itself) and the time, so
            that a confirmation link sent before you unsubscribed cannot subscribe you again. A
            fingerprint older than three days, the life of such a link, is cleared the next time
            anyone unsubscribes.
          </p>
          <p>
            Your mail program or provider may also offer its own Unsubscribe button on a newsletter.
            Using it removes your address at once, without opening a page, the same as the link in
            the mail.
          </p>
          <p>
            Every mail about the newsletter, the confirmation and the welcome included, shows my
            portrait, and a post announcement shows its cover image. Both load from antonshubin.com
            when you open the mail (unless your mail program blocks images), so this site's server
            sees that request, like any page view.
          </p>
          <p>
            When I announce a post, the server also writes down, for each subscriber the mail server
            accepted the mail for, a scrambled fingerprint of the address (not the address itself)
            in the same database, and one for everyone who was on the list that day. They let a send
            that stopped halfway be finished without mailing anyone the same post twice and without
            sending an old post to someone who joined later. The fingerprints stay there; nothing
            clears them on its own.
          </p>
        </Section>

        <Section title="How long things are kept">
          <p>
            Your address stays on the newsletter list until you unsubscribe. A brief reaches me as
            an email in my own mailbox. I keep it while we talk, and I delete it when you ask,
            together with any copy still in the site's database. The nightly backups keep older
            copies for about six months, so a deleted address or brief leaves them within that time.
          </p>
          <p>
            The site sends its mail through my own mail server, Stalwart, on a Hetzner server in
            Germany. No outside mail service carries it.
          </p>
        </Section>

        <Section title="Analytics and cookies">
          <p>
            The site counts page views, how fast pages load, and clicks on links and buttons with
            Umami, an analytics tool I host myself and serve from this site's own domain. It also
            counts whether a written brief or a booking went through, and whether a post was read to
            the end. None of these include what you typed.
          </p>
          <p>
            Umami is not loaded on the payment page, or on newsletter pages whose address carries a
            personal token (unsubscribe and subscription confirmation).
          </p>
          <p>The site's own code sets no cookies.</p>
          <p>
            You can switch the counting off for the browser you are reading this in. The choice is
            saved in this browser's local storage, so it lasts until this browser clears the site's
            data, and every other browser or device needs its own. Views counted before you press
            the button stay counted.
          </p>
          <AnalyticsOptOut />
        </Section>

        <Section title="What your browser does">
          <p>
            Project pages that show a GitHub star count ask GitHub's API from your browser, so
            GitHub sees your network address. The browser reuses the count for an hour and keeps it
            in local storage until a newer one overwrites it.
          </p>
          <p>
            A blog post with an embedded video loads it from YouTube when you scroll to it. The home
            page and a project page load their video from YouTube only when you press play.
          </p>
        </Section>

        <Section title="Cloudflare and the booking calendar">
          <p>The site is served through Cloudflare, which sees every request to it.</p>
          <p>
            The Contact page embeds the booking calendar from a separate booking host, which has its
            own handling of your data. That is out of scope here.
          </p>
        </Section>

        <Section title="Abuse limits">
          <p>
            To slow down bots, the brief form and the newsletter form each count sends per network
            address in the server's memory. The brief form accepts three an hour. The newsletter
            form sends one email address three confirmation emails an hour at most.
          </p>
        </Section>

        <Section title="Questions">
          <p>
            Write to <a href={`mailto:${EMAIL}`} class={TEXT_LINK}>{EMAIL}</a>.
          </p>
        </Section>
      </Band>
    </SiteFrame>
  )
})
