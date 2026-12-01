// Authored tags take precedence over Holm's generated social-card fallbacks.
const escapeHtml = (value) =>
  String(value).replace(/[&<>"']/g, (character) => {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]
  })

function metadata(config, publicUrl) {
  const title = escapeHtml(config.title)
  const description = escapeHtml(config.description)
  const tags = [
    '<title>' + title + '</title>',
    '<meta name="description" content="' + description + '">',
    '<meta property="og:title" content="' + title + '">',
    '<meta property="og:description" content="' + description + '">',
    '<meta property="og:type" content="website">',
    '<meta name="twitter:title" content="' + title + '">',
    '<meta name="twitter:description" content="' + description + '">',
  ]
  if (publicUrl) {
    const url = new URL(publicUrl)
    if (
      !['http:', 'https:'].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.pathname !== '/' ||
      url.search ||
      url.hash
    ) {
      throw new Error(
        'HOLM_PUBLIC_URL must be an HTTP(S) origin without credentials, path, query or fragment.'
      )
    }
    // Use the untouched upstream pencil artwork, not the generated Holm card.
    const image = escapeHtml(new URL('/logo512.png', url).href)
    tags.push(
      '<meta property="og:image" content="' + image + '">',
      '<meta property="og:image:type" content="image/png">',
      '<meta property="og:image:width" content="512">',
      '<meta property="og:image:height" content="512">',
      '<meta property="og:image:alt" content="' + title + ' pencil logo">',
      '<meta name="twitter:card" content="summary">',
      '<meta name="twitter:image" content="' + image + '">',
      '<meta name="twitter:image:alt" content="' + title + ' pencil logo">'
    )
  }
  return tags.join('')
}

module.exports = metadata
