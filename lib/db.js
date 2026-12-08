'use strict';

const { Pool } = require('pg');
const { attachDatabasePool } = require('@vercel/functions');

let pool;

function getPool() {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is not configured.');
  }

  if (!pool) {
    pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: 5,
      idleTimeoutMillis: 10000,
      connectionTimeoutMillis: 7000,
      keepAlive: true
    });
    attachDatabasePool(pool);
    pool.on('error', (error) => {
      console.error('[database] idle client error:', error.message);
    });
  }

  return pool;
}

async function query(text, values) {
  return getPool().query(text, values || []);
}

module.exports = { getPool, query };
