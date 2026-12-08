'use strict';

const { query } = require('../../lib/db');
const { setJson, noStore } = require('../../lib/api-utils');
const { requireAdmin } = require('../../lib/admin-auth');
const { validProjectInput } = require('../../lib/validation');

module.exports = async function handler(req,res) {
  setJson(res);
  noStore(res);
  if (!['GET','POST','PATCH','DELETE'].includes(req.method)) { res.setHeader('Allow','GET, POST, PATCH, DELETE'); return res.status(405).json({error:'Method not allowed.'}); }
  if (!requireAdmin(req,res)) return;

  try {
    if (req.method==='GET') {
      const result=await query('SELECT id,name,slug,description,url,repository_url,status,featured,sort_order,created_at,updated_at FROM site_projects ORDER BY sort_order ASC,updated_at DESC');
      return res.status(200).json({success:true,data:result.rows});
    }

    const body=typeof req.body==='string' ? (()=>{try{return JSON.parse(req.body)}catch{return {}}})() : (req.body || {});
    if (req.method==='POST') {
      const input=validProjectInput(body,false);
      if (!input) return res.status(400).json({success:false,error:'Invalid project data.'});
      const result=await query(
        'INSERT INTO site_projects (name,slug,description,url,repository_url,status,featured,sort_order) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *',
        [input.name.trim(),input.slug,input.description || '',input.url || null,input.repository_url || null,input.status || 'draft',input.featured || false,input.sort_order ?? 100]
      );
      return res.status(201).json({success:true,data:result.rows[0]});
    }

    const id=String(body.id || (req.query && req.query.id) || '');
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
      return res.status(400).json({success:false,error:'A valid project id is required.'});
    }

    if (req.method==='DELETE') {
      const result=await query("UPDATE site_projects SET status='archived',updated_at=now() WHERE id=$1 RETURNING id,status",[id]);
      if (!result.rowCount) return res.status(404).json({success:false,error:'Project not found.'});
      return res.status(200).json({success:true,data:result.rows[0]});
    }

    const input=validProjectInput(body,true);
    if (!input) return res.status(400).json({success:false,error:'No valid fields to update.'});
    const fields=Object.keys(input);
    const assignments=fields.map((key,index)=>key+' = $'+(index+2));
    assignments.push('updated_at = now()');
    const values=[id,...fields.map(key=>input[key])];
    const result=await query('UPDATE site_projects SET '+assignments.join(', ')+' WHERE id=$1 RETURNING *',values);
    if (!result.rowCount) return res.status(404).json({success:false,error:'Project not found.'});
    return res.status(200).json({success:true,data:result.rows[0]});
  } catch (error) {
    if (error.code==='23505') return res.status(409).json({success:false,error:'A project with this slug already exists.'});
    console.error('[admin] project write failed:',error.message);
    return res.status(500).json({success:false,error:'Unable to save project.'});
  }
};
