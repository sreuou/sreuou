'use strict';

const GITHUB_OWNER = process.env.GITHUB_OWNER || 'sreuou';
const GITHUB_API = 'https://api.github.com';

function setJsonHeaders(res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
}

function setCacheHeaders(res, seconds) {
  if (seconds <= 0) {
    res.setHeader('Cache-Control', 'private, no-store, max-age=0');
    return;
  }
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=' + seconds + ', stale-while-revalidate=' + (seconds * 2));
}

function methodNotAllowed(res, allowed) {
  res.setHeader('Allow', allowed || 'GET');
  return res.status(405).json({ error: 'Method not allowed. Use ' + (allowed || 'GET') + '.' });
}

async function githubFetch(path) {
  const headers = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'sreuou-portfolio-api'
  };
  if (process.env.GITHUB_TOKEN) headers.Authorization = 'Bearer ' + process.env.GITHUB_TOKEN;

  const response = await fetch(GITHUB_API + path, {
    method: 'GET',
    headers: headers,
    signal: AbortSignal.timeout(9000)
  });

  if (!response.ok) {
    const error = new Error('GitHub API returned ' + response.status);
    error.status = response.status;
    error.rateLimitRemaining = response.headers.get('x-ratelimit-remaining');
    error.rateLimitReset = response.headers.get('x-ratelimit-reset');
    throw error;
  }

  return {
    data: await response.json(),
    rateLimitRemaining: response.headers.get('x-ratelimit-remaining'),
    rateLimitReset: response.headers.get('x-ratelimit-reset')
  };
}

function publicRepository(repo) {
  return repo && repo.private !== true && repo.fork !== true &&
    repo.owner && repo.owner.login &&
    repo.owner.login.toLowerCase() === GITHUB_OWNER.toLowerCase();
}

function normalizeEvent(event) {
  const payload = event.payload || {};
  let summary = event.type || 'GitHub activity';

  if (event.type === 'PushEvent') {
    const count = Number(payload.size || (payload.commits && payload.commits.length) || 0);
    summary = 'Pushed ' + count + ' commit' + (count === 1 ? '' : 's');
  } else if (event.type === 'CreateEvent') {
    summary = 'Created ' + (payload.ref_type || 'repository item');
  } else if (event.type === 'PullRequestEvent') {
    summary = (payload.action || 'Updated') + ' pull request';
  } else if (event.type === 'IssuesEvent') {
    summary = (payload.action || 'Updated') + ' issue';
  } else if (event.type === 'IssueCommentEvent') {
    summary = 'Commented on an issue';
  } else if (event.type === 'WatchEvent') {
    summary = 'Starred a repository';
  } else if (event.type === 'ForkEvent') {
    summary = 'Forked a repository';
  } else if (event.type === 'ReleaseEvent') {
    summary = (payload.action || 'Published') + ' a release';
  }

  return {
    id: event.id,
    type: event.type,
    summary: summary,
    repository: (event.repo && event.repo.name) || '',
    repositoryUrl: event.repo && event.repo.name ? 'https://github.com/' + event.repo.name : 'https://github.com/' + GITHUB_OWNER,
    createdAt: event.created_at,
    commitCount: event.type === 'PushEvent' ? Number(payload.size || (payload.commits && payload.commits.length) || 0) : undefined,
    branch: typeof payload.ref === 'string' ? payload.ref.replace(/^refs\/heads\//, '') : undefined
  };
}

async function loadOverview() {
  const owner = encodeURIComponent(GITHUB_OWNER);
  const results = await Promise.all([
    githubFetch('/users/' + owner),
    githubFetch('/users/' + owner + '/repos?sort=updated&direction=desc&per_page=100&type=owner'),
    githubFetch('/users/' + owner + '/events/public?per_page=20')
  ]);

  const profileResult = results[0];
  const reposResult = results[1];
  const eventsResult = results[2];

  const allRepos = Array.isArray(reposResult.data) ? reposResult.data.filter(publicRepository) : [];
  const repositories = allRepos
    .sort(function (a, b) {
      return new Date(b.pushed_at || b.updated_at) - new Date(a.pushed_at || a.updated_at);
    })
    .slice(0, 6)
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

  const events = Array.isArray(eventsResult.data) ? eventsResult.data.slice(0, 8).map(normalizeEvent) : [];
  const totalStars = allRepos.reduce(function (total, repo) { return total + Number(repo.stargazers_count || 0); }, 0);
  const totalForks = allRepos.reduce(function (total, repo) { return total + Number(repo.forks_count || 0); }, 0);
  const profile = profileResult.data;

  return {
    success: true,
    owner: GITHUB_OWNER,
    updatedAt: new Date().toISOString(),
    refreshAfterSeconds: process.env.GITHUB_TOKEN ? 10 : 180,
    profile: {
      login: profile.login,
      name: profile.name,
      avatarUrl: profile.avatar_url,
      bio: profile.bio,
      url: profile.html_url,
      publicRepos: profile.public_repos,
      followers: profile.followers,
      following: profile.following,
      publicGists: profile.public_gists
    },
    summary: {
      publicRepositories: allRepos.length,
      totalStars: totalStars,
      totalForks: totalForks
    },
    repositories: repositories,
    activity: events,
    rateLimit: {
      remaining: reposResult.rateLimitRemaining,
      resetsAt: reposResult.rateLimitReset ? new Date(Number(reposResult.rateLimitReset) * 1000).toISOString() : null,
      authenticated: Boolean(process.env.GITHUB_TOKEN)
    }
  };
}

module.exports = {
  GITHUB_OWNER: GITHUB_OWNER,
  githubFetch: githubFetch,
  loadOverview: loadOverview,
  normalizeEvent: normalizeEvent,
  publicRepository: publicRepository,
  setJsonHeaders: setJsonHeaders,
  setCacheHeaders: setCacheHeaders,
  methodNotAllowed: methodNotAllowed
};
