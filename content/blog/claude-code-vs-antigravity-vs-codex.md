---
title: "Claude Code vs Antigravity vs Codex on 10 real GitHub issues"
seoTitle: "Claude Code vs Antigravity vs Codex: tasks per $200"
description: "Six models, ten real GitHub issues, two AI reviewers. How many finished tasks each $200 plan buys on Claude Code, Antigravity and Codex, with raw data."
tldr:
  - "Per $200 a month, Opus 5.5 (medium) on Claude Code buys 8,340 finished tasks and Neon (medium) on Antigravity a projected 7,416, at $1.28 and $1.25 of API cost each."
  - "Comparing plans in API dollars misleads twice: each vendor sets its own prices and its own limit size. Count finished tasks instead."
  - "Hydrogen (medium) buys the most, a projected 13,633, and misses more edge cases. Carbon (medium) cost 4.2 times Neon per task and scored lowest, so I retired it as an implementer."
  - "Astra (medium) on Codex wrote the smallest diffs. Each vendor's AI reviewer scored its own family higher, so I now review across vendors."
intro: "I have all three $200 coding plans, Claude Code, Antigravity and Codex, and wanted to know which one should do which job. So I gave six of their models the same ten open issues from my own repositories, had two AI reviewers from different vendors grade every patch blind, and counted how much finished work each plan's weekly limit buys. It's for developers and founders choosing a plan, or splitting work between them."
publishedAt: "2026-12-15"
readTime: 12
coverImage: "/img/blog/claude-code-vs-antigravity-vs-codex/cover.png"
coverAlt: "The Spider-Man pointing meme with three Spider-Men pointing at each other, labelled \"Claude Code\", \"Antigravity\" and \"Codex\"."
coverSize: "600x551"
topic: "ai-mcp"
---

A $200 plan buys about the same amount of finished work on Claude Code with Opus
5.5 (medium) as on Antigravity with Neon (medium): **8,340 and a projected 7,416
tasks a month**, each one passing the checks and two AI reviewers, if you could
keep the agents busy around the clock. Codex with Astra (medium) buys 1,651 to
at least 3,167 of them. Antigravity's cheap Hydrogen (medium) tops the chart at
a projected 13,633, with more missed edge cases.

That's ten real issues from my own repositories, one run per model, on 15
December 2026. What that does not prove is
[further down](#what-do-these-numbers-not-show).

## Why not compare what each plan is worth in API dollars?

The usual way to compare plans is to price a week of usage at API rates. Do that
with my weekly limits and Claude's $200 plan is worth about $10,675 a month of
API calls, Antigravity's a projected $9,270, and Codex's $4,144 to at least
$7,948. Claude wins, done, close the tab.

Except that number mixes two things each vendor picks for itself. The first is
the price list. If Google doubled Neon's API price tomorrow, Antigravity's plan
would be "worth" twice as much, and not one more line of code would get written.

![The Always Has Been meme: an astronaut looking at the Earth asks "Wait, each vendor sets its own API prices?" and the astronaut behind him, holding a gun, answers "Always has been"](/img/blog/claude-code-vs-antigravity-vs-codex/always-has-been.webp "Comparing API-dollar values across vendors compares three price lists.")

The second is the size of the weekly limit, and it only means something next to
what one task costs from it. Claude's limit holds 15% more API dollars than
Antigravity's projected one. Yet the same projected Antigravity limit buys
13,633 Hydrogen tasks or 7,416 Neon ones, depending on which model drains it. A
dollar figure per plan hides all of that.

So I count tasks instead. A plan's tasks per month is its monthly limit in the
vendor's API dollars divided by what one finished task costs in the same
vendor's API dollars. The list price sits on both sides of that division and
cancels out. What's left is work.

Codex adds a twist of its own. Its meter seems to count cached prompt reads for
much less than their list price: one clean week of mine showed 1% of the limit
used after $8.25 of work, and still 1% after $27.42.

## How I tested it

No leaderboard puzzles. I took ten open issues from six of my public
repositories: [caldav-tasks-web](https://github.com/spy4x/caldav-tasks-web),
[mig](https://github.com/spy4x/mig),
[caldav-mcp](https://github.com/spy4x/caldav-mcp),
[rostok](https://github.com/spy4x/rostok),
[antonshubin.com](https://github.com/spy4x/antonshubin.com) and
[dotfiles](https://github.com/spy4x/dotfiles). They range from calendar
recurrence rules and a booking form's rate limit to security headers on an error
page and a guard in a shell tool. Small, real, each with a clear "done".

![The Drake meme: Drake turns away from "Leaderboard puzzles" and smiles at "Ten open issues from my own repos"](/img/blog/claude-code-vs-antigravity-vs-codex/drake.webp "Real issues with a clear done beat puzzles.")

Six models got every issue, at medium reasoning effort, through each vendor's
own command-line agent:

- **Claude Code:** Claude Opus 5.5 and Claude Fable 5.2.
- **Antigravity:** Gemini 4 Hydrogen, Gemini 4 Neon and Gemini 4 Carbon.
- **Codex:** GPT-6.3 Astra.

That's 60 runs. Each ran in a fresh copy of the repository with its git remote
removed, so no agent could push or touch the real issue. Every result then went
through three gates:

1. **The repository's own check:** format, lint, type check and tests, in a
   clean clone.
2. **A test-revert check:** I put the production code back as it was, kept the
   new tests, and ran them again. They had to fail. A test that passes without
   the fix tests nothing.
3. **Two blind AI reviewers:** Gemini 4 Carbon High and Claude Fable 5.2 High
   graded an anonymised diff, with no author, no model name and no tools. A
   patch either of them sent back got a fix round, at most two.

All 60 runs passed all three gates within three rounds. On top of that, both
reviewers ranked the six first-round patches of each task side by side and
scored them from 1 to 10.

Every token was priced at the vendor's API list price as of 15 December 2026,
subagents included. The weekly limits come from my own usage logs, priced the
same way. Claude's is the mean of four weeks, on two plans, that each ran the
meter to 100%. My saved readings start at 0% for two of them and at 1% and 6%
for the other two. Codex's low figure is one full week on GPT-6.2, and its upper
one a lower bound from a week on GPT-6.3 that reached under 1.5%. Antigravity's
is projected: 2.65 days used 38.44% of its Gemini limit, and I scaled that to a
full week, so every Antigravity count below is a projection too. Its weekly
figure also counts the $49 of its separate Claude pool. A month is 4.3481 weeks.

## How many finished tasks does each $200 plan buy?

![Bar chart of finished tasks per $200 month: Hydrogen on Antigravity 13,633 projected; Opus 5.5 on Claude Code 8,340; Neon on Antigravity 7,416 projected; Fable 5.2 on Claude Code 5,678; Astra on Codex 1,651 to 3,167 or more; Carbon on Antigravity 1,779 projected](/img/blog/claude-code-vs-antigravity-vs-codex/tasks-per-200.svg "Finished tasks a $200 plan's weekly limit pays for in a month, in theory.")

Per model, at medium effort. "API cost" is what one finished task cost at the
vendor's list prices, fix rounds included. "On the plan" is $200 divided by the
month's tasks: what each one costs you, if you use the whole limit.

<div class="post-cards">

- **Hydrogen (medium)** on Antigravity
  - 13,633 finished tasks per $200 month, projected
  - $0.68 API cost a task, $0.015 on the plan
  - Blind score 6.53 out of 10
- **Opus 5.5 (medium)** on Claude Code
  - 8,340 finished tasks per $200 month
  - $1.28 API cost a task, $0.024 on the plan
  - Blind score 6.65 out of 10
- **Neon (medium)** on Antigravity
  - 7,416 finished tasks per $200 month, projected
  - $1.25 API cost a task, $0.027 on the plan
  - Blind score 7.22 out of 10
- **Fable 5.2 (medium)** on Claude Code
  - 5,678 finished tasks per $200 month
  - $1.88 API cost a task, $0.035 on the plan
  - Blind score 6.29 out of 10
- **Astra (medium)** on Codex
  - 1,651 to 3,167+ finished tasks per $200 month
  - $2.51 API cost a task, $0.063 to $0.121 on the plan
  - Blind score 6.47 out of 10
- **Carbon (medium)** on Antigravity
  - 1,779 finished tasks per $200 month, projected
  - $5.21 API cost a task, $0.112 on the plan
  - Blind score 5.65 out of 10

</div>

Opus 5.5 and Neon are the real story. They cost the same per task, $1.28 and
$1.25, and they tied 5–5 when the reviewers compared them task by task. Opus
ends up ahead only because Claude's weekly limit is the bigger one.

![The Distracted Boyfriend meme: a man labelled "Me" turns away from his girlfriend, labelled "API dollars per week", to look at a woman labelled "Finished tasks per $200"](/img/blog/claude-code-vs-antigravity-vs-codex/distracted.webp "I stopped comparing plans in API dollars.")

Your tasks are not mine, and two of the plans come with API credits. Try your
own case:

<SubscriptionTaskCalculator />

![Bar chart of API dollars per finished task: Hydrogen $0.68, Neon $1.25, Opus 5.5 $1.28, Fable 5.2 $1.88, Astra $2.51, Carbon $5.21](/img/blog/claude-code-vs-antigravity-vs-codex/cost-per-task.svg "What one finished task cost at each vendor's API list prices.")

## Which model wrote the best code?

Neon got the best blind score, 7.22 out of 10, averaged over both reviewers.
Against Opus it won five tasks and lost five, so "best" here means "best by a
nose".

Hydrogen is the interesting one. It cost about half as much as Neon in total,
was cheaper on every one of the ten tasks, and all ten of its first tries passed
the checks. Yet Neon beat it on seven tasks out of ten, and the reviewers
flagged 19 wrong behaviours in Hydrogen's patches against 13 in Neon's. Cheap
and green is not the same as right. Later I ran
[Hydrogen against Gemini Helium](/blog/gemini-helium-vs-hydrogen) on ten issues.

![The Two Buttons meme: one button says "Half the price", the other "Fewer missed edge cases", and a sweating man below is labelled "Me picking Hydrogen or Neon"](/img/blog/claude-code-vs-antigravity-vs-codex/two-buttons.webp "Hydrogen or Neon: the choice is price or edge cases.")

Carbon, Antigravity's biggest model, was the surprise in the wrong direction. It
broke the checks on four of its ten first tries, cost $5.21 a task and scored
lowest. Fable 5.2 lists at twice Carbon's price and still cost $1.88 a task,
because it got there in far fewer steps. It's the same lesson as
[Opus 5.5 against Sonnet 5](/blog/opus-5-5-vs-sonnet-5-agent-costs): in agent
work you pay for steps, so the price list tells you little.

Astra wrote the tightest code: 95 changed lines per task on average, against 117
for Opus and 228 for Neon. If you review every diff yourself, that counts for
something.

## Why grade with two AI reviewers?

Because each reviewer leaned toward its own family. On Neon against Opus, the
Gemini reviewer picked Neon six times out of ten, and the Claude reviewer picked
Opus six times out of ten. On single-patch reviews, the Claude reviewer passed
Opus's first try on eight tasks; the Gemini reviewer, on five.

![The Gus Fring "We are not the same" meme: "The Gemini judge picked Gemini Neon", "The Claude judge picked Claude Opus", "We are not the same"](/img/blog/claude-code-vs-antigravity-vs-codex/judges.webp "Each reviewer leaned toward its own vendor's model.")

So a benchmark graded by one vendor's model leans toward that vendor. That's why
every patch here needed both reviewers to pass, and why the scores above are the
mean of the two. The two agreed on pass or fail in 77% of first-round reviews:
often, not always.

## What did Codex do that its log didn't show?

Astra didn't work alone. Across the ten first-round runs it spawned 18 subagents
of its own, reviewers and designers, and `codex exec --json` printed none of
them. I found them in `~/.codex/sessions`, matched to their parent run.

They cost $7.34 on top of the $13.68 the log accounted for: about a third of
Codex's first-round bill. Without them its cost per task would be $1.78 and its
plan would fit 2,328 to 4,465 tasks a month, if the quality held without its
in-house reviewers. I didn't test that.

![The Scooby-Doo mask reveal meme: Fred, labelled "What Codex really cost", holds a ghost labelled "$13.68 in the JSON output", then pulls off the mask to show the villain labelled "$21.02 with 18 hidden subagents"](/img/blog/claude-code-vs-antigravity-vs-codex/codex-unmasked.webp "Codex's first-round bill, before and after counting its subagents.")

If you track Codex costs from its JSON output, you are probably undercounting.

## What else comes with each $200 plan?

Each plan also pays for things that aren't coding agents. As listed on 16
December 2026:

<div class="post-cards">

- **Claude Individual Ultra**, $200 a month
  ([Claude pricing](https://claude.com/pricing))
  - $200 a month of Claude Platform API credits for the Console, the API, the
    Agent SDK and Managed Agents, separate from the Claude Code limits
  - 10 times Pro's usage every week, as listed on 22 December 2026
  - Claude Code, Claude Desktop with MCP, Cowork and computer use, Research and
    integrations
- **OpenAI ChatGPT Pro**, $200 a month
  ([ChatGPT pricing](https://chatgpt.com/pricing))
  - $200 a month of OpenAI API credits, separate from the Codex limits
    ([how the credits work](https://developers.openai.com/api/docs/guides/chatgpt-api-credits))
  - Codex in the CLI, the cloud, the IDE and the desktop app, with GPT-6.3
    Astra, GPT-6.2 Sol and GPT-6.1 Terra
  - Operator, Deep Research at its highest tier, Sora, and the o3-pro and
    GPT-pro modes
- **Google AI Ultra 20x**, $199.99 a month; Ultra 5x is $99.99
  ([Google AI plans](https://gemini.google/subscriptions/))
  - $100 a month of Google Cloud and Gemini API credits, through Google
    Developer Program Premium
  - 30 TB of Google One storage and YouTube Premium Family, each for up to five
    family members
  - Antigravity at 20 times the Gemini limits, plus a separate pool for Claude
    Opus 5.5 and Sonnet 5.5 inside Antigravity
  - NotebookLM Plus, Flow, and GPU compute in Colab

</div>

![The Oprah "You get a car" meme with the captions "You get API credits!" and "And you get YouTube Premium Family!"](/img/blog/claude-code-vs-antigravity-vs-codex/oprah.webp "All three add API credits; Google adds the family perks.")

I left these out of the task counts on purpose. API credits are worth their face
value only if you'd spend that much on the API anyway, and YouTube Premium is
worth whatever your household thinks it's worth. The calculator above lets you
count the credits; the rest is yours to price.

## What do these numbers not show?

- **The monthly counts are capacity, not a forecast.** At 682 seconds per first
  round, the 1,918 Opus tasks a week take about 363 hours of agent time, and a
  week has 168. You'd need at least three agents working day and night, before
  any fix round.
- **Codex is a range because I measured two different weeks.** The low end is a
  full week on GPT-6.2. The high end is a lower bound from a week on GPT-6.3
  Astra that reached under 1.5% of its meter.
- **Ten tasks, one run each, on my own small repositories.** TypeScript, Preact
  and shell, at medium effort only. With ten tasks, a 6–4 split is a coin toss.
- **The weekly limits come from my own logs, priced at list prices.** My other
  agents shared the Claude and Antigravity accounts during the test, so those
  limits come from separate measurements: four maxed-out weeks for Claude, and
  for Antigravity a projection from 2.65 days, not a full week. I measured newer
  limits a week later in
  [what each $200 plan holds](/blog/claude-codex-antigravity-200-plans).
- **The reviewers are AI models.** Two of them, from two vendors, and both also
  competed. A person reading the 60 diffs might rank them differently.

![The One Does Not Simply meme: Boromir says "One does not simply fit 363 hours of agent work into a 168-hour week"](/img/blog/claude-code-vs-antigravity-vs-codex/one-does-not-simply.webp "The theoretical month needs several agents running around the clock.")

## Which plan gets which job?

What the numbers suggest:

- **Everyday implementation:** Opus 5.5 or Neon. Same cost per task, a tie on
  quality, so whichever plan has room this week.
- **Bulk, well-tested chores:** Hydrogen, with a second reviewer that looks for
  edge cases.
- **Not as an implementer:** Carbon. At medium effort it lost on cost and on
  quality. As a reviewer it picked Neon over Opus 6–4 where the Claude reviewer
  picked the other way, so pair it with a reviewer from another vendor.
- **Small, careful diffs:** Astra, with its subagents counted.

![The Change My Mind meme: a man sits at a table with a mug, and the sign on the table reads "Every model needs a reviewer from another vendor. Change my mind"](/img/blog/claude-code-vs-antigravity-vs-codex/change-my-mind.webp "Pair every model with a reviewer from another vendor.")

When I moved my agents from MiniMax M3 to Claude Code, I
[counted merged pull requests](/blog/claude-code-vs-minimax-m3-30-days). This
time I counted tasks per $200, and Claude's plan no longer looks alone at the
top.

## How do I rerun this on my repositories?

The raw data, every run with its tokens, costs, verdicts and the reviewers'
notes, is in
[the data file on GitHub](https://github.com/spy4x/antonshubin.com/blob/main/content/blog/data/claude-code-vs-antigravity-vs-codex.json).
The method fits in a list:

1. Pick ten open issues with a clear "done" from your own repositories.
2. Run each model headless on a fresh copy of the repository, at the same
   effort, one issue at a time.
3. Run your repository's check, then revert the production code and make sure
   the new tests fail.
4. Have two AI reviewers from different vendors grade the anonymised diff, and
   give failing patches a fix round or two.
5. Price every token at list price, subagents included, and divide your plan's
   weekly limit in the same dollars by the cost per finished task.

![The Bernie Sanders "I am once again asking" meme with the caption "Rerun the new tests without the fix" above "I am once again asking"](/img/blog/claude-code-vs-antigravity-vs-codex/bernie.webp "Step 3 is the one agents skip.")

Then check which reviewer your favourite model is related to.

## What I changed in production the same day (and what I'm testing next)

Benchmarks are cheap. Acting on one is the expensive part, so here's what my own
agents have run since 15 December.

**Carbon is out as an implementer.** It cost $5.21 per finished task against
Neon's $1.25, 4.2 times as much, and scored 5.65 to Neon's 7.22. Most of the gap
is bloat: 299 changed lines per first-round patch on average. Neon stays as my
lead and reviewer. Why the priciest tier lost is its own post:
[Neon, Hydrogen, Carbon and Fable on the same ten tasks](/blog/neon-hydrogen-carbon-fable-agent-costs).

**Every model got stricter rules against bloat.** No wrapper with one caller, no
branch for a case nobody asked for, no option nobody asked for, no churn on
lines the task doesn't touch, and a full re-read of the git diff before opening
a pull request.

**Review now crosses vendors whenever a second provider is signed in.** On the
same blind diffs, the Gemini reviewer scored Hydrogen, Neon and Carbon higher
than the Claude reviewer did, by 0.65, 0.63 and 0.40. The Claude reviewer
returned the favour for Opus 5.5, Fable 5.2 and Astra, by 0.29, 0.63 and 0.65.
Neon against Opus went 6–4 for Neon under one and 6–4 for Opus under the other.
I'd rather have both opinions than one loyal one.

**From 15 to 22 December, cheap models implement.** Hydrogen (medium) in
Antigravity and Sonnet 5.5 (medium) in Claude Code are the default implementers.
Neon and Opus 5.5 lead: they write the edge cases, invariants, callers, side
effects and exact code to reuse into every brief, so the cheap model has less to
miss. Hydrogen is measured against Neon and Sonnet against Opus, in two separate
tables. A trial model keeps the job only if its merged pull requests cost at
most 80% of its baseline's, all in, and its first-review pass rate stays within
10 percentage points.

![The Gru's Plan meme: Gru presents "Retire Carbon as an implementer", then "Cheap models implement, leads write the brief", then "Each merged PR costs 20% less", and on the last board, "If the reviews still pass", he looks at it worried](/img/blog/claude-code-vs-antigravity-vs-codex/grus-plan.webp "The plan for the week of 15 December.")

If Gru's face on the last board turns out to be right, you'll read about that
too.
