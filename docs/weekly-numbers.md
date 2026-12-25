# Weekly numbers

`scripts/weekly-numbers.ts` (`deno task weekly-numbers`) builds a markdown
report — from Umami: visitors, visits, pageviews, conversions and the conversion
rate, the goals, every event, Book clicks by place, posts read to the end, top
pages, referrers and campaigns, answer-engine visitors; stars per repo from
GitHub; subscribers and views from YouTube. It is meant to run every Sunday from
a Woodpecker cron, defined as the `weekly-numbers` step in
`.woodpecker/woodpecker.yml`.

Where the report goes depends on the `CI` environment variable:

- **`CI` set** (Woodpecker sets it): the log gets one line naming the period's
  end date and the number of pushes, then one line per push with its outcome.
  NTFY gets the short summary followed by the whole report, warnings included.
- **`CI` unset or empty** (a local run): the report and its warnings are
  printed, and NTFY gets the short summary only.

Each data source is independent and optional: if its env vars are missing, that
source is skipped with a warning in the report instead of failing the whole run.
This is a reporting script, so it follows the repo's fail-open rule for
non-critical external calls — a broken YouTube key should not stop the Umami and
GitHub numbers from going out.

## What the Umami part shows

Every Umami number except the two 30-day sections stands beside the same figure
for the 7 days before. Visits, visitors and pageviews come from `/stats`, whose
`comparison` object already holds the previous period; every other section asks
for both weeks. The event names are the ones in `docs/analytics.md`.

- **Last 7 days**: visitors, visits, pageviews, conversions (`brief-sent` plus
  `call-booked`) and the conversion rate (conversions ÷ visitors, one decimal,
  "—" when there were no visitors).
- **Goals**: `book`, `brief-sent`, `call-booked`, `newsletter-signup` and
  `post-read`, each listed even at zero.
- **Every event**: all of them, not only the top ten; an event seen only in the
  previous week is listed with 0 this week.
- **Book clicks by place** and **posts read to the end**: the `book` event by
  its `place` property and `post-read` by its `item` (the post slug), from
  Umami's event-data values endpoint.
- **Pages not found**: the addresses that showed the not-found page, counted
  from the `not-found` events in Umami's event list (`/events`, at most 100 a
  week). An address that keeps appearing is a broken link or an old URL that
  needs an entry in `lib/redirects.ts`.
- **Top pages, referrers and campaigns**: the top ten of this week.
- **Answer engines**: visitors referred by `chatgpt.com`, `perplexity.ai`,
  `claude.ai`, `gemini.google.com` or `copilot.microsoft.com` (or a subdomain),
  and visitors tagged `utm_source=chatgpt.com`, which ChatGPT adds to links it
  cites. The first row is all engines together; one ChatGPT visit can carry both
  its referrer and its tag, so ChatGPT adds the larger of the two, never their
  sum. Many engines send no referrer, so the row is a floor, not a count.
- **What brought conversions (30 days)**: Umami's Attribution for `brief-sent`
  and `call-booked`, by first and by last click: how many visitors converted
  ("all"), then the top five referrers and campaigns. Umami leaves direct visits
  and links from this site out of the referrer list, so the referrer rows need
  not add up to "all".
- **Journeys from the home page (30 days)**: the ten most common paths starting
  at `/`. A step is a page or an event a page sent. A path shows its first five
  steps and ends in "…" when it goes on, or in "(left)" where the visit ended;
  the script asks Umami for seven steps, its maximum, because Umami pads shorter
  requests with the same empty value that marks a visit's end. Umami merges a
  step repeated back to back, so a shorter path with neither mark stayed on its
  last step for the rest of its seven. Umami's Attribution and Journeys pages
  cannot save their settings, so these sections are where the two reports live.

Until 2026-10-14 the report opens with a line saying the event names changed on
2026-09-30, so week-over-week event and goal comparisons are not meaningful yet
(`EVENT_RENAME_DATE` in the script).

The summary holds only visitors, conversions and the conversion rate, each as
"previous week → this week". A message over 4096 bytes (ntfy's default limit) is
sent as several pushes in order, titled `Weekly numbers (1/2)` and so on, split
before a section heading where one fits, else at a line end. Every request
(Umami, GitHub, YouTube, NTFY) has a 10-second timeout, and a section whose call
fails shows a warning (for GitHub, an error in the repo's row) instead of its
numbers. Those messages leave request addresses out.

## When a run fails

A push that is configured but not taken (refused, unreachable or timed out) ends
the run with exit 1, so the `weekly-numbers` step goes red. So does any other
crash of the step. The other parts of a split message are still sent. The
`notify-weekly-numbers` step then pushes the pipeline's link to NTFY, titled
`antonshubin.com: weekly numbers failed`. It is a second attempt to the same
topic, so an NTFY outage that outlasts the run shows only as the red pipeline.

## Campaigns

The "top campaigns" section lists the week's `utm_campaign` values by visitors,
from Umami's metrics endpoint with `type=utmCampaign`. The self-hosted instance
runs Umami 3 or newer (its image pins `:latest`), where that type exists; its
count is distinct sessions, which Umami's own UI labels visitors. Umami 3
renamed the page metric from `url` to `path` and answers `url` with a 400, so
the top-pages section asks for `path`. How links get tagged, and how often the
campaign numbers are reviewed, is in `docs/utm.md`.

## Env vars

| Variable             | Where the value comes from                                              |
| -------------------- | ----------------------------------------------------------------------- |
| `UMAMI_API_URL`      | The Umami instance's API base (e.g. `https://stats.antonshubin.com`)    |
| `UMAMI_API_TOKEN`    | Umami → Settings → API keys (a token with read access to the site)      |
| `UMAMI_ID`           | Already used by the site's tracking snippet — the same Umami website id |
| `GITHUB_REPOS`       | Comma-separated `owner/repo` list, e.g. `spy4x/rostok,spy4x/mig`        |
| `YOUTUBE_API_KEY`    | Google Cloud Console → a YouTube Data API v3 key                        |
| `YOUTUBE_CHANNEL_ID` | The channel's id, from YouTube Studio → Settings → Channel → Advanced   |
| `NTFY_URL`           | The NTFY server's base URL (e.g. `https://ntfy.sh` or self-hosted)      |
| `NTFY_TOPIC`         | The topic to push to                                                    |
| `NTFY_TOKEN`         | Access token that may publish to the topic                              |

All of these are in `.env.example` as empty placeholders.

## One-time Woodpecker setup (cannot be done from this repo)

`.woodpecker/woodpecker.yml` only defines what the `weekly-numbers` step runs
and which event triggers it (`event: cron`, `cron: weekly-numbers`). Two things
live in Woodpecker's own configuration, not in this repo, and have to be set
once by hand:

1. **The cron trigger itself** — Woodpecker → this repo → Cron → Add cron job,
   name `weekly-numbers`, schedule `0 9 * * 0` (Sunday, 09:00, per issue #124;
   see `docs/utm.md`'s review cadence for how the campaign numbers are read),
   branch `main`.
2. **The secrets** referenced by the step's `from_secret` entries — Woodpecker →
   this repo → Secrets: `umami_api_url`, `umami_api_token`, `umami_id`,
   `weekly_numbers_github_repos`, `youtube_api_key`, `youtube_channel_id`,
   `ntfy_url`, `ntfy_topic`, `ntfy_token`. Same values as the table above.
