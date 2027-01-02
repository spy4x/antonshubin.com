// The events Umami's own tracker cannot see on this website (docs/analytics.md). `_app.tsx` loads
// this file after the tracker, only when analytics is on. Without the tracker it sends nothing, and
// the page never depends on it: every link, form and video works without JavaScript.
;(() => {
  const track = (name, data) => {
    try {
      globalThis.umami?.track(name, data)
    } catch {
      // Analytics never breaks the page.
    }
  }
  // Where on the page: in the content, the nearest element with an id; else the site's header or
  // footer.
  const from = (element) => {
    if (element.closest("main")) return element.closest("[id]:not(main)")?.id ?? "page"
    return element.closest("footer") ? "footer" : element.closest("header") ? "header" : "page"
  }

  // Events a page sends by being shown: the 404 page, a finished newsletter step. Only on a fresh
  // navigation: a reload or a back/forward visit would count the same step again.
  addEventListener("load", () => {
    if (performance.getEntriesByType("navigation")[0]?.type !== "navigate") return
    for (const element of document.querySelectorAll("[data-analytics-view]")) {
      track(element.dataset.analyticsView, { path: location.pathname })
    }
  })

  // A press that plays something in place, such as the hero's demo video (`data-analytics-press`):
  // a click, or Space on the focused control. Enter on a link arrives as a click.
  const pressed = (element) => {
    const control = element instanceof Element ? element.closest("[data-analytics-press]") : null
    if (control) {
      const { analyticsPress, analyticsItem: item, analyticsPlace: place } = control.dataset
      track(analyticsPress, { from: from(control), item, place })
    }
    return control
  }
  document.addEventListener("keydown", (event) => {
    if (event.key === " " && !event.repeat) pressed(event.target)
  }, true)

  // The name `outbound` gives a site: a readable one for the profiles, a subdomain of this site by
  // its own label, any other host without `www.`. Null for a link that stays on this site.
  const names = {
    "github.com": "github",
    "upwork.com": "upwork",
    "youtube.com": "youtube",
    "youtu.be": "youtube",
    "t.me": "telegram",
    "neatsoft.dev": "neatsoft",
    "linkedin.com": "linkedin",
    "x.com": "x",
    "twitter.com": "x",
    "dev.to": "devto",
    "jsr.io": "jsr",
    "npmjs.com": "npm",
  }
  const outboundTo = (url) => {
    if (url.protocol === "mailto:") return "email"
    if (!/^https?:$/.test(url.protocol) || url.origin === location.origin) return null
    const host = url.hostname.replace(/^www\./, "")
    if (host === "antonshubin.com") return null
    return host.endsWith(".antonshubin.com") ? host.split(".")[0] : names[host] ?? host
  }

  // A link to another site that names no event of its own, such as the footer's, which the shared
  // component draws. Links inside `data-umami-event` are Umami's to count, and links inside
  // `data-analytics-own` send their own event from code.
  document.addEventListener("click", (event) => {
    if (pressed(event.target)) return
    const link = event.target instanceof Element ? event.target.closest("a[href]") : null
    if (!link || link.closest("[data-umami-event], [data-analytics-own]")) return
    const to = outboundTo(new URL(link.href, location.href))
    if (to) track("outbound", { to })
  }, true)

  // A form the shared components draw: the event names the wrapper, the property one field.
  document.addEventListener("submit", (event) => {
    const form = event.target
    const wrapper = form instanceof Element ? form.closest("[data-analytics-submit]") : null
    if (!wrapper) return
    const field = wrapper.dataset.analyticsField
    const value = field ? form.elements.namedItem(field)?.value : undefined
    track(wrapper.dataset.analyticsSubmit, field ? { [field]: value } : undefined)
  }, true)

  // A video: the first play, each quarter watched once, and the end.
  for (const video of document.querySelectorAll("video[data-analytics-video]")) {
    const name = video.dataset.analyticsVideo
    const sent = new Set()
    const once = (key, event, data) => {
      if (sent.has(key)) return
      sent.add(key)
      track(event, data)
    }
    video.addEventListener("play", () => once("play", `${name}-play`))
    video.addEventListener("timeupdate", () => {
      if (!video.duration) return
      const watched = (video.currentTime / video.duration) * 100
      for (const percent of [25, 50, 75, 100]) {
        if (watched >= percent) once(percent, `${name}-progress`, { percent })
      }
    })
    video.addEventListener("ended", () => {
      once(100, `${name}-progress`, { percent: 100 })
      track(`${name}-ended`)
    })
  }
})()
