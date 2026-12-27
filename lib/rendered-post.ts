/**
 * A blog post's body, rendered once per process. Rendering is synchronous and
 * the files do not change within a deploy.
 */
import { postBody, renderBlogPost, type RenderedPost } from "./markdown.ts"
import { postImageSizes } from "./post-image-sizes.ts"

/** What {@link createRenderedPost} may be given; tests pass their own. */
export interface RenderedPostSources {
  /** A post file's text. */
  read?: (slug: string) => Promise<string>
  render?: typeof renderBlogPost
  /** Whether to keep results; off in development, where posts change. */
  keep?: boolean
}

/**
 * Builds a `slug => rendered post` function that keeps each result. It answers
 * `null` for a file that cannot be read or has no body, and rejects when the
 * render throws; neither is kept. Nothing evicts an entry, so call it only
 * with a slug from `blogArticles`: that bounds the map.
 */
export function createRenderedPost({
  read = (slug) => Deno.readTextFile(`content/blog/${slug}.md`),
  render = renderBlogPost,
  keep = !import.meta.env?.DEV,
}: RenderedPostSources = {}) {
  const posts = new Map<string, Promise<RenderedPost | null>>()

  async function build(slug: string): Promise<RenderedPost | null> {
    let markdown: string
    try {
      markdown = await read(slug)
    } catch {
      return null
    }
    const body = postBody(markdown)
    if (!body) return null
    return await render(body, {
      slug,
      imageSizes: await postImageSizes(body),
    })
  }

  return (slug: string): Promise<RenderedPost | null> => {
    const kept = posts.get(slug)
    if (kept) return kept
    const post = build(slug)
    if (keep) {
      // Stored before it settles, so requests that arrive together share it.
      posts.set(slug, post)
      const drop = () => posts.delete(slug)
      post.then((result) => result || drop(), drop)
    }
    return post
  }
}

/** The post page's own instance. */
export const renderedPost = createRenderedPost()
