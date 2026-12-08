'use strict';

const { loadOverview, setJsonHeaders, setCacheHeaders, methodNotAllowed } = require('../../lib/github');

module.exports = async function handler(req, res) {
  setJsonHeaders(res);
  if (req.method !== 'GET') return methodNotAllowed(res);

  // The unauthenticated GitHub REST API is rate-limited.
  // Optional server-side GITHUB_TOKEN enables a much shorter cache window.
  const cacheSeconds = req.query && req.query.fresh === '1'
    ? 0
    : (process.env.GITHUB_TOKEN ? 10 : 180);
  setCacheHeaders(res, cacheSeconds);

  try {
    const data = await loadOverview();
    return res.status(200).json(data);
  } catch (error) {
    const status = error.status === 404 ? 404 : error.status === 403 ? 503 : 502;
    res.setHeader('Cache-Control', 'no-store');
    return res.status(status).json({
      success: false,
      error: 'Unable to load public GitHub data right now.',
      upstreamStatus: error.status || null,
      rateLimitRemaining: error.rateLimitRemaining || null,
      rateLimitResetsAt: error.rateLimitReset ? new Date(Number(error.rateLimitReset) * 1000).toISOString() : null
    });
  }
};
