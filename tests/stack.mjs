// Изолированный стек для тестов: Postgres (embedded-postgres) + PostgREST + крошечный
// прокси, который превращает /rest/v1/* в корень PostgREST (так supabase-js ходит в Supabase).
// Ничего общего с боевой Supabase. Бинарники живут вне репо: TEREMOK_TESTDB_DIR
// (по умолчанию ~/.local/opt/teremok-testdb, PostgREST — ~/.local/opt/postgrest).
import { createRequire } from 'node:module'
import { spawn } from 'node:child_process'
import { createServer, request as httpRequest } from 'node:http'
import { createHmac } from 'node:crypto'
import { readdirSync, readFileSync, rmSync, mkdirSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const HOME = homedir()
const DIR = process.env.TEREMOK_TESTDB_DIR || join(HOME, '.local/opt/teremok-testdb')
const PGREST = process.env.POSTGREST_BIN || join(HOME, '.local/opt/postgrest/postgrest')
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const require = createRequire(join(DIR, 'package.json'))

export const PORTS = { pg: 54329, rest: 54330, api: 54331 }
export const JWT_SECRET = 'test-only-jwt-secret-0123456789abcdef0123456789'
const b64 = o => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url')
export const jwt = role => {
  const h = b64({ alg: 'HS256', typ: 'JWT' }), p = b64({ role, iss: 'test', exp: 4102444800 })
  return `${h}.${p}.${createHmac('sha256', JWT_SECRET).update(`${h}.${p}`).digest('base64url')}`
}
export const SERVICE_KEY = jwt('service_role')
export const API_URL = `http://127.0.0.1:${PORTS.api}`

const ROLES = `
create role anon nologin; create role authenticated nologin;
create role service_role nologin bypassrls;
create role authenticator noinherit login password 'auth';
grant anon, authenticated, service_role to authenticator;
grant usage on schema public to anon, authenticated, service_role;
-- «Старые» таблицы в Supabase получили доступ автоматически; новые (с 30.10.2026) — нет.
-- Поэтому после 0001..0012 выдаём как раньше, а для 0013 дефолтов нет: проверяем его GRANT.
`
const LEGACY_GRANTS = `
grant all on all tables in schema public to anon, authenticated, service_role;
grant all on all sequences in schema public to anon, authenticated, service_role;
`

let pg, rest, api, client
const migs = () => readdirSync(join(ROOT, 'supabase/migrations')).filter(f => f.endsWith('.sql')).sort()
let legacyDone = false
/** Применить миграции, подходящие под pred(имя файла). Таблицы до 0013 — «старые»: Supabase выдал им
 *  доступ автоматически, поэтому LEGACY_GRANTS выдаются ровно один раз, перед первой миграцией >= 0013.
 *  Новые таблицы такого дефолта не получают: их собственные GRANT проверяются тестом. */
export async function applyMigrations(pred) {
  for (const f of migs().filter(pred)) {
    if (f.slice(0, 4) >= '0013' && !legacyDone) { await client.query(LEGACY_GRANTS); legacyDone = true }
    await client.query(readFileSync(join(ROOT, 'supabase/migrations', f), 'utf8'))
  }
  if (!legacyDone) { await client.query(LEGACY_GRANTS); legacyDone = true }
  await client.query("notify pgrst, 'reload schema'")
}

export async function startStack({ log = false, upTo = '9999' } = {}) {
  const EmbeddedPostgres = require('embedded-postgres').default
  const dataDir = join(DIR, 'data')
  rmSync(dataDir, { recursive: true, force: true }); legacyDone = false
  pg = new EmbeddedPostgres({ databaseDir: dataDir, user: 'postgres', password: 'pw', port: PORTS.pg, persistent: false, onLog: log ? console.log : () => {}, onError: log ? console.error : () => {} })
  await pg.initialise(); await pg.start()
  client = pg.getPgClient(); await client.connect()
  await client.query(ROLES)
  await applyMigrations(f => f.slice(0, 4) <= upTo)

  const conf = join(DIR, 'postgrest.conf')
  writeFileSync(conf, `db-uri = "postgres://authenticator:auth@127.0.0.1:${PORTS.pg}/postgres"
db-schemas = "public"
db-anon-role = "anon"
jwt-secret = "${JWT_SECRET}"
server-port = ${PORTS.rest}
server-host = "127.0.0.1"
db-pool = 5
`)
  rest = spawn(PGREST, [conf], { stdio: log ? 'inherit' : 'ignore' })
  api = createServer((req, res) => {
    // /rest/v1/x -> /x ; /storage/* не поднимаем — слой файлов в тестах подменён (STORAGE_LOCAL_DIR)
    if (!req.url.startsWith('/rest/v1/')) { res.statusCode = 404; return res.end('no storage in test stack') }
    const up = httpRequest({ host: '127.0.0.1', port: PORTS.rest, path: req.url.slice('/rest/v1'.length), method: req.method, headers: req.headers },
      r => { res.writeHead(r.statusCode, r.headers); r.pipe(res) })
    up.on('error', () => { res.statusCode = 502; res.end() }); req.pipe(up)
  }).listen(PORTS.api, '127.0.0.1')
  for (let i = 0; i < 60; i++) {
    try { const r = await fetch(`${API_URL}/rest/v1/partners?select=id`, { headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}` } }); if (r.ok) break } catch {}
    await new Promise(r => setTimeout(r, 500))
  }
  return { query: (...a) => client.query(...a), applyMigrations }
}
export async function stopStack() {
  try { api?.close() } catch {}
  try { rest?.kill() } catch {}
  try { await client?.end() } catch {}
  try { await pg?.stop() } catch {}
}
if (import.meta.url === `file://${process.argv[1]}`) {
  await startStack({ log: true }); console.log('stack up', API_URL)
  process.on('SIGINT', async () => { await stopStack(); process.exit(0) })
}
