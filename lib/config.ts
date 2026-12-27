import { crossOriginPreconnect } from "./preconnect.ts"
import { COMPANY_LINE } from "./company.ts"
export const DOMAIN = Deno.env.get("DOMAIN") || "antonshubin.com"
export const BASE_URL = DOMAIN.startsWith("https://")
  ? DOMAIN
  : `https://${DOMAIN}`
export const SCHEDULE_URL = Deno.env.get("SCHEDULE_URL") || ""
/** Shown after `LOCATION` in the footer (#293); Singapore is UTC+8. */
export const TIMEZONE_LABEL = "UTC+8"
/**
 * Anton's public location (#294; owner-voice skill, "Where I live"): the
 * About page, the Person JSON-LD's `homeLocation` and both llms files read
 * it, so a move changes one line.
 * Change `TIMEZONE_LABEL` with it.
 */
export const LOCATION = "Singapore"
export const UPWORK_URL = Deno.env.get("UPWORK_URL") ||
  "https://www.upwork.com/freelancers/ashubin"
export const UMAMI_URL = Deno.env.get("UMAMI_URL") || ""
export const UMAMI_ID = Deno.env.get("UMAMI_ID") || ""
/** The CIDR ranges in a comma-separated list; `undefined` when it has none. */
export function parseTrustedProxies(
  raw: string | undefined,
): string[] | undefined {
  const ranges = (raw ?? "").split(",").map((s) => s.trim()).filter(Boolean)
  return ranges.length ? ranges : undefined
}
/**
 * The proxies whose `X-Real-IP` the app believes (env `TRUSTED_PROXIES`,
 * comma-separated CIDRs): in production Traefik's fixed address on the `proxy`
 * network (`compose.yml`). Unset or empty means `undefined`, which trusts
 * `X-Real-IP` from any peer: the dev server and the tests run without Traefik.
 */
export const TRUSTED_PROXIES = parseTrustedProxies(
  Deno.env.get("TRUSTED_PROXIES"),
)
/**
 * Origin (scheme + host) of the Umami script URL, for `<link rel="preconnect">`
 * and `dns-prefetch` — but only when it is genuinely cross-origin.
 *
 * Empty when analytics is disabled, when UMAMI_URL is relative (no parseable
 * origin), or when the script is served from our own origin. The latter is the
 * current production setup: #66 moved Umami behind the `/umami/` Traefik proxy
 * on the main domain, and preconnecting to the origin already serving the
 * document is a no-op the browser discards.
 */
export const UMAMI_PRECONNECT_ORIGIN = crossOriginPreconnect(
  UMAMI_URL,
  BASE_URL,
)

/**
 * Secret key for signing unsubscribe links (#177). Read at call time, not at
 * module load: the rest of the site boots fine without it, so only the code
 * path that actually needs a token (building or verifying one) should fail,
 * and only when it's called. Throws instead of falling back to an empty or
 * short secret — a weak or missing key would make tokens guessable or
 * trivially forgeable.
 *
 * The rule is the ts-libs signed payload codec's (#233), so a secret this
 * accepts never makes the codec throw later: printable ASCII only, and at
 * least 32 characters once surrounding whitespace is trimmed. The secret
 * itself is used untrimmed, as it always was, so existing links still verify.
 */
export function getUnsubscribeSecret(): string {
  const secret = Deno.env.get("UNSUBSCRIBE_SECRET") || ""
  if (!isUsableSecret(secret.trim())) {
    throw new Error(
      "UNSUBSCRIBE_SECRET is not set, shorter than 32 characters, or not " +
        "printable ASCII. Generate one with `openssl rand -base64 48` " +
        "(see .env.example).",
    )
  }
  return secret
}

/** The rule of {@link getUnsubscribeSecret}, for a trimmed secret. */
function isUsableSecret(trimmed: string): boolean {
  return trimmed.length >= 32 && /^[\x20-\x7e]+$/.test(trimmed)
}

/**
 * The secrets `UNSUBSCRIBE_SECRET` held before (#1099), newest first, from the
 * optional comma-separated env `UNSUBSCRIBE_SECRETS_PREVIOUS`, so links in mail
 * already sent keep working after a change (docs/newsletter.md "Changing the
 * secret"). Read at call time. Throws on an item that breaks the current
 * secret's rule, without showing it.
 */
export function getPreviousUnsubscribeSecrets(
  raw: string = Deno.env.get("UNSUBSCRIBE_SECRETS_PREVIOUS") ?? "",
): string[] {
  const secrets = raw.split(",").map((s) => s.trim()).filter(Boolean)
  if (!secrets.every(isUsableSecret)) {
    throw new Error(
      "UNSUBSCRIBE_SECRETS_PREVIOUS holds a secret that is shorter than 32 " +
        "characters or not printable ASCII (see .env.example).",
    )
  }
  return secrets
}

export const CONTACT_EMAIL = Deno.env.get("CONTACT_EMAIL") || ""
export const SMTP_HOST = Deno.env.get("SMTP_HOST") || ""
export const SMTP_PORT = parseInt(Deno.env.get("SMTP_PORT") || "587")
export const SMTP_FROM = Deno.env.get("SMTP_FROM") || ""
export const SMTP_USERNAME = Deno.env.get("SMTP_USERNAME") || ""
export const SMTP_PASSWORD = Deno.env.get("SMTP_PASSWORD") || ""
/**
 * The invoices sentence (#293): the footer, `/book` and `/about` show
 * it.
 */
export const INVOICE_NOTE =
  `Invoices are issued by ${COMPANY_LINE}, where I'm co-founder and CEO.`

/** Anton's X handle, confirmed on 27 Sep 2026 (#193). */
export const X_HANDLE = "@spy4x"
