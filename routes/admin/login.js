'use strict';

const { setJson, noStore, rateLimit } = require('../../lib/api-utils');
const { safeEqual, issueSession, setSessionCookie } = require('../../lib/admin-auth');

module.exports = async function handler(req,res) {
  setJson(res);
  noStore(res);
  if (req.method !== 'POST') { res.setHeader('Allow','POST'); return res.status(405).json({success:false,error:'Method not allowed.'}); }
  if (!await rateLimit(req,res,{prefix:'admin-login',limit:5,windowSeconds:60})) return res.status(429).json({success:false,error:'Too many login attempts. Try again shortly.'});
  if (!process.env.ADMIN_PASSWORD || !process.env.ADMIN_SESSION_SECRET) return res.status(503).json({success:false,error:'Admin authentication is not configured.'});

  const body=typeof req.body==='string' ? (()=>{try{return JSON.parse(req.body)}catch{return {}}})() : (req.body || {});
  const password=typeof body.password==='string' ? body.password : '';
  if (!safeEqual(password,process.env.ADMIN_PASSWORD)) {
    return res.status(401).json({success:false,error:'Invalid password.'});
  }

  try {
    const session=issueSession();
    setSessionCookie(res,session.token);
    return res.status(200).json({success:true,expiresAt:new Date(session.expires*1000).toISOString()});
  } catch (error) {
    console.error('[admin-login] session creation failed:',error.message);
    return res.status(500).json({success:false,error:'Unable to create admin session.'});
  }
};
