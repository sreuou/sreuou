'use strict';

const { GITHUB_OWNER, githubFetch, setJsonHeaders, setCacheHeaders, methodNotAllowed } = require('../../lib/github');

module.exports = async function handler(req, res) {
  setJsonHeaders(res);
  if (req.method !== 'GET') return methodNotAllowed(res);

  const repo = typeof (req.query && req.query.repo) === 'string' ? req.query.repo.trim() : '';
  if (!/^[A-Za-z0-9._-]{1,100}$/.test(repo)) {
    return res.status(400).json({ error: 'Pass a valid repository name using ?repo=REPOSITORY.' });
  }

  setCacheHeaders(res, process.env.GITHUB_TOKEN ? 10 : 60);
  try {
    const result = await githubFetch('/repos/' + encodeURIComponent(GITHUB_OWNER) + '/' + encodeURIComponent(repo) + '/commits?per_page=5');
    const commits = (Array.isArray(result.data) ? result.data : []).map(function (item) {
      return {
        sha: item.sha,
        shortSha: item.sha ? item.sha.slice(0, 7) : '',
        message: item.commit && item.commit.message ? item.commit.message.split('\n')[0] : 'Commit',
        date: item.commit && item.commit.author ? item.commit.author.date : null,
        author: (item.author && item.author.login) || (item.commit && item.commit.author && item.commit.author.name) || 'Unknown',
        url: item.html_url
      };
    });
    return res.status(200).json({ repository: GITHUB_OWNER + '/' + repo, commits: commits, updatedAt: new Date().toISOString() });
  } catch (error) {
    res.setHeader('Cache-Control', 'no-store');
    const status = error.status === 404 ? 404 : 502;
    return res.status(status).json({ error: error.status === 404 ? 'Repository not found or not public.' : 'Unable to load commits from GitHub.' });
  }
};
