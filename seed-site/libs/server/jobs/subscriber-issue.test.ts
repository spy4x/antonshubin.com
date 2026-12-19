import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { PRODUCT_NAME } from "@ui/brand.ts"
import { blogTeaserIssue } from "../blog/blog-publish-job.ts"
import { MAIL_ACCENT, renderSubscriberIssue } from "./subscriber-issue.ts"

const BRAND = { webAppUrl: `https://app.example.com` }
const SITE = `https://www.example.com`

/** A post with every field the teaser reads; `overrides` change one. */
function post(overrides: Partial<Parameters<typeof blogTeaserIssue>[0]> = {}) {
  return {
    id: `0190a000-0000-7000-8000-000000000001`,
    slug: `launch`,
    title: `We launched`,
    description: `The launch post.`,
    intro: `Seed is out.`,
    tldr: [`It is free.`, `It is fast.`],
    language: `en` as const,
    coverFile: `launch.webp`,
    coverUrl: null,
    coverAlt: `A sprout`,
    ...overrides,
  }
}

describe(`renderSubscriberIssue`, () => {
  const issue = renderSubscriberIssue(BRAND, {
    id: `first`,
    subject: `First`,
    blocks: [{ paragraph: `Hello` }, { button: { href: `${SITE}/x`, label: `Go` } }],
  })

  it(`opens with the app's icon and name`, () => {
    expect(issue.letter.html).toContain(`src="${BRAND.webAppUrl}/favicon-96x96.png"`)
    expect(issue.letter.html).toContain(`>${PRODUCT_NAME}</div>`)
    expect(issue.letter.text.startsWith(`${PRODUCT_NAME}\n`)).toBe(true)
  })

  it(`draws the button in the brand colour`, () => {
    expect(MAIL_ACCENT).toBe(`#f97316`)
    expect(issue.letter.html).toContain(`background:${MAIL_ACCENT}`)
  })

  it(`draws the button's label near-black, readable on the orange`, () => {
    expect(issue.letter.html).toContain(`color:#0a0a0a`)
    expect(issue.letter.html).not.toContain(`color:#ffffff`)
  })

  it(`draws an image block as a linked picture`, () => {
    const { letter } = renderSubscriberIssue(BRAND, {
      id: `pic`,
      subject: `Pic`,
      blocks: [{ image: { src: `${SITE}/a.png`, alt: `An A`, href: `${SITE}/a` } }],
    })
    expect(letter.html).toContain(`<a href="${SITE}/a"><img src="${SITE}/a.png" alt="An A"`)
  })
})

describe(`blogTeaserIssue`, () => {
  it(`opens with the post's cover, linked to the post, then the intro and "In short"`, () => {
    const { blocks } = blogTeaserIssue(post(), SITE)
    expect(blocks).toEqual([
      {
        image: {
          src: `${SITE}/blog/covers/launch.webp`,
          alt: `A sprout`,
          href: `${SITE}/blog/launch`,
        },
      },
      { paragraph: `Seed is out.` },
      { heading: `In short` },
      { list: [`It is free.`, `It is fast.`] },
      { button: { href: `${SITE}/blog/launch`, label: `Read the post` } },
    ])
  })

  it(`takes a cover address when the post has no cover file`, () => {
    const { blocks } = blogTeaserIssue(
      post({ coverFile: null, coverUrl: `https://cdn.example.com/c.png` }),
      SITE,
    )
    expect(blocks[0]).toEqual({
      image: { src: `https://cdn.example.com/c.png`, alt: `A sprout`, href: `${SITE}/blog/launch` },
    })
  })

  it(`has no picture without a cover, and no "In short" without key points`, () => {
    const { blocks } = blogTeaserIssue(post({ coverFile: null, tldr: [] }), SITE)
    expect(blocks.map((block) => Object.keys(block)[0])).toEqual([`paragraph`, `button`])
  })
})
