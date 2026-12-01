// TEST ONLY: adapt an origin-form HTTP target to the in-process Fetch handler.
export const FIXTURE_ORIGIN = 'http://localhost:3001'

export function createFixtureRequest(target, options = {}) {
  // Do not accept absolute URLs, authorities, fragments or URL-parser ambiguities.
  if (
    typeof target !== 'string' ||
    target.length > 4096 ||
    !target.startsWith('/') ||
    target.startsWith('//') ||
    /[\\\s\u0000-\u001f\u007f#]/.test(target)
  )
    throw new TypeError('Expected a local origin-form request target.')

  // Construct the authority from a constant, never from a target or Host header.
  // Path/search setters cannot change this origin, even when query values are URLs.
  const url = new URL(FIXTURE_ORIGIN)
  const query = target.indexOf('?')
  url.pathname = query === -1 ? target : target.slice(0, query)
  url.search = query === -1 ? '' : target.slice(query)
  // This only creates a Request object. The caller dispatches it locally, not over HTTP.
  return new Request(url, options)
}
