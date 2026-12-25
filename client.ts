// Import CSS files here for hot module reloading to work.
import "./assets/styles.css"
import { options } from "preact"
import { lockVersionedPicture } from "./lib/image-versions.ts"

// Hydration must leave a versioned picture's address as the server wrote it.
const previousVNodeHook = options.vnode
options.vnode = (vnode) => {
  lockVersionedPicture(vnode)
  previousVNodeHook?.(vnode)
}
