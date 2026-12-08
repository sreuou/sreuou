'use strict';

const { setJson, noStore, rateLimit } = require('../../lib/api-utils');
const { requireAdmin } = require('../../lib/admin-auth');

module.exports = async function handler(req,res) {
  setJson(res);
  noStore(res);
  if (req.method!=='GET') { res.setHeader('Allow','GET'); return res.status(405).json({error:'Method not allowed.'}); }
  if (!requireAdmin(req,res)) return;
  if (!await rateLimit(req,res,{prefix:'admin-live',limit:30})) return res.status(429).json({error:'Too many requests.'});
  try {
    const {createRealtime,rawSql}=await import('@neon/realtime/server');
    const realtime=createRealtime({secret:process.env.NEON_REALTIME_SECRET,db:process.env.NEON_DATABASE_NAME || 'neondb'});
    const [events,projects]=await Promise.all([
      realtime.seal({query:rawSql('SELECT id,event_type,action,repo_full_name,actor_login,ref,commit_sha,html_url,summary,received_at FROM github_events ORDER BY id DESC LIMIT 30')}),
      realtime.seal({query:rawSql('SELECT id,name,slug,description,url,repository_url,status,featured,sort_order,updated_at FROM site_projects ORDER BY sort_order ASC,updated_at DESC LIMIT 100')})
    ]);
    return res.status(200).json({success:true,url:process.env.NEON_REALTIME_URL,events,projects});
  } catch (error) {
    console.error('[admin-live] initialization failed:',error.message);
    return res.status(500).json({success:false,error:'Live updates could not be initialized.'});
  }
};
