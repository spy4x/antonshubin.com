// /privacy says only what the code proves (#301): its line on embedded
// videos matches how the pages load them (#562), and it says what the server
// logs, where the calendar loads and nothing about GitHub (#1093). A brief is
// saved to a file before it is mailed, and never logged (#1087).
import { assert } from "jsr:@std/assert@^1.0.0"
import { startSite } from "./harness.ts"
import { visibleText } from "./html.ts"

Deno.test("/privacy matches what the site does with videos, its log and the calendar", async (t) => {
  const site = await startSite()
  try {
    const html = await site.html("/privacy")
    const privacy = visibleText(html)

    await t.step(
      "says a blog post's video loads when you scroll to it, as the lazy iframe does",
      async () => {
        assert(
          privacy.includes("loads it from YouTube when you scroll to it"),
          "the blog video line is gone",
        )
        assert(!privacy.includes("as the page opens"), "says it loads on open")
        const post = await site.html(
          "/blog/the-importance-of-code-formatting-with-prettier",
        )
        const iframe = post.match(/<iframe\b[^>]*youtube\.com[^>]*>/)
        assert(iframe, "the post has no YouTube iframe")
        assert(iframe[0].includes('loading="lazy"'), iframe[0])
      },
    )

    await t.step(
      "says the log holds your network address and how long it is kept",
      () => {
        for (
          const fact of [
            "The line holds your network address",
            "The server's log has no fixed time limit",
            "once it reaches about 500 MB. At the moment that is about three weeks",
            "When a page fails, the site also writes a line",
            "That line does not hold your network address",
          ]
        ) assert(privacy.includes(fact), `missing: ${fact}`)
      },
    )

    await t.step("says a brief is saved before it is mailed", () => {
      for (
        const fact of [
          "The site first saves them to a file on the server",
          "deletes the file once my mail server has accepted the mail",
          "the file stays and the site keeps trying",
          "The site's log does not record your answers",
        ]
      ) assert(privacy.includes(fact), `missing: ${fact}`)
    })

    await t.step("does not mention GitHub", () => {
      // The page's own text: the footer around it links to GitHub.
      const main = html.match(/<main\b[\s\S]*<\/main>/)
      assert(main, "no <main>")
      assert(!/github/i.test(visibleText(main[0])), "mentions GitHub")
    })

    await t.step(
      "names the Contact page, mig and the home page's brief form for the calendar",
      () => {
        for (
          const place of [
            "The Contact page embeds the booking calendar",
            'my tool mig loads the same calendar when you press "Load my calendar here"',
            "the brief form on the home page loads it once your brief is sent",
          ]
        ) assert(privacy.includes(place), `missing: ${place}`)
      },
    )

    await t.step("says the email address is not stored yet", () => {
      assert(!privacy.includes("stores nothing"), 'says "stores nothing"')
      assert(
        privacy.includes("The site does not store your email address yet"),
        "does not say the address is not stored yet",
      )
    })

    await t.step("says how long the log is kept with the other rules", () => {
      const from = privacy.indexOf("How long things are kept")
      const to = privacy.indexOf("Analytics and cookies")
      assert(from !== -1 && to !== -1, "a heading is gone")
      assert(
        privacy.slice(from, to).includes(
          "The server's log has no fixed time limit",
        ),
        "the log's time limit is not under How long things are kept",
      )
    })

    await t.step("says network address means IP address at first use", () => {
      const first = privacy.indexOf("network address")
      assert(first !== -1, 'no "network address"')
      assert(
        first === privacy.indexOf("network address (IP address)"),
        "the first use does not say IP address",
      )
    })
  } finally {
    await site.stop()
  }
})
