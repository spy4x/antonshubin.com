const products = [
  {
    name: "Pursekin",
    href: "/tools/pursekin",
    description:
      "Families can see their total spending in one currency and each purchase in its original currency.",
  },
  {
    name: "Seed",
    href: "/tools/seed",
    description:
      "I built Pursekin and Issuemill on the same SaaS starter I use for client apps.",
  },
  {
    name: "Issuemill",
    href: "/tools/issuemill",
    description:
      "I use one AI agent to write code and another to review each change.",
  },
]

/** Personal products stay separate from the client lists on Home and Work. */
export function Products({ home = false }: { home?: boolean }) {
  return (
    <section
      data-home-section={home ? "products" : undefined}
      aria-labelledby="products"
      class={home ? "mb-16 lg:mb-24" : "mb-16"}
    >
      <h2 id="products" class="h2 mb-6">Products I build and run</h2>
      <ul class="grid gap-6 lg:grid-cols-3 wrap-anywhere">
        {products.map(({ name, href, description }) => (
          <li key={href}>
            <a
              class="inline-flex min-h-11 sm:min-h-9 items-center text-lg font-semibold text-parchment underline decoration-rule-strong underline-offset-4 hover:decoration-parchment"
              href={href}
            >
              {name}
            </a>
            <p class="text-graphite">{description}</p>
          </li>
        ))}
      </ul>
    </section>
  )
}
