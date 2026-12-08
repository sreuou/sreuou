'use strict';

const { query } = require('../../lib/db');
const { setJson, rateLimit, recordMetric, pagination } = require('../../lib/api-utils');

module.exports = async function handler(req,res) {
  setJson(res);
  const started = Date.now();
  if (req.method !== 'GET') { res.setHeader('Allow','GET'); return res.status(405).json({error:'Method not allowed.'}); }
  if (!await rateLimit(req,res,{prefix:'projects',limit:90})) return res.status(429).json({error:'Too many requests.'});
  const page = pagination(req.query,12,50);
  if (!page) return res.status(400).json({error:'Invalid pagination.'});
  try {
    const result = await query(
      'SELECT id,name,slug,description,url,repository_url,featured,sort_order,created_at,updated_at FROM site_projects WHERE status = $1 ORDER BY featured DESC, sort_order ASC, updated_at DESC LIMIT $2 OFFSET $3',
      ['active',page.limit,page.offset]
    );
    const count = await query('SELECT COUNT(*)::int AS total FROM site_projects WHERE status = $1',['active']);
    await recordMetric('/api/v1/projects',200,Date.now()-started);
    res.setHeader('Cache-Control','public, max-age=0, s-maxage=30, stale-while-revalidate=60');
    return res.status(200).json({success:true,page:page.page,limit:page.limit,total:count.rows[0].total,hasMore:page.offset+result.rows.length<count.rows[0].total,data:result.rows});
  } catch (error) {
    console.error('[projects] read failed:',error.message);
    await recordMetric('/api/v1/projects',500,Date.now()-started);
    return res.status(500).json({success:false,error:'Projects are temporarily unavailable.'});
  }
};
