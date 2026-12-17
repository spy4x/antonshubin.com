---
title: "SVG generation with AI got good, and I didn't see it coming"
description: "I asked Claude, Codex and Gemini to hand-write nine blog covers as SVG code. All nine came out valid and on-style, so my sites' covers are moving to code."
tldr:
  - "Claude Opus 5.5, GPT-6.3 Astra and Gemini 4 Neon each hand-wrote three blog covers as SVG code, one attempt each. All nine were valid and on-style."
  - "Astra on Codex was the boldest and the fastest: 10-11 KB files in about 2.5 minutes each. Its suspension bridge was the best single piece."
  - "SVG stays sharp at any size, ships as one small file and diffs in git. The cost: it looks like clean icon-style illustration, never like a painting."
  - "Seed's blog covers are moving to Codex-drawn SVG. Memes stay raster, so this blog keeps its covers."
intro: "I asked three AI models to hand-write blog covers as SVG code. All nine came out valid, on-style and better than I imagined, so my sites' covers are becoming code."
coverImage: "/img/blog/ai-svg-generation/cover.png"
coverAlt: "The \"Is this a pigeon?\" meme: a man labelled \"Me\" points at a butterfly labelled \"An SVG an AI wrote as code\" and asks \"Is this... a real illustration?\""
coverSize: "720x647"
publishedAt: "2026-12-18"
readTime: 6
topic: "ai-mcp"
---

SVG generation with AI is good now, and it surprised me. I asked Claude Opus
5.5, GPT-6.3 Astra and Gemini 4 Neon to hand-write the same three blog covers as
SVG code, with no image tools at all. One attempt each, no edits. All nine files
were valid, on-style and had no stray text or pixels inside. My verdict on the
spot: "All SVGs look great actually, better than I imagined. Astra did the best
in my opinion."

![A three-by-three grid of flat isometric illustrations in violet and lavender. Rows: Claude, Codex, Antigravity. Columns: a plant in a glass terrarium linked to a cloud, two rocky islands joined by a bridge with a ferry below, a violet scaffolding tower around a seedling next to a grown plant](/img/blog/ai-svg-generation/sheet.webp "All nine covers, as each model wrote them. Rows: Claude, Codex, Antigravity.")

## Why did I want covers as code?

[Seed](/tools/seed), my open-source SaaS starter, has a blog at seedsaas.com,
and every post there gets a cover in one house style: a flat vector look, a
gentle isometric view, one violet accent (#59168B) with lavender tints on a
muted lavender-grey background. No text, no logos, no people.

Those covers used to come from OpenAI's image API. On 17 December I moved them
to my Google AI Ultra subscription, through the Antigravity CLI (`agy`). Its
image tool outputs exactly one size, 1344×756, so every cover then got upscaled
to 1600×900.

![The Bernie Sanders "I am once again asking" meme with the captions "Me, to an image tool stuck at 1344×756" and "for a 1600×900 picture"](/img/blog/ai-svg-generation/once-again.webp "Upscaling every cover by 19% gets old.")

Upscaling a picture of a flat vector illustration felt silly. The style already
is vectors. So the obvious question: can the model just write the vectors
itself, as code, and skip the pixels?

## How did I test it?

Same day, a small experiment. Three providers, each through its own coding
agent:

- **Claude**: Opus 5.5, in Claude Code;
- **Codex**: GPT-6.3 Astra, via `codex exec`;
- **Antigravity**: Gemini 4 Neon, via `agy -p`.

Each got the same brief: the house style above, a `viewBox` of 1600×900, under
80 KB, no `<text>` elements, no raster images embedded. The prompt opened like
this:

```text
Hand-write one SVG illustration as code. Do not use any image generation tool,
do not download anything, and do not embed raster images.
```

And three scenes, one cover each:

1. a plant in a sealed glass terrarium, linked to a cloud by a two-way dashed
   line;
2. two rocky islands joined by a bridge, with a ferry below;
3. a violet scaffolding tower around a tiny seedling, next to a full plant
   growing on its own.

One attempt per cover. No edits, and no retries because I didn't like the
result. All nine ran in parallel.

Two things went wrong, both mine. The Claude CLI on that box was not signed in,
so Claude's three covers ran as subagents inside Claude Code instead of
headless. And my first Antigravity run failed because it did not recognise the
model name `pro`; it wanted "Gemini 4 Neon (Medium)" spelled out.

## What did each model draw?

All nine were valid SVG, matched the style and had no text or raster inside.
Past that, each model had its own character, the same way they do with code (I
compared the three on real GitHub issues
[a few days earlier](/blog/claude-code-vs-antigravity-vs-codex)).

Here is the bridge scene from each of them. These are the original SVG files, so
zoom in as far as you like.

![Claude's bridge: two small grey rocky islands on a round violet water disc, joined by a violet arch bridge, with a small white ferry below and a lot of empty space around](/img/blog/ai-svg-generation/claude-bridge.svg "Claude Opus 5.5: calm, small, lots of air.")

**Claude** was the calmest. Small subjects, lots of empty space, very tidy. Its
one miss: the terrarium's arrow to the cloud reads one-way, while the brief
asked for both directions. Files of 16-19 KB, about 3-6 minutes each.

![Codex's bridge: a big violet suspension bridge with two towers and hanging cables between two rocky islands with small pine trees, and a violet and white ferry on the water below](/img/blog/ai-svg-generation/codex-bridge.svg "GPT-6.3 Astra: the suspension bridge, my favourite of all nine.")

**Codex** was the boldest and stuck closest to the brief. Big subjects, strong
violet, nothing wasted. This suspension bridge was the best single piece of the
nine. It also wrote the smallest files, 10-11 KB, and was the fastest, about 2.5
minutes and about 40,000 tokens per image.

![Antigravity's bridge: two pale rocky islands seen from further away, joined by a violet arch bridge with a soft glow, a small ferry and a pier below, over soft background shapes](/img/blog/ai-svg-generation/agy-bridge.svg "Gemini 4 Neon: the most detail, the subject a bit off-centre.")

**Antigravity** put in the most detail: soft background shapes, charcoal
accents, little piers and rocks. Its subjects came out smaller and off-centre,
and its files were the biggest at 30-33 KB, about 3-6 minutes each.

## What does a hand-written SVG look like inside?

Readable, which still amazes me a bit. Here is how Codex drew the bridge's
cables: it defined one cable once, then placed it twice.

```svg
<g id="cable">
  <path d="M0 -12Q86 -45 135 -177Q300 84 465 -177Q515 -45 600 -12" fill="none" stroke="#59168B" stroke-width="7"/>
  <path d="M0 -15Q86 -48 135 -180Q300 81 465 -180Q515 -48 600 -15" fill="none" stroke="#ba8ef0" stroke-width="2.5"/>
  <path d="M29 -26V0M56 -47V0M84 -77V0M110 -119V0M165 -134V0M195 -99V0 ..." stroke="#752bb2" stroke-width="3" fill="none"/>
</g>
...
<use xlink:href="#cable" x="-56" y="-44"/>
...
<use xlink:href="#cable"/>
```

1. The first path is the main cable, a few quadratic curves in the house violet.
2. The second one, three pixels higher and thinner in lavender, is the
   highlight.
3. The third is every hanger from the cable down to the deck, in one path.
4. Each `<use>` line places that same cable again, the first one shifted.

That's what a person would do. It also means I can open the file, change
`#59168B` to another brand's colour, and get the same cover for a different
product. Try that with a PNG.

## What does SVG cost you?

What you get:

- sharp at any size, from a phone to a 4K screen;
- one small file, where a raster cover needs three WebP widths;
- readable and diffable in git, so a cover change shows up in review like code;
- recolourable per brand with a find-and-replace.

![The Buff Doge vs Cheems meme: a muscular Doge labelled "SVG: sharp at any size, one small file" next to a small crying Cheems labelled "Upscaled raster: three WebP widths"](/img/blog/ai-svg-generation/doge-cheems.webp "One file against three widths of an upscaled picture.")

What you give up: the look. Even the best of the nine reads as clean icon-style
illustration. A painted picture with light, texture and mood is still the job of
an image model. For a SaaS blog in a flat vector house style, that's no loss at
all. For a hero image that should feel like a photo, it is.

## What am I changing?

Seed's blog covers, and the covers of my products' blogs, are being redrawn as
SVG by Codex. From now on, every image on my sites starts as code, unless it
obviously needs to be raster.

![The Left Exit 12 meme: a car labelled "Me" swerves off the highway from the straight arrow labelled "Upscaled raster" onto the exit labelled "SVG written as code"](/img/blog/ai-svg-generation/exit-12.webp "Images on my sites start as code now.")

"Obviously needs raster" has one big entry: memes. A meme is a photo or a film
still, and no model should hand-write Bernie's coat in `<path>` elements. So
this blog keeps its meme covers, including this post's. Yes, a post about vector
covers with a raster cover. I know.
