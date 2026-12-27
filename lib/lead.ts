// What `/api/lead` accepts as an audit request. Delivering it is
// lib/lead-outbox.ts.
import { catalogItem } from "./catalog.ts"
import {
  BRIEF_MAX,
  BRIEF_TOO_LONG,
  isEmptyBrief,
  NAME_MAX,
  NAME_TOO_LONG,
} from "./brief-prefill.ts"
import { leadSource } from "./lead-source.ts"
import { parseBareAddress } from "@spy4x/email/address"
import type { Lead } from "./lead-mail.ts"

/**
 * The catalog item named by a `?service=` value or a posted `service` field,
 * or `undefined` for anything that is not a current catalog slug (#272). An
 * unknown value is dropped, never echoed onto the page or into the mail.
 */
export function leadService(
  slug: unknown,
): { slug: string; shortTitle: string } | undefined {
  if (typeof slug !== "string" || !slug) return undefined
  try {
    const item = catalogItem(slug)
    return { slug: item.slug, shortTitle: item.shortTitle }
  } catch {
    return undefined
  }
}

/**
 * Checks a lead form's fields. The email field must hold a bare address
 * (#255): a display name, `<`, `>` or `"` is refused.
 */
export function validateLead(
  payload: unknown,
): { ok: false; error: string } | { ok: true; data: Lead } {
  if (!payload || typeof payload !== "object") {
    return { ok: false, error: "Invalid request body" }
  }
  const body = payload as Record<string, unknown>

  // Honeypot: the form always sends _website, empty or blank; a bot fills it
  // or, posting only the visible fields, leaves it out (#733).
  if (typeof body._website !== "string" || body._website.trim() !== "") {
    return { ok: false, error: "Invalid request" }
  }

  // Time gate: refuse under 3 s on the form (bots submit instantly). The
  // browser measures it itself, so its wall clock cannot matter. A missing or
  // non-numeric `_elapsed` is tolerated: some Preact hydration paths lose it.
  if (
    typeof body._elapsed === "number" && Number.isFinite(body._elapsed) &&
    body._elapsed < 3000
  ) {
    return { ok: false, error: "Please wait a moment before submitting" }
  }

  if (typeof body.name !== "string" || !body.name.trim()) {
    return { ok: false, error: "Name is required" }
  }
  if (body.name.trim().length > NAME_MAX) {
    return { ok: false, error: NAME_TOO_LONG }
  }
  const email = parseBareAddress(body.email)
  if (!email) {
    return { ok: false, error: "Valid email is required" }
  }
  const service = leadService(body.service)
  // "About: <title>" alone is the prefill, not a description (#272).
  if (
    typeof body.techStack !== "string" ||
    isEmptyBrief(body.techStack, service?.shortTitle)
  ) {
    return { ok: false, error: "Tech stack description is required" }
  }
  if (body.techStack.trim().length > BRIEF_MAX) {
    return { ok: false, error: BRIEF_TOO_LONG }
  }
  const source = leadSource(body.source, body.sourceOther)
  return {
    ok: true,
    data: {
      name: body.name.trim(),
      email,
      techStack: body.techStack.trim(),
      ...(service ? { service } : {}),
      ...(source ? { source } : {}),
    },
  }
}
