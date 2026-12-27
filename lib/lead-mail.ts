// The owner's notification for an audit request from `/api/lead`.
import {
  type EmailSender,
  type EmailTrace,
  type MailLog,
  subjectSafe,
} from "./mail.ts"

/** A validated lead, as `routes/api/lead.ts` hands it over. */
export interface Lead {
  name: string
  email: string
  techStack: string
  /** The catalog item the visitor came from (`/book?service=<slug>`), when it is a real one. */
  service?: { slug: string; shortTitle: string }
  /** Where the visitor found the site, as `leadSource()` worded it. */
  source?: string
}

/** What {@link notifyOwner} sends with; `sender` is `null` when SMTP is not configured. */
export interface LeadMailDeps {
  sender: EmailSender | null
  contactEmail: string
  /** Shown in the "sending via" log line, as before. */
  relay: string
  /** The request that sent the lead; the mail carries it. */
  trace?: EmailTrace
  log?: MailLog
}

/**
 * Mails the lead to the owner. Never throws: without SMTP or a contact address
 * one line says so, and a failed send is logged as `[LEAD] failed:`. No line
 * holds the lead.
 * Resolves `true` only when the relay accepted the mail.
 */
export async function notifyOwner(
  lead: Lead,
  deps: LeadMailDeps,
): Promise<boolean> {
  const log = deps.log ?? console
  if (!deps.sender || !deps.contactEmail) {
    log.log("[LEAD] SMTP not configured, lead not mailed")
    return false
  }

  log.log("[LEAD] sending via " + deps.relay)
  let result
  try {
    result = await deps.sender.send({
      to: deps.contactEmail,
      subject: `[Lead] Architecture audit request from ${
        subjectSafe(lead.name)
      }`,
      // Replying to the notification reaches the visitor.
      replyTo: lead.email,
      trace: deps.trace,
      text: `New audit request from ${lead.name} (${lead.email}):\n\n` +
        (lead.service
          ? `Service: ${lead.service.shortTitle} (${lead.service.slug})\n\n`
          : "") +
        (lead.source ? `Found me via: ${lead.source}\n\n` : "") +
        lead.techStack,
    })
  } catch {
    log.error("[LEAD] failed: mail sender threw")
    return false
  }
  if (!result.ok) {
    // A refusal can quote any part of the brief. Keep only the SMTP status.
    const reply = result.error.replace(
      /^SMTP send failed \([^,\s]{1,255}, 1 recipient\(s\)\): (?:Message failed|Invalid login): /,
      "",
    )
    const code = /^([45]\d{2})(?:[ -]|$)/.exec(reply)?.[1]
    log.error("[LEAD] failed:", code ? `${code} rejected` : "SMTP send failed")
    return false
  }
  log.log("[LEAD] sent OK")
  return true
}
