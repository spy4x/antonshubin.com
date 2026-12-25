// The site's one brief outbox (lib/lead-outbox.ts), wired to the environment:
// `/api/lead` delivers through it and main.ts starts it. Importing this touches
// no disk and starts no timer.
import { NtfyClient, ntfyConfigFromEnv } from "@spy4x/integrations/ntfy"
import { CONTACT_EMAIL, SMTP_HOST, SMTP_PORT } from "./config.ts"
import { createLeadOutbox, type LeadOutboxDeps } from "./lead-outbox.ts"
import { createLeadStore, leadsDir } from "./lead-store.ts"
import { SITE_SENDER } from "./site-sender.ts"

function ntfyAlert(): LeadOutboxDeps["alert"] {
  try {
    const config = ntfyConfigFromEnv()
    if (!config) return null
    const client = new NtfyClient(config)
    return async (title, message) =>
      (await client.notifyFailure(title, message)).ok
  } catch (err) {
    // A bad NTFY_URL or token must not stop the site.
    console.error(
      "[LEAD] ntfy settings refused:",
      err instanceof Error ? err.message : String(err),
    )
    return null
  }
}

export const leadOutbox = createLeadOutbox({
  store: createLeadStore({ dir: leadsDir() }),
  sender: SITE_SENDER,
  contactEmail: CONTACT_EMAIL,
  relay: SMTP_HOST + ":" + SMTP_PORT,
  alert: ntfyAlert(),
  // A waiting retry must not keep a stopping server alive: `deno serve` exits
  // on SIGTERM only once nothing is left to run, and the next start retries.
  setTimer: (fn, ms) => {
    const timer = setTimeout(fn, ms)
    Deno.unrefTimer(timer)
    return timer
  },
})
