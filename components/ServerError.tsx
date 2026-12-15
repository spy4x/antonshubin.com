import { Head } from "fresh/runtime"
import { Layout } from "./Layout.tsx"
import { IconWrench as WrenchIcon } from "@spy4x/preact-icons"

/**
 * The "server error" page (#781), rendered by routes/_middleware.ts when a
 * route throws, and by routes/_500.tsx for an error thrown before it runs.
 */
export function ServerError() {
  return (
    <Layout currentPath="/500">
      <Head>
        <title>Server error — Anton Shubin</title>
        <meta name="robots" content="noindex, nofollow" />
      </Head>
      <div class="max-w-2xl mx-auto px-4 py-24 text-center">
        <WrenchIcon class="w-16 h-16 mb-6 mx-auto text-graphite" />
        <h1 class="text-3xl sm:text-4xl text-parchment mb-4 text-balance">
          500
        </h1>
        <p class="text-xl text-graphite mb-2">
          Something went wrong on my end.
        </p>
        <p class="text-graphite mb-8 max-w-md mx-auto">
          An unexpected error occurred. I have been notified and will look into
          it shortly.
        </p>
        <div class="flex flex-wrap justify-center gap-4">
          <a
            href="/"
            aria-current="false"
            class="inline-flex items-center gap-2 px-6 py-3 bg-transparent border border-rule-strong text-parchment hover:bg-lamp font-semibold rounded-lg transition-colors"
          >
            ← Back to home
          </a>
          <a
            href="/book"
            class="inline-flex items-center gap-2 px-6 py-3 bg-transparent border border-rule-strong hover:bg-lamp text-parchment font-semibold rounded-lg transition-colors"
          >
            Report this issue
          </a>
        </div>
      </div>
    </Layout>
  )
}
