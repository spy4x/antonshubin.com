import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { HttpError } from "@spy4x/preact-server"
import { seedPostFiles } from "./seed-post-files.ts"

// The posts' own folders hold no pictures, so these read the website's files and the test pictures.
const STATIC = new URL(`./static/`, import.meta.url)
const SHOTS = new URL(`./testdata/shots/`, import.meta.url)

const request = (name: string) => new Request(`https://www.example.com/blog/covers/${name}`)

describe("pictures kept next to the post files", () => {
  it("serves an SVG that may run no script, with a month in caches and an ETag", async () => {
    const files = await seedPostFiles(STATIC, `svg`)
    const response = await files.serve(request(`favicon.svg`), `favicon.svg`)
    expect(response.status).toBe(200)
    expect(response.headers.get(`content-type`)).toBe(`image/svg+xml`)
    expect(response.headers.get(`content-security-policy`)).toBe(
      `default-src 'none'; style-src 'unsafe-inline'`,
    )
    expect(response.headers.get(`cache-control`)).toBe(`public, max-age=2592000, must-revalidate`)
    expect(response.headers.get(`etag`)).toBeTruthy()
    await response.body?.cancel()
  })

  it("serves a WebP picture without the SVG's policy", async () => {
    const files = await seedPostFiles(SHOTS, `webp`)
    const name = `palette-dark-800.webp`
    const response = await files.serve(request(name), name)
    expect(response.status).toBe(200)
    expect(response.headers.get(`content-type`)).toBe(`image/webp`)
    expect(response.headers.get(`content-security-policy`)).toBeNull()
    await response.body?.cancel()
  })

  it("serves nothing from a folder that does not exist, instead of stopping the server", async () => {
    const files = await seedPostFiles(new URL(`./no-such-folder/`, import.meta.url), `svg`)
    expect([...files.names]).toEqual([])
    await expect(files.serve(request(`a.svg`), `a.svg`)).rejects.toThrow(HttpError)
  })
})
