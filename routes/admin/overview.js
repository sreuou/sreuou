'use strict';

const { query } = require('../../lib/db');
const { setJson, noStore } = require('../../lib/api-utils');
const { requireAdmin } = require('../../lib/admin-auth');

module.exports = async function handler(req,res) {
  setJson(res);
  noStore(res);
  if (req.method!=='GET') { res.setHeader('Allow','GET'); return res.status(405).json({error:'Method not allowed.'}); }
  if (!requireAdmin(req,res)) return;

  try {
    const [projects,events,metrics,recent,routes]=await Promise.all([
      query("SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE status='active')::int AS active, COUNT(*) FILTER (WHERE status='draft')::int AS drafts FROM site_projects"),
      query('SELECT COUNT(*)::int AS total FROM github_events'),
      query("SELECT COUNT(*)::int AS requests, COUNT(*) FILTER (WHERE status_code >= 500)::int AS errors, COALESCE(ROUND(AVG(duration_ms)),0)::int AS avg_ms FROM api_metrics WHERE recorded_at > now() - interval '24 hours'"),
      query('SELECT id,event_type,action,repo_full_name,summary,received_at FROM github_events ORDER BY id DESC LIMIT 8'),
      query("SELECT route,COUNT(*)::int AS requests,COALESCE(ROUND(AVG(duration_ms)),0)::int AS avg_ms,COUNT(*) FILTER (WHERE status_code >= 500)::int AS errors FROM api_metrics WHERE recorded_at > now() - interval '24 hours' GROUP BY route ORDER BY requests DESC LIMIT 8")
    ]);
    return res.status(200).json({
      success:true,
      cards:{
        projects:projects.rows[0].total,activeProjects:projects.rows[0].active,draftProjects:projects.rows[0].drafts,
        githubEvents:events.rows[0].total,requests24h:metrics.rows[0].requests,errors24h:metrics.rows[0].errors,averageResponseMs:metrics.rows[0].avg_ms
      },
      recentEvents:recent.rows,
      routes:routes.rows
    });
  } catch (error) {
    console.error('[admin] overview failed:',error.message);
    return res.status(500).json({success:false,error:'Unable to load admin overview.'});
  }
};
