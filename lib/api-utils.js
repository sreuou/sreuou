'use strict';

const { Redis } = require('@upstash/redis');
const { Ratelimit } = require('@upstash/ratelimit');
const { query } = require('./db');

let redis;
const limiters = new Map();

function getRedis() {
  if (!process.env.UPSTASH_REDIS_REST_URL || !process.env.UPSTASH_REDIS_REST_TOKEN) return null;
  if (!redis) redis = new Redis({
    url: process.env.UPSTASH_REDIS_REST_URL,
    token: process.env.UPSTASH_REDIS_REST_TOKEN
  });
  return redis;
}

function setJson(res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
}

function noStore(res) {
  res.setHeader('Cache-Control', 'private, no-store, max-age=0');
}

function getClientKey(req) {
  const forwarded = req.headers['x-forwarded-for'];
  const first = Array.isArray(forwarded) ? forwarded[0] : String(forwarded || '').split(',')[0];
  return String(first || req.headers['x-real-ip'] || 'unknown').trim().slice(0, 100);
}

async function rateLimit(req, res, options) {
  const cfg = options || {};
  const store = getRedis();
  if (!store) return true;

  const prefix = cfg.prefix || 'public-api';
  const limit = Number(cfg.limit || 90);
  const windowSeconds = Number(cfg.windowSeconds || 60);
  const key = prefix + ':' + getClientKey(req);

  try {
    let limiter = limiters.get(prefix + ':' + limit + ':' + windowSeconds);
    if (!limiter) {
      limiter = new Ratelimit({
        redis: store,
        limiter: Ratelimit.slidingWindow(limit, windowSeconds + ' s'),
        prefix: 'sreuou:ratelimit:' + prefix,
        analytics: false,
        ephemeralCache: new Map()
      });
      limiters.set(prefix + ':' + limit + ':' + windowSeconds, limiter);
    }

    const result = await limiter.limit(key);
    res.setHeader('X-RateLimit-Limit', String(limit));
    res.setHeader('X-RateLimit-Remaining', String(result.remaining));
    if (!result.success) {
      res.setHeader('Retry-After', String(Math.max(1, Math.ceil((result.reset - Date.now()) / 1000))));
      return false;
    }
  } catch (error) {
    // The API remains available during a Redis incident; the warning is observable in Vercel logs.
    console.error('[rate-limit] Redis unavailable:', error.message);
  }

  return true;
}

async function cacheGet(key) {
  const store = getRedis();
  if (!store) return null;
  try {
    return await store.get(key);
  } catch (error) {
    console.error('[cache] Redis read failed:', error.message);
    return null;
  }
}

async function cacheSet(key, value, ttlSeconds) {
  const store = getRedis();
  if (!store) return;
  try {
    await store.set(key, value, { ex: Math.max(1, Number(ttlSeconds) || 30) });
  } catch (error) {
    console.error('[cache] Redis write failed:', error.message);
  }
}

async function recordMetric(route, statusCode, durationMs) {
  try {
    await query(
      'INSERT INTO api_metrics (route, status_code, duration_ms) VALUES ($1, $2, $3)',
      [String(route).slice(0, 160), Number(statusCode) || 500, Math.max(0, Math.round(Number(durationMs) || 0))]
    );
  } catch (error) {
    console.error('[metrics] Could not record API metric:', error.message);
  }
}

function pagination(queryObject, defaultLimit, maxLimit) {
  const query = queryObject || {};
  const rawPage = query.page === undefined ? '1' : String(query.page);
  const rawLimit = query.limit === undefined ? String(defaultLimit || 20) : String(query.limit);
  if (!/^\d{1,6}$/.test(rawPage) || !/^\d{1,3}$/.test(rawLimit)) return null;
  const page = Number(rawPage);
  const limit = Number(rawLimit);
  const cap = Number(maxLimit || 100);
  if (!Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(limit) || limit < 1 || limit > cap) return null;
  return { page, limit, offset: (page - 1) * limit };
}

module.exports = {
  getRedis,
  setJson,
  noStore,
  rateLimit,
  cacheGet,
  cacheSet,
  recordMetric,
  pagination
};
