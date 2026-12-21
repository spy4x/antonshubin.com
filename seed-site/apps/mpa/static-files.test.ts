import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { App, asset, setStaticFiles } from "@spy4x/preact-server"
import { staticFilesMiddleware, UNVERSIONED_FILE_CACHE } from "./middleware.ts"
import type { State } from "./utils.ts"

const config = { webAppOrigin: "https://app.example.com" }
const info = {
  remoteAddr: { transport: "tcp", hostname: "192.0.2.7", port: 4000 },
  completed: Promise.resolve(),
} as Deno.ServeHandlerInfo<Deno.NetAddr>

describe("staticFilesMiddleware", () => {
  /** An app in production mode whose build holds one static file, `/shots/home.webp`. */
  function staticApp() {
    setStaticFiles({
      root: ".",
      files: {
        "/shots/home.webp": { filePath: "home.webp", hash: "home", contentType: "image/webp" },
      },
      fs: {
        open: (path) =>
          Promise.resolve(
            path === "./home.webp"
              ? { size: 4, body: new Blob([new Uint8Array(4)]).stream(), close: () => {} }
              : null,
          ),
      },
    })
    const app = new App<State>().use(staticFilesMiddleware())
    return app.handler()
  }

  it("sends a file whose address carries the build id as immutable for a year", async () => {
    const response = await staticApp()(
      new Request(`${config.webAppOrigin}${asset("/shots/home.webp")}`),
      info,
    )

    expect(response.status).toBe(200)
    expect(response.headers.get("cache-control")).toBe("public, max-age=31536000, immutable")
  })

  it("sends a file whose address has no build id for an hour, never as immutable", async () => {
    const response = await staticApp()(
      new Request(`${config.webAppOrigin}/shots/home.webp`),
      info,
    )

    expect(response.status).toBe(200)
    expect(response.headers.get("cache-control")).toBe(UNVERSIONED_FILE_CACHE)
    expect(UNVERSIONED_FILE_CACHE).toBe("public, max-age=3600")
  })
})
