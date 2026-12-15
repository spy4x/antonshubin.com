import { assertEquals } from "jsr:@std/assert@^1.0.0"
import { dropModulePreload, hasLateScripts } from "./late-scripts.ts"

Deno.test("dropModulePreload removes the modulepreload entries and keeps the others", () => {
  const headers = new Headers({
    link:
      '</assets/a.js>; rel="modulepreload"; as="script", <https://stats.example.com>; rel="preconnect", </assets/b.js>; rel="modulepreload"; as="script"',
  })
  dropModulePreload(headers)
  assertEquals(
    headers.get("link"),
    '<https://stats.example.com>; rel="preconnect"',
  )
})

Deno.test("dropModulePreload deletes a Link header that held only modulepreloads", () => {
  const headers = new Headers({
    link: '</assets/a.js>; rel="modulepreload"; as="script"',
  })
  dropModulePreload(headers)
  assertEquals(headers.has("link"), false)
})

Deno.test("hasLateScripts holds for the tools hub and every tool page only", () => {
  const cases: [string, boolean][] = [
    ["/tools", true],
    ["/tools/", true],
    ["/tools/mig", true],
    ["/tools/preact-components", true],
    ["/", false],
    ["/book", false],
    ["/toolsx", false],
    ["/blog/tools", false],
  ]
  for (const [path, expected] of cases) {
    assertEquals(hasLateScripts(path), expected, path)
  }
})
