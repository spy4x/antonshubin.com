/** The notes specs' test user: signs it up, signs it in and cleans it up. */
import { type APIRequestContext, type Page } from "@playwright/test"
import { expect } from "./stack.ts"
import { signIn } from "./app.ts"
import { signUpWithCode } from "./sign-up.ts"

export const apiBase = "http://app.localhost"
export const headers = { origin: apiBase, "sec-fetch-site": "same-origin" }
const password = "Passw0rd!"

export async function cleanup(request: APIRequestContext, email: string): Promise<void> {
  const response = await request.post(`${apiBase}/api/test/cleanup-user`, {
    data: { login: email },
  })
  expect.soft(response.status(), await response.text()).toBe(200)
}

export async function signUp(request: APIRequestContext, email: string): Promise<void> {
  const response = await signUpWithCode(request, `${apiBase}/api/auth/password/sign-up`, {
    headers,
    data: { email, password },
  })
  expect(response.ok(), await response.text()).toBe(true)
}

export async function signInOnline(page: Page, email: string): Promise<void> {
  await signIn(page, email, password)
  await expect(page.locator("[data-e2e=shell-ws-status]")).toHaveText("Online")
}
