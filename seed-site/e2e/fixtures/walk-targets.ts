import { SITE_PAGES } from "../../apps/mpa/pages.ts"
import {
  DEFAULT_LANGUAGE,
  SITE_LANGUAGES,
  siteLanguage,
  sitePath,
} from "../../libs/domain/identity/preferences.ts"
import { LANGUAGES, type WalkApp } from "./screen-walk.ts"

/** Resolve addresses and expected HTML languages in Deno, before Playwright opens a page. */
export function walkTargets(app: WalkApp, route: string, served = SITE_LANGUAGES) {
  if (app !== `site`) return LANGUAGES.map((language) => ({ language, route, lang: language }))
  const path = route.split(/[?#]/, 1)[0].replace(/\/$/, ``) || `/`
  const englishOnly = SITE_PAGES.find((page) => page.path === path)?.oneLanguage
  return LANGUAGES.map((language) => {
    const address = englishOnly ? DEFAULT_LANGUAGE : siteLanguage(language, served)
    return {
      language,
      route: address === DEFAULT_LANGUAGE
        ? route
        : sitePath(address, route.replace(/^\/(?=[?#]|$)/, ``)),
      lang: address,
    }
  })
}
