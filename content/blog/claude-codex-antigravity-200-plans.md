---
title: "Claude vs Codex vs Antigravity: what a $200 plan buys"
description: "Claude Ultra (was Max 20x) holds about $2,334 of API usage a week, ChatGPT Pro's Codex a projected $2,227, Google's Antigravity at least $2,236."
tldr:
  - "In API list prices the three $200 plans nearly tie per week: Claude about $2,334, Codex a projected $2,227, Antigravity at least $2,236."
  - "In finished tasks they don't. Codex on Astra gets a projected half of what Claude on Opus 5.5 does, because each task costs about twice as much."
  - "My Codex plan's projected dollars doubled in a week while its projected output tokens fell. Astra's list price is four times Sol's, so don't compare plans in dollars alone."
  - "This measures volume, never quality. The script and the raw data are public, so you can measure your own week."
intro: "I priced every token my agents burned on three $200 plans, expecting a winner. At API prices, Claude, Codex and Antigravity came out nearly level, and then the same dollars turned out to buy a projected half as many finished tasks on Codex."
publishedAt: "2026-12-22"
readTime: 9
coverImage: "/img/blog/claude-codex-antigravity-200-plans/cover.png"
coverAlt: "The Running Away Balloon meme: a figure labelled \"Me\" reaches for a yellow balloon labelled \"A clear winner\", and a big pink figure labelled \"A three-way tie\" holds him back."
coverSize: "720x969"
topic: "ai-mcp"
---

Claude, Codex and Antigravity give you almost the same amount of AI usage for
$200 a month, if you count it at API list prices. A full weekly limit is worth
**about $2,334** on Claude Ultra (called Max 20x until October), **a projected
$2,227** on Codex, which comes with ChatGPT Pro, and **at least $2,236** on
Antigravity with Google AI Ultra.

I expected a winner. I got three vendors who seem to have copied each other's
homework.

The tie ends when you count finished work instead of dollars. Codex on GPT-6.3
Astra gets a projected half of what Claude on Opus 5.5 does. That's the part
that should pick your plan.

## Which $200 plan gives the most usage per week?

By API dollars, it's close to a tie. Here's one full weekly limit of each,
priced as if I had paid for every token:

![Bar chart of API dollars in one full weekly limit: Claude about $2,334, the average of six windows; Antigravity at least $2,236; Codex a projected $2,227](/img/blog/claude-codex-antigravity-200-plans/dollars-per-week.svg "One full weekly limit at API list prices, as of 22 December 2026.")

Don't rank them by that chart. The three bars are closer to each other than my
own Claude weeks are. Antigravity's could be taller, because I never saw where
its limit was. But this week's early projection for it, $2,233, lands in the
same place.

Claude's plan alone would be roughly $10,000 a month of API calls if you drained
it every week. For $200. I don't know how that works for them either.

But API dollars are not work. Every vendor sets its own list prices, and every
vendor decides how big its own limit is. A week ago I ran
[Claude Code vs Antigravity vs Codex on ten real GitHub issues](/blog/claude-code-vs-antigravity-vs-codex)
and learned what one finished task costs on each: $1.28 with Opus 5.5, $1.25
with Gemini 4 Neon and $2.51 with GPT-6.3 Astra, its own subagents included.
"Finished" means the checks pass and two AI reviewers agree. It was ten small
issues with one run each, so another ten could shift these costs.

Divide one by the other and the tie is gone:

![Bar chart of finished tasks a month: Opus 5.5 on Claude about 7,930; Neon on Antigravity at least 7,781; Astra on Codex a projected 3,858](/img/blog/claude-codex-antigravity-200-plans/tasks-per-month.svg "The same dollars, divided by what one finished task costs.")

So the same dollars buy about half the tasks on Codex, as a projection. For
volume, take Claude with Opus 5.5 or Antigravity with Neon, whichever agent you
like working with.

Two warnings before you cancel anything:

- **These counts are capacity.** You'd need several agents working day and night
  to finish that many tasks. I have several agents, and even they don't.
- **This measures volume, never quality.** Astra wrote the smallest diffs of the
  six models in that test. If small diffs are what you pay for, half the tasks
  may be a fine deal.

The counts differ from the ones in that post because these limits come from
newer weeks. There, Claude's week was worth $2,455, and the Codex figure was a
range built on thinner data.

## How I measured it

Every vendor shows you a percentage. None of them tells you what it's a
percentage of. So I worked backwards:

1. Read the local logs of Claude Code, Codex and Antigravity, and count every
   request once, with its uncached input, cache writes, cached input and output.
2. Price those tokens at each vendor's API list price.
3. Look up how far the plan's weekly meter moved in the same stretch.
4. Divide. If $1,336 of tokens moved the meter by 60%, a full week projects to
   about $2,227.

![The Charlie Conspiracy meme from It's Always Sunny in Philadelphia: a wild-eyed man points at a wall of papers joined by red string, with the caption "Me, explaining how a progress bar becomes dollars"](/img/blog/claude-codex-antigravity-200-plans/charlie.webp "Four steps, one wall of string.")

I read the prices on 22 December 2026, from
[Anthropic](https://platform.claude.com/docs/en/about-claude/pricing),
[OpenAI](https://developers.openai.com/api/docs/pricing) and
[Google](https://cloud.google.com/vertex-ai/generative-ai/pricing). The models
were mostly Claude Opus 5.5, GPT-6.3 Astra and Gemini 4 Neon, with a few of
their siblings. The work was my agents building my own projects.

[The script](https://github.com/spy4x/antonshubin.com/blob/main/scripts/plan-value.ts)
and
[the raw data](https://github.com/spy4x/antonshubin.com/blob/main/content/blog/data/claude-codex-antigravity-200-plans.json)
are on GitHub, with every token count.

## The raw numbers

I pay for two Claude plans, so Claude gets six windows. Two of them ran the full
way from 0 to 100%; the other four are projections. The $2,334 is the average of
all six. I left three more stretches out, because I couldn't match much of their
cost to either plan, and that flatters Claude
([details below](#what-the-numbers-do-not-show)). Even with them in, Claude
stays well ahead of Codex's projection in finished tasks.

<div class="post-cards">

- **Claude plan 1**, API dollars per full week
  - 26 November to 1 December, 1 to 100%: a projected $2,578
  - 1 to 8 December, 0 to 100%: $1,920, measured
  - 16 to 20 December, 13 to 100%: a projected $2,364
- **Claude plan 2**, API dollars per full week
  - 26 November to 1 December, 6 to 100%: a projected $2,485
  - 2 to 8 December, 0 to 100%: $2,433, measured
  - 17 to 22 December, 7 to 77%: a projected $2,227
- **Codex**, API dollars per full week
  - 12 to 14 December, GPT-6.2 Sol, 0 to 49%: a projected $1,026
  - 15 to 19 December, GPT-6.3 Astra, 0 to 32%: a projected $2,227
  - 19 to 22 December, GPT-6.3 Astra, 0 to 60%: a projected $2,227
- **Antigravity**, Gemini models, API dollars per full week
  - 7 to 14 December, the whole week: at least $2,236
  - 14 to 21 December, the whole week: at least $1,638
  - 21 to 22 December, 0 to 12%: a projected $2,233

</div>

Yes, both Astra windows project to the same dollar. That's luck. With a meter
that only shows whole percents, they could easily be $50 apart.

![The Toy Story "X, X everywhere" meme: Buzz Lightyear shows a worried Woody the view, with the captions "Projections" and "Projections everywhere"](/img/blog/claude-codex-antigravity-200-plans/everywhere.webp "Only two of the windows above ran from 0 to 100%.")

Antigravity has a wrinkle of its own. In the first days of the 7 December week,
almost all of it Neon, my usage projected to $2,072 a week. On 14 and 15
December, with nearly half of the cost on Gemini 4 Carbon, it projected to only
$1,193. This week, with no Carbon at all, it's back to a projected $2,233. My
guess is that Carbon drains Antigravity's meter faster than its list price says.
I can't see inside the meter, so a guess is what it stays.

## Why did my Codex number double in a week?

This one puzzled me. On 14 December my Codex plan was worth a projected $1,026 a
week. A few days later, the same plan was worth a projected $2,227.

Did OpenAI double my limit? Look at the tokens. The projected output went down,
from about 13.7 million tokens a week to about 8.6 million in the latest window.
On paper, Codex now writes less and is "worth" twice as much.

![The Sleeping Shaq meme: he sleeps through "Codex's projected tokens fell" and wakes with glowing eyes at "The same plan projects to twice the dollars"](/img/blog/claude-codex-antigravity-200-plans/shaq.webp "The price list moved more than the work did.")

What I saw:

- On 15 December my account moved from GPT-6.2 Sol to GPT-6.3 Astra. Astra's
  list price is four times Sol's.
- The weekly limit was reset early twice, on 15 and 19 December. I didn't ask,
  and I didn't complain.
- The current window burned 60% in under two and a half days.

My guess: OpenAI's meter charges Astra more than Sol, but by less than four
times. So the same limit holds more list-price dollars and fewer tokens. Or
OpenAI resized the limit that week, and I can't tell from here. Either way, the
projected "value" of my plan doubled while its projected output shrank. That's
why I don't trust dollars alone.

## What else do Claude Ultra, ChatGPT Pro and Google AI Ultra include?

I checked these on the live pages on 22 December 2026, except where a line says
otherwise.
[The full lists](/blog/claude-code-vs-antigravity-vs-codex#what-else-comes-with-each-200-plan)
are in the earlier post.

<div class="post-cards">

- **Claude Ultra**, $200 a month ([Claude pricing](https://claude.com/pricing))
  - 10 times Pro's usage every week
  - $200 a month in API credits
  - Called Max 20x until 30 October 2026
    ([changelog](https://claude.com/changelog/ultra-plan)). Today's Max is the
    $100 plan, and Ultra includes everything in it
- **ChatGPT Pro**, the $200 tier
  ([ChatGPT pricing](https://chatgpt.com/pricing))
  - $200 a month in API credits
    ([how they work](https://developers.openai.com/api/docs/guides/chatgpt-api-credits))
  - The most capable Pro model and maximum deep research
  - Faster image creation and early access to new tools
- **Google AI Ultra 20x**, $199.99 a month as listed on 16 December
  ([Google AI plans](https://gemini.google/subscriptions/))
  - 20 times AI Pro's usage limits, and the highest limits in Antigravity
  - YouTube Premium family plan and 30 TB of storage
    ([Google One help](https://support.google.com/googleone/answer/16476748))
  - $100 a month of Google Cloud and Gemini API credits, as listed on 16
    December

</div>

![The Shut Up and Take My Money meme: Fry from Futurama holds out a fistful of cash, with the captions "YouTube Premium for the family?" and "Shut up and take my $200"](/img/blog/claude-codex-antigravity-200-plans/take-my-money.webp "API credits have never made a family this happy.")

None of this is in my numbers. If you already pay for the API, the credits are
real money. If you don't, they're a coupon.

## What the numbers do not show

- **Most of them are projections.** The Claude and Codex meters show whole
  percents, so both ends of a stretch are rounded. That alone puts the latest
  Codex projection anywhere from $2,190 to $2,265.
- **I left three Claude stretches out, and that flatters Claude.** In each, a
  big part of the cost belonged to sessions I couldn't match to either plan, and
  one meter even fell from 68% to 29% on its own. With all nine stretches the
  average would be $1,915.
- **The six I kept have loose ends too.** If every unmatched session in them
  belonged to the plan I was measuring, Claude's average would rise from $2,334
  to $2,464.
- **Some Codex logs are gone.** A rerun of the 12 December window now finds 6%
  less cost than the first count did, so that projected $1,026 is the older,
  fuller reading.
- **It's my workload.** Agents that write code all day and reread the same
  context from cache. A chat-heavy week will drain a meter differently.

And the "at least" on Antigravity is my own fault. I wrote a script that needs
the meter's last reading before the weekly reset. Then I watched two resets go
by without saving one. The logs show no "limit reached" error for a Gemini model
in the 7 December week, so unless Google quietly reset the meter midweek, a full
limit is worth at least what I spent. How much more? Ask the guy who had one
job.

![The UNO Draw 25 meme: a card reads "Save one percentage before the reset or draw 25", and a man labelled "Me" holds a huge hand of cards](/img/blog/claude-codex-antigravity-200-plans/draw-25.webp "Two weekly resets, zero saved readings.")

## Price your own week

Pick your model and type in one week of tokens. You get its price on the API,
and how much of each plan that would use.

Where do the counts come from? [The script](#measure-your-own-week) prints them
per model. Its "input", "cache write", "cache read" and "output" are the four
fields below, and "cache read" is the one called "Cached input". The script
prints whole tokens and the calculator takes millions, so divide by a million:
4,201,880,000 becomes 4,201.88.

It opens on a real week of mine: Opus 5.5 on Claude plan 2, 2 to 8 December.
That's $2,332.86 at list prices, about 100% of Claude's average week, a
projected 105% of Codex's and at most 105% of Antigravity's. Look at the cached
input: 4.2 billion tokens. My agents reread everything, in case the code changed
its mind.

<PlanWeekCalculator />

One honest cent-counter's note. The calculator prices every Claude cache write
at the one-hour rate, the dearer of the two. In my logs some writes were the
cheaper five-minute kind, so the data file says $2,310.09 for the same week. It
also uses OpenAI's ordinary rates, and a GPT prompt over 272,000 tokens costs
more. My longest was about 251,000.

## What I changed after the ten-issue test

Most of these came out of last week's test, before I had the numbers above. No
plan won it outright, so I changed who does which job:

- **Gemini 4 Carbon no longer implements anything.** It cost 4.2 times as much
  as Neon per finished task and scored lower with blind reviewers. I wrote up
  [why the priciest Gemini lost](/blog/neon-hydrogen-carbon-fable-agent-costs).
- **Reviews cross vendors.** Each vendor's AI reviewer liked its own family's
  code more. So whenever I can, Claude's code goes to another vendor's model,
  and the other way round.
- **Every agent has stricter rules against bloat.** No wrapper with a single
  caller, no option nobody asked for, and a full reread of the diff before a
  pull request.
- **Cheap models got a trial week as implementers.** Since 15 December, Gemini 4
  Hydrogen and Sonnet 5.5 write the code, while the bigger models write longer
  briefs with the edge cases spelled out. On 19 December
  [Gemini Helium took Hydrogen's place](/blog/gemini-helium-vs-hydrogen).

![The "I bet he's thinking about other women" meme: a couple lies awake in bed. She thinks "I bet he's thinking about other plans"; he thinks "If the cheap model passes review, was it the model or my brief?"](/img/blog/claude-codex-antigravity-200-plans/other-plans.webp "What keeps me up at night.")

## Measure your own week

Your week won't look like mine. With [Deno](https://deno.com) installed, this
reads your Codex logs and prints your token counts and what your weekly limit is
worth so far:

```sh
git clone https://github.com/spy4x/antonshubin.com
cd antonshubin.com
deno task plan-value --only codex --since 2026-12-15T00:00Z
```

Change the date to the start of your own week. If you keep Codex logs in more
than one folder, name each with `--codex`. I forgot one, and my limit came out
at half its size.

For Claude Code, put `claude` in place of `codex` in that command. Without the
Claude desktop app, your token counts appear under "matched to no plan", and
they are all the calculator needs. What your limit is worth also takes the
weekly percentage, and the script reads that from the app. The counts then cover
only the time between the app's first and last readings. The top of the script
explains the flags.

If you use Antigravity, run `agy usage --json > usage.json` right before the
weekly reset, then pass it with `--only antigravity --agy-usage usage.json`. Set
an alarm. I clearly should have.
