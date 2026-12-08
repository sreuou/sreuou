'use strict';

const { GITHUB_OWNER, githubFetch, setJsonHeaders, setCacheHeaders, methodNotAllowed } = require('../../lib/github');

module.exports = async function handler(req, res) {
  setJsonHeaders(res);
  if (req.method !== 'GET') return methodNotAllowed(res);
  setCacheHeaders(res, process.env.GITHUB_TOKEN ? 30 : 300);

  try {
    const result = await githubFetch('/users/' + encodeURIComponent(GITHUB_OWNER));
    const data = result.data;
    return res.status(200).json({
      login: data.login,
      name: data.name,
      avatarUrl: data.avatar_url,
      bio: data.bio,
      url: data.html_url,
      publicRepos: data.public_repos,
      followers: data.followers,
      following: data.following,
      publicGists: data.public_gists,
      updatedAt: new Date().toISOString()
    });
  } catch (error) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(error.status === 404 ? 404 : 502).json({ error: 'GitHub profile is temporarily unavailable.' });
  }
};
