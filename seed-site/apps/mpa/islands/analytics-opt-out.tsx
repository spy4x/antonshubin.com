import { useEffect, useState } from "preact/hooks"
import { Button } from "@spy4x/preact-ui/button"

/**
 * The local-storage key Umami's tracker checks before every page view and event: while it holds
 * any value, the tracker sends nothing from this browser.
 */
export const ANALYTICS_OPT_OUT_KEY = `umami.disabled`

/** Whether this browser has switched the counting off; false when storage is blocked. */
function optedOut(): boolean {
  try {
    return Boolean(localStorage.getItem(ANALYTICS_OPT_OUT_KEY))
  } catch {
    return false
  }
}

/** Switches the counting off or on for this browser; false when the browser refused to store it. */
export function setOptOut(
  off: boolean,
  storage?: Pick<Storage, `setItem` | `removeItem`>,
): boolean {
  try {
    const store = storage ?? localStorage
    if (off) store.setItem(ANALYTICS_OPT_OUT_KEY, `1`)
    else store.removeItem(ANALYTICS_OPT_OUT_KEY)
    return true
  } catch {
    return false
  }
}

/**
 * The privacy page's switch for Umami in this browser. The stored choice is read after
 * hydration, so the server renders the "counted" state for everyone.
 */
export default function AnalyticsOptOut() {
  const [off, setOff] = useState(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => setOff(optedOut()), [])

  const toggle = () => {
    const saved = setOptOut(!off)
    setFailed(!saved)
    if (saved) setOff(!off)
  }

  return (
    <div data-analytics-opt-out class="flex flex-col items-start gap-3">
      <Button variant="outline" onClick={toggle}>
        {off ? `Count my visits again` : `Stop counting my visits`}
      </Button>
      <p role="status">
        {failed
          ? `This browser refused to save the choice, so nothing changed.`
          : off
          ? `Visits from this browser are not counted.`
          : `Visits from this browser are counted.`}
      </p>
    </div>
  )
}
