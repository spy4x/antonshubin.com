import type { JSX } from "preact"
import { SITE_NAME } from "../brand.ts"
import { eventAttrs } from "../content/analytics.ts"
import { ROLE } from "../content/home.ts"
import { EMAIL_HREF } from "../content/site-nav.ts"

const AUTHOR_LINE =
  `I build greenfield SaaS on a modern, lightweight stack, alone or with a team of senior developers from my own pool, and I cover full-stack, DevOps and architecture.`
const REPLY_ASK = `Questions, or a different result? Reply by email:`
const REPLY_PROMISE = `It comes straight to me.`

/**
 * The end of a post: who wrote it and an invitation to reply by email, in the post's column. The
 * newsletter's signup follows while it is on. A post never ends in a sales pitch.
 */
export function AuthorBox(
  { slug, gutter, column }: { slug: string; gutter: string; column: string },
): JSX.Element {
  return (
    <section
      aria-labelledby="post-author"
      class={`site-glow border-t border-subtle ${gutter} py-12 lg:py-16`}
      data-e2e="blog-post-author"
    >
      <div class={`${column} flex flex-col gap-4`}>
        <div class="flex items-center gap-4">
          <img
            src="/img/photo-192.webp"
            alt=""
            width="56"
            height="56"
            loading="lazy"
            class="size-14 rounded-full border border-subtle"
          />
          <div>
            <p id="post-author" class="font-semibold">{SITE_NAME}</p>
            <p class="text-sm text-muted">{ROLE}</p>
          </div>
        </div>
        <p class="text-muted">{AUTHOR_LINE}</p>
        <p class="text-sm text-muted">
          {REPLY_ASK}{" "}
          <a
            href={EMAIL_HREF}
            class="text-primary underline underline-offset-4"
            {...eventAttrs(`outbound`, { to: `email`, item: slug })}
          >
            {EMAIL_HREF.replace(`mailto:`, ``)}
          </a>. {REPLY_PROMISE}
        </p>
      </div>
    </section>
  )
}
