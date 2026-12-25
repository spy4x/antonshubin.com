import {
  SiteFooter,
  type SiteFooterGroup,
  type SiteFooterLink,
} from "@spy4x/preact-system/site-footer"
import { INVOICE_NOTE, LOCATION, TIMEZONE_LABEL } from "../lib/config.ts"
import {
  BOOK_HREF,
  BOOK_LABEL,
  BRIEF_LABEL,
  siteItems,
  WRITE_FALLBACK_HREF,
} from "../lib/nav.ts"
import {
  emailContact,
  footerProfiles,
  type Profile,
  telegramContact,
} from "../lib/profiles.ts"
import { ROLE } from "../lib/head.ts"

const fromProfile = ({ href, label }: Profile): SiteFooterLink => ({
  href,
  label,
})

/**
 * The site's footer (#293): identity, then four named link groups, drawn by the
 * library's `SiteFooter`. Every link the rail's old Links popover held is here,
 * or on the page it belongs to. Plain server markup with no island: it is on
 * every page, so its bytes compete with the home page's LCP element (see
 * `components/Nav.tsx`). `canBook` is whether `SCHEDULE_URL` is set: the Contact
 * group's first link reads `BOOK_LABEL` when it is and `BRIEF_LABEL` when it
 * isn't (the booking page's brief), and goes to `/book` or to `/book#brief`.
 */
export function Footer({ canBook }: { canBook: boolean }) {
  const groups: SiteFooterGroup[] = [
    {
      title: "Site",
      links: [
        ...siteItems.map(({ href, label }) => ({ href, label })),
        { href: "/privacy", label: "Privacy" },
      ],
    },
    {
      title: "Contact",
      links: [
        canBook
          ? { href: BOOK_HREF, label: BOOK_LABEL }
          : { href: WRITE_FALLBACK_HREF, label: BRIEF_LABEL },
        fromProfile(emailContact),
        fromProfile(telegramContact),
      ],
    },
    {
      title: "Elsewhere",
      links: footerProfiles.map(fromProfile),
    },
    {
      title: "For machines",
      links: [
        { href: "/rss.xml", label: "RSS" },
        { href: "/llms.txt", label: "llms.txt" },
        { href: "/llms-full.txt", label: "llms-full.txt" },
        { href: "/sitemap.xml", label: "sitemap.xml" },
      ],
    },
  ]

  return (
    <SiteFooter
      class="site-footer bg-desk md:pl-6 md:pr-[max(1.5rem,env(safe-area-inset-right))] lg:pl-4 lg:pr-[max(1rem,env(safe-area-inset-right))]"
      groups={groups.map(({ title, links }) => ({
        title,
        links: links.map((l) => ({
          ...l,
          external: l.href.startsWith("http"),
        })),
      }))}
      brand={
        <div class="space-y-1 text-sm text-graphite">
          <p class="text-parchment font-semibold">Anton Shubin</p>
          <p>{ROLE}</p>
          <p>{LOCATION} ({TIMEZONE_LABEL})</p>
          <p class="pt-2">{INVOICE_NOTE}</p>
        </div>
      }
      bottom={<p>© {new Date().getFullYear()} Anton Shubin</p>}
    />
  )
}
