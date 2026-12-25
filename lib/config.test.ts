import {
  assertEquals,
  assertStringIncludes,
  assertThrows,
} from "jsr:@std/assert@^1.0.0"
import { getPreviousUnsubscribeSecrets } from "./config.ts"

const NEWER = "n".repeat(32)
const OLDER = "o".repeat(32)

Deno.test("the earlier secrets are read in order, trimmed and without empty items", () => {
  assertEquals(getPreviousUnsubscribeSecrets(""), [])
  assertEquals(getPreviousUnsubscribeSecrets(" , "), [])
  assertEquals(getPreviousUnsubscribeSecrets(NEWER), [NEWER])
  assertEquals(getPreviousUnsubscribeSecrets(`,${NEWER} ,, ${OLDER},`), [
    NEWER,
    OLDER,
  ])
})

Deno.test("an unusable earlier secret is refused by the variable's name, never showing its value", () => {
  const short = "hunter2"
  const notAscii = "é".repeat(32)
  for (const bad of [short, notAscii]) {
    const error = assertThrows(
      () => getPreviousUnsubscribeSecrets(`${NEWER},${bad}`),
      Error,
    )
    assertStringIncludes(error.message, "UNSUBSCRIBE_SECRETS_PREVIOUS")
    assertEquals(error.message.includes(bad), false, "shows the bad secret")
    assertEquals(error.message.includes(NEWER), false, "shows a good secret")
  }
})
