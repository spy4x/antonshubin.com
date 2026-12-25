import type { ComponentChildren } from "preact"
import { define } from "../lib/utils.ts"
import { Layout } from "../components/Layout.tsx"
import { SEOHead } from "../components/SEOHead.tsx"
import { head } from "../lib/head.ts"
import AnalyticsOptOut from "../islands/AnalyticsOptOut.tsx"
import { LOAD_CALENDAR_LABEL } from "../islands/MigTryCalendar.tsx"
import { EMAIL_ADDRESS, emailContact } from "../lib/profiles.ts"

/**
 * What the site collects (#192). Every sentence is something the code in this
 * repository shows, except the "How long things are kept" and mail-server
 * lines, which are Anton's own rule and his setup (#301, 30 Sep 2026), and the
 * log's size limit, which is the server's journal setting (journald,
 * SystemMaxUse=500M).
 * Change a sentence only together with the code or the rule it describes.
 */
function Section(
  { title, children }: { title: string; children: ComponentChildren },
) {
  return (
    <section class="mt-10 space-y-3">
      <h2 class="text-xl sm:text-2xl text-parchment">{title}</h2>
      {children}
    </section>
  )
}

export default define.page(function Privacy(ctx) {
  head.value = {
    ...head.value,
    title: "Privacy — Anton Shubin",
    pageName: "Privacy",
    description:
      "What antonshubin.com collects when you send the brief form, subscribe to the newsletter or just read: what is stored, where, and how to be removed.",
    canonical: "https://antonshubin.com/privacy",
    ogType: "website",
  }

  return (
    <Layout currentPath={ctx.url.pathname}>
      <SEOHead />
      <div class="max-w-2xl mx-auto text-graphite leading-relaxed">
        <h1 class="text-3xl sm:text-4xl text-parchment">Privacy</h1>
        <p class="mt-4">
          This page lists what this site collects and where it goes. It was
          checked against the site's code on 25 December 2026. How long things
          are kept is my own rule, stated below.
        </p>

        <Section title="The brief form">
          <p>
            The form asks for your name, your email address and a description of
            your tech stack, and it can carry the service you chose and where
            you found me, if you say. The site first saves them to a file on the
            server, so a brief is not lost, then emails them to me and deletes
            the file once my mail server has accepted the mail. If the mail
            cannot be sent, the file stays and the site keeps trying. The site's
            log does not record your answers.
          </p>
        </Section>

        <Section title="The newsletter">
          <p>
            Entering your address sends one email to it with a confirmation
            link. The site does not store your email address yet. The link works
            for three days. Your address and the time you subscribed go into a
            list file on the server only when you open the link and press the
            button on the page it shows, together with a scrambled fingerprint
            of the address. Your unsubscribe link carries that fingerprint,
            never the address, so the site can find your entry. Then the site
            emails you a welcome message and emails me a notice. The list is
            backed up nightly.
          </p>
          <p>
            Every newsletter carries an unsubscribe link. Opening it shows a
            confirmation page, and pressing the button on that page removes your
            address from the list. The server also records a scrambled
            fingerprint of the address (not the address itself) and the time, so
            that a confirmation link sent before you unsubscribed cannot
            subscribe you again. A fingerprint older than three days, the life
            of such a link, is cleared the next time anyone unsubscribes.
          </p>
          <p>
            Your mail program or provider may also offer its own Unsubscribe
            button on a newsletter. Using it removes your address at once,
            without opening a page, the same as the link in the mail.
          </p>
          <p>
            Every mail about the newsletter, the confirmation and the welcome
            included, shows my portrait, and a post announcement shows its cover
            image. Both load from antonshubin.com when you open the mail (unless
            your mail program blocks images), so this site's server sees that
            request, like any page view.
          </p>
          <p>
            When I announce a post, the server also writes down, for each
            subscriber the mail server accepted the mail for, a scrambled
            fingerprint of the address (not the address itself) in a file next
            to the list, and one for everyone who was on the list that day. They
            let a send that stopped halfway be finished without mailing anyone
            the same post twice and without sending an old post to someone who
            joined later. The fingerprints stay in that file; nothing clears
            them on its own.
          </p>
        </Section>

        <Section title="How long things are kept">
          <p>
            Your address stays on the newsletter list until you unsubscribe. A
            brief reaches me as an email in my own mailbox. I keep it while we
            talk, and I delete it when you ask, together with any copy still in
            a file on the server. The nightly backups keep older copies for up
            to three months, so a deleted address or brief leaves them within
            that time.
          </p>
          <p>
            The server's log has no fixed time limit. The site shares it with
            the server's own system services, and the oldest lines go once it
            reaches about 500 MB. At the moment that is about three weeks.
          </p>
          <p>
            The site sends its mail through my own mail server, Stalwart, on a
            Hetzner server in Germany. No outside mail service carries it.
          </p>
        </Section>

        <Section title="Analytics and cookies">
          <p>
            The site counts page views, how fast pages load, and clicks on links
            and buttons with Umami, an analytics tool I host myself and serve
            from this site's own domain. It also counts whether a written brief
            or a booking went through, and whether a post was read to the end.
            When you search the site, it counts how many results appeared and,
            if you pick one, what kind of item it was and its position in the
            list. When a search returns no results, it also records the search
            text itself (up to 64 characters), with nothing attached that
            identifies you. None of the other counts include what you typed.
          </p>
          <p>
            Umami is not loaded for known search and AI crawlers, or on the
            unsubscribe, subscription-confirmation and payment pages.
          </p>
          <p>The site's own code sets no cookies.</p>
          <p>
            You can switch the counting off for the browser you are reading this
            in. The choice is saved in this browser's local storage, so it lasts
            until this browser clears the site's data, and every other browser
            or device needs its own. Views counted before you press the button
            stay counted.
          </p>
          <AnalyticsOptOut />
        </Section>

        <Section title="What your browser does">
          <p>
            A blog post with an embedded video loads it from YouTube when you
            scroll to it. The home page and a project page load their video from
            YouTube only when you press play.
          </p>
        </Section>

        <Section title="Cloudflare and the booking calendar">
          <p>
            The site is served through Cloudflare, which sees every request to
            it.
          </p>
          <p>
            The Contact page embeds the booking calendar from a separate booking
            host. The page about my tool mig loads the same calendar when you
            press "{LOAD_CALENDAR_LABEL}", and the brief form on the home page
            loads it once your brief is sent. The booking host has its own
            handling of your data. This page does not cover it.
          </p>
        </Section>

        <Section title="Abuse limits">
          <p>
            To slow down bots, the brief form and the newsletter form each count
            sends per network address (IP address) in the server's memory, and
            accept three an hour.
          </p>
          <p>
            The newsletter form also counts confirmation emails per mailbox, so
            one mailbox gets at most three an hour and five a day. The server
            keeps that count in memory under a keyed hash of the address, not
            the address itself. The count looks back one day, and a restart
            clears it.
          </p>
        </Section>

        <Section title="The server's log">
          <p>
            The site writes a line to its log on the server when you send the
            brief form or the newsletter form, open the newsletter's
            confirmation link or press the button on the page it shows. The line
            holds your network address, the time, a request number and whether
            the request worked.
          </p>
          <p>
            Any mail that request sends carries the same number. For each of
            those mails, the log repeats your network address and that number.
            This lets me trace a mail back to the request that caused it.
          </p>
          <p>
            When a page fails, the site also writes a line with the page's
            address (without anything after a "?"), the time, a request number
            and the error. That line does not hold your network address. If the
            request was one of those above, their line with your network address
            carries the same number. The error page shows it as a code, so you
            can quote it.
          </p>
        </Section>

        <Section title="Questions">
          <p>
            Write to{" "}
            <a
              href={emailContact.href}
              class="text-parchment underline underline-offset-4"
            >
              {EMAIL_ADDRESS}
            </a>.
          </p>
        </Section>
      </div>
    </Layout>
  )
})
