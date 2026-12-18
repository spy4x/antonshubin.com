// #585, #866: every WebP, PNG and SVG picture in a post body carries the file's own
// `width` and `height`, so the page reserves its space before it loads.
// Each test is one row of the decision table in `postImageSizes()`.
import { assert, assertEquals } from "jsr:@std/assert@^1.0.0"
import type { ImageSize } from "@spy4x/platform/universal/image-size"
import { postBody, renderBlogPost } from "./markdown.ts"
import { postImageSizes } from "./post-image-sizes.ts"

const ascii = (text: string) => [...text].map((c) => c.charCodeAt(0))
const le16 = (n: number) => [n & 0xff, n >> 8 & 0xff]
const le24 = (n: number) => [n & 0xff, n >> 8 & 0xff, n >> 16 & 0xff]
const be32 = (n: number) => [n >>> 24, n >> 16 & 0xff, n >> 8 & 0xff, n & 0xff]

/** A RIFF WebP header holding one chunk of `kind` with `payload`. */
function webp(kind: string, payload: number[]): Uint8Array {
  return new Uint8Array([
    ...ascii("RIFF"),
    0,
    0,
    0,
    0,
    ...ascii("WEBP"),
    ...ascii(kind),
    payload.length,
    0,
    0,
    0,
    ...payload,
  ])
}

/** The first bytes of a lossy (`VP8 `) WebP of `w`×`h`. */
const vp8 = (w: number, h: number) =>
  webp("VP8 ", [0, 0, 0, 0x9d, 0x01, 0x2a, ...le16(w), ...le16(h)])

/** The first bytes of a lossless (`VP8L`) WebP of `w`×`h`. */
function vp8l(w: number, h: number): Uint8Array {
  const bits = (w - 1) | (h - 1) << 14
  return webp("VP8L", [0x2f, ...le16(bits & 0xffff), ...le16(bits >>> 16)])
}

/** The first bytes of an extended (`VP8X`) WebP of `w`×`h`. */
const vp8x = (w: number, h: number) =>
  webp("VP8X", [0, 0, 0, 0, ...le24(w - 1), ...le24(h - 1)])

/** The first bytes of a PNG of `w`×`h`. */
const png = (w: number, h: number) =>
  new Uint8Array([
    0x89,
    ...ascii("PNG\r\n\x1a\n"),
    ...be32(13),
    ...ascii("IHDR"),
    ...be32(w),
    ...be32(h),
  ])

/**
 * A fake static folder: `postImageSizes()` over `files`, with a fresh cache,
 * counting each path it reads.
 */
function fakeStatic(files: Record<string, Uint8Array | Error>) {
  const reads: string[] = []
  const sizes = (markdown: string) =>
    postImageSizes(markdown, {
      cache: new Map(),
      readHead: (path) => {
        reads.push(path)
        const file = files[path]
        if (file instanceof Error) return Promise.reject(file)
        return Promise.resolve(file ?? null)
      },
    })
  return { reads, sizes }
}

/** Renders `markdown` as a post with the sizes `postImageSizes()` found. */
async function render(
  markdown: string,
  imageSizes: ReadonlyMap<string, ImageSize>,
): Promise<string> {
  return (await renderBlogPost(markdown, { imageSizes })).html
}

/** Every `<img>` tag in `html`. */
const imgs = (html: string) => html.match(/<img [^>]*>/g) ?? []

/** The `width` and `height` attributes of an `<img>` tag, when it has them. */
function attrs(img: string): ImageSize | undefined {
  const width = img.match(/ width="(\d+)"/)?.[1]
  const height = img.match(/ height="(\d+)"/)?.[1]
  return width && height
    ? { width: Number(width), height: Number(height) }
    : undefined
}

Deno.test("a lossy, a lossless and an extended WebP each get the file's width and height", async () => {
  const { sizes } = fakeStatic({
    "static/img/a.webp": vp8(640, 480),
    "static/img/b.webp": vp8l(300, 900),
    "static/img/c.webp": vp8x(1792, 426),
  })
  const md = "![a](/img/a.webp)\n\n![b](/img/b.webp)\n\n![c](/img/c.webp)\n"
  const html = await render(md, await sizes(md))
  assertEquals(imgs(html).map(attrs), [
    { width: 640, height: 480 },
    { width: 300, height: 900 },
    { width: 1792, height: 426 },
  ])
})

Deno.test("a PNG gets the file's width and height", async () => {
  const { sizes } = fakeStatic({ "static/img/shot.png": png(1000, 420) })
  const md = "![shot](/img/shot.png)\n"
  const html = await render(md, await sizes(md))
  assertEquals(imgs(html).map(attrs), [{ width: 1000, height: 420 }])
})

const svg = (text: string) => new Uint8Array(ascii(text))

Deno.test("an SVG whose root has width and height gets them, after a long prolog too", async () => {
  const prolog =
    `<?xml version="1.0" encoding="UTF-8"?>\n<!-- made by hand -->\n`
  const { sizes } = fakeStatic({
    "static/img/a.svg": svg(`<svg width="640" height="372">`),
    "static/img/b.svg": svg(`${prolog}<svg width="640" height="372">`),
  })
  const md = "![a](/img/a.svg)\n\n![b](/img/b.svg)\n"
  const html = await render(md, await sizes(md))
  assertEquals(imgs(html).map(attrs), [
    { width: 640, height: 372 },
    { width: 640, height: 372 },
  ])
})

Deno.test("an SVG with only a viewBox gets the viewBox's width and height", async () => {
  const { sizes } = fakeStatic({
    "static/img/diagram.svg": svg(`<svg viewBox="0 0 8 4">`),
  })
  const md = "![diagram](/img/diagram.svg)\n"
  const html = await render(md, await sizes(md))
  assertEquals(imgs(html).map(attrs), [{ width: 8, height: 4 }])
})

Deno.test("an SVG whose root has no size, or whose root tag starts past 4096 bytes, gets no size and the post still renders", async () => {
  const { sizes } = fakeStatic({
    "static/img/bare.svg": svg(`<svg xmlns="http://www.w3.org/2000/svg">`),
    "static/img/late.svg": svg(
      `<!--${"x".repeat(4096)}--><svg width="640" height="372">`,
    ),
  })
  const md = "Before.\n\n![a](/img/bare.svg)\n\n![b](/img/late.svg)\n\nAfter.\n"
  const html = await render(md, await sizes(md))
  assertEquals(imgs(html).map(attrs), [undefined, undefined])
  assert(html.includes("<p>After.</p>"), html)
})

Deno.test("an image on another site gets no size and is never read", async () => {
  const { reads, sizes } = fakeStatic({})
  const md = "![remote](https://example.com/img/a.webp)\n"
  const html = await render(md, await sizes(md))
  assertEquals(imgs(html).map(attrs), [undefined])
  assertEquals(reads, [])
})

Deno.test("a path that climbs out of /img/ with .. gets no size and is never read", async () => {
  const { reads, sizes } = fakeStatic({ "static/img/../secret.png": png(1, 1) })
  const md = "![x](/img/../secret.png)\n\n![y](/img/blog/../../x.png)\n"
  const html = await render(md, await sizes(md))
  assertEquals(imgs(html).map(attrs), [undefined, undefined])
  assertEquals(reads, [])
})

Deno.test("a missing file gets no size and the post still renders", async () => {
  const { sizes } = fakeStatic({})
  const md = "Before.\n\n![gone](/img/gone.webp)\n\nAfter.\n"
  const html = await render(md, await sizes(md))
  assertEquals(imgs(html).map(attrs), [undefined])
  assert(html.includes("<p>After.</p>"), html)
})

Deno.test("a file that cannot be read, or whose header is no WebP or PNG, gets no size", async () => {
  const { sizes } = fakeStatic({
    "static/img/locked.webp": new Error("permission denied"),
    "static/img/junk.png": new Uint8Array(ascii("not an image at all, sorry")),
  })
  const md = "![a](/img/locked.webp)\n\n![b](/img/junk.png)\n"
  const html = await render(md, await sizes(md))
  assertEquals(imgs(html).map(attrs), [undefined, undefined])
})

Deno.test("the same image twice in a post is sized both times from one read", async () => {
  const { reads, sizes } = fakeStatic({ "static/img/a.webp": vp8x(800, 450) })
  const md = "![one](/img/a.webp)\n\nText ![two](/img/a.webp) inline.\n"
  const html = await render(md, await sizes(md))
  assertEquals(imgs(html).map(attrs), [
    { width: 800, height: 450 },
    { width: 800, height: 450 },
  ])
  assertEquals(reads, ["static/img/a.webp"])
})

Deno.test("a size, once read, is reused by the next post without reading the file again", async () => {
  const reads: string[] = []
  const cache = new Map()
  const readHead = (path: string) => {
    reads.push(path)
    return Promise.resolve(vp8x(10, 20))
  }
  await postImageSizes("![a](/img/a.webp)\n", { cache, readHead })
  const second = await postImageSizes("![a](/img/a.webp)\n", {
    cache,
    readHead,
  })
  assertEquals(second.get("/img/a.webp"), { width: 10, height: 20 })
  assertEquals(reads, ["static/img/a.webp"])
})

Deno.test("an image alone in its figure and one inline in a paragraph both get a size and keep their shape", async () => {
  const { sizes } = fakeStatic({
    "static/img/tall.webp": vp8x(298, 403),
    "static/img/wide.png": png(1792, 426),
  })
  const md = "![tall](/img/tall.webp)\n\nSee ![wide](/img/wide.png) here.\n"
  const html = await render(md, await sizes(md))
  assertEquals(imgs(html).map(attrs), [
    { width: 298, height: 403 },
    { width: 1792, height: 426 },
  ])
  const fit = (w: number, h: number) =>
    `width: min(100%, ${w}px, calc(28rem * ${w} / ${h}))`
  // The figure's button takes the width the cover's button takes (#604),
  // and each image draws at its own ratio inside it.
  assert(
    html.includes(
      `<button type="button" class="post-image" data-lightbox aria-label="View larger image: tall" style="${
        fit(298, 403)
      }">`,
    ),
    html,
  )
  const [tall = "", wide = ""] = imgs(html)
  assert(
    tall.includes(`style="${fit(298, 403)}; aspect-ratio: 298 / 403"`),
    tall,
  )
  assert(
    wide.includes(`style="${fit(1792, 426)}; aspect-ratio: 1792 / 426"`),
    wide,
  )
})

Deno.test("every WebP, PNG and SVG picture in every post gets its file's width and height", async () => {
  // A post that names a missing, misnamed or broken picture fails here: fix
  // the path in content/blog/<slug>.md or re-export the file under static/img/.
  let sized = 0
  for (const entry of Deno.readDirSync("content/blog")) {
    if (!entry.isFile || !entry.name.endsWith(".md")) continue
    const slug = entry.name.slice(0, -3)
    const body = postBody(Deno.readTextFileSync(`content/blog/${entry.name}`))
    const imageSizes = await postImageSizes(body)
    const { html } = await renderBlogPost(body, { slug, imageSizes })
    for (const img of imgs(html)) {
      const src = img.match(/ src="([^"]+)"/)?.[1] ?? ""
      if (!/\.(webp|png|svg)$/i.test(src)) continue
      assert(
        attrs(img),
        `content/blog/${entry.name}: ${src} got no width and height; ` +
          `check that static${src} exists and is a valid WebP, PNG or SVG`,
      )
      sized++
    }
  }
  assert(sized >= 217, `only ${sized} post pictures were found and sized`)
})
