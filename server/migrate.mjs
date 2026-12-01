import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';

async function migrate() {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is required to run PostgreSQL migrations.');
  }

  const migrationPath = new URL('./migrations/001_initial_schema.sql', import.meta.url);
  const sql = await readFile(fileURLToPath(migrationPath), 'utf8');
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  try {
    await pool.query(sql);
    console.log('PostgreSQL schema is up to date.');
  } finally {
    await pool.end();
  }
}

migrate().catch((error) => {
  console.error('PostgreSQL migration failed:', error.message);
  process.exitCode = 1;
});
