/**
 * Stands in for the booking scheduler in the MPA's browser tests (`e2e/mpa/run.sh`): an HTTPS
 * server, because the website accepts only an `https:` `SCHEDULE_URL`, with a certificate the
 * script made for the run (the spec trusts it with `ignoreHTTPSErrors`). Its `/embed` page does
 * what the real calendar does: it tells the page holding it its height, in a `mig:height` message.
 * Reads `SCHEDULER_PORT`, `SCHEDULER_CERT` and `SCHEDULER_KEY` (paths of the PEM files).
 */
const port = Number(Deno.env.get("SCHEDULER_PORT"))
if (!Number.isInteger(port) || port <= 0) throw new Error("SCHEDULER_PORT must be a port number")

Deno.serve(
  {
    hostname: "127.0.0.1",
    port,
    cert: Deno.readTextFileSync(Deno.env.get("SCHEDULER_CERT")!),
    key: Deno.readTextFileSync(Deno.env.get("SCHEDULER_KEY")!),
  },
  () =>
    new Response(
      `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Calendar</title></head>` +
        `<body><section aria-label="Times"><h1>Pick a time</h1></section><script>` +
        `parent.postMessage({ type: "mig:height", height: 640 }, "*")</script></body></html>`,
      { headers: { "content-type": "text/html; charset=utf-8" } },
    ),
)
