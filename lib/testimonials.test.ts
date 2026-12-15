import { assert, assertEquals, assertThrows } from "jsr:@std/assert@^1.0.0"
import {
  aboutTestimonialIds,
  contactTestimonialId,
  EXCERPT_JOIN,
  homeTestimonialIds,
  projectTestimonials,
  repeatClients,
  repeatClientsLine,
  reviewHref,
  type Testimonial,
  testimonial,
  testimonialProject,
  testimonials,
  UPWORK_PORTFOLIO,
  visibleTestimonials,
} from "./testimonials.ts"
import { UPWORK_URL } from "./config.ts"
import { projects } from "./data.ts"

const base: Omit<Testimonial, "sourceHref" | "permission"> = {
  id: "example-1",
  projectSlug: "roley",
  contract: 1,
  rating: 5,
  quote: "Great work.",
  excerpt: "Great work.",
}

Deno.test("a testimonial with a source and permission is visible", () => {
  const t: Testimonial = {
    ...base,
    sourceHref: "https://example.com/review",
    permission: true,
  }
  assertEquals(visibleTestimonials([t]), [t])
})

Deno.test("a testimonial with permission but no source is not visible", () => {
  const t: Testimonial = { ...base, permission: true }
  assertEquals(visibleTestimonials([t]), [])
})

Deno.test("a testimonial with a source but no permission is not visible", () => {
  const t: Testimonial = {
    ...base,
    sourceHref: "https://example.com/review",
    permission: false,
  }
  assertEquals(visibleTestimonials([t]), [])
})

Deno.test("every testimonial's projectSlug resolves to a client project", () => {
  assert(
    testimonials.length > 0,
    "no testimonials — the loop would pass vacuously",
  )
  for (const t of testimonials) {
    assertEquals(testimonialProject(t).slug, t.projectSlug, t.id)
  }
})

Deno.test("a testimonial naming an unknown project throws instead of rendering", () => {
  assertThrows(
    () =>
      testimonialProject({
        ...base,
        projectSlug: "rolley",
        permission: true,
      }),
    Error,
    'names no client project "rolley"',
  )
})

Deno.test("a typo'd testimonial id throws instead of returning undefined", () => {
  assertThrows(() => testimonial("roley-9"), Error, 'no testimonial "roley-9"')
})

Deno.test("every excerpt is made only of verbatim pieces of its own quote, in order", () => {
  for (const t of testimonials) {
    const pieces = t.excerpt.split(EXCERPT_JOIN)
    let from = 0
    for (const piece of pieces) {
      assert(piece.trim().length > 0, `${t.id}: empty excerpt piece`)
      const at = t.quote.indexOf(piece, from)
      assert(
        at >= 0,
        `${t.id}: excerpt piece is not a verbatim, in-order part of its quote: "${piece}"`,
      )
      from = at + piece.length
    }
  }
})

Deno.test("the client's own spelling stays in the quotes", () => {
  // Never correct a client's review; cut around a misspelling in the excerpt instead.
  const pinned: Record<string, string[]> = {
    "calltrack-1": ["gratest", "terxt", "communcation"],
    "microwork-2": ["he has he taken"],
    "foodrazor-2": ["work with him the future"],
  }
  for (const [id, words] of Object.entries(pinned)) {
    for (const word of words) {
      assert(testimonial(id).quote.includes(word), `${id} lost "${word}"`)
    }
  }
})

Deno.test("each review is one contract, and ids follow the project and contract", () => {
  const ids = testimonials.map((t) => t.id)
  assertEquals(new Set(ids).size, ids.length, "duplicate testimonial ids")
  for (const t of testimonials) {
    assertEquals(t.id, `${t.projectSlug}-${t.contract}`)
  }
})

Deno.test("every review is rated 5.0, as Anton confirmed for all his reviews since 2013", () => {
  for (const t of testimonials) assertEquals(t.rating, 5, t.id)
})

Deno.test("every real testimonial links its source and is cleared for the site", () => {
  assertEquals(visibleTestimonials(testimonials), testimonials)
})

Deno.test("a project with no Upwork portfolio item links its review to the profile", () => {
  assert(!("no-portfolio" in UPWORK_PORTFOLIO))
  assertEquals(reviewHref("no-portfolio"), UPWORK_URL)
})

Deno.test("a project with an Upwork portfolio item links its review there", () => {
  assertEquals(reviewHref("roley"), UPWORK_PORTFOLIO.roley)
  assert(UPWORK_PORTFOLIO.roley !== UPWORK_URL)
})

Deno.test("each Upwork portfolio link is the one Anton gave in #249", () => {
  const profile = "https://www.upwork.com/freelancers/~01bad246d7ab0effef?p="
  assertEquals(UPWORK_PORTFOLIO, {
    roley: `${profile}2080176994458406912`,
    corecircle: `${profile}1515677899159715840`,
    connectful: `${profile}1515676722783272960`,
    foodrazor: `${profile}1239899293513781248`,
    gopingu: `${profile}1155029502958256128`,
    "code-review": `${profile}890131185757290496`,
    microwork: `${profile}759040243289653248`,
    calltrack: `${profile}819239609646198784`,
    sajari: `${profile}699306326780440576`,
  })
})

Deno.test("every Upwork portfolio key is a client project's slug", () => {
  const slugs = new Set(projects.freelance.map((p) => p.slug))
  const unknown = Object.keys(UPWORK_PORTFOLIO).filter((s) => !slugs.has(s))
  assertEquals(unknown, [])
})

Deno.test("the home page shows three reviews, each from a different client", () => {
  assertEquals(homeTestimonialIds.length, 3)
  const slugs = homeTestimonialIds.map((id) => testimonial(id).projectSlug)
  assertEquals(
    new Set(slugs).size,
    slugs.length,
    "two home reviews share a client",
  )
})

Deno.test("every About review is visible, so the About page never hides its reviews", () => {
  assert(aboutTestimonialIds.length > 0, "no About reviews")
  for (const id of aboutTestimonialIds) {
    assertEquals(visibleTestimonials([testimonial(id)]).length, 1, id)
  }
})

Deno.test("the About page quotes no review the home page or /book already shows", () => {
  for (const id of aboutTestimonialIds) {
    assert(!homeTestimonialIds.includes(id), `${id} is on the home page too`)
    assert(id !== contactTestimonialId, `${id} is on /book too`)
  }
})

Deno.test("/book quotes no review the home page already shows", () => {
  assert(
    !homeTestimonialIds.includes(contactTestimonialId),
    `${contactTestimonialId} is on the home page too`,
  )
})

Deno.test("microwork's four reviews come back first contract first", () => {
  assertEquals(
    projectTestimonials("microwork").map((t) => t.contract),
    [1, 2, 3, 4],
  )
})

Deno.test("four of the eight reviewing clients hired Anton again, counted from the reviews", () => {
  const r = repeatClients()
  assertEquals(r.reviewed, 8)
  assertEquals(r.rehiredOnSameProject.map((p) => p.slug), [
    "foodrazor",
    "roley",
    "microwork",
  ])
  assertEquals(r.followOn.map((x) => [x.from.slug, x.to.slug]), [
    ["connectful", "corecircle"],
  ])
  assertEquals(
    repeatClientsLine(r),
    "Four of the eight clients who reviewed me hired me again: FoodRazor, Roley, Microwork, and Connectful's founder, for her next product, Corecircle.",
  )
})

Deno.test("a follow-on pair counts when only its second project is reviewed", () => {
  const corecircle = {
    ...base,
    projectSlug: "corecircle",
    sourceHref: "https://example.com",
    permission: true,
  }
  const r = repeatClients([corecircle])
  assertEquals(r.reviewed, 1)
  assertEquals(r.followOn.length, 1)
  assertEquals(r.rehiredOnSameProject, [])
})

Deno.test("a project with one reviewed contract is not a repeat client", () => {
  const one = { ...base, sourceHref: "https://example.com", permission: true }
  const r = repeatClients([one], [])
  assertEquals(r.reviewed, 1)
  assertEquals(r.rehiredOnSameProject, [])
  const two = { ...one, id: "example-2", contract: 2 }
  assertEquals(
    repeatClients([one, two], []).rehiredOnSameProject.map((p) => p.slug),
    ["roley"],
  )
})
