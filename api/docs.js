'use strict';

module.exports = async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=300');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  return res.status(200).json({
    name: 'sreuou Portfolio API',
    version: '1.0.0',
    authentication: 'Public read-only endpoints. GitHub token is optional and must remain server-side.',
    endpoints: [
      { method: 'GET', path: '/api/health', description: 'Backend health and status.' },
      { method: 'GET', path: '/api/docs', description: 'API documentation.' },
      { method: 'GET', path: '/api/github/overview', description: 'Profile, public repos, public activity and aggregate metrics.' },
      { method: 'GET', path: '/api/github/profile', description: 'Public GitHub profile.' },
      { method: 'GET', path: '/api/github/repositories', description: 'Recently pushed public repositories.' },
      { method: 'GET', path: '/api/github/activity', description: 'Recent public GitHub events.' },
      { method: 'GET', path: '/api/github/commits?repo=REPOSITORY', description: 'Latest commits for a public repository owned by sreuou.' }
    ],
    liveUpdates: {
      method: 'Browser polling through Vercel Functions and GitHub REST API',
      browserRefreshSeconds: 30,
      sharedCacheSeconds: process.env.GITHUB_TOKEN ? 10 : 180,
      note: 'With GITHUB_TOKEN configured server-side, data uses a short cache window. Without a token, the longer cache protects the unauthenticated GitHub rate limit. Public profile, repository metadata and public activity appear after the cache interval and the next browser refresh. Code pushes to the connected production branch trigger a Vercel deployment through Git integration.'
    }
  });
};
