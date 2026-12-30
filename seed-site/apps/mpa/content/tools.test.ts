import { expect } from "@std/expect"
import { it } from "@std/testing/bdd"
import { INFRA_NODES, LIVE_LINKS } from "./infrastructure.ts"
import { TOOLS } from "./tools.ts"

it(`lists every tool in order with its public name and job`, () => {
  expect(Object.entries(TOOLS).map(([slug, { name, job }]) => [slug, name, job])).toEqual([
    [`mig`, `mig`, `tiny self-hosted meeting scheduler`],
    [`zond`, `zond`, `internal health probe bridge for services behind SSO proxies`],
    [
      `oko`,
      `oko`,
      `one page for every self-hosted service, with its status and 30-day uptime from gatus`,
    ],
    [
      `caldav-mcp`,
      `caldav-mcp`,
      `MCP server that lets AI assistants read and write CalDAV events and tasks`,
    ],
    [`rostok`, `rostok`, `one-command scaffolder for a self-hosted homelab`],
    [`ts-libs`, `ts-libs`, `tested TypeScript building blocks for web-standards back ends`],
    [`preact-components`, `preact-components`, `server-rendered Preact and Tailwind components`],
    [`dotfiles`, `dotfiles`, `my AI-agent setup and Linux workstation, as code`],
    [`air-quality-sensor`, `Air Quality Sensor`, `DIY ESP32-based air quality monitoring system`],
    [`pursekin`, `Pursekin`, `finance tracker for a person or a family, in any mix of currencies`],
    [`ringmaster`, `Ringmaster`, `runs Claude Code agents on GitHub issues`],
    [`seed`, `Seed`, `SaaS starter`],
    [`caldav-tasks-web`, `caldav-tasks-web`, `web UI for CalDAV VTODO tasks`],
    [`toread-today`, `Toread.Today`, `a cloud tool to organise things to read or watch later`],
  ])
})

it(`links only tools with CI to their public pipelines`, () => {
  expect(Object.values(TOOLS).map((tool) => `ciUrl` in tool ? tool.ciUrl : undefined)).toEqual([
    `https://ci.antonshubin.com/repos/12`,
    `https://ci.antonshubin.com/repos/5`,
    `https://ci.antonshubin.com/repos/7`,
    `https://ci.antonshubin.com/repos/6`,
    `https://ci.antonshubin.com/repos/2`,
    `https://ci.antonshubin.com/repos/10`,
    `https://ci.antonshubin.com/repos/9`,
    `https://ci.antonshubin.com/repos/13`,
    undefined,
    `https://ci.antonshubin.com/repos/1`,
    undefined,
    `https://ci.antonshubin.com/repos/15`,
    `https://ci.antonshubin.com/repos/14`,
    undefined,
  ])
})

it(`keeps the map's tool descriptions and both links to mig's pipelines`, () => {
  for (const slug of [`mig`, `rostok`, `zond`] as const) {
    expect(INFRA_NODES.find((node) => node.id === slug)?.job).toBe(TOOLS[slug].job)
  }
  expect(INFRA_NODES.find((node) => node.id === `oko`)?.job).toBe(`Homelab service dashboard`)
  for (const links of [INFRA_NODES, LIVE_LINKS]) {
    expect(links.find((link) => link.id === `ci`)?.href).toBe(TOOLS.mig.ciUrl)
  }
})
