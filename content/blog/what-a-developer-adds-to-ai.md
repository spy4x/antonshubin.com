---
title: "What you pay a developer for when AI writes the code"
description: "AI agents write the code, so what do you pay a developer for? One real change shows it: what to cut, a bug a demo hides, and how the fix was proven."
tldr:
  - "When AI agents write the code, you pay a developer for the questions the agent does not think to ask: what to leave out, what the worst input is, what a fix costs, and how you would know if it broke."
  - "In one real change, agents wrote a catalog module. A review found a race that a demo never shows, two hours after the merge."
  - "The fix came with a table of ten paths, each next to the test that covers it, and four deliberate breaks that each turned a test red."
  - "Written rules, a separate reviewer agent and a weekly look at the agents' sessions are the developer's part. The typing is the agents'."
intro: "Agents wrote a shop catalog for my SaaS starter. Two hours after the merge, a review found a bug that no demo would ever show. What it took to find and fix it is the part you pay a developer for."
coverImage: "/img/blog/what-a-developer-adds-to-ai/cover.png"
coverAlt: "The Distracted Boyfriend meme. The man, labelled \"The agent\", looks back at a woman labelled \"A demo that works\" while his partner, labelled \"Two uploads at once\", looks at him in disbelief."
coverSize: "720x480"
publishedAt: "2026-12-16"
readTime: 8
topic: "founders"
---

![The top of the issue about the catalog's photo upload race, on GitHub: "In short", "Why it matters" and "What I suggest"](/img/blog/what-a-developer-adds-to-ai/issue.webp "The bug, as filed two hours after the merge")

When AI agents write the code, you pay a developer for the questions the agent
does not think to ask: what to leave out, what the worst input is, what a fix
costs, and how you would know if it broke. I can show you on one change in
[Seed](https://seedsaas.com), my open-source SaaS starter, because everything
about it is public. The agents wrote it. This is what I added on top.

If you are still deciding whether you need a developer at all, start with
[the post on that](/blog/do-you-need-a-developer-ai-app). This one is for after
you have decided agents write the code, and you wonder what is left to pay for.

## What was the change, and what was left out?

The change is a shop catalog for products built on Seed: items with photos,
prices and sizes, edited in the admin panel and read by the website. It went in
as [one pull request](https://github.com/spy4x/seed/pull/481) with 7,565 added
lines. Agents typed most of them.

Before any code, its plan settled the shape, and the pull request says so. The
catalog is off by default, and while it is off nothing about it shows: no route
answers and the admin has no entry for it. The website pages came second, in
their own pull request.

![Expanding brain meme in four steps. All of it in one pull request. Two pull requests, the website pages second. Off by default, nothing shows when off. A test that fails if the switch breaks.](/img/blog/what-a-developer-adds-to-ai/brain.webp "Galaxy brain, as far as the catalog went")

An agent builds what you ask for. Setting the size of the ask, and what a
product that does not want a catalog never sees of it, is the first thing I add.
The last step of that meme, the test for the switch, comes later in this story,
because nobody wrote it the first time.

## What rules did the agents work to?

They work to written rules, and mine are
[public](https://github.com/spy4x/dotfiles). One of them is how an issue or a
report is written: what is wrong in two or three plain sentences, why it
matters, the fix, how you will know it is done.

![The "Issues and reports" section of my public rules file on GitHub: In short, Why it matters, What I suggest, Done when, Evidence, and a sample of the tone](/img/blog/what-a-developer-adds-to-ai/rules.webp "The rule behind the issue at the top of this post")

The issue at the top of this post follows it. Another rule, in the
[git-flow skill](https://github.com/spy4x/dotfiles/blob/main/ai-harnesses/skills/git-flow/SKILL.md),
says that every decision the issue's "done when" names, and a test guards, needs
a line in the pull request saying what was broken and which test went red. I
will come back to that rule, because it is what separates "tests pass" from
"tests would notice".

![Change My Mind meme: the man at the table has a sign reading "Written rules beat habits"](/img/blog/what-a-developer-adds-to-ai/change-my-mind.webp "Unlike my habits, the agents read the file")

I wrote the long version of how this is set up in
[the agent setup post](/blog/ai-coding-agent-setup).

## What did the review find?

The catalog was merged on 28 October 2026 at 08:54 UTC. At 11:01 the same day
[issue 499](https://github.com/spy4x/seed/issues/499) was filed, and it says it
comes from the review of that pull request. It names two gaps. I will skip the
dull one, which was a missing test for the on/off switch, and take the
interesting one.

Picture two people saving the same photo into the shop at the same moment, each
attaching it to a different item. Each one first looks whether the photo is
already there. Both see that it is not. Each saves the file. Then each tries to
record it, and only one is allowed to. The one that is refused tidies up after
itself by deleting the file it saved, and because both saved under the same
name, it deletes the file that the other one kept. The shop now has a photo
record with no photo behind it.

The issue says what this looks like to a person: the photo never becomes ready
and the operator has to upload it again. It also says how it can happen: a retry
after a slow answer is enough, because then two uploads of the same photo are in
flight together.

## Why does a demo never show it?

A demo has one person clicking once, slowly. The bug needs two uploads at the
same moment, so the demo runs the path where nothing goes wrong. The agent's
code was right for everything a demo does.

![One Does Not Simply meme: "Save one photo twice at once"](/img/blog/what-a-developer-adds-to-ai/boromir.webp "Nobody does this in a demo")

The issue is labelled low priority. It needs an operator and a timing accident,
and it waited. Its fix was merged on 14 December, 47 days later. That is a
judgement too: a rare bug that costs one re-upload can wait, and a bug that
loses someone's money cannot. The same shape, two requests at once, is what
charges a customer twice when it sits in a checkout instead of a photo upload.
Telling the two apart is not something the agent volunteers.

## What did the fix look like?

[The fix](https://github.com/spy4x/seed/pull/1616) is 328 lines added and 89
removed. The idea is short: every upload stores its file under a name of its
own, and deletes only that file when its photo is not the one kept. Two uploads
can no longer delete each other's bytes.

What I added is not the idea, and not the table below either: an agent wrote
both. My part is the instruction that asks for it. This one is not in the public
rules: it sits in the brief of the agent that works through my backlog, and it
says that before the first review, the pull request lists every decision branch
of the change, each next to the test that covers it. Here it is for the upload:

![The pull request's table of decision branches and failure paths, ten rows, each pairing a path with the name of its test](/img/blog/what-a-developer-adds-to-ai/table.webp "Ten paths, ten answers, no row without a test")

Two rows deserve a note. Two uploads of one photo to the same item and to two
different items each have their own test, and the second case turns a raw
database error into a plain "taken" answer. And the last row is the dull gap
from the issue: the "catalog off" switch is now a function with a test that
fails when the check inside it is removed.

Then the pull request has a section called "worst untrusted input". A photo can
be up to 20 MiB, and the fix means a retried upload writes a fresh copy and
deletes it right after. The pull request names that cost: one extra 20 MiB write
and delete per retried upload, from an operator only, because the route sits
behind the admin sign-in. It also keeps one check that looks removable, the
check that the item exists before storing anything, because it saves writing up
to 20 MiB for an item that is not there.

![Epic handshake meme: "The agent" and "Me" shake hands over "A test for every branch"](/img/blog/what-a-developer-adds-to-ai/handshake.webp "Division of labour")

Finally, the pull request records four deliberate breaks of the fix, each
undoing one decision. Each turned a named test red. A test that stays green when
you break the thing it guards proves nothing, and the only way to know is to
break it. A reviewer agent checks every pull request against those lines before
it merges, and it sent this one back once before it passed. I do not publish
what it found, so I will not make it up.

## Where do the weekly review and the bill come in?

Not in this change, and I would rather say so than stretch it. Every week I
review the code and the agents' sessions: what slowed them down, what it cost
and where money was wasted. Then I fix the causes, such as slow test runs or
tests that fail at random. I cannot show you that week's review of this change,
but the cost side has its own posts:
[what my agents cost on two models](/blog/opus-5-5-vs-sonnet-5-agent-costs) and
[why I run my products on a server with a fixed monthly price](/blog/saas-hosting-fixed-monthly-price),
where a bug or a bot can slow the server down but cannot send a five-figure
bill.

## What did I get wrong?

The race was in the merged change, and the review of it found the gap two hours
later. I am glad it was found the same day, and not at all glad that "merged"
and "correct" are different words. That is why the rest of the work is tests
that notice, not a promise to be more careful.

A worse mistake of mine, with a timeline, is in
[the post about the agent that merged a stranger's pull request](/blog/ai-agent-merged-a-strangers-pull-request).

If you want the short version of this whole post as a table, it is on
[why not just use AI](/why-not-just-ai). Now go and save a photo twice at once.
