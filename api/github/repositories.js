'use strict';

const { GITHUB_OWNER, githubFetch, publicRepository, setJsonHeaders, setCacheHeaders, methodNotAllowed } = require('../../lib/github');

module.exports = async function handler(req, res) {
  setJsonHeaders(res);
  if (req.method !== 'GET') return methodNotAllowed(res);
  setCacheHeaders(res, process.env.GITHUB_TOKEN ? 10 : 180);

  try {
    const result = await githubFetch('/users/' + encodeURIComponent(GITHUB_OWNER) + '/repos?sort=updated&direction=desc&per_page=100&type=owner');
    const repositories = (Array.isArray(result.data) ? result.data : [])
      .filter(publicRepository)
      .sort(function (a, b) {
        return new Date(b.pushed_at || b.updated_at) - new Date(a.pushed_at || a.updated_at);
      })
      .map(function (repo) {
        return {
          id: repo.id,
          name: repo.name,
          fullName: repo.full_name,
          description: repo.description,
          url: repo.html_url,
          homepage: repo.homepage,
          language: repo.language,
          stars: repo.stargazers_count,
          forks: repo.forks_count,
          updatedAt: repo.updated_at,
          pushedAt: repo.pushed_at,
          topics: Array.isArray(repo.topics) ? repo.topics.slice(0, 6) : []
        };
      });
    return res.status(200).json({ count: repositories.length, updatedAt: new Date().toISOString(), repositories: repositories });
  } catch (error) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(502).json({ error: 'Unable to load repositories from GitHub.' });
  }
};
