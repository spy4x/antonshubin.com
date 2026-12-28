const PIPELINES = `https://ci.antonshubin.com/repos`

/** Public tool names, job lines and pipeline links, keyed by page slug. */
export const TOOLS = {
  mig: {
    name: `mig`,
    job: `tiny self-hosted meeting scheduler`,
    ciUrl: `${PIPELINES}/12`,
  },
  zond: {
    name: `zond`,
    job: `internal health probe bridge for services behind SSO proxies`,
    ciUrl: `${PIPELINES}/5`,
  },
  oko: {
    name: `oko`,
    job: `one page for every self-hosted service, with its status and 30-day uptime from gatus`,
    ciUrl: `${PIPELINES}/7`,
  },
  "caldav-mcp": {
    name: `caldav-mcp`,
    job: `MCP server that lets AI assistants read and write CalDAV events and tasks`,
    ciUrl: `${PIPELINES}/6`,
  },
  rostok: {
    name: `rostok`,
    job: `one-command scaffolder for a self-hosted homelab`,
    ciUrl: `${PIPELINES}/2`,
  },
  "ts-libs": {
    name: `ts-libs`,
    job: `tested TypeScript building blocks for web-standards back ends`,
    ciUrl: `${PIPELINES}/10`,
  },
  "preact-components": {
    name: `preact-components`,
    job: `server-rendered Preact and Tailwind components`,
    ciUrl: `${PIPELINES}/9`,
  },
  dotfiles: {
    name: `dotfiles`,
    job: `my AI-agent setup and Linux workstation, as code`,
    ciUrl: `${PIPELINES}/13`,
  },
  "air-quality-sensor": {
    name: `Air Quality Sensor`,
    job: `DIY ESP32-based air quality monitoring system`,
  },
  pursekin: {
    name: `Pursekin`,
    job: `finance tracker for a person or a family, in any mix of currencies`,
    ciUrl: `${PIPELINES}/1`,
  },
  ringmaster: {
    name: `Ringmaster`,
    job: `runs Claude Code agents on GitHub issues`,
  },
  seed: {
    name: `Seed`,
    job: `SaaS starter`,
    ciUrl: `${PIPELINES}/15`,
  },
  "caldav-tasks-web": {
    name: `caldav-tasks-web`,
    job: `web UI for CalDAV VTODO tasks`,
    ciUrl: `${PIPELINES}/14`,
  },
  "toread-today": {
    name: `Toread.Today`,
    job: `a cloud tool to organise things to read or watch later`,
  },
} as const
