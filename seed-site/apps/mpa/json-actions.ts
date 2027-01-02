/**
 * The two forms that post JSON and read JSON back: the project brief (`/api/lead`) and the
 * newsletter form of the site this one replaced (`/api/subscribe`), which a tab opened before the
 * switch still posts to. They keep that site's addresses and answers: `{ ok: true }`, or
 * `{ error }` with a sentence the form shows.
 */
import {
  BodyReadTimeoutError,
  PayloadTooLargeError,
  readBoundedJson,
} from "@spy4x/net/bounded-body"
import { parseBareAddress } from "@spy4x/email/address"
import { HONEYPOT_FIELD_NAME } from "@spy4x/platform/universal/honeypot"
import { isRecord } from "@spy4x/platform/universal/is-record"
import { BOT_CHECK_FIELD } from "@domain/identity"
import { DEFAULT_SUBSCRIBER_LIST } from "@domain/subscribers"
import { type ApiAnswer, errorMessage } from "./api.ts"
import { leadService } from "./content/home.ts"
import { define } from "./utils.ts"

/** A brief's description is free text of at most 10,000 characters. */
const LEAD_MAX_BYTES = 64 * 1024

/** An address, the honeypot and a ticket. */
const SUBSCRIBE_MAX_BYTES = 4 * 1024

/** How old the API wants a form ticket to be (two seconds), and a little more. */
const TICKET_WAIT_MS = 2_100

const LEAD_NOT_SENT = `Your brief could not be sent.`
const BAD_ADDRESS = `Valid email is required`

const refuse = (status: number, error: string, headers?: HeadersInit) =>
  Response.json({ error }, { status, headers })

/** The posted object, or the answer to a body that is too large, too slow or not one. */
async function readAction(
  request: Request,
  maxBytes: number,
  invalid: string,
): Promise<Record<string, unknown> | Response> {
  try {
    const body = await readBoundedJson(request, { maxBytes })
    return isRecord(body) ? body : refuse(400, `Invalid request body`)
  } catch (error) {
    // The rest of a refused body is still on its way, so the connection cannot be used again.
    if (error instanceof PayloadTooLargeError) {
      return refuse(413, `Request body too large`, { connection: `close` })
    }
    if (error instanceof BodyReadTimeoutError) return refuse(408, `Request body timed out`)
    return refuse(400, invalid)
  }
}

const tooMany = ({ retryAfter }: ApiAnswer) =>
  refuse(
    429,
    `Too many requests. Try again later.`,
    retryAfter === undefined ? undefined : { "retry-after": retryAfter },
  )

/**
 * `POST /api/lead` takes a project brief. `Idempotency-Key`, a UUID the form keeps while its draft
 * stays the same, lets a retry reach the owner once. 200 means the brief is stored; 504 that the
 * API did not answer in time, so the brief may have been stored, and the form says it does not know.
 */
export const leadHandlers = define.handlers({
  async POST(ctx) {
    const body = await readAction(ctx.req, LEAD_MAX_BYTES, `Invalid JSON body`)
    if (body instanceof Response) return body
    const answer = await ctx.state.api.call(`POST`, `/api/briefs`, {
      name: body.name,
      email: body.email,
      techStack: body.techStack,
      service: leadService(body.service),
      source: body.source,
      sourceOther: body.sourceOther,
      _website: body._website,
      _elapsed: body._elapsed,
      submissionId: ctx.req.headers.get(`idempotency-key`) ?? undefined,
    })
    if (answer.status === 200) return Response.json({ ok: true })
    if (answer.status === 400) return refuse(400, errorMessage(answer, `Invalid request`))
    if (answer.status === 429) return tooMany(answer)
    return refuse(answer.status === 504 ? 504 : 503, LEAD_NOT_SENT)
  },
})

/**
 * `POST /api/subscribe` asks for a confirm link. The API mails one only for a form ticket two
 * seconds old, and the old form has none: this gets one and waits, so an `ok` is never said for a
 * mail that will not be sent. `wait` is replaced by tests.
 */
export function createOldSubscribeHandlers(
  wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
) {
  return define.handlers({
    async POST(ctx) {
      const body = await readAction(ctx.req, SUBSCRIBE_MAX_BYTES, `Invalid JSON`)
      if (body instanceof Response) return body
      const email = typeof body.email === `string` ? parseBareAddress(body.email) : null
      if (body[HONEYPOT_FIELD_NAME] !== `` || email === null) return refuse(400, BAD_ADDRESS)
      const { api } = ctx.state
      const issued = await api.call(`GET`, `/api/subscribers/ticket`)
      if (issued.status === 429) return tooMany(issued)
      if (issued.status !== 200 || !isRecord(issued.body)) {
        return refuse(500, `Server misconfigured`)
      }
      await wait(TICKET_WAIT_MS)
      const answer = await api.call(`POST`, `/api/subscribers`, {
        email,
        list: DEFAULT_SUBSCRIBER_LIST,
        ticket: issued.body.ticket,
        [HONEYPOT_FIELD_NAME]: ``,
        [BOT_CHECK_FIELD]: body[BOT_CHECK_FIELD],
      })
      if (answer.status === 202) return Response.json({ ok: true })
      if (answer.status === 400) return refuse(400, errorMessage(answer, BAD_ADDRESS))
      if (answer.status === 429) return tooMany(answer)
      return refuse(500, `Server misconfigured`)
    },
  })
}
