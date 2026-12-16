---
title: "How I run my development with a background lead"
seoTitle: "Running AI coding agents unattended on GitHub issues"
description: "Can AI coding agents work through GitHub issues unattended? A queue, a lead per issue, a reviewer gate and a budget: what 30 days merged, and what broke."
tldr:
  - "A queue of GitHub issues feeds one headless lead agent per issue. A separate reviewer agent and a green CI decide what merges, and only real trouble reaches me."
  - "In 30 days (16 Nov to 15 Dec 2026) it merged 1,129 issues for 8,918 dollars at API prices, about 7.90 each. I pay a flat subscription, so that is a yardstick, not my bill."
  - "I don't read every diff. The reviewer agent does, and I review the code and the agents' sessions weekly. The time goes to slow implementers, stalled merges and my own CI queue."
  - "Before you try it, you need written issues with a done-when, tests a reviewer can break, a reviewer that is not the author, and CI capacity."
intro: "I let a queue pick which GitHub issue an AI agent works on next, and only real trouble reaches me. In 30 days it merged 1,129 issues at about 7.90 dollars each in API prices, and the biggest time losses were slow implementers and stalled merges."
coverImage: "/img/blog/background-lead-ai-agents/cover.png"
coverAlt: "The Two Buttons meme: a sweating man hesitates over two red buttons. Captions: \"Read every session\" on the left button, \"Let a queue pick\" on the right button and \"Which one needs me?\" along the bottom."
coverSize: "600x908"
publishedAt: "2026-12-16"
readTime: 9
topic: "ai-mcp"
relatedTool: "ringmaster"
catalogSlug: "cto-advisory-retainer"
---

Yes, you can run AI coding agents unattended on your GitHub issues, as long as a
queue picks the work and a separate reviewer agent plus a green CI decide what
merges. I have run my own development that way for a while, with one "lead" per
issue working in the background and me looking at it only when something is
wrong.

The doubt is obvious: doesn't quality fall apart when no human reads every diff?
I'll answer it with the reviewer gate, with CI, and with the numbers of what
went wrong, which are less flattering than the numbers of what merged.

## What problem does a background lead solve?

I used to run many agent sessions in parallel and spend my attention on reading
each one to find the one that needed me. Most didn't. Reading a whole row of
sessions to find the one question that was waiting for me is a bad use of
anyone's day, and it was a very bad use of mine.

![The This Is Fine meme: a dog in a hat sits in a burning room and says "This is fine". Captions: "Every session is open" and "I'll read each one to find out which needs me"](/img/blog/background-lead-ai-agents/this-is-fine.webp "A row of tabs, zero idea which one is on fire")

Now a queue does the picking. A lead is an agent that takes one issue and runs
headless, which means no terminal window of mine to watch. Only real trouble
reaches me. The tool that runs the leads is Issuemill (issuemill.com). It was
called Ringmaster until December 2026, and its page on this site is still
[/tools/ringmaster](/tools/ringmaster). It takes no new users yet, so this post
is a story, not an offer.

## How does one issue go from the queue to main?

Here is the path of one issue:

1. Issues wait in a queue ordered by priority.
2. One lead agent takes the top issue and reads it.
3. The lead writes a brief and hands the code to an implementer agent, which
   works in its own git worktree, a separate checkout so parallel agents never
   touch each other's files.
4. A separate reviewer agent must pass the change. Anything a person sees also
   goes through a design reviewer.
5. The change merges only once CI is green on the same head the reviewer passed.
6. Anything that waits on CI is parked and picked up again later. The lead does
   not sit and wait.

The rules file, the worktrees and the reviewer agent are the parts I described
in [my setup post](/blog/ai-coding-agent-setup), so I won't repeat them here.
The new part is the queue and the parking.

![The UNO Draw 25 meme: a man holds a fan of cards and refuses the card that reads "Or draw 25". Captions: "Merge on a red CI" on the card and "Park it and come back when CI is green" above the man](/img/blog/background-lead-ai-agents/uno.webp "He would rather wait than merge on red")

Parking is what keeps a slow CI from stalling the whole queue. A lead that parks
the work leaves a note, and a later tick of the queue picks it up again, so
nobody sits and watches a progress bar. That includes me.

## What keeps it from burning money?

Three things.

A daily budget, counted in API-price dollars, stops new runs when it is spent. A
run that is already going finishes, because killing it halfway wastes what it
already cost.

A push notification reaches me only for real trouble or a real win. Everything
else goes into one daily digest.

![The Distracted Boyfriend meme: a man in a plaid shirt, labelled "Me", turns to look at a woman in red labelled "One daily digest" while his partner, labelled "A push for every run", looks on](/img/blog/background-lead-ai-agents/digest.webp "My phone has never been quieter")

I pay a flat subscription, so the API-price dollars are a yardstick for
comparing runs, not my bill. I said so in
[the Opus 5.5 vs Sonnet 5 cost post](/blog/opus-5-5-vs-sonnet-5-agent-costs),
and it is worth repeating before you multiply anything by your own hourly rate.

## What did 30 days produce?

Two measurements, with two different methods, so don't mix them up.

The first is GitHub. A search for pull requests by my account, merged in my own
`spy4x` repositories (`author:spy4x is:pr is:merged user:spy4x`, with a
`merged:` date range), gives 1,804 in November 2026 and 1,440 for 1 to 15
December 2026. These count every pull request my repositories merged, including
the ones from my own interactive sessions. They are not all the lead's work.

The second is Issuemill's dashboard, for the 30 days from 16 November to 15
December 2026. These are the lead's numbers only:

| Measure over 30 days                         | Value       |
| -------------------------------------------- | ----------- |
| Issues the background lead merged            | 1,129       |
| Spend at API prices                          | $8,918      |
| Agent runs                                   | 2,547       |
| Merged issues per $100 (1,129 / 8,918 × 100) | 12.7        |
| Cost per merged issue (8,918 / 1,129)        | about $7.90 |

Merged issues per $100 is the number the lead is tuned for. It is a goal metric,
and I treat it like one: it tells me whether a change to the rules made the
setup cheaper or dearer, and it tells me nothing about whether an issue was
worth doing.

Daily output is lumpy. Some days one issue merges. The best day was 169. The
reason is that CI backlogs and parked work release in bursts, so the graph looks
like a heartbeat monitor.

![The Ancient Aliens man gestures while explaining. Captions: "Some days one merge, the best day 169" and "CI backlogs release in bursts"](/img/blog/background-lead-ai-agents/bursts.webp "A tidy daily average would be a lie")

Does this answer the doubt about quality? Only partly. Merged counts measure
throughput, and a high count with bad code would look the same. What stands
between the code and main is the reviewer agent and CI. The reviewer's record is
in the next section. On top of that I review the code and the agents' sessions
weekly, and I do not review every change myself.

## Where does the time go?

Every run logs what cost it time, with its own measurement. I call each entry a
lesson. This is the tally for all time, as of 16 December 2026:

| Kind of lesson                         | Count | Minutes lost |
| -------------------------------------- | ----- | ------------ |
| Slow implementer                       | 188   | 7,218        |
| Stall (finished work sitting unmerged) | 34    | 6,820        |
| Waiting on CI                          | 295   | 4,265        |
| Red CI                                 | 221   | 3,826        |
| Rejected review                        | 434   | 3,698        |
| Tooling bug                            | 137   | 2,169        |

Four stories behind those rows.

**A stall that took two days.** A pull request passed the reviewer gate on 13
December. But the run never left the marker that tells the merge tick "this one
passed". Then CI went red on page-load timeouts in tests the change did not
touch, and the finished pull request sat for about two days, 2,880 minutes. Now
the merge tick restarts a red pull request whose failures sit only in tests the
change leaves alone, and the run that passes the gate must leave the marker.

**A queue that was not stuck.** A library's release tag build sat queued, never
started, for over three hours. About 85 to 98 pipelines were ahead of it on my
one CI server, and the watcher read "pending" as "stopped". Queued is not stuck.
The CI server is now the bottleneck, not the agents, and I have been the
bottleneck often enough to be a little jealous of it.

![The Waiting skeleton meme: a skeleton sits on a bench. Captions: "Waiting for my CI server" and "To start one pipeline"](/img/blog/background-lead-ai-agents/park-it.webp "Queued is not stuck, it just feels that way")

**The most frequent lesson, a rejected review.** One pull request body claimed
that every branch of a new typo rule had a row in the test table. Two conditions
had none. The reviewer rejected it as a false claim. That is the answer to the
quality doubt I care about most: the reviewer reads claims against the code, not
only the diff. The tally above holds 434 lessons of this kind.

**A slow implementer.** One implementer ran for 170 minutes and 467 tool calls
on a shell overhaul bundled with a major library bump and about 25 end-to-end
test rewrites, and hit its stop before review. Lesson: a large issue is now
split into steps of one pull request each before any implementer starts. The
agent was fine. The issue was too big.

The scar that shaped my rule for outside contributors is older and public: an
agent once
[merged a stranger's pull request](/blog/ai-agent-merged-a-strangers-pull-request).
Read that one for the story. I won't retell it here.

## Should you try this?

Whether you set it up alone or want a second pair of eyes
([the AI development workflow I set up](/catalog/cto-advisory-retainer#ai-development-workflow)),
four things have to exist first:

- Issues written with a "done when", so a lead knows what finished means.
- Tests that a reviewer can break on purpose to see whether one goes red.
- A reviewer agent that is not the author of the change.
- CI with room to spare. Mine is the bottleneck now, and my agents cannot merge
  faster than my pipelines can run.

If one of those is missing, the lead merges the wrong thing faster. Fix that
first.

Start with the issue that bores you most. Agents are very good at boredom, which
makes them the one colleague I envy.
