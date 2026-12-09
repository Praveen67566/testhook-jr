import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { Client } from 'pg';
import { seedNyifeEventFixtures } from './nyife-event-fixtures.mjs';

// This harness creates its own cluster and never uses connection values
// from .env. It requires initdb, pg_ctl and postman on PATH.
const run = promisify(execFile);
const root = fileURLToPath(new URL('../', import.meta.url));
const temporaryDirectory = await mkdtemp(path.join(os.tmpdir(), 'testhook-nyife-'));
const dataDirectory = path.join(temporaryDirectory, 'pgdata');
const socket = net.createServer();
socket.listen(0, '127.0.0.1');
await once(socket, 'listening');
const databasePort = socket.address().port;
await new Promise((resolve) => socket.close(resolve));

const connection = {
  host: '127.0.0.1',
  port: databasePort,
  user: 'testhook_test_admin',
  database: 'postgres',
};
let databaseStarted = false;
let client;
let pool;
let server;

try {
  await run('postman', ['--version']);
  await run('initdb', ['-D', dataDirectory, '-A', 'trust', '-U', connection.user, '--no-locale']);
  await run('pg_ctl', [
    '-D', dataDirectory,
    '-l', path.join(temporaryDirectory, 'postgres.log'),
    '-o', `-F -h 127.0.0.1 -p ${databasePort} -k ''`,
    '-w', 'start',
  ]);
  databaseStarted = true;

  client = new Client(connection);
  await client.connect();
  await client.query('CREATE ROLE jr_leads_owner NOLOGIN');
  await client.query('CREATE ROLE jr_leads_writer LOGIN');
  await client.query('CREATE DATABASE jrcompliance_leads OWNER jr_leads_owner');
  await client.end();

  client = new Client({ ...connection, database: 'jrcompliance_leads' });
  await client.connect();
  for (const migration of [
    '001_create_leads.sql',
    '002_create_events.sql',
    '003_grant_leads_read_access.sql',
    '004_add_nyife_leads.sql',
  ]) {
    await client.query(await readFile(path.join(root, 'sql', migration), 'utf8'));
  }
  await client.query(`
    INSERT INTO leads (lead_type, name, email, phone)
    VALUES ('nyife', 'Before migration', 'before@example.test', '+15550123459')
  `);
  const migration = await readFile(path.join(root, 'sql/005_add_nyife_demo_fields.sql'), 'utf8');
  await client.query(migration);
  await client.query(migration);
  const { rows } = await client.query('SELECT * FROM leads');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].name, 'Before migration');
  for (const field of [
    'website', 'whatsapp_need', 'monthly_customers', 'biggest_challenge',
    'demo_date_end', 'demo_timezone', 'cta',
  ]) {
    assert.equal(rows[0][field], null, field);
  }
  console.log('Migration preserves existing rows and can be rerun.');

  Object.assign(process.env, {
    NODE_ENV: 'test',
    LEADS_DB_HOST: connection.host,
    LEADS_DB_PORT: String(databasePort),
    LEADS_DB_NAME: 'jrcompliance_leads',
    LEADS_DB_USER: 'jr_leads_writer',
    LEADS_DB_PASSWORD: 'local-test-password-only',
    LEADS_ALLOWED_ORIGINS: 'https://nyife.chat,http://localhost:3000',
    LEADS_RATE_LIMIT_MAX: '100',
    LEADS_RATE_LIMIT_WINDOW_MS: '60000',
    TRUST_PROXY_HOPS: '0',
    LEADS_ADMIN_USERNAME: 'test-admin',
    LEADS_ADMIN_PASSWORD: 'test-admin-password',
  });
  const application = await import('../app.js');
  ({ pool } = await import('../configs/db.js'));
  server = application.default.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const result = await run('postman', [
    'collection', 'run', 'postman/collections/Nyife Lead Receiver',
    '--env-var', `baseUrl=${baseUrl}`,
    '--no-report-events', '--timeout-request', '10000',
  ], { cwd: root, maxBuffer: 2 * 1024 * 1024 });
  process.stdout.write(result.stdout);
  const count = await client.query('SELECT COUNT(*)::int AS total FROM leads');
  assert.equal(count.rows[0].total, 3, 'Only the two valid requests should insert records.');
  console.log('Verified storage and reads using the application database role.');

  const fixtures = await seedNyifeEventFixtures(client);
  const eventResult = await run('postman', [
    'collection', 'run', 'postman/collections/Nyife Activity Routing',
    '--env-var', `baseUrl=${baseUrl}`,
    '--env-var', `eventFixtures=${JSON.stringify(fixtures)}`,
    '--no-report-events', '--timeout-request', '10000',
  ], { cwd: root, maxBuffer: 2 * 1024 * 1024 });
  process.stdout.write(eventResult.stdout);
  const finalCount = await client.query('SELECT COUNT(*)::int AS total FROM leads');
  assert.equal(finalCount.rows[0].total, 3, 'Reading popup leads must not copy records into leads.');
  const eventCount = await client.query('SELECT COUNT(*)::int AS total FROM events');
  assert.equal(eventCount.rows[0].total, fixtures.length + 1, 'Only the saved POST should add an event.');
  console.log('Verified historical and new Nyife activity, popup leads and JR isolation.');
} catch (error) {
  if (error.stdout) process.stderr.write(error.stdout);
  if (error.stderr) process.stderr.write(error.stderr);
  throw error;
} finally {
  if (server) await new Promise((resolve) => server.close(resolve));
  if (pool) await pool.end();
  if (client) await client.end();
  if (databaseStarted) await run('pg_ctl', ['-D', dataDirectory, '-m', 'immediate', '-w', 'stop']);
  await rm(temporaryDirectory, { recursive: true, force: true });
}
