'use strict';

const { githubFetch, GITHUB_OWNER, normalizeEvent, setJsonHeaders } = require('../../../lib/github');
const { rateLimit, recordMetric, cacheGet, cacheSet, pagination } = require('../../../lib/api-utils');

module.exports = async function handler(req, res) {
  setJsonHeaders(res);
  const started = Date.now();
  if (req.method !== 'GET') { res.setHeader('Allow','GET'); return res.status(405).json({error:'Method not allowed.'}); }
  if (!await rateLimit(req,res,{prefix:'github-activity',limit:60})) return res.status(429).json({error:'Too many requests.'});
  const page = pagination(req.query,10,50);
  if (!page) return res.status(400).json({error:'Invalid pagination. Use page >= 1 and limit between 1 and 50.'});
  try {
    let events = await cacheGet('sreuou:github:activity:v1');
    if (!events) {
      const result = await githubFetch('/users/'+encodeURIComponent(GITHUB_OWNER)+'/events/public?per_page=50');
      events = Array.isArray(result.data) ? result.data.map(normalizeEvent) : [];
      await cacheSet('sreuou:github:activity:v1',events,120);
    }
    await recordMetric('/api/v1/github/activity',200,Date.now()-started);
    const data=events.slice(page.offset,page.offset+page.limit);
    return res.status(200).json({success:true,page:page.page,limit:page.limit,total:events.length,hasMore:page.offset+data.length<events.length,data});
  } catch (error) {
    await recordMetric('/api/v1/github/activity',502,Date.now()-started);
    return res.status(502).json({success:false,error:'Unable to load public GitHub activity.'});
  }
};
