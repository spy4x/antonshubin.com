/**
 * Returns `req` itself when its path decodes, else a copy whose every `%` in
 * the path is written as `%25`; the query string stays as it was. Fresh's
 * router runs `decodeURI` on route params before any middleware and outside
 * its `try`, so an address like `/blog/100%` threw there and answered a bare
 * server error (#1098). The copy matches no real page, so it answers the
 * usual not-found page.
 */
export function decodableRequest(req: Request): Request {
  const url = new URL(req.url)
  try {
    decodeURI(url.pathname)
    return req
  } catch {
    url.pathname = url.pathname.replaceAll("%", "%25")
    return new Request(url, req)
  }
}
