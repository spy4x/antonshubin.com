import { Hono, type MiddlewareHandler } from "hono"
import { readJsonBody } from "@spy4x/server/http/bounded-body"
import { createSameOriginMutationGuard } from "@spy4x/server/http/same-origin"
import { createStoreLimiter, type RateLimitStore } from "@spy4x/platform/rate-limit"
import {
  createRateLimitMiddleware,
  serveRemoteAddr,
  userThenIp,
} from "@spy4x/platform/rate-limit/hono"
import { isUuid } from "@spy4x/platform/universal/uuid"
import { type Brief, validateBrief } from "@domain/briefs"
import type { BriefAlerts } from "@server/briefs/alerts.ts"
import type { APIContext } from "../_types.ts"
import { errorResponse } from "../services/error-response.ts"

/**
 * The website takes 64 KiB from the visitor; the service's title and the submission id it adds fit
 * in the rest.
 */
export const BRIEF_MAX_BYTES = 65 * 1024

/** Briefs one client may send per hour. A refused one is not counted. */
export const BRIEFS_PER_HOUR = 3

export const BRIEF_BAD_SUBMISSION = `Invalid submission ID`
export const BRIEF_NOT_SENT = `Your brief could not be sent.`

export interface BriefsRouteDependencies {
  /** The app's own address, as `config.webAppUrl`. */
  webAppUrl: string
  /** The store of the hourly limit. */
  limitStore: RateLimitStore
  /** Stores the brief and queues its mail; the same brief under the same id only once a day. */
  take: (brief: Brief, submissionId?: string) => Promise<void>
  alerts: BriefAlerts
  /** Gets one fixed line when a brief could not be stored. */
  log: (line: string) => void
}

interface BriefContext extends APIContext {
  Variables: APIContext[`Variables`] & { brief: Brief; submissionId?: string }
}

/**
 * `POST /api/briefs`: a project brief from the website, as `{ name, email, techStack, service?,
 * source?, sourceOther?, _website, _elapsed?, submissionId? }`. It answers 200 once the brief is
 * stored, so a visitor is never told it arrived before it is safe; the worker mails it.
 *
 * A refused brief gets 400 with the sentence the form shows and spends none of the client's three
 * tries an hour; past them the answer is 429 with `Retry-After`. A brief that cannot be stored gets
 * 503 and the owner an alert. Neither that alert nor the log holds anything of the brief.
 */
export function createBriefsRoute(deps: BriefsRouteDependencies): Hono<BriefContext> {
  const sameOrigin = createSameOriginMutationGuard<BriefContext>({
    expectedOrigin: new URL(deps.webAppUrl).origin,
    requireSessionCookie: false,
  })
  const readBrief: MiddlewareHandler<BriefContext> = async (c, next) => {
    const body = await readJsonBody(c, { maxBytes: BRIEF_MAX_BYTES })
    const checked = validateBrief(body)
    if (!checked.ok) return errorResponse(c, `bad_request`, { message: checked.error })
    const posted = (body as { submissionId?: unknown }).submissionId
    const submissionId = typeof posted === `string` ? posted.toLowerCase() : posted
    if (submissionId !== undefined && !isUuid(submissionId)) {
      return errorResponse(c, `bad_request`, { message: BRIEF_BAD_SUBMISSION })
    }
    c.set(`brief`, checked.brief)
    c.set(`submissionId`, submissionId)
    await next()
  }
  const limit = createRateLimitMiddleware<BriefContext>(
    createStoreLimiter(deps.limitStore, { windowMs: 60 * 60_000, limit: BRIEFS_PER_HOUR }),
    {
      remoteAddr: serveRemoteAddr,
      keyResolver: userThenIp<BriefContext>(() => undefined, { trustedProxy: `x-real-ip` }),
      keyPrefix: `brief:`,
    },
  )
  return new Hono<BriefContext>().post(`/`, sameOrigin, readBrief, limit, async (c) => {
    try {
      await deps.take(c.get(`brief`), c.get(`submissionId`))
    } catch {
      // The error is not logged: a database's message can quote the row.
      deps.log(`error: a project brief could not be stored`)
      void deps.alerts.send(
        `lost`,
        `A brief was lost`,
        `A brief could not be stored. The visitor was told it failed. See the API's log.`,
      )
      return errorResponse(c, `internal`, { message: BRIEF_NOT_SENT, status: 503 })
    }
    return c.json({ ok: true })
  })
}
