// The site's one brief outbox (lib/lead-outbox.ts), wired to the environment:
// `/api/lead` delivers through it and main.ts starts it. Importing this touches
// no disk and starts no timer.
import { CONTACT_EMAIL, SMTP_HOST, SMTP_PORT } from "./config.ts"
import { createLeadOutbox } from "./lead-outbox.ts"
import { createLeadStore, leadsDir } from "./lead-store.ts"
import { ntfyPush } from "./owner-alert.ts"
import { SITE_SENDER } from "./site-sender.ts"

export const leadOutbox = createLeadOutbox({
  store: createLeadStore({ dir: leadsDir() }),
  sender: SITE_SENDER,
  contactEmail: CONTACT_EMAIL,
  relay: SMTP_HOST + ":" + SMTP_PORT,
  alert: ntfyPush("LEAD"),
  // A waiting retry must not keep a stopping server alive: `deno serve` exits
  // on SIGTERM only once nothing is left to run, and the next start retries.
  setTimer: (fn, ms) => {
    const timer = setTimeout(fn, ms)
    Deno.unrefTimer(timer)
    return timer
  },
})
