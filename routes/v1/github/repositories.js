'use strict';

const { githubFetch, GITHUB_OWNER, publicRepository, setJsonHeaders } = require('../../../lib/github');
const { rateLimit, recordMetric, cacheGet, cacheSet, pagination } = require('../../../lib/api-utils');

module.exports = async function handler(req, res) {
  setJsonHeaders(res);
  const started = Date.now();
  if (req.method !== 'GET') { res.setHeader('Allow', 'GET'); return res.status(405).json({ error: 'Method not allowed.' }); }
  if (!await rateLimit(req, res, { prefix:'github-repositories', limit:60 })) return res.status(429).json({ error:'Too many requests.' });
  const page = pagination(req.query, 12, 50);
  if (!page) return res.status(400).json({ error:'Invalid pagination. Use page >= 1 and limit between 1 and 50.' });
  try {
    let repos = await cacheGet('sreuou:github:repositories:v1');
    if (!repos) {
      const result = await githubFetch('/users/' + encodeURIComponent(GITHUB_OWNER) + '/repos?sort=updated&direction=desc&per_page=100&type=owner');
      repos = (Array.isArray(result.data) ? result.data.filter(publicRepository) : []).map(repo => ({
        id:repo.id,name:repo.name,fullName:repo.full_name,description:repo.description,url:repo.html_url,homepage:repo.homepage,
        language:repo.language,stars:repo.stargazers_count,forks:repo.forks_count,updatedAt:repo.updated_at,pushedAt:repo.pushed_at,
        topics:Array.isArray(repo.topics) ? repo.topics.slice(0,8) : []
      }));
      await cacheSet('sreuou:github:repositories:v1', repos, 180);
    }
    await recordMetric('/api/v1/github/repositories',200,Date.now()-started);
    return res.status(200).json({success:true,page:page.page,limit:page.limit,total:repos.length,hasMore:page.offset+page.limit<repos.length,data:repos.slice(page.offset,page.offset+page.limit)});
  } catch (error) {
    await recordMetric('/api/v1/github/repositories',502,Date.now()-started);
    return res.status(502).json({success:false,error:'Unable to load public repositories.'});
  }
};
