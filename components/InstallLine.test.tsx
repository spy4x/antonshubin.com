import { assert, assertEquals } from "jsr:@std/assert@^1.0.0"
import { render } from "npm:preact-render-to-string@^6.6.3"
import { installBreakParts, InstallLine } from "./InstallLine.tsx"
import { type Tool, tool } from "../lib/tools.ts"

// Made-up tools, so these tests hold whatever the real registry says is published.
const published: Tool = {
  ...tool("ts-libs"),
  name: "Sample",
  slug: "sample",
  registry: {
    name: "JSR",
    url: "https://jsr.io/@example",
    version: "9.9.9",
    published: true,
    install: "deno add jsr:@example/sample@9.9.9",
  },
}
const unpublished: Tool = {
  ...published,
  registry: { ...published.registry!, published: false },
}

Deno.test("a published tool's install line offers a copy button", () => {
  const html = render(<InstallLine tool={published} id="install" />)
  assert(html.includes("<button"), `no copy button:\n${html}`)
  assert(
    html.includes(`title="Copy the install command for ${published.name}"`),
    `copy button is not named after its tool:\n${html}`,
  )
  assert(!html.includes("Not yet available"), `marked not yet:\n${html}`)
})

Deno.test("an unpublished tool's install line has no copy button and says it is not yet available", () => {
  const html = render(<InstallLine tool={unpublished} id="install" />)
  assert(!html.includes("<button"), `copy button offered:\n${html}`)
  assert(
    html.includes("Not yet available: 9.9.9 is being published to JSR now."),
    `no "not yet available" note:\n${html}`,
  )
})

Deno.test("a tool with no registry renders no install line at all", () => {
  const html = render(
    <InstallLine tool={{ ...published, registry: undefined }} id="install" />,
  )
  assertEquals(html, "")
})

Deno.test("installBreakParts adds breaks after :// and standalone / and before standalone : without altering the command text", () => {
  const cases = [
    {
      cmd: "docker pull ghcr.io/antonshubin/caldav-tasks-web:v1.10.0",
      parts: [
        "docker pull ghcr.io/",
        "antonshubin/",
        "caldav-tasks-web",
        ":v1.10.0",
      ],
    },
    {
      cmd:
        "curl -fsSL https://raw.githubusercontent.com/spy4x/rostok/main/install.sh | sh",
      parts: [
        "curl -fsSL https://",
        "raw.githubusercontent.com/",
        "spy4x/",
        "rostok/",
        "main/",
        "install.sh | sh",
      ],
    },
    {
      cmd: "deno add jsr:@example/sample@9.9.9",
      parts: ["deno add jsr", ":@example/", "sample@9.9.9"],
    },
    {
      cmd: "http://localhost:8080/a//b",
      parts: ["http://", "localhost", ":8080/", "a//b"],
    },
  ]
  for (const { cmd, parts } of cases) {
    assertEquals(installBreakParts(cmd), parts, cmd)
    const html = render(
      <InstallLine
        tool={{
          ...published,
          registry: { ...published.registry!, install: cmd },
        }}
        id="install"
      />,
    )
    const code = html.match(/<code[^>]*>([\s\S]*?)<\/code>/)?.[1]
    assert(code, `no <code> for ${cmd}`)
    assertEquals(
      code.replaceAll(/<wbr\s*\/?>|<\/?span[^>]*>/g, ""),
      cmd,
      `stripped HTML changed command text for ${cmd}`,
    )
    assert(
      !html.includes("wrap-anywhere"),
      "InstallLine should use break-words instead of wrap-anywhere",
    )
    assert(
      html.includes("break-words"),
      "InstallLine should use break-words",
    )
  }
})
