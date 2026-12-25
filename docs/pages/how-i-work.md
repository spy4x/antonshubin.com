# How I work page

`routes/how-i-work.tsx` (#275) is the project page's frame: "How I work"
(`<h1>`, `lib/how-i-work.ts`'s name, subtitle, title and description), a sticky
card beside the main column (from 1024px; first at 390px) with the pricing rule
(`PRICING_RULE`, said once on the page), the four catalog prices through
`priceLabel()`, Book and "Send a written brief", then "Who this suits"
(`GOOD_FIT`/`NOT_A_FIT`, in Anton's #249 words) with one proof line
(`repeatClientsLine()` and the Job Success figure through `proof()`, with the
`upwork-profile` note), "Five promises" (H2, promises as H3) as
`PromiseTimeline variant="full" layout="stack"`, "How I use AI" (#542: four
short paragraphs, links `/tools/dotfiles`) and the questions, each folded under
its H3 (the library's `FaqList`) with `#faq-<id>` on the answer inside the fold,
so a link to it unfolds the question. Book goes to `/book` and the brief to
`/book#brief` (#272); the page has no calendar embed. `lib/faqs.ts` is the only
copy of the questions (at most `MAX_FAQS`, eight): the page, the `FAQPage`
JSON-LD (joined to the site graph) and `llms-full.txt`'s FAQ section read it,
and answers splice promises through `promise()`. `PromiseTimeline` gained
`layout` (`stack` keeps it vertical at every width) and `links` (a quiet link
under a `full` promise); `ClosingBand` gained `bookHref` (an on-site Book
target). `test/how-i-work.test.ts` checks the built page. The refund answer says
how to ask for it, and "Does my code go to an AI provider?"
(`#faq-ai-and-your-code`, linked from the AI paragraph) says yes without naming
a provider or claiming it doesn't train on the code (Anton, #301): add either
only once Anton confirms it.
