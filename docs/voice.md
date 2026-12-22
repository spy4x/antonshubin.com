# Voice guide

How Anton writes, for an agent drafting a post or a channel text in his voice.
It describes the five oldest posts, by `publishedAt` in `lib/data.ts`:

| Post                                                                | Published  |
| ------------------------------------------------------------------- | ---------- |
| `ship-it-today`                                                     | 2022-04-27 |
| `from-office-job-to-freelance-to-my-startups`                       | 2022-06-07 |
| `how-to-keep-sane-while-developing-saas-alone-part-1-mental-health` | 2022-12-15 |
| `the-importance-of-code-formatting-with-prettier`                   | 2022-12-21 |
| `setting-up-your-own-ci-cd-server-with-drone-ci`                    | 2023-02-12 |

The examples below are short pieces of those posts, quoted as written. This
guide describes a style; it is not a source of facts. What a draft may claim is
AGENTS.md "Content rule". The rules for every text in Anton's name (the point
first, plain words, short paragraphs, nothing that reads as generated) are the
global `owner-voice` skill, "Every text"; this guide adds only what is specific
to his posts.

## Two kinds of post

All five are written by the same person for the same reader: someone building
software, often alone, who wants a practical next step. They fall into two
kinds, and a new post takes the shape of the kind it is:

- **Story posts** (`ship-it-today`, `from-office-job-to-freelance-...`, and the
  opening of the mental-health post) tell Anton's own experience, with real
  detail and some self-irony, and draw a lesson from it.
- **How-to posts** (the Prettier and Drone CI posts, and the numbered techniques
  of the mental-health post) name a problem, walk through the fix in numbered
  steps, show the real config, compare it with the usual alternative
  ("Comparison with GitHub CI"), mention the cost angle ("Allocating a single
  server for multiple projects") and end with a bonus from his own setup
  ("Bonus - My Prettier Config").

Both kinds talk to the reader directly and casually: "Hey there!", "But let's be
real", "Why Drone CI is cool".

## TL;DR

Every post starts with one (Anton, 30 September 2026: he is annoyed by articles
without one). It is the front matter's `tldr` list, and the page shows it under
the header, as the first block of the post body (docs/publishing.md, step 3).
This block and its label are the one exception to the skill's "No label such as
TL;DR".

- Two to four lines. Each is one plain claim a skimming reader can act on or
  remember: the result, the decision, the rule, the catch.
- Write it last, from the finished post. Every line says only what the post
  says: no new claim, number or name.
- The post's own voice: "I" where the post is first person, "you" for the
  reader. Short sentences; each line is at most 200 characters.
- Not a teaser and not the description again. "Opus 5.5 cost about half as much
  per line" beats "I compared four models and the results surprised me".
- When an update note opens the post, the first line says what the update
  changed, starting "Update:", and the rest says what still holds.
- Name the tool when the post is about one ("mig is a meeting scheduler…"), but
  put no links or repository in it: a post about a project already opens with
  those links, from `relatedTool`.

## How a post opens

The first paragraph under the TL;DR is the event, the finding or the answer
itself, in the reader's words. Who the post is for shows in that first line,
through the problem it names: "If Authelia guards your services, Gatus can't
tell a dead one from a live one." beats "This post is for people who run their
own services… I'll show what zond does…".

- A post never opens with a paragraph about the post, a preview of its sections,
  or its title repeated as a question. The old "What is it about?" and "Who is
  it for?" openings and "Today I'll share my approach to…" are the shape to
  avoid.
- A disclaimer (a bias, the method, a pinned commit) goes below the first
  screen, in one line next to the claim it qualifies.
- A post that continues an earlier one links back in its first paragraph, after
  the point: "In my previous blog post, I shared my opinion on why you should be
  brave..."

## Sentences

- "I" for what Anton did, "you" for the reader. "We" means real people who were
  there ("we were on a Skype call for 9 hours every day"), and also opens some
  articles ("we'll explore what Drone CI is"); in a new draft, prefer "I'll
  show" to that article "we".
- Fragments are allowed for rhythm: "Where it makes sense. When it makes sense."
  and "You'll change it later. Maybe. Or maybe never."
- Conversational openers: "Ok, so what's next?", "By the way,".
- English as a second language shows in small ways (a missing article here and
  there). Keep the directness; fix grammar mistakes in new drafts rather than
  imitating them.

## Personal experience and mistakes

The story passages tell Anton's own experience with real detail and some
self-irony:

- A mistake owned up front: "It was the first time I had made a big mistake."
- Humour at his own expense: "I wanted a fancy car. Well, as fancy as I could
  afford :D"
- Lessons drawn from what clients did, without naming them: "Many of my clients
  spent years developing a fully functioning app".
- Numbers he actually had, laid out plainly, one line per year: hourly rate,
  hours worked and monthly income. These come only from Anton and are never
  filled with a flagged guess.

## Structure

- `##` headings as questions or plain labels: "What to build?", "How to build
  it?", "When to build?". `###` for the parts of one section.
- A numbered list of principles, then one `###` section per principle ("Let's
  look at each principle deeper.").
- A blockquote for the one line the reader should remember: "It's better to have
  a solid half than a shitty whole."
- An image or two per section with an alt text that is itself a joke or a point:
  "You can't screw up too much if you do something small".
- A post about something visual (a tool, a UI, a chart) opens with a real
  screenshot right under the TL;DR, so the reader sees the thing before the
  argument, and shows more of it where the text talks about it. The same crop,
  1000×420, is the Dev.to cover (`coverImage`, docs/publishing.md).
- Technical posts show the real config or code block, then explain it line by
  line in a numbered list.

## How a post closes

The rule is the global `blog-post` skill, section 5 "Voice", and what the page
ends with is in AGENTS.md "Blog posts". Two shapes from Anton's own posts:

- A short push to act on the post's own advice, not a summary: "Make yourself a
  24h hackathon, develop a single-feature MVP, and just" ship it.
- A question to the reader, or a pointer to the next part.

## Phrases to keep out of new drafts

The list of what reads as generated is the global `owner-voice` skill, "Every
text". These also turn up in Anton's own posts and stay out of new drafts:

- "In conclusion", "essential for success", "vast library", "powerful, flexible,
  and easy-to-use".
- Rhetorical sales questions stacked at the start ("Are you tired of...?
  Does...? Are you frustrated...?").
- Bullet lists where every item starts with the same verb pattern and says
  nothing specific.
- Sign-offs such as "Trust me, it's worth it!" and "Good luck!".
- Emoji (the site's `test/no-emoji.test.ts` fails on them anyway, outside quoted
  code samples).

## Channel texts

Every link in a channel text is a tagged link printed by
`deno task publish:blog <slug>` or `deno task links /blog/<slug>`; never type
one by hand (docs/utm.md). Agents write these texts; Anton pastes them. Agents
never post.

| Channel     | Shape                                                                                                                                                                                                                                                 |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| X           | One post, at most 280 characters with the link (X counts any link as 23). The single most concrete finding or number from the post, first person, then the `x` link. No hashtag wall; one at most.                                                    |
| LinkedIn    | Three to six short paragraphs. Open with the finding or the mistake, not with "I'm excited to share". A line of context, what changed, then the `linkedin` link on its own line.                                                                      |
| Reddit      | A title that states the finding plainly, no clickbait. A body that stands on its own: what was done, what was found, one caveat, then the link. Suggest two or three subreddits that fit the topic; each gets its own `--content r-<subreddit>` link. |
| Hacker News | A title only, at most 80 characters, factual, no adjectives or exclamation marks. The `hn` link is the submission URL.                                                                                                                                |
| Telegram    | Anton's own channel, read by people who already follow him. Two to four short paragraphs, first person and informal: what happened or what he found, why it matters to him, then the `telegram` link on its own line. No hashtags.                    |
| Newsletter  | Sent by `publish:blog` once the post is live, with no one asked first: the post's letter with its `email` links (docs/publishing.md).                                                                                                                 |
