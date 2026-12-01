export default async function handler(req, res) {
  const { path = '', ...params } = req.query;
  const cleanPath = String(path).replace(/^\/+|\/+$/g, '');

  // Only allow the two kinds of request our app makes:
  // searching releases, and loading one release by its id.
  const allowed = /^release(\/[0-9a-fA-F-]{36})?$/;

  if (!allowed.test(cleanPath)) {
    res.status(400).json({ error: 'Invalid path' });
    return;
  }

  const search = new URLSearchParams();

  for (const [key, value] of Object.entries(params)) {
    search.set(key, Array.isArray(value) ? value[0] : value);
  }

  const url = `https://musicbrainz.org/ws/2/${cleanPath}?${search.toString()}`;
  const headers = {
    'User-Agent':
      'AlbumFinder/1.0 ( https://github.com/pradheep1619/Album-Finder )',
    Accept: 'application/json',
  };

  try {
    let response;

    // Retry up to 3 times if MusicBrainz temporarily responds with 503 (busy).
    for (let attempt = 0; attempt < 3; attempt += 1) {
      response = await fetch(url, { headers });

      if (response.status !== 503 || attempt === 2) {
        break;
      }

      const retryAfter = Number(response.headers.get('retry-after')) || 1;
      const delayMs = Math.min(Math.max(retryAfter, 1), 2) * 1100;
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }

    const body = await response.text();

    // Only cache good answers, never errors.
    if (response.ok) {
      res.setHeader(
        'Cache-Control',
        's-maxage=3600, stale-while-revalidate=86400'
      );
    }

    res.status(response.status);
    res.setHeader(
      'Content-Type',
      response.headers.get('content-type') || 'application/json'
    );
    res.send(body);
  } catch {
    res.status(502).json({ error: 'Could not reach MusicBrainz' });
  }
}