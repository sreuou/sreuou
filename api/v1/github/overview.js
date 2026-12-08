'use strict';

const { loadOverview, setJsonHeaders } = require('../../../lib/github');
const { rateLimit, cacheGet, cacheSet, recordMetric, noStore } = require('../../../lib/api-utils');

module.exports = async function handler(req, res) {
  setJsonHeaders(res);
  const started = Date.now();
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed.' });
  }
  if (!await rateLimit(req, res, { prefix: 'github-overview', limit: 60, windowSeconds: 60 })) {
    noStore(res);
    return res.status(429).json({ success: false, error: 'Too many requests.' });
  }

  const fresh = req.query && req.query.fresh === '1';
  const ttl = process.env.GITHUB_TOKEN ? 20 : 180;
  const key = 'sreuou:github:overview:v1';
  try {
    let data = fresh ? null : await cacheGet(key);
    if (!data) {
      data = await loadOverview();
      await cacheSet(key, data, ttl);
    }
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=' + ttl + ', stale-while-revalidate=' + (ttl * 2));
    await recordMetric('/api/v1/github/overview', 200, Date.now() - started);
    return res.status(200).json(data);
  } catch (error) {
    noStore(res);
    await recordMetric('/api/v1/github/overview', 502, Date.now() - started);
    return res.status(error.status === 404 ? 404 : error.status === 403 ? 503 : 502).json({
      success: false, error: 'Unable to load public GitHub data right now.',
      upstreamStatus: error.status || null
    });
  }
};
