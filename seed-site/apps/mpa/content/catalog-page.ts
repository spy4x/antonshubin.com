import { catalogItem, catalogItems, priceLabel } from "./catalog.ts"
import { SAAS_MVP_SLUG, saasMvpAnswer } from "./saas-mvp.ts"
import { metaDescription } from "./work.ts"

/** The index of the services. */
export const CATALOG_PATH = "/catalog"

/** The day the catalog pages' content last changed: the sitemap's `lastmod`. Change it with it. */
export const CATALOG_UPDATED = "2027-01-02"

export const CATALOG_HEAD = {
  title: "Services and prices: SaaS MVP, audit, fractional CTO — Anton Shubin",
  description: `Prices: ${
    catalogItems.map((item) => `${item.shortTitle} (${priceLabel(item)})`).join(", ")
  }.`,
}

/**
 * The head of the service page of `slug`. The SaaS MVP page is the one hire page, so its
 * description is a quotable answer with the price and time, which its visible lead leaves to the
 * price card.
 */
export function serviceHead(slug: string): { title: string; description: string } {
  const item = catalogItem(slug)
  return {
    title: `${item.seoTitle} — Anton Shubin`,
    description: metaDescription(
      slug === SAAS_MVP_SLUG
        ? saasMvpAnswer()
        : `${item.summary} ${priceLabel(item)}, ${item.delivery.toLowerCase()}.`,
    ),
  }
}
