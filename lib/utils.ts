import { createDefine } from "fresh"
import type { EmailTrace } from "@spy4x/email/message"

// This specifies the type of "ctx.state" which is used to share
// data among middlewares, layouts and routes.
export interface State {
  /** The request's id and visitor address, on the routes that send mail
   * (`lib/request-trace.ts`). */
  trace?: EmailTrace
}

export const define = createDefine<State>()
