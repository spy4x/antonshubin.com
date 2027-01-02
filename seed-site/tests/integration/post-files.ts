import { parseSeedPost, type SeedPost } from "@server/blog/seed-posts.ts"

/** Blog post files written here, so no integration test needs a file of `seed-posts/`. */

/** The text of a published post's file. */
function postText(slug: string): string {
  return [
    `---`,
    `slug: ${slug}`,
    `language: en`,
    `title: A post`,
    `description: A short description.`,
    `tldr:`,
    `  - One.`,
    `  - Two.`,
    `intro: The sentences that open the newsletter.`,
    `cover: covers/${slug}.svg`,
    `coverAlt: A seedling in a pot.`,
    `author: Anton Shubin`,
    `authorUrl: https://example.com/about`,
    `publishAt: 2026-01-01T09:00:00Z`,
    `---`,
    ``,
    `The body.`,
    ``,
  ].join(`\n`)
}

/** The post `slug` as the loader reads it. */
export function postFile(slug: string): SeedPost {
  return parseSeedPost(`${slug}.md`, postText(slug))
}

/** A folder holding one post file per slug, as the loader reads one. */
export function postFolder(slugs: string[]) {
  return {
    readDir: () =>
      Promise.resolve(
        slugs.map((slug) => ({ name: `${slug}.md`, isFile: true, isDirectory: false })),
      ),
    readText: (path: string) =>
      Promise.resolve(postText(path.split(`/`).pop()!.replace(/\.md$/, ``))),
  }
}

/** The demo's two video files, of different sizes; any other path holds nothing. */
export const videoFiles = {
  readBytes: (path: string) => {
    const size = { "demo-video.mp4": 20, "demo-short.mp4": 10 }[path.split(`/`).pop()!]
    return Promise.resolve(size ? new Uint8Array(size) : null)
  },
}
