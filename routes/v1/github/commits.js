'use strict';

const { githubFetch, GITHUB_OWNER, setJsonHeaders } = require('../../../lib/github');
const { rateLimit, recordMetric, pagination } = require('../../../lib/api-utils');

module.exports = async function handler(req,res) {
  setJsonHeaders(res);
  const started = Date.now();
  if (req.method !== 'GET') { res.setHeader('Allow','GET'); return res.status(405).json({error:'Method not allowed.'}); }
  if (!await rateLimit(req,res,{prefix:'github-commits',limit:45})) return res.status(429).json({error:'Too many requests.'});
  const repo = String((req.query && req.query.repo) || '');
  if (!/^[A-Za-z0-9_.-]{1,100}$/.test(repo)) return res.status(400).json({error:'A valid repository name is required.'});
  const page = pagination(req.query,5,20);
  if (!page) return res.status(400).json({error:'Invalid pagination.'});
  try {
    const repoResult = await githubFetch('/repos/'+encodeURIComponent(GITHUB_OWNER)+'/'+encodeURIComponent(repo));
    if (!repoResult.data || repoResult.data.private || repoResult.data.fork || !repoResult.data.owner || repoResult.data.owner.login.toLowerCase() !== GITHUB_OWNER.toLowerCase()) {
      return res.status(404).json({error:'Public repository not found.'});
    }
    const commits = await githubFetch('/repos/'+encodeURIComponent(GITHUB_OWNER)+'/'+encodeURIComponent(repo)+'/commits?per_page='+page.limit+'&page='+page.page);
    const data = (Array.isArray(commits.data)?commits.data:[]).map(item=>({
      sha:item.sha, message:item.commit && item.commit.message ? String(item.commit.message).split('\n')[0].slice(0,240):'',
      author:item.commit && item.commit.author ? item.commit.author.name:null,
      date:item.commit && item.commit.author ? item.commit.author.date:null,
      url:item.html_url
    }));
    await recordMetric('/api/v1/github/commits',200,Date.now()-started);
    return res.status(200).json({success:true,repository:repo,page:page.page,limit:page.limit,hasMore:data.length===page.limit,data});
  } catch (error) {
    await recordMetric('/api/v1/github/commits',502,Date.now()-started);
    return res.status(502).json({success:false,error:'Unable to load public repository commits.'});
  }
};
