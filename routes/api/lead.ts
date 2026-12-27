import { define } from "../../lib/utils.ts"
import {
  createSubmissionLimiter,
  limitSubmission,
} from "../../lib/rate-limit.ts"
import { validateLead } from "../../lib/lead.ts"
import { leadOutbox } from "../../lib/site-outbox.ts"
import { LEAD_MAX_BYTES, readJsonBody } from "../../lib/request-body.ts"
import { isUuid } from "@spy4x/platform/universal/uuid"

// Three submissions per client per hour; see lib/rate-limit.ts for how the
// client is identified.
const LIMITER = createSubmissionLimiter()

// ── Handler ──────────────────────────────────────────────────────────
export const handler = define.handlers({
  async POST(ctx) {
    const read = await readJsonBody(
      ctx.req,
      LEAD_MAX_BYTES,
      "Invalid JSON body",
    )
    if (!read.ok) {
      return Response.json({ error: read.error }, {
        status: read.status,
        headers: read.headers,
      })
    }
    const result = validateLead(read.value)
    if (!result.ok) {
      return Response.json({ error: result.error }, { status: 400 })
    }
    const key = ctx.req.headers.get("Idempotency-Key")
    const submissionId = key?.length === 36 ? key.toLowerCase() : undefined
    if (key !== null && !isUuid(submissionId)) {
      return Response.json({ error: "Invalid submission ID" }, { status: 400 })
    }
    // After validation, so a refused brief never spends one of the three tries.
    const limited = limitSubmission(LIMITER, ctx.req, ctx.info)
    if (limited) return limited

    const answer = await leadOutbox.deliver(
      result.data,
      ctx.state.trace,
      submissionId,
    )
    return Response.json(answer.body, { status: answer.status })
  },
})
