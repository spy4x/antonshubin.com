import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { stub } from "@std/testing/mock"
import { App } from "@spy4x/preact-server"
import { handler as toolMedia } from "./routes/video/tools/[tool]/[file].ts"
import type { State } from "./utils.ts"
import { videoFiles, type VideoFolder } from "./video-files.ts"

const PRESENT: VideoFolder = {
  name: `testdata/video/`,
  paths: [`./testdata/elsewhere/`, `./testdata/video/`],
}
const MISSING: VideoFolder = { name: `testdata/deleted/`, paths: [`./testdata/deleted/`] }
const FILES = { "clip.webm": PRESENT, "demo.webm": MISSING, "demo.mp4": MISSING }

const request = (name: string) => new Request(`https://example.com/video/${name}`)

describe(`videoFiles`, () => {
  it(`serves a file from the first of its folder's paths that exists`, async () => {
    const serve = videoFiles(FILES, import.meta.url)
    const response = await serve(request(`clip.webm`), `clip.webm`)
    expect(response?.status).toBe(200)
    expect(await response?.text()).toBe(`not a real video\n`)
  })

  it(`caches a served video for a week, then revalidates it`, async () => {
    const serve = videoFiles(FILES, import.meta.url)
    const response = await serve(request(`clip.webm`), `clip.webm`)
    expect(response?.headers.get(`cache-control`)).toBe(`public, max-age=604800, must-revalidate`)
    await response?.body?.cancel()
  })

  it(`answers 404, not an error, for a listed file missing from a present folder`, async () => {
    const serve = videoFiles({ ...FILES, "gone.webm": PRESENT }, import.meta.url)
    expect(await serve(request(`gone.webm`), `gone.webm`)).toBeUndefined()
  })

  it(`skips a path that is a file, since only a directory holds videos`, async () => {
    const folder: VideoFolder = {
      name: `testdata/video/`,
      paths: [`./video-files.ts`, `./testdata/video/`],
    }
    const serve = videoFiles({ "clip.webm": folder }, import.meta.url)
    const response = await serve(request(`clip.webm`), `clip.webm`)
    expect(response?.status).toBe(200)
    expect(await response?.text()).toBe(`not a real video\n`)
  })

  it(`answers 404 for the files of a missing folder, with one warning`, async () => {
    using warn = stub(console, `warn`)
    const serve = videoFiles(FILES, import.meta.url)
    expect(await serve(request(`demo.webm`), `demo.webm`)).toBeUndefined()
    expect(await serve(request(`demo.mp4`), `demo.mp4`)).toBeUndefined()
    expect(warn.calls.map((call) => call.args[0])).toEqual([
      `testdata/deleted/ is missing: its videos answer 404`,
    ])
    expect((await serve(request(`clip.webm`), `clip.webm`))?.status).toBe(200)
  })

  it(`answers 404 for a name it does not list, such as a path out of the folder`, async () => {
    const serve = videoFiles(FILES, import.meta.url)
    expect(await serve(request(`x`), `../video-files.ts`)).toBeUndefined()
    expect(await serve(request(`x`), `toString`)).toBeUndefined()
  })
})

const info = {
  remoteAddr: { transport: "tcp", hostname: "192.0.2.7", port: 4000 },
  completed: Promise.resolve(),
} as Deno.ServeHandlerInfo<Deno.NetAddr>

describe("published tool media", () => {
  const serve = new App<State>().get("/video/tools/:tool/:file", toolMedia.GET!).handler()
  const get = (path: string, headers?: HeadersInit) =>
    serve(new Request(`https://example.com/video/tools/${path}`, { headers }), info)

  it("serves each tool's demos, captions and posters and Seed's admin clip", async () => {
    const tools = [
      "caldav-mcp",
      "caldav-tasks-web",
      "dotfiles",
      "mig",
      "oko",
      "preact-components",
      "ringmaster",
      "rostok",
      "seed",
      "ts-libs",
      "zond",
    ]
    const files = {
      "demo.mp4": "video/mp4",
      "demo.webm": "video/webm",
      "captions.vtt": "text/vtt",
      "poster.webp": "image/webp",
      "poster-640.webp": "image/webp",
    }
    const admin = {
      "admin-panel.mp4": "video/mp4",
      "admin-panel.webm": "video/webm",
      "admin-panel-poster-1920.webp": "image/webp",
    }
    for (const tool of tools) {
      for (const [file, type] of Object.entries(tool === "seed" ? { ...files, ...admin } : files)) {
        const path = `${tool}/${file}`
        const response = await get(path)
        await response.body?.cancel()
        expect([path, response.status, response.headers.get("content-type")?.split(";")[0]])
          .toEqual([path, 200, type])
        expect(Number(response.headers.get("content-length"))).toBeGreaterThan(0)
      }
    }
  })

  it("lets a player seek into either video format", async () => {
    for (const path of ["seed/admin-panel.mp4", "zond/demo.webm"]) {
      const response = await get(path, { range: "bytes=32-63" })
      const bytes = await response.bytes()
      expect(response.status).toBe(206)
      expect(response.headers.get("content-range")).toMatch(/^bytes 32-63\/\d+$/)
      expect(bytes).toHaveLength(32)
    }
  })

  it("answers 404 for unknown tools and unpublished files", async () => {
    for (
      const path of ["unknown/demo.mp4", "seed/other.mp4", "oko/admin-panel.mp4", "seed/toString"]
    ) {
      expect((await get(path)).status).toBe(404)
    }
  })
})
