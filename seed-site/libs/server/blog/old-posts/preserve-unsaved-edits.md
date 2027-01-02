---
title: "How to preserve unsaved edits after a failed reload"
description: "Keep the draft while a note reloads. Use a delayed read to test that even the words typed just before the request fails survive."
tldr:
  - "Leave the draft alone while you reload a note. If the read fails temporarily, show the error on the form."
  - "Type something after the request starts. A test that checks only the earlier edits can miss data loss."
  - "An offline cache can return a note successfully. Test that case separately."
intro: "I can restore every word you had when you clicked Reload and still lose a whole sentence. You typed it while I was busy reloading."
coverImage: "/img/blog/preserve-unsaved-edits/cover.png"
coverAlt: "A smiling sheet of paper shelters under an orange umbrella while a cloud rains red crosses."
coverSize: "720x302"
publishedAt: "2026-12-27"
readTime: 3
topic: "developers"
relatedTool: "seed"
---

To preserve unsaved edits after a failed reload, leave the draft in the editor
while you fetch the replacement. If the request times out, put the error on the
form. Resist the temptation to restore a backup you took when the user clicked
Reload.

What's wrong with my backup? I made it a sentence too early.

## 1. Type while the request is pending

I use a throwaway note in a test of the notes store in [Seed](/tools/seed), my
SaaS starter. Keep your real work out of this one. A successful reload replaces
your draft, even if the note came from the cache.

Say you change the title to "Mine" and try to save it. Someone else has already
saved a newer version. You follow the link to reload the note. While you wait,
you type "Still typing" in the body.

This is a reload inside the open editor. Refreshing the browser tab is a
different problem.

Here's the part I like in the
[test for the notes store](https://github.com/spy4x/seed/blob/e56ba4f88f4c8441200e1edf99542aae8eef9e85/apps/spa/src/state/notes.test.ts#L501-L533).
The test gets to decide exactly when the network gives up.

```ts
const read = Promise.withResolvers<{ note: NoteItem }>()
const reads = [read.promise]
const { store } = harness({
  pages: [{ notes: [item("a")], nextCursor: null }],
  update: () => Promise.reject(conflict(2)),
  get: () => reads.shift() ?? Promise.resolve({ note: item("a", 2, "Theirs") }),
})
await store.open(groupId, "a")
store.editing.value = { ...store.editing.value!, title: "Mine" }
await store.save()

const reload = store.reloadLatest()
store.editing.value = { ...store.editing.value!, body: "Still typing" }
read.reject(new Error("offline"))
await reload
```

The test puts note `a` in `pages`, so
[`open` finds it in the list](https://github.com/spy4x/seed/blob/e56ba4f88f4c8441200e1edf99542aae8eef9e85/apps/spa/src/state/notes.ts#L337-L339)
without calling `get`. That leaves the pending promise in `reads` for the
reload.

I can change the body before I reject that promise. If I put `await` in front of
the first `reloadLatest()`, I'll spend the rest of the afternoon waiting for
myself.

![A camera takes a picture of the title “Mine” while a pencil adds “Still typing” to the original.](/img/blog/preserve-unsaved-edits/snapshot.svg "My backup is already out of date.")

## 2. Check what survived

Restoring the backup would pass a test that checked the title alone. Both copies
say "Mine". Here's what the test checks after the failed read.

```ts
expect(store.editing.value).toMatchObject({
  id: "a",
  title: "Mine",
  body: "Still typing",
  version: 1,
  conflict: true,
})
expect(store.unsaved.value).toBe(true)
expect(store.editErrors.value.form).toBe(NOTE_MESSAGES.load)
expect(store.listError.value).toBeNull()
```

The draft still belongs to note `a`. I edited version 1, and finding out that
version 2 exists didn't magically merge my changes into it. The conflict stays.
The form reports the load error and the notes list stays clear of it.

This is one reason I like [one editor per entity](/blog/one-editor-per-entity).
There's one place to decide which draft an error belongs to.
[Seed's reload function](https://github.com/spy4x/seed/blob/e56ba4f88f4c8441200e1edf99542aae8eef9e85/apps/spa/src/state/notes.ts#L353-L378)
ignores a result if the open note or group no longer matches. If the server says
the note doesn't exist, Seed clears the editor and looks for the note elsewhere.

## 3. What should a retry replace?

The
[link in the conflict message](https://github.com/spy4x/seed/blob/e56ba4f88f4c8441200e1edf99542aae8eef9e85/libs/ui/notes/note-editor-screen.tsx#L457-L469)
lets you start over. It bypasses the usual warning about leaving the page. If
the read succeeds, Seed replaces the draft, including anything you typed while
waiting. I wouldn't wire a background refresh to that function.

On retry, `reads` is empty, so `get` returns version 2. The test ends here.

```ts
await store.reloadLatest()
expect(store.editing.value?.title).toBe("Theirs")
expect(store.unsaved.value).toBe(false)
expect(store.editErrors.value.form).toBeNull()
```

![An envelope marked “Theirs” pops out of a drawer labelled “Cache” beside a crossed-out Wi-Fi symbol.](/img/blog/preserve-unsaved-edits/cache.svg "The network took the day off. The cache came to work.")

There's a catch in that little word `offline`. It's just the error message I
gave the test. In the app,
[Seed's offline layer](https://github.com/spy4x/seed/blob/e56ba4f88f4c8441200e1edf99542aae8eef9e85/apps/spa/src/offline/notes-collection.ts#L151-L166)
can return a local copy when the network fails. As far as the editor is
concerned, the read succeeded. Test that separately with an older cached note.
Would you still want it to replace your draft?

Run the notes tests from the root of
[this Seed checkout](https://github.com/spy4x/seed/tree/e56ba4f88f4c8441200e1edf99542aae8eef9e85).

```sh
deno task test apps/spa/src/state/notes.test.ts
```

Now try to fool the test. Save a copy of `editing.value` before the read in
`reloadLatest()` and put it back on a temporary failure. Run the same command
again. "Mine" survives. "Still typing" gives you away.
