'use strict';

const { verifyGitHubSignature, normalizeWebhookEvent } = require('../../lib/validation');
const { getPool } = require('../../lib/db');
const { setJson } = require('../../lib/api-utils');

module.exports = async function handler(req,res) {
  setJson(res);
  if (req.method !== 'POST') { res.setHeader('Allow','POST'); return res.status(405).json({error:'Method not allowed.'}); }
  if (!process.env.GITHUB_WEBHOOK_SECRET) return res.status(503).json({error:'Webhook secret is not configured.'});

  let rawBody;
  try {
    if (Buffer.isBuffer(req.body)) {
      rawBody = req.body;
    } else if (typeof req.body === 'string') {
      rawBody = Buffer.from(req.body,'utf8');
    } else if (req.body && typeof req.body === 'object') {
      // Parsed bodies cannot be signature-verified because their original bytes are gone.
      return res.status(400).json({error:'Raw request body is required for signature verification.'});
    } else {
      const chunks=[];
      let size=0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 1024 * 1024) return res.status(413).json({error:'Webhook payload too large.'});
        chunks.push(Buffer.from(chunk));
      }
      rawBody=Buffer.concat(chunks);
    }
  } catch (error) {
    return res.status(400).json({error:'Could not read webhook payload.'});
  }

  const signature=req.headers['x-hub-signature-256'];
  if (!verifyGitHubSignature(rawBody,signature,process.env.GITHUB_WEBHOOK_SECRET)) {
    return res.status(401).json({error:'Invalid webhook signature.'});
  }

  const deliveryId=String(req.headers['x-github-delivery'] || '');
  const eventType=String(req.headers['x-github-event'] || '');
  if (!/^[0-9a-f-]{20,80}$/i.test(deliveryId)) return res.status(400).json({error:'Missing or invalid delivery id.'});

  let payload;
  try { payload=JSON.parse(rawBody.toString('utf8')); }
  catch { return res.status(400).json({error:'Invalid JSON payload.'}); }

  const normalized=normalizeWebhookEvent(eventType,payload);
  if (!normalized) return res.status(202).json({success:true,ignored:true,reason:'Event type is unsupported or repository is not public and owned by the configured account.'});

  const pool=getPool();
  const client=await pool.connect();
  try {
    await client.query('BEGIN');
    const seen=await client.query(
      'INSERT INTO webhook_deliveries (delivery_id,event_type,action,repo_full_name,status) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (delivery_id) DO NOTHING RETURNING id',
      [deliveryId,eventType,normalized.action,normalized.repoFullName,'received']
    );
    if (!seen.rowCount) {
      await client.query('COMMIT');
      return res.status(202).json({success:true,duplicate:true});
    }

    await client.query(
      'INSERT INTO github_events (delivery_id,event_type,action,repo_full_name,actor_login,ref,commit_sha,html_url,summary,payload) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb) ON CONFLICT (delivery_id) DO NOTHING',
      [deliveryId,normalized.eventType,normalized.action,normalized.repoFullName,normalized.actorLogin,normalized.ref,normalized.commitSha,normalized.htmlUrl,normalized.summary,JSON.stringify(normalized.safePayload)]
    );
    await client.query('UPDATE webhook_deliveries SET status = $1 WHERE delivery_id = $2',['processed',deliveryId]);
    await client.query('COMMIT');
    return res.status(202).json({success:true,accepted:true,event:eventType,repository:normalized.repoFullName});
  } catch (error) {
    await client.query('ROLLBACK').catch(()=>{});
    console.error('[github-webhook] processing failed:',error.message);
    return res.status(500).json({error:'Webhook could not be stored. GitHub may retry this delivery.'});
  } finally {
    client.release();
  }
};

module.exports.config = { api: { bodyParser: false } };
