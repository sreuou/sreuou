'use strict';

const { githubFetch, GITHUB_OWNER, setJsonHeaders } = require('../../../lib/github');
const { rateLimit, recordMetric, cacheGet, cacheSet } = require('../../../lib/api-utils');

module.exports = async function handler(req, res) {
  setJsonHeaders(res);
  const started = Date.now();
  if (req.method !== 'GET') { res.setHeader('Allow', 'GET'); return res.status(405).json({ error: 'Method not allowed.' }); }
  if (!await rateLimit(req, res, { prefix: 'github-profile', limit: 60 })) return res.status(429).json({ error: 'Too many requests.' });
  try {
    let data = await cacheGet('sreuou:github:profile:v1');
    if (!data) {
      const result = await githubFetch('/users/' + encodeURIComponent(GITHUB_OWNER));
      const p = result.data;
      data = { login:p.login, name:p.name, avatarUrl:p.avatar_url, bio:p.bio, url:p.html_url, publicRepos:p.public_repos, followers:p.followers, following:p.following, publicGists:p.public_gists };
      await cacheSet('sreuou:github:profile:v1', data, 300);
    }
    await recordMetric('/api/v1/github/profile', 200, Date.now() - started);
    return res.status(200).json({ success:true, data });
  } catch (error) {
    await recordMetric('/api/v1/github/profile', 502, Date.now() - started);
    return res.status(502).json({ success:false, error:'Unable to load public GitHub profile.' });
  }
};
