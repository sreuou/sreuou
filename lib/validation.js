'use strict';

const crypto = require('crypto');

function verifyGitHubSignature(rawBody, signatureHeader, secret) {
  if (!secret || !signatureHeader || !/^sha256=[a-f0-9]{64}$/i.test(signatureHeader)) return false;
  const expected = 'sha256=' + crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const given = Buffer.from(signatureHeader, 'utf8');
  const wanted = Buffer.from(expected, 'utf8');
  return given.length === wanted.length && crypto.timingSafeEqual(given, wanted);
}

function normalizeWebhookEvent(eventType, payload) {
  const repository = payload && payload.repository;
  const owner = repository && repository.owner && repository.owner.login;
  if (!repository || typeof repository.full_name !== 'string' || typeof owner !== 'string') return null;
  if (repository.private === true || repository.fork === true) return null;
  if (owner.toLowerCase() !== (process.env.GITHUB_OWNER || 'sreuou').toLowerCase()) return null;

  const action = payload.action || null;
  const ref = typeof payload.ref === 'string' ? payload.ref.slice(0, 500) : null;
  const commits = Array.isArray(payload.commits) ? payload.commits.length : 0;
  let summary = 'GitHub event: ' + eventType;
  let commitSha = typeof payload.after === 'string' ? payload.after : null;
  let safePayload = {};

  if (eventType === 'push') {
    summary = 'Pushed ' + commits + ' commit' + (commits === 1 ? '' : 's');
    safePayload = { commitCount: commits, compare: typeof payload.compare === 'string' ? payload.compare : null };
  } else if (eventType === 'release') {
    const tag = payload.release && payload.release.tag_name;
    summary = (action || 'published') + ' release' + (tag ? ' ' + String(tag).slice(0, 100) : '');
    safePayload = { tagName: tag || null };
  } else if (eventType === 'pull_request') {
    summary = (action || 'updated') + ' pull request';
    const pr = payload.pull_request;
    commitSha = pr && typeof pr.head?.sha === 'string' ? pr.head.sha : commitSha;
    safePayload = { number: pr && pr.number ? Number(pr.number) : null };
  } else if (eventType === 'issues') {
    summary = (action || 'updated') + ' issue';
    safePayload = { number: payload.issue && payload.issue.number ? Number(payload.issue.number) : null };
  } else if (eventType === 'create' || eventType === 'delete') {
    summary = (eventType === 'create' ? 'Created ' : 'Deleted ') + String(payload.ref_type || 'repository item');
    safePayload = { refType: payload.ref_type || null };
  } else {
    return null;
  }

  return {
    eventType,
    action,
    repoFullName: repository.full_name,
    actorLogin: payload.sender && typeof payload.sender.login === 'string' ? payload.sender.login : null,
    ref,
    commitSha,
    htmlUrl: 'https://github.com/' + repository.full_name,
    summary: summary.slice(0, 240),
    safePayload
  };
}

function validProjectInput(input, partial) {
  const body = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  const output = {};
  const allowed = ['name', 'slug', 'description', 'url', 'repository_url', 'status', 'featured', 'sort_order'];
  for (const key of allowed) {
    if (!Object.prototype.hasOwnProperty.call(body, key)) continue;
    const value = body[key];
    if (key === 'name' && (typeof value !== 'string' || value.trim().length < 2 || value.trim().length > 100)) return null;
    if (key === 'slug' && (typeof value !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) || value.length > 100)) return null;
    if (key === 'description' && (typeof value !== 'string' || value.length > 2000)) return null;
    if ((key === 'url' || key === 'repository_url') && value !== null && value !== '' && (typeof value !== 'string' || value.length > 500 || !/^https:\/\//i.test(value))) return null;
    if (key === 'status' && !['active', 'archived', 'draft'].includes(value)) return null;
    if (key === 'featured' && typeof value !== 'boolean') return null;
    if (key === 'sort_order' && (!Number.isInteger(value) || value < 0 || value > 100000)) return null;
    output[key] = value;
  }
  if (!partial && (!output.name || !output.slug)) return null;
  if (Object.keys(output).length === 0) return null;
  return output;
}

module.exports = { verifyGitHubSignature, normalizeWebhookEvent, validProjectInput };
