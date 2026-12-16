import { assert } from "jsr:@std/assert@^1.0.0"
import { HOME_DESCRIPTION, META_DESCRIPTION_MAX } from "./home.ts"

Deno.test("the home meta description fits a search result", () => {
  assert(
    HOME_DESCRIPTION.length <= META_DESCRIPTION_MAX,
    `${HOME_DESCRIPTION.length} characters, expected <= ${META_DESCRIPTION_MAX}: "${HOME_DESCRIPTION}"`,
  )
})
