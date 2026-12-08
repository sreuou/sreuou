'use strict';

const { setJson, noStore } = require('../../lib/api-utils');
const { verifySession, clearSessionCookie } = require('../../lib/admin-auth');

module.exports = async function handler(req,res) {
  setJson(res);
  noStore(res);
  if (req.method==='GET') return res.status(200).json({authenticated:verifySession(req)});
  if (req.method==='POST') {
    clearSessionCookie(res);
    return res.status(200).json({success:true});
  }
  res.setHeader('Allow','GET, POST');
  return res.status(405).json({error:'Method not allowed.'});
};
