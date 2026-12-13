'use strict';
// Prepares the database on a fresh server (used by the "start" command on the hosting platform).
//  - creates all tables when they do not exist yet (database/schema.sql)
//  - makes sure the Free and Pro plans exist
//  - optionally loads demo data (SEED_DEMO=true)
//  - optionally creates the first admin (ADMIN_EMAIL + ADMIN_PASSWORD)
const fs = require('node:fs');
const path = require('node:path');
const { createDb } = require('../src/db/pool');
const { hashPassword } = require('../src/utils/password');

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error('DATABASE_URL is required');
  const db = createDb({ databaseUrl, databaseSsl: process.env.DATABASE_SSL === 'true' });
  const dir = path.join(__dirname, '..', '..', 'database');
  try {
    const exists = (await db.query(`SELECT to_regclass('public.users') AS found`)).rows[0].found;
    if (!exists) {
      console.log('[init-db] creating tables from database/schema.sql');
      await db.query(fs.readFileSync(path.join(dir, 'schema.sql'), 'utf8'));
    } else {
      console.log('[init-db] tables already exist');
    }
    await db.query(`INSERT INTO plans (name, daily_ai_limit, max_file_mb, price_bdt) VALUES ('Free', 20, 10, 0), ('Pro', 200, 50, 199.00)
                    ON CONFLICT (name) DO NOTHING`);
    if (process.env.SEED_DEMO === 'true') {
      console.log('[init-db] loading demo data');
      await db.query(fs.readFileSync(path.join(dir, 'seed.sql'), 'utf8'));
    }
    const { ADMIN_EMAIL: email, ADMIN_PASSWORD: password } = process.env;
    if (email && password) {
      if (password.length < 8) throw new Error('ADMIN_PASSWORD must be at least 8 characters');
      const found = await db.query('SELECT 1 FROM users WHERE lower(email) = lower($1)', [email]);
      if (!found.rowCount) {
        const hash = await hashPassword(password);
        await db.query(`INSERT INTO users (email, full_name, role, password_hash) VALUES ($1, $2, 'admin', $3)`, [email, process.env.ADMIN_NAME || 'Administrator', hash]);
        console.log(`[init-db] admin account created for ${email}`);
      }
    }
    console.log('[init-db] done');
  } finally {
    await db.close();
  }
}

main().catch((err) => { console.error('[init-db] failed:', err.message); process.exit(1); });
