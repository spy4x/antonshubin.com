---
title: "Opus 5.5 vs Sonnet 5: the pricier model wrote my code for about half the cost"
seoTitle: "Opus 5.5 vs Sonnet 5: why the pricier model cost less"
description: "I priced five days of my agent transcripts. Opus 5.5 lists at twice Sonnet 5's price yet cost about half as much per changed line. Why, and what I changed."
tldr:
  - "Update: Sonnet 5.5 later cost 0.57 times as much as Opus 5.5 per merged line but passed its first review less often, 13% against 33%. My implementers tried it, then went back to Opus 5.5."
  - "The original finding still holds for Sonnet 5: like for like, Opus 5.5 cost about 0.45 times as much per changed line, although it lists at twice the price."
  - "In agent work you pay for steps and context, not tokens: cached reads were most of the bill, and they cost the same on both models."
  - "Opus 5.5 replaced Fable 5.1 as my reviewer at about a third of the price, and neither reviewer caught every security bug on its own."
publishedAt: "2026-09-26"
updatedAt: "2026-11-15"
readTime: 8
coverImage: "/img/blog/opus-5-5-vs-sonnet-5-agent-costs/cover.png"
coverAlt: "The Drake meme: Drake turns away from \"Pick the model that is cheaper per token\" and approves \"Pick the model that is cheaper per merged line\"."
coverSize: "720x720"
topic: "ai-mcp"
---

Opus 5.5 costs more per token than Sonnet 5. In my coding agents it cost about
half as much per line of code. It also replaced Fable 5.1 as my code reviewer,
for less.

## How I run agents

I work in waves. A lead model reads a list of GitHub issues and splits them into
lanes that touch different files. Each lane gets an **implementer** agent that
writes the code in its own git worktree and opens a PR. A separate **reviewer**
agent then checks every PR: it runs the tests, breaks the code on purpose to see
whether a test goes red, and checks the PR description's claims. Nothing merges
until a reviewer passes it, and the reviewers are hard to impress. A failed
review ("needs-fix") goes back to the implementer for another round.

![The Gru's Plan meme: Gru presents four boards, "Write the code", "Open a PR", "Reviewer breaks it on purpose", and stares in dismay at the fourth, "Needs fix"](/img/blog/opus-5-5-vs-sonnet-5-agent-costs/gru-review.webp "The plan works every time. Until the fourth board.")

Between September 20 and 25 that produced 203 implementer PRs and 411 reviewer
agents across four models, and every number here comes from those five days of
my Claude Code transcripts. I pay a flat subscription, so the dollars below are
API list prices, used as a measure of how much of my usage limit each agent
burned.

| Model     | Input $/M | Output $/M | Cached read $/M |
| --------- | --------- | ---------- | --------------- |
| Sonnet 5  | 2         | 10         | 0.20            |
| Opus 5    | 5         | 25         | 0.50            |
| Opus 5.5  | 4         | 20         | 0.20            |
| Fable 5.1 | 10        | 50         | 0.25            |

The last column is the one that matters, and the next section shows why.

## Where the money actually goes

An agent doesn't pay for its work once. Every step is a new API call that sends
the whole conversation again: the brief, every file it read, every test log.
Most of that comes from the prompt cache, so each call is cheap, but an agent
makes hundreds of them. Cheap times hundreds is not cheap.

In one six-hour window on September 24, my agents used about $593 at list
prices. **68% of that was cached reads**, 22% cache writes and 10% output.
Across 57 agents, cost tracked "number of calls × average context size" almost
perfectly (correlation 0.99). The worst offenders were Sonnet implementers that
ran 400–600 calls while their context grew to 600–970K tokens, because nothing
compacted it before about 967K. Every one of those calls re-read the whole
thing.

So the price per token matters less than you'd think. What matters is how many
steps an agent takes and how much it carries through each one.

![The Toy Story meme: Buzz Lightyear points into the distance for Woody, captioned "Cached reads, cached reads everywhere"](/img/blog/opus-5-5-vs-sonnet-5-agent-costs/cached-reads-everywhere.webp "68% of the bill, re-reading the same conversation.")

Cached reads cost the same $0.20 per million tokens on Opus 5.5 and Sonnet 5.
Only input, output and cache writes cost twice as much on Opus. For my Sonnet
implementers, cached reads were about three quarters of the bill (the median
lane), so the same call costs only about 25% more on Opus 5.5, not twice as
much.

Priced on each model, the same agent call looks like this: cached reads, three
quarters of Sonnet's cost, are the same price on both, so Opus 5.5 costs 1.25
times as much per call, not 2 times.

<CachedShareSlider />

## Implementers: fewer steps beat a cheaper token

Opus 5 only ran on September 20–21 and Opus 5.5 only on September 23–25, so each
is compared with Sonnet 5 on the same days:

![Cost per 100 changed lines. September 20 to 21: Sonnet 5 $1.57, Opus 5 $2.45. September 23 to 25: Sonnet 5 $2.13, Opus 5.5 $0.39](/img/blog/opus-5-5-vs-sonnet-5-agent-costs/cost-per-line.svg)

| Days      | Model    | Cost per 100 changed lines | API calls per 100 lines |
| --------- | -------- | -------------------------- | ----------------------- |
| Sep 20–21 | Sonnet 5 | $1.57                      | 30                      |
| Sep 20–21 | Opus 5   | $2.45                      | 15                      |
| Sep 23–25 | Sonnet 5 | $2.13                      | 38                      |
| Sep 23–25 | Opus 5.5 | $0.39                      | 6                       |

"Changed lines" is additions plus deletions in the PR. The median PR was the
same size for Sonnet 5 and Opus 5.5 (484 and 504 lines), so Opus isn't winning
by writing more lines. Over all five days, per 100 changed lines, Opus 5.5 made
6 times fewer calls than Sonnet, read 10 times less context and wrote 3 times
less output.

**Opus 5 was not wasteful; its price was.** Its prices are exactly 2.5 times
Sonnet's on every kind of token, so at Sonnet's prices it would have cost $0.98
per 100 lines against Sonnet's $1.57. Opus 5.5 keeps that efficiency and drops
the price.

### The raw gap overstates it

The table says Opus 5.5 cost a fifth of Sonnet. That isn't a fair comparison,
because I chose which tasks went to Opus, and I gave it mostly authentication
and crypto work. So I compared units of work of the same size and kind, in the
same repository and the same session. Measured that way, **Opus 5.5 cost about
0.45 times what Sonnet did** (plausible range 0.29–0.71).

That's still a big saving, and the more interesting part is where it comes from.

![Opus 5.5 cost relative to Sonnet 5, like for like. Up to the first review: 0.77 times, range 0.52 to 1.13, which includes equal cost. Whole PR including fix rounds: 0.45 times, range 0.29 to 0.71](/img/blog/opus-5-5-vs-sonnet-5-agent-costs/where-saving-comes-from.svg)

**The first draft costs about the same.** Up to the first review verdict, Opus
5.5 cost about 0.77 times Sonnet, and that range includes equal cost. Opus did
bundle its work into fewer, longer shell commands: a median of 31 calls before
the first review, against Sonnet's 97.

**The saving is in the fix rounds.** In the September 24 window, fix rounds were
about 71% of implementer spend. A Sonnet implementer that had already grown a
900K context paid $5.60–6.40 for a small last-round fix, because it re-read
everything to make it. Opus carried a smaller context (a median peak of 170K
against Sonnet's 246K), and in the 5 Opus lanes of the fair split I describe at
the end it needed a median of 2 review rounds against Sonnet's 3.

### Most PRs fail their first review

On ordinary code, most PRs from every model failed their first review. Sonnet 5
and Opus 5 passed 12–20% of the time. In one six-hour window on September 24,
all 20 PRs that changed production code failed their first review.

Opus 5.5's raw first-review pass rate looks great: 10 of 18. But almost all of
those passes were auth work that I had routed to Opus and that Fable reviewed.
On other code, Opus 5.5 passed 1 of 7, which is too few to say anything. Look at
why PRs fail, and the model matters less: at least 7 of those 20 failures were
tests that stayed green on broken code, or a PR description that claimed
something untrue. I don't expect a smarter model to fix that, so I changed the
process instead; it's too early to know whether that worked.

## More reasoning effort cost more and bought nothing

Until this week, my implementers ran at whatever effort their lead used, so the
past lanes cover several levels:

| Implementer | Effort | Cost per 100 changed lines | Passed first review |
| ----------- | ------ | -------------------------- | ------------------- |
| Sonnet 5    | medium | $1.72                      | 8 of 64 (12%)       |
| Sonnet 5    | high   | $2.52                      | 9 of 53 (17%)       |
| Sonnet 5    | xhigh  | $2.56                      | 1 of 13 (8%)        |
| Opus 5.5    | medium | $0.39                      | 9 of 16             |

Sonnet at high effort cost 35–51% more per line than at medium, with no clear
gain in review results. It thought harder; the reviewers didn't notice. Opus 5.5
did its auth and crypto work at medium. This is observational (repositories ran
at different efforts), so it's a signal, not proof. It was enough to stop me
guessing effort up front.

![The Futurama Fry meme: Fry squints suspiciously, captioned "Not sure if thinking harder, or just billing harder"](/img/blog/opus-5-5-vs-sonnet-5-agent-costs/fry-effort.webp "More effort, more dollars, same review results.")

## Reviewers: Opus 5.5 against Fable 5.1

On the same kind of PR in the same days, with both priced at Opus 5.5's rates, a
review round cost $1.36 on Opus 5.5 and $1.50 on Fable 5.1: about the same
amount of work. At real list prices, Fable cost about 2.7 times more, and it was
slower (a median of 9 minutes a round against 6.5).

Fable wasn't stricter either. On Sonnet-written code in the same days, it
blocked 17 of 19 first submissions, and Opus 5.5 blocked 74 of 92. That is no
real difference.

![The They're the Same Picture meme: two pictures labelled "Opus 5.5 review" and "Fable 5.1 review" under the line "Corporate needs you to find the differences between this picture and this picture", and Pam answering "They're the same picture"](/img/blog/opus-5-5-vs-sonnet-5-agent-costs/same-picture.webp "Same work, same strictness. Different invoice.")

On the four PRs that both reviewed at the same time, **each caught security bugs
the other missed**. One was a delete path that followed symbolic links: Fable
caught it, and the Opus review running in parallel did not. So neither reviewer
is complete on its own. Instead of paying 2.7 times more for a second opinion, I
added that class of bug to the reviewer's checklist. A checklist costs nothing
per token.

## What I changed

- **Opus 5.5 implements and reviews every diff.** (Implementers moved to Sonnet
  5.5 on 30 September and back to Opus 5.5 on 11 October; see the updates
  below.) Fable stays paused.
- **Medium effort by default.** Reviews of production code run at xhigh, and
  reviews of auth, crypto, secrets, money, deploys and data migrations run at
  max. An implementer only moves up to xhigh for one fix round, when a PR's
  second failed review names a real behaviour defect.
- **Compact at 400K tokens instead of about 967K.** The single largest saving in
  the analysis: it caps how much every call has to re-read. Reviewers, which
  peaked at 277K in the window I measured, never hit it.
- **A 1-hour cache for reviewers.** Re-reviews usually arrive after the default
  5-minute cache has expired, so the reviewer paid to rebuild its whole context.
- **Proof for every test.** Each test a PR adds or changes needs a line in the
  PR body naming the code change that turns it red. A PR without those lines
  goes back before any reviewer spends a token on it.

![The Waiting Skeleton meme: a skeleton sitting on a bench in the grass, captioned "The reviewer's 5-minute cache, waiting for the re-review"](/img/blog/opus-5-5-vs-sonnet-5-agent-costs/cache-skeleton.webp "Re-reviews arrive after the default cache has expired.")

### Update, 30 September 2026: Sonnet 5.5 changes the answer

I ran it against Opus 5.5 overnight: 48 PRs on Sonnet 5.5 and 33 on Opus 5.5,
with the same Opus reviewer for both. Sonnet 5.5 cost $0.68 per 100 merged
lines, review included, against $1.20 for Opus 5.5: 0.57 times as much. Unlike
Sonnet 5, it made fewer calls than Opus, not more (9.5 against 15.5 per 100
lines). The catch: it passed its first review 13% of the time, against 33%. That
broke the bar I had set in advance.

I switched my implementers to Sonnet 5.5 anyway, because the extra review rounds
are already inside that 0.57 and both models merged about nine PRs in ten. Opus
5.5 still does every review, UI component work and security-sensitive work. It
is one night, and Opus used more calls per line that night than earlier in the
week, so I will rerun it after a week. The findings above are about Sonnet 5 and
still hold for it; the list above is my setup as of 26 September.

### Update, 15 November 2026: implementers are back on Opus 5.5

On 11 October I moved my implementers back to Opus 5.5. The cheaper runs were
not worth it: I judged Sonnet 5.5's code worse across my repositories, and a
paired trial on five issues agreed. Implementers and reviewers now both run on
Opus 5.5, as the
["Models" rule in my public agent rules](https://github.com/spy4x/dotfiles/blob/545890e5714d268e0d0fdc5b005e85f801c39f73/ai-harnesses/AGENTS.md#L405-L407)
says.

### Update, 15 December 2026: the same question on Gemini 4

I gave six models from three vendors the same ten real issues.
[Fable 5.2 cost 2.77 times less than Gemini 4 Carbon, at twice the token price](/blog/neon-hydrogen-carbon-fable-agent-costs),
while Gemini 4's cheapest model stayed cheap. A week later I measured
[what a $200 plan holds on Claude, Codex and Antigravity](/blog/claude-codex-antigravity-200-plans).

## What this doesn't prove

It isn't a controlled experiment; it's my agents on my work, measured by me. I
chose which tasks went to Opus, the sample is small (19 Opus 5.5 PRs), and list
prices are a stand-in for subscription usage. I started a fair split, with every
other lane on Opus 5.5 regardless of the task, and stopped it early: the
like-for-like comparison and the token counts pointed the same way. Opus 5.5 was
cheaper, probably around half, and at worst no more expensive.

One gap favours Opus in these numbers. In at least 3 of the 8 Opus PRs that
failed their first review, the lead agent made the fix itself, so that fix's
cost is missing from Opus's total. That happened in only 1 of 89 Sonnet cases.

The lesson I'd keep even if the model prices change next month: in agent work,
you pay for steps and context, not for tokens. Measure calls and context per
unit of work, and the right model is usually obvious. Measuring before you
believe a price list is one of the
[habits that still make a senior developer when AI writes the code](/blog/senior-developer-ai-era).

Choosing between an AI subscription and hiring a developer for your product? I
wrote down
[when a subscription is enough, and what I add on top](/why-not-just-ai).
