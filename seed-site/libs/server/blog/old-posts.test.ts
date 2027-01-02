import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { runtimeFileSystem } from "@spy4x/platform/server/runtime-fs"
import { readOldPosts } from "./old-posts.ts"

const posts = await readOldPosts(runtimeFileSystem)
const post = (slug: string) => posts.find((one) => one.fields.slug === slug)!

/** One post file with `extra` in its front matter, as the only file of a folder. */
function folder(extra: string) {
  const text = `---\ntitle: T\ndescription: D.\npublishedAt: 2022-04-01\ntopic: scars\n` +
    `coverAlt: A cover.\n${extra}\n---\nText.\n`
  return {
    readDir: () => Promise.resolve([{ name: `a-post.md` }]),
    readText: () => Promise.resolve(text),
  } as unknown as Parameters<typeof readOldPosts>[0]
}

describe(`readOldPosts`, () => {
  it(`reads every post as live at noon of its day, for no mail and no Dev.to copy`, () => {
    expect(posts.length).toBe(51)
    for (const one of posts) {
      expect([one.newsletter, one.devto]).toEqual([false, false])
      expect(one.publishAt.toISOString()).toMatch(/^\d{4}-\d\d-\d\dT12:00:00\.000Z$/)
    }
  })

  it(`keeps the "updated" date of the 10 posts that have one`, () => {
    expect(posts.filter((one) => one.updatedAt !== null).length).toBe(10)
  })

  it(`starts an archived post's text with when it was written`, async () => {
    const [one] = await readOldPosts(folder(`archived: true\narchiveNote: Old advice.`))

    expect(one!.fields.bodyMd).toBe(
      `> Written in April 2022. Kept as written. Old advice.\n\nText.\n`,
    )
  })

  it(`links the tool a post is about, its live site and its code`, async () => {
    const [one] = await readOldPosts(folder(`relatedTool: oko`))

    expect(one!.fields.bodyMd).toBe(
      `The tool: [oko](/tools/oko) · [Open the live dashboard](https://dash.antonshubin.com) · ` +
        `Code: [github.com/spy4x/oko](https://github.com/spy4x/oko)\n\nText.\n`,
    )
  })

  it(`names the file of a post it cannot read`, async () => {
    await expect(readOldPosts(folder(`relatedTool: nothing`))).rejects.toThrow(`a-post.md`)
  })

  it(`writes the number a proof placeholder stands for`, () => {
    for (const one of posts) {
      expect(JSON.stringify(one.fields)).not.toMatch(/\{proof:/)
    }
    expect(post(`seed-saas-starter`).fields.title).toContain(`from 80+ projects`)
  })
})
