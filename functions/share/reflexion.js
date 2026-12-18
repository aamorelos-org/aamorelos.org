function escapeHtml(value = '') {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function absoluteUrl(value = '') {
  const raw = String(value || '').trim();
  if (!raw) return '';
  if (/^https?:\/\//i.test(raw)) return raw;
  return `https://aamorelos.org/${raw.replace(/^\/+/, '')}`;
}

function plainText(html = '', max = 200) {
  const text = String(html)
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h1|h2|h3|h4|h5|h6|blockquote)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim();
  if (max > 0 && text.length > max) return `${text.slice(0, max - 1).trim()}…`;
  return text;
}

export async function onRequestGet(context) {
  const { request } = context;
  const url = new URL(request.url);
  const identifier = String(url.searchParams.get('slug') || url.searchParams.get('id') || '')
    .trim()
    .replace(/[^a-zA-Z0-9._-]/g, '');

  if (!identifier) {
    return Response.redirect('https://aamorelos.org/reflexiones', 302);
  }

  let reflection = null;
  try {
    const apiRes = await fetch(`https://api.aamorelos.org/aa/api/v1/reflexiones/${encodeURIComponent(identifier)}`, {
      headers: { Accept: 'application/json', 'User-Agent': 'aamorelos-og-share/1.0' },
    });
    if (apiRes.ok) {
      const payload = await apiRes.json();
      reflection = payload?.data || null;
    }
  } catch {
    // fallback redirect abajo
  }

  if (!reflection) {
    return Response.redirect('https://aamorelos.org/reflexiones', 302);
  }

  const title = String(reflection.titulo || 'Reflexión AA Morelos').trim();
  const description = plainText(reflection.descripcion || '', 200) || 'Reflexión de A.A. Morelos, 6to Distrito.';
  const image = absoluteUrl(reflection.imagen_og || reflection.imagen || '') || 'https://aamorelos.org/favicon.svg';
  const slogan = String(reflection.slogan || identifier).trim();
  const spaUrl = `https://aamorelos.org/pages/reflexiones/${encodeURIComponent(slogan)}`;
  const shareUrl = `https://aamorelos.org/share/reflexion?slug=${encodeURIComponent(slogan || identifier)}`;

  const html = `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)} | AA Morelos</title>
  <meta name="description" content="${escapeHtml(description)}">
  <link rel="canonical" href="${escapeHtml(spaUrl)}">

  <meta property="og:type" content="article">
  <meta property="og:site_name" content="AA Morelos">
  <meta property="og:title" content="${escapeHtml(title)}">
  <meta property="og:description" content="${escapeHtml(description)}">
  <meta property="og:image" content="${escapeHtml(image)}">
  <meta property="og:image:secure_url" content="${escapeHtml(image)}">
  <meta property="og:image:type" content="image/webp">
  <meta property="og:url" content="${escapeHtml(shareUrl)}">

  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${escapeHtml(title)}">
  <meta name="twitter:description" content="${escapeHtml(description)}">
  <meta name="twitter:image" content="${escapeHtml(image)}">

  <meta http-equiv="refresh" content="0;url=${escapeHtml(spaUrl)}">
</head>
<body>
  <p>Redirigiendo a <a href="${escapeHtml(spaUrl)}">${escapeHtml(title)}</a>...</p>
  <script>window.location.replace(${JSON.stringify(spaUrl)});</script>
</body>
</html>`;

  return new Response(html, {
    headers: {
      'content-type': 'text/html; charset=UTF-8',
      'cache-control': 'public, max-age=300',
      'x-content-type-options': 'nosniff',
    },
  });
}
