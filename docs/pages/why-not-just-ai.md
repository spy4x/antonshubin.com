# Why not just AI page

`routes/why-not-just-ai.tsx` (#486) answers "why hire me instead of an AI
subscription?" in the project page's frame: the question as the `<h1>`, the
lead, a sticky "The short answer" `FactCard` (AI tools, the four prices through
`priceLabel()`, one `proof()` line with the `upwork-profile` note, Book and the
brief), then "When a subscription is enough" (ending on `ENOUGH_POST`, one link
to the post "Do you need a developer if AI can build your app?" and its quiz),
the library's `ComparisonTable`, "Will you just run Claude and bill me for it?"
with two figures linked to their posts, "Already built it with AI?", three
projects with `StatusMark`, five questions (also the `FAQPage`; hourly billing
while the agents work is #516) and `ClosingBand` with the ownership and bug-fix
promises, since the last answer already gives the refund and the first
milestone. `lib/why-not-just-ai.ts` holds the wording; promises come through
`promise()`. The comparison table says "Checked on" `COMPARISON_CHECKED_ON`;
bump it when a row changes. No sentence on the site says Anton reviews every
change himself: a reviewer agent does, and he reviews the code and the agents'
sessions weekly (`WEEKLY_AUDIT`). The footer's Site group alone lists it
(`lib/nav.ts`'s `WHY_NOT_JUST_AI`), not the rail or the More sheet. The home
page's "Why not just use AI?" section links it with `HOME_AI_LINK_LABEL`. In the
page body, `WHY_NOT_JUST_AI_PROMPT` and `WHY_NOT_JUST_AI_LINK_LABEL` link it
from `/catalog` (under the services), `/how-i-work`'s AI paragraph and the
service pages in `WHY_NOT_JUST_AI_SERVICES` (the SaaS MVP and Fractional CTO
pages, under "Who this is for"). The /how-i-work pricing answer links straight
to the hourly question (`#faq-hourly-while-ai-works`, "How hourly billing works
with AI"). `test/why-not-just-ai.test.ts` checks the built page.
