'use strict';

const { query } = require('../../lib/db');
const { setJson, rateLimit, recordMetric, pagination } = require('../../lib/api-utils');

module.exports = async function handler(req,res) {
  setJson(res);
  const started = Date.now();
  if (req.method !== 'GET') { res.setHeader('Allow','GET'); return res.status(405).json({error:'Method not allowed.'}); }
  if (!await rateLimit(req,res,{prefix:'events',limit:90})) return res.status(429).json({error:'Too many requests.'});
  const page = pagination(req.query,10,50);
  if (!page) return res.status(400).json({error:'Invalid pagination.'});
  try {
    const [result,count] = await Promise.all([
      query('SELECT id,event_type,action,repo_full_name,actor_login,ref,commit_sha,html_url,summary,received_at FROM github_events ORDER BY id DESC LIMIT $1 OFFSET $2',[page.limit,page.offset]),
      query('SELECT COUNT(*)::int AS total FROM github_events')
    ]);
    const data=result.rows.map(row=>({...row,repository:row.repo_full_name,repositoryUrl:row.html_url,createdAt:row.received_at}));
    await recordMetric('/api/v1/events',200,Date.now()-started);
    res.setHeader('Cache-Control','public, max-age=0, s-maxage=10, stale-while-revalidate=20');
    return res.status(200).json({success:true,page:page.page,limit:page.limit,total:count.rows[0].total,hasMore:page.offset+data.length<count.rows[0].total,data});
  } catch (error) {
    console.error('[events] read failed:',error.message);
    await recordMetric('/api/v1/events',500,Date.now()-started);
    return res.status(500).json({success:false,error:'Events are temporarily unavailable.'});
  }
};
