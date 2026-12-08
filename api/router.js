'use strict';

// One catch-all serverless function keeps the portfolio within the Vercel Hobby
// plan's function-count limit while preserving the public URL structure.
const routes = {
  'health': require('../routes/health'),
  'docs': require('../routes/docs'),
  'github/overview': require('../routes/github/overview'),
  'github/profile': require('../routes/github/profile'),
  'github/repositories': require('../routes/github/repositories'),
  'github/activity': require('../routes/github/activity'),
  'github/commits': require('../routes/github/commits'),
  'github/webhook': require('../routes/github/webhook'),
  'v1/docs': require('../routes/v1/docs'),
  'v1/events': require('../routes/v1/events'),
  'v1/projects': require('../routes/v1/projects'),
  'v1/live': require('../routes/v1/live'),
  'v1/github/overview': require('../routes/v1/github/overview'),
  'v1/github/profile': require('../routes/v1/github/profile'),
  'v1/github/repositories': require('../routes/v1/github/repositories'),
  'v1/github/activity': require('../routes/v1/github/activity'),
  'v1/github/commits': require('../routes/v1/github/commits'),
  'admin/login': require('../routes/admin/login'),
  'admin/session': require('../routes/admin/session'),
  'admin/overview': require('../routes/admin/overview'),
  'admin/projects': require('../routes/admin/projects'),
  'admin/live': require('../routes/admin/live')
};

async function readJsonBody(req) {
  if (req.body !== undefined) return { ok: true };
  const contentType = String(req.headers['content-type'] || '');
  if (!/application\/json/i.test(contentType)) {
    req.body = {};
    return { ok: true };
  }

  const chunks = [];
  let size = 0;
  try {
    for await (const chunk of req) {
      size += chunk.length;
      if (size > 1024 * 1024) return { ok: false, status: 413, error: 'Request body too large.' };
      chunks.push(Buffer.from(chunk));
    }
    const raw = Buffer.concat(chunks).toString('utf8');
    req.body = raw ? JSON.parse(raw) : {};
    return { ok: true };
  } catch (error) {
    return { ok: false, status: 400, error: 'Invalid JSON request body.' };
  }
}

module.exports = async function handler(req, res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

  let pathname;
  try {
    pathname = new URL(req.url, 'https://sreuou.invalid').pathname;
  } catch {
    return res.status(400).json({ success: false, error: 'Invalid request path.' });
  }

  // The rewrite in vercel.json sends every /api/:path* request to this
  // single file-based Function and passes the original path as the query path.
  const queryPath = req.query && req.query.path;
  const rawRoute = Array.isArray(queryPath) ? queryPath.join('/') :
    (typeof queryPath === 'string' && queryPath.length ? queryPath : pathname.replace(/^\/api\/?/, ''));
  let routeName;
  try {
    routeName = decodeURIComponent(String(rawRoute))
      .replace(/^\/+/, '')
      .replace(/^api\//, '')
      .replace(/\/+$/, '');
  } catch {
    return res.status(400).json({ success: false, error: 'Invalid API route encoding.' });
  }
  const target = routes[routeName];
  if (!target) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(404).json({ success: false, error: 'API route not found.' });
  }

  // GitHub webhook verification needs the untouched raw request bytes.
  if (routeName !== 'github/webhook' && ['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method)) {
    const parsed = await readJsonBody(req);
    if (!parsed.ok) {
      res.setHeader('Cache-Control', 'no-store');
      return res.status(parsed.status).json({ success: false, error: parsed.error });
    }
  }

  return target(req, res);
};

// Disable Vercel's automatic parser so the GitHub webhook can validate the raw body.
module.exports.config = { api: { bodyParser: false } };
