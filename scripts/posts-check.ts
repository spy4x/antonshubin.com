import { loadBlogArticles } from "../lib/blog-posts.ts"

/**
 * Loads the posts the way the server does at start, which throws on a post
 * with a missing cover file. The deploy calls it before touching the server, so
 * a broken post stops the deploy instead of crashing the new container.
 */
export function checkPosts(load: () => unknown = loadBlogArticles): void {
  try {
    load()
  } catch (error) {
    throw new Error(
      `a blog post fails to load, so the container would crash at start: ${
        error instanceof Error ? error.message : error
      }`,
    )
  }
}
