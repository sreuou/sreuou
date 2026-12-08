'use strict';

const { setJson, rateLimit, recordMetric } = require('../../lib/api-utils');

module.exports = async function handler(req,res) {
  setJson(res);
  const started = Date.now();
  if (req.method !== 'GET') { res.setHeader('Allow','GET'); return res.status(405).json({error:'Method not allowed.'}); }
  if (!await rateLimit(req,res,{prefix:'live-seal',limit:40})) return res.status(429).json({error:'Too many requests.'});
  try {
    if (!process.env.NEON_REALTIME_SECRET || !process.env.NEON_REALTIME_URL) {
      return res.status(503).json({success:false,error:'Live updates are not configured.'});
    }
    const { createRealtime, rawSql } = await import('@neon/realtime/server');
    const realtime = createRealtime({secret:process.env.NEON_REALTIME_SECRET,db:process.env.NEON_DATABASE_NAME || 'neondb'});
    const [events,projects] = await Promise.all([
      realtime.seal({query:rawSql('SELECT id,event_type,action,repo_full_name,actor_login,ref,commit_sha,html_url,summary,received_at FROM github_events ORDER BY id DESC LIMIT 20')}),
      realtime.seal({query:rawSql("SELECT id,name,slug,description,url,repository_url,featured,sort_order,updated_at FROM site_projects WHERE status = 'active' ORDER BY featured DESC, sort_order ASC, updated_at DESC LIMIT 30")})
    ]);
    await recordMetric('/api/v1/live',200,Date.now()-started);
    res.setHeader('Cache-Control','private, no-store');
    return res.status(200).json({success:true,url:process.env.NEON_REALTIME_URL,events,projects});
  } catch (error) {
    console.error('[live] seal failed:',error.message);
    await recordMetric('/api/v1/live',500,Date.now()-started);
    return res.status(500).json({success:false,error:'Unable to initialize live updates.'});
  }
};
