import type { ComponentChildren, ComponentType } from "preact"
import {
  IconBriefcase,
  IconFolder,
  IconGrid,
  IconHome,
  IconInformationCircle,
  IconMail,
  IconPen,
  type IconProps,
  IconSearch,
  IconServer,
  IconWrench,
} from "@spy4x/preact-icons"
import {
  Rail,
  RailEntry,
  type RailItem,
  type RailPlace,
} from "@spy4x/preact-system/rail"
import {
  BOOK_HREF,
  CONTACT_LABEL,
  contactHref,
  type NavIcon,
  type NavItem,
  portraitCurrent,
  railItems,
  SEARCH_HREF,
  SEARCH_LABEL,
  searchHotkeys,
  sheetBottomItems,
  sheetTopItems,
} from "../lib/nav.ts"
import { eventAttrs } from "../lib/analytics.ts"

/** The house icon (`@spy4x/preact-icons`) each nav destination draws. */
const NAV_ICONS: Record<NavIcon, ComponentType<IconProps>> = {
  work: IconFolder,
  services: IconGrid,
  search: IconSearch,
  how: IconBriefcase,
  tools: IconWrench,
  writing: IconPen,
  home: IconHome,
  about: IconInformationCircle,
  infrastructure: IconServer,
}

interface NavProps {
  currentPath: string
  /** `SCHEDULE_URL`: set → Contact goes to `/book`; empty → to its brief. */
  scheduleUrl: string
  /** The page: lands in the rail's `<main>`. */
  children: ComponentChildren
  /** The site footer: drawn after `<main>`, under the page. */
  footer: ComponentChildren
}

/**
 * Contact (#529): the booking page as an ordinary destination, drawn like
 * every other entry and never in the accent fill. It carries `data-nav-contact`
 * and the analytics event (`book`, or `brief` without a calendar, with
 * `place: nav`), never `data-primary-book`: the navigation holds no call to
 * action.
 */
function contactItem(scheduleUrl: string): RailItem {
  return {
    key: "contact",
    label: CONTACT_LABEL,
    href: contactHref(scheduleUrl),
    Icon: IconMail,
    attributes: {
      "data-nav-contact": "",
      ...eventAttrs(scheduleUrl ? "book" : "brief", { place: "nav" }),
    },
  }
}

/**
 * Search (#485): the entry under the portrait, which names the page's search
 * keys (`hotkeys`), or with `tabOnly` the phone tab bar's.
 */
function searchItem(tabOnly: boolean, hotkeys: string[] = []): RailItem {
  return {
    key: tabOnly ? "search-tab" : SEARCH_HREF,
    label: SEARCH_LABEL,
    href: SEARCH_HREF,
    Icon: IconSearch,
    keyshortcuts: hotkeys.length > 0 ? hotkeys : undefined,
    attributes: tabOnly
      ? { "data-nav-search": "", "data-nav-search-tab": "" }
      : { "data-nav-search": "" },
  }
}

function railItem(item: NavItem): RailItem {
  if (item.href === SEARCH_HREF) return searchItem(true)
  return {
    key: item.href,
    label: item.label,
    href: item.href,
    Icon: NAV_ICONS[item.icon],
    attributes: { "data-nav-link": "" },
  }
}

/**
 * The portrait drawn as the `top` entry's icon: the photo where another
 * entry has its 24px icon. The entry's `aria-label` ("Anton") names the
 * link; the alt text is for the site's rule that no image goes without one.
 */
function Portrait() {
  return (
    <img
      class="size-8 rounded-full border border-rule-strong"
      src="/img/photo-64.webp"
      alt="Photo of Anton Shubin"
      width="32"
      height="32"
    />
  )
}

/**
 * The column's top zone: the portrait, then Search. A component, not a
 * fragment written into the `top` slot: the build precompiles such a fragment
 * into one with no `children`, which `Rail` takes for an empty slot and drops.
 */
function RailTop({ currentPath }: { currentPath: string }) {
  return (
    <>
      <RailEntry
        item={{ key: "portrait", label: "Anton", href: "/", Icon: Portrait }}
        place="rail"
        variant="labels"
        current={portraitCurrent(currentPath)}
      />
      <div class="mt-2">
        <RailEntry
          item={searchItem(false, searchHotkeys(currentPath))}
          place="rail"
          variant="labels"
          current={currentPath === SEARCH_HREF ? "page" : undefined}
        />
      </div>
    </>
  )
}

/** Home, About and Infrastructure: rows of the phone sheet only. */
function sheetItem(item: NavItem): RailItem {
  return { ...railItem(item), sheetOnly: true }
}

/**
 * The site navigation (#185, #433, #529): `@spy4x/preact-system`'s `Rail` in
 * its labels variant: an 88px column of 80px cells with a short label under
 * each icon, and the same current fill as the apps. From 768px: the portrait
 * and "Anton" on top (a `RailEntry` in the `top` slot), linking home, and
 * Search under it (#485), then
 * `lib/nav.ts`'s `railItems` (the only part that scrolls on a short screen),
 * then Contact in the `bottom` slot. The portrait is the current page on
 * Home and the current section on About and Infrastructure
 * (`portraitCurrent()`, #561), which the column does not list. Below 768px: a
 * tab bar of Work, Services, Search, Writing and More, whose sheet holds Home
 * and About, Tools and How I work, then Infrastructure and Contact: all but Tools
 * and How I work are `sheetOnly` items, so More is the one current mark on their pages (the
 * phone header marks nothing). The site footer goes in
 * the `footer` slot, after `<main>`. The profiles and feeds are in the footer
 * (#293). No entry is a call to action: Book buttons live in the page body.
 *
 * Server-rendered with no island: every entry is a link, More opens its
 * `<dialog>` through the button's `command`/`commandfor` invoker, and a
 * backdrop tap closes it through `closedby="any"`, so nothing here ships
 * JavaScript or competes with the home page's LCP element.
 */
export function Nav({ currentPath, scheduleUrl, children, footer }: NavProps) {
  const contact = contactItem(scheduleUrl)
  // Contact's href carries `#brief` without a calendar, so it never equals
  // the path: on /book it is current by its key.
  const onBook = currentPath === BOOK_HREF
  const top = (place: RailPlace) =>
    place === "rail" && <RailTop currentPath={currentPath} />
  // The column's Contact. The sheet's Contact is a `sheetOnly` item instead,
  // so the More tab is marked current on /book like on Home or About.
  const bottom = (place: RailPlace) =>
    place === "rail" && (
      <RailEntry
        item={contact}
        place="rail"
        variant="labels"
        current={onBook ? "page" : undefined}
      />
    )

  return (
    <Rail
      variant="labels"
      items={[
        ...sheetTopItems.map(sheetItem),
        ...railItems.map(railItem),
        ...sheetBottomItems.map(sheetItem),
        { ...contact, sheetOnly: true },
      ]}
      currentPath={currentPath}
      currentKey={onBook ? contact.key : undefined}
      top={top}
      bottom={bottom}
      footer={footer}
      labels={{ skipToContent: "Skip to main content" }}
    >
      {children}
    </Rail>
  )
}
