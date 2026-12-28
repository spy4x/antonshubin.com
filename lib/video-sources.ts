// Where every tool clip comes from (#521). A demo video has one copy, in its
// project's repository under `media/demo/`, with the recipe that remakes it;
// `deno task pull:videos` copies the files below from that repository at the
// pinned commit into `static/video/tools/<slug>/`. To take a newer clip, change
// the commit and run the task (docs/images.md "Videos").

/** One set of files pulled from one repository at one commit. */
export interface VideoSource {
  /** The folder under `static/video/tools/`: the tool's slug. */
  slug: string
  /** The repository under github.com/spy4x. */
  repo: string
  /** The full 40-character commit the files are read at. */
  commit: string
  /** Each local file name in the slug's folder, mapped to its path in the repository. */
  files: Readonly<Record<string, string>>
}

/** The files of a clip in its repository's `media/demo/`, under the same names here. */
export const DEMO_FILES = [
  "demo.webm",
  "demo.mp4",
  "poster.webp",
  "poster-640.webp",
  "captions.vtt",
] as const

function demo(slug: string, commit: string, repo = slug): VideoSource {
  return {
    slug,
    repo,
    commit,
    files: Object.fromEntries(DEMO_FILES.map((f) => [f, `media/demo/${f}`])),
  }
}

/** Every pulled clip, and Seed's admin panel video. */
export const VIDEO_SOURCES: readonly VideoSource[] = [
  demo("mig", "90f50f33f6785efecf1d2fe8994546281866010f"),
  demo("oko", "d93c6b329fcd47d4a9bef91533fdbe0c52f45cf1"),
  demo("zond", "7744aaab8e64f31379bda47626aeaeaee911ecd5"),
  demo("caldav-mcp", "54b014cd5306aa11824f085a7cd07141d55cb259"),
  demo("caldav-tasks-web", "1a8c7f84f0db43628f0d9c8a9b17ea7dad7e9109"),
  demo("preact-components", "3a58c15a05d1aa6c293587b77d7bea1213b2772d"),
  demo("rostok", "344ce8b16c1e6671b6bdc1b2fac560600ec67953"),
  demo("ts-libs", "d58a2176f21c78a366aa13dfd837aefe5405362b"),
  demo("dotfiles", "166af7060f46fc9027ef7eb8d8762aede0c1e8d7"),
  demo("seed", "25ae8f6e1d64247952b7dd316bc556ce92404c3a"),
  // The still only: the clip's title and end cards say Financy, the old name.
  {
    slug: "pursekin",
    repo: "pursekin",
    commit: "18a97592268277a66ae4af264441e49e98c682d7",
    files: {
      "poster.webp": "media/demo/poster.webp",
      "poster-640.webp": "media/demo/poster-640.webp",
    },
  },
  // The reviewer clip, since the demo clip shows the old name, Ringmaster. A
  // private repository: pull it with GITHUB_TOKEN set (scripts/pull-videos.ts).
  {
    slug: "issuemill",
    repo: "issuemill",
    commit: "c38fd3f63e2f8461d64af6d728d69439d123d615",
    files: {
      "demo.webm": "media/reviewer/reviewer.webm",
      "demo.mp4": "media/reviewer/reviewer.mp4",
      "poster.webp": "media/reviewer/reviewer-poster.webp",
      "poster-640.webp": "media/reviewer/reviewer-poster-640.webp",
      "captions.vtt": "media/reviewer/captions.vtt",
    },
  },
  {
    slug: "seed",
    repo: "seed",
    commit: "25ae8f6e1d64247952b7dd316bc556ce92404c3a",
    files: {
      "admin-panel.webm": "apps/mpa/media/video/admin-panel.webm",
      "admin-panel.mp4": "apps/mpa/media/video/admin-panel.mp4",
      "admin-panel-poster-1920.webp":
        "apps/mpa/static/video/admin-panel-poster-1920.webp",
    },
  },
]

/** The raw URL of one file of a source. */
export function rawUrl(source: VideoSource, path: string): string {
  return `https://raw.githubusercontent.com/spy4x/${source.repo}/${source.commit}/${path}`
}
