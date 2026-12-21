/**
 * The sections of the old site's navigation, in the order its 404 page looks for the one a dead
 * address is inside, with the old navigation's own word for each.
 */
export const NAV_SECTIONS = [
  { href: `/work`, label: `Work` },
  { href: `/catalog`, label: `Services` },
  { href: `/how-i-work`, label: `How I work` },
  { href: `/tools`, label: `Tools` },
  { href: `/blog`, label: `Writing` },
  { href: `/about`, label: `About` },
  { href: `/infrastructure`, label: `Infrastructure` },
] as const
