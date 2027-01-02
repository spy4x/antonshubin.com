import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { imageSize } from "@spy4x/platform/universal/image-size"
import { runtimeFileSystem } from "@spy4x/platform/server/runtime-fs"
import { fromFileUrl } from "@std/path"
import { readOldPosts } from "@server/blog/old-posts.ts"
import { coverImage, listCoverImage, ogCard } from "./blog-covers.ts"
import SIZES from "./old-pictures.json" with { type: "json" }

const folder = (path: string) => fromFileUrl(new URL(path, import.meta.url))

describe(`the old posts' pictures`, () => {
  it(`holds the size of every picture of the files`, async () => {
    const found: Record<string, number[]> = {}
    const root = folder(`./static/img/blog/`)
    for (const slug of await runtimeFileSystem.readDir(root)) {
      for (const file of await runtimeFileSystem.readDir(`${root}${slug.name}`)) {
        const size = imageSize(
          (await runtimeFileSystem.readBytes!(`${root}${slug.name}/${file.name}`, {
            offset: 0,
            length: 4096,
          }))!,
        )
        if (size) found[`${slug.name}/${file.name}`] = [size.width, size.height]
      }
    }
    expect(SIZES as unknown).toEqual(found)
  })

  it(`gives every old post its cover, its list banner and its link-preview card`, async () => {
    const posts = await readOldPosts(runtimeFileSystem)
    expect(posts.length).toBe(51)
    for (const { fields, coverFile } of posts) {
      const post = { slug: fields.slug, coverFile, coverUrl: null }
      const cover = coverImage(post)!
      const banner = listCoverImage(post)!
      const card = ogCard(post)!
      expect(cover.src).toBe(`/img/blog/${fields.slug}/cover-full.webp`)
      expect(banner.src).toBe(`/img/blog/${fields.slug}/cover.webp`)
      expect([banner.width, banner.height]).toEqual([1000, 420])
      expect(card).toEqual({ src: `/img/og/blog/${fields.slug}.png`, width: 1200, height: 630 })
      const named = [cover.src, banner.src, card.src]
      for (const set of [cover.srcset!, banner.srcset!]) {
        named.push(...set.split(`, `).map((one) => one.split(` `)[0]!))
      }
      for (const path of named) {
        expect(await runtimeFileSystem.exists(folder(`./static${path}`))).toBe(true)
      }
    }
  })
})
