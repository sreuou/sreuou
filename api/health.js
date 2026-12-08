'use strict';

const { query } = require('../lib/db');
const { getRedis, setJson } = require('../lib/api-utils');

module.exports = async function handler(req,res) {
  setJson(res);
  if (req.method!=='GET') { res.setHeader('Allow','GET'); return res.status(405).json({error:'Method not allowed.'}); }
  const health={status:'ok',timestamp:new Date().toISOString(),services:{database:'not-configured',redis:'not-configured',realtime:process.env.NEON_REALTIME_URL?'configured':'not-configured'}};
  try {
    if (process.env.DATABASE_URL) { await query('SELECT 1 AS ok'); health.services.database='ok'; }
  } catch (error) { health.services.database='error'; health.status='degraded'; }
  try {
    const redis=getRedis();
    if (redis) { await redis.ping(); health.services.redis='ok'; }
  } catch (error) { health.services.redis='error'; health.status='degraded'; }
  res.setHeader('Cache-Control','no-store');
  return res.status(health.status==='ok'?200:503).json(health);
};
