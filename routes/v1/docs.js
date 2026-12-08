'use strict';

const { setJson, rateLimit } = require('../../lib/api-utils');

module.exports = async function handler(req,res) {
  setJson(res);
  res.setHeader('Cache-Control','public, max-age=300, s-maxage=300');
  if (req.method !== 'GET') { res.setHeader('Allow','GET'); return res.status(405).json({error:'Method not allowed.'}); }
  if (!await rateLimit(req,res,{prefix:'docs',limit:30})) return res.status(429).json({error:'Too many requests.'});
  return res.status(200).json({
    name:'sreuou Portfolio API',version:'1.0.0',baseUrl:'/api/v1',
    authentication:'Public GET routes are read-only. Admin routes require a signed HttpOnly session cookie.',
    pagination:{page:'1-based integer',limit:'Endpoint-specific limit; invalid values return 400.'},
    endpoints:[
      ['GET','/api/v1/github/overview','Aggregated public GitHub profile, repositories and activity.'],
      ['GET','/api/v1/github/profile','Public GitHub profile.'],
      ['GET','/api/v1/github/repositories?page=1&limit=12','Public repositories with pagination.'],
      ['GET','/api/v1/github/activity?page=1&limit=10','Public GitHub activity with pagination.'],
      ['GET','/api/v1/github/commits?repo=REPOSITORY&page=1&limit=5','Latest commits for a public repository owned by sreuou.'],
      ['GET','/api/v1/projects?page=1&limit=12','Published portfolio projects.'],
      ['GET','/api/v1/events?page=1&limit=10','Public GitHub webhook events.'],
      ['GET','/api/v1/live','Short-lived sealed queries for Neon Realtime.']
    ].map(([method,path,description])=>({method,path,description})),
    errors:{400:'Invalid input',401:'Admin authentication required',404:'Resource not found',429:'Rate limit exceeded',500:'Internal server error',502:'Upstream GitHub service failure',503:'A required upstream service is temporarily unavailable.'}
  });
};
