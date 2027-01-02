import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { renderToString } from "preact-render-to-string"
import { runtimeFileSystem } from "@spy4x/platform/server/runtime-fs"
import { renderBlogBody } from "@server/blog/render.ts"
import { readOldPosts } from "@server/blog/old-posts.ts"
import { postFigures, resolveBody } from "./post-figures.tsx"
import { PostSegments } from "./components/post-segments.tsx"
import { figureCatalog } from "./languages.ts"

const posts = await readOldPosts(runtimeFileSystem)
const figures = await postFigures()
const bodies = new Map(posts.map(({ fields }) => {
  const body = renderBlogBody(fields.bodyMd)
  return [fields.slug, { body, ...resolveBody(body.segments, body.headings, figures) }]
}))

/** The id of the newsletter's heading, which every post's page carries (`blog.test.ts`). */
const NEWSLETTER_ID = `post-news`

/** The ids a post's page carries: its headings, its figures and the newsletter block. */
function ids(slug: string): string[] {
  const { body, parts } = bodies.get(slug)!
  return [
    ...body.headings.map((heading) => heading.id),
    ...parts.flatMap((part) => part.kind === `figure` ? [part.id] : []),
    NEWSLETTER_ID,
  ]
}

describe(`the old website's posts, as their pages draw them`, () => {
  it(`shows every figure: no unknown component and no refused props`, () => {
    for (const [slug, { problems }] of bodies) expect([slug, problems]).toEqual([slug, []])
  })

  it(`shows no raw HTML as text`, () => {
    for (const { fields } of posts) {
      // A post that writes `&lt;Entity&gt;` means those characters, so they are taken out first.
      const { segments } = renderBlogBody(fields.bodyMd.replace(/&lt;/g, ``))
      const prose = segments.map((part) => part.kind === `html` ? part.html : ``).join(``)
        .replace(/<code[\s\S]*?<\/code>/g, ``)
      expect([fields.slug, prose.match(/&lt;\/?[a-zA-Z!]/)?.[0]]).toEqual([fields.slug, undefined])
    }
  })

  it(`keeps the anchors the old figures had`, () => {
    expect(ids(`trail-code-claude-code-test`)).toEqual(
      expect.arrayContaining([`cost-pull`, `cost-push`, `how-many-tasks`]),
    )
    expect(ids(`how-much-does-a-saas-mvp-cost`)).toContain(`mvp-cost`)
    expect(ids(`claude-codex-antigravity-200-plans`)).toContain(`price-your-week`)
    expect(ids(`motorcycle-squeak-ai`)).toContain(`recording`)
  })

  it(`lands every link to a part of a post on an id of that post's page`, () => {
    for (const { fields } of posts) {
      const links = fields.bodyMd.matchAll(/\]\((?:\/blog\/([a-z0-9-]+))?#([^)\s]+)\)/g)
      for (const [, other, hash] of links) {
        expect([fields.slug, hash, ids(other ?? fields.slug).includes(hash!)])
          .toEqual([fields.slug, hash, true])
      }
    }
  })

  it(`draws every figure on the server, before any script`, () => {
    for (const [slug, { parts }] of bodies) {
      const html = renderToString(
        <PostSegments parts={parts} language="en" messages={figureCatalog(`en`)} />,
      )
      expect([slug, html.includes(`data-figure-failed`)]).toEqual([slug, false])
      for (const part of parts) {
        if (part.kind === `figure`) expect(html).toContain(`id="${part.id}"`)
      }
    }
  })
})
