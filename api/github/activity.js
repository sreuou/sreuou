'use strict';

const { GITHUB_OWNER, githubFetch, normalizeEvent, setJsonHeaders, setCacheHeaders, methodNotAllowed } = require('../../lib/github');

module.exports = async function handler(req, res) {
  setJsonHeaders(res);
  if (req.method !== 'GET') return methodNotAllowed(res);
  setCacheHeaders(res, process.env.GITHUB_TOKEN ? 10 : 180);

  try {
    const result = await githubFetch('/users/' + encodeURIComponent(GITHUB_OWNER) + '/events/public?per_page=30');
    const events = Array.isArray(result.data) ? result.data.slice(0, 20).map(normalizeEvent) : [];
    return res.status(200).json({ count: events.length, updatedAt: new Date().toISOString(), events: events });
  } catch (error) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(502).json({ error: 'Unable to load public GitHub activity.' });
  }
};
