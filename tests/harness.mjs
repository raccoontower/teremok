// Общее для тестов и скриншотов: запуск приложения против изолированного стека, сид, логин, запросы.
import { spawn, spawnSync } from 'node:child_process'
import { createHmac } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, mkdirSync, mkdtempSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join, dirname, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { API_URL, SERVICE_KEY } from './stack.mjs'

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
export const TESTDB = process.env.TEREMOK_TESTDB_DIR || join(homedir(), '.local/opt/teremok-testdb')
export const SECRET = 'test-app-secret-not-for-prod'
export const PW = { owner: 'pw-owner', partner: 'pw-partner', gc: 'pw-gc', sub: 'pw-sub' }
const HEAVY = join(homedir(), 'projects/bin/heavy')

/** Окружение приложения собираем с нуля: ничего из окружения оболочки (в т.ч. боевые ключи) не наследуется. */
export function appEnv(port, storageDir) {
  if (!API_URL.startsWith('http://127.0.0.1')) throw new Error('refusing: test stack must be local')
  return {
    PATH: process.env.PATH, HOME: process.env.HOME, NODE_ENV: 'production', PORT: String(port), NEXT_TELEMETRY_DISABLED: '1',
    SUPABASE_URL: API_URL, SUPABASE_SECRET_KEY: SERVICE_KEY, APP_SECRET: SECRET,
    APP_PASSWORD: PW.owner, APP_PASSWORD_PARTNER: PW.partner, APP_PASSWORD_GC: PW.gc, APP_PASSWORD_SUB: PW.sub,
    STORAGE_LOCAL_DIR: storageDir,
  }
}

export function build(dir) {
  const useHeavy = existsSync(HEAVY)
  const r = spawnSync(useHeavy ? HEAVY : 'npx', useHeavy ? ['npx', 'next', 'build'] : ['next', 'build'], { cwd: dir, env: { PATH: process.env.PATH, HOME: process.env.HOME, NEXT_TELEMETRY_DISABLED: '1', XDG_RUNTIME_DIR: process.env.XDG_RUNTIME_DIR, DBUS_SESSION_BUS_ADDRESS: process.env.DBUS_SESSION_BUS_ADDRESS }, encoding: 'utf8' })
  if (r.status !== 0) throw new Error('build failed in ' + dir + '\n' + (r.stdout || '').slice(-2000) + (r.stderr || '').slice(-2000))
}

export async function startApp(dir, port, storageDir) {
  const p = spawn('npx', ['next', 'start', '-p', String(port)], { cwd: dir, env: appEnv(port, storageDir), stdio: ['ignore', 'pipe', 'pipe'], detached: true })
  let log = ''; p.stdout.on('data', d => (log += d)); p.stderr.on('data', d => (log += d))
  const base = `http://127.0.0.1:${port}`
  for (let i = 0; i < 80; i++) {
    try { const r = await fetch(base + '/api/health'); if (r.status < 500) break } catch {}
    await new Promise(r => setTimeout(r, 500))
  }
  return { base, stop: () => new Promise(res => { p.once('exit', res); const g = sig => { try { process.kill(-p.pid, sig) } catch {} }; g('SIGTERM'); setTimeout(() => { g('SIGKILL'); res() }, 4000) }), log: () => log }
}

export async function login(base, password) {
  const r = await fetch(base + '/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password }) })
  const m = /teremok_session=([^;]+)/.exec(r.headers.get('set-cookie') || '')
  return { status: r.status, cookie: m ? `teremok_session=${m[1]}` : null, body: await r.json().catch(() => ({})) }
}
/** Подписанный cookie вручную (для проверки привязки к worker_id): тот же формат, что в lib/auth.ts. */
export function mint(field, exp = Date.now() + 86400e3) {
  return `teremok_session=${exp}.${field}.${createHmac('sha256', SECRET).update(`${exp}.${field}`).digest('hex')}`
}

export async function req(base, path, { method = 'GET', cookie, json, form, headers = {} } = {}) {
  const h = { ...headers }; if (cookie) h.cookie = cookie
  let body
  if (json !== undefined) { h['content-type'] = 'application/json'; body = JSON.stringify(json) }
  if (form) body = form
  const r = await fetch(base + path, { method, headers: h, body, redirect: 'manual' })
  const buf = Buffer.from(await r.arrayBuffer())
  const ct = r.headers.get('content-type') || ''
  return { status: r.status, location: r.headers.get('location'), buf, ct, text: buf.toString('utf8'), json: () => { try { return JSON.parse(buf.toString('utf8')) } catch { return null } } }
}

/** HTML → плоский текст для сравнения страниц: без скриптов и тегов. */
export const text = html => html.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&(amp|#x27|quot|rsquo);/g, ' ').replace(/\s+/g, ' ').trim()

/** Маршруты приложения: страницы и API с методами, динамические сегменты — образцами. */
export function routes(appDir) {
  const out = []
  const walk = (d, segs) => {
    for (const e of readdirSync(join(appDir, ...segs), { withFileTypes: true })) {
      if (e.isDirectory()) { walk(d, [...segs, e.name]); continue }
      if (e.name !== 'page.tsx' && e.name !== 'route.ts') continue
      const url = '/' + segs.filter(s => !/^\(.*\)$/.test(s)).map(s => (s.startsWith('[') ? (s === '[token]' ? 'sometoken' : '00000000-0000-4000-8000-000000000001') : s)).join('/')
      const methods = e.name === 'page.tsx' ? ['GET'] : [...readFileSync(join(appDir, ...segs, e.name), 'utf8').matchAll(/export (?:async )?function (GET|POST|PATCH|PUT|DELETE)\b/g)].map(m => m[1])
      out.push({ url: url === '/' ? '/' : url.replace(/\/$/, ''), page: e.name === 'page.tsx', methods })
    }
  }
  walk(appDir, []); return out
}

// ── Сид: небольшая «живая» картина денег ──────────────────────────────────
export async function seed(q) {
  const one = async (sql, args) => (await q(sql, args)).rows[0]
  const owner = await one('select id from partners where is_owner'); const other = await one('select id,name from partners where not is_owner')
  const ev = await one(`insert into workers(name, default_pay, default_rate) values ('Evgenii Abrosimov','fixed_percent',15) returning id`)
  const bob = await one(`insert into workers(name, default_pay, default_rate) values ('Bob Builder','day_rate',200) returning id`)
  const s1 = await one(`insert into sites(name,status,contract_amount,trench_feet,gc_company) values ('DN-1001','active',10000,100,'Acme GC') returning id`)
  const s2 = await one(`insert into sites(name,status,contract_amount,gc_company) values ('DN-1002','done',5000,'Acme GC') returning id`)
  const d = n => new Date(Date.now() - n * 86400e3).toISOString().slice(0, 10)
  await q(`insert into income(site_id,received_on,amount,received_by) values ($1,$3,4000,$4),($2,$3,5000,null)`, [s1.id, s2.id, d(1), owner.id])
  await q(`insert into expenses(site_id,spent_on,amount,kind,category,paid_by,entered_by) values
    ($1,$3,300,'own','fuel',$4,'seed'),($2,$3,200,'own','hotel',$5,'seed'),(null,$3,90,'own','amazon',$4,'seed'),
    ($1,$3,150,'reimbursable','materials',$4,'seed')`, [s1.id, s2.id, d(1), owner.id, other.id])
  await q(`insert into expenses(site_id,spent_on,amount,kind,category,paid_by,reimbursed_on,entered_by) values ($1,$2,100,'reimbursable','materials',$3,$2,'seed')`, [s2.id, d(3), owner.id])
  await q(`insert into schedule(site_id,worker_id,work_day) values ($1,$2,$4),($1,$2,$5),($1,$2,$6),($1,$3,$4),($1,$3,$5)`, [s1.id, bob.id, ev.id, d(1), d(2), d(3)])
  await q(`insert into payroll(site_id,worker_id,amount,paid_on,paid_by) values ($1,$2,300,$3,$4)`, [s1.id, bob.id, d(1), owner.id])
  await q(`insert into partner_payouts(partner_id,amount,paid_on,paid_by) values ($1,1000,$2,$3)`, [other.id, d(1), owner.id])
  return { owner: owner.id, other: other.id, otherName: other.name, ev: ev.id, bob: bob.id, s1: s1.id, s2: s2.id }
}

/** Независимый расчёт итогов прямо из строк БД (те же правила, что в lib/queries.ts, но без приложения). */
export async function reference(q) {
  const all = async t => (await q(`select * from ${t}`)).rows
  const [sites, workers, expenses, income, sched, payroll, payouts, partners] = [await all('sites'), await all('workers'), await all('expenses'), await all('income'), await all('schedule'), await all('payroll'), await all('partner_payouts'), await all('partners')]
  const n = Number
  const incBySite = {}; for (const i of income) if (i.site_id) incBySite[i.site_id] = (incBySite[i.site_id] || 0) + n(i.amount)
  const lines = []   // {worker, site, amount}
  const groups = new Map(); for (const s of sched) { const k = s.worker_id + '|' + s.site_id; groups.set(k, (groups.get(k) || 0) + 1) }
  for (const [k, days] of groups) {
    const [wid, sid] = k.split('|'); const w = workers.find(x => x.id === wid); if (!w || w.is_partner) continue
    const rate = n(w.default_rate || 0)
    lines.push({ worker: wid, site: sid, amount: w.default_pay === 'day_rate' ? days * rate : w.default_pay === 'fixed_amount' ? rate : (incBySite[sid] || 0) * rate / 100 })
  }
  for (const s of sites) if (s.sub_worker_id && s.sub_amount != null) {
    for (let i = lines.length - 1; i >= 0; i--) if (lines[i].site === s.id && lines[i].worker === s.sub_worker_id) lines.splice(i, 1)
    lines.push({ worker: s.sub_worker_id, site: s.id, amount: n(s.sub_amount) })
  }
  const wages = lines.reduce((a, l) => a + l.amount, 0)
  const own = expenses.filter(e => e.kind === 'own'); const reimb = expenses.filter(e => e.kind === 'reimbursable')
  const profit = income.reduce((a, i) => a + n(i.amount), 0) - own.reduce((a, e) => a + n(e.amount), 0) - wages
  const sum = (rows, f = () => true) => rows.filter(f).reduce((a, r) => a + n(r.amount), 0)
  const ps = partners.map(p => {
    const cut = profit * n(p.share)
    const fronted = sum(own, e => e.paid_by === p.id) + sum(payroll, x => x.paid_by === p.id) + sum(payouts, x => x.paid_by === p.id)
    const taken = sum(payouts, x => x.partner_id === p.id), collected = sum(income, i => i.received_by === p.id)
    return { id: p.id, name: p.name, cut, fronted, balance: cut + fronted - taken - collected }
  })
  const wagesOwed = workers.filter(w => !w.is_partner).reduce((a, w) => a + Math.max(0, lines.filter(l => l.worker === w.id).reduce((x, l) => x + l.amount, 0) - sum(payroll, p => p.worker_id === w.id)), 0)
  return {
    profit, wages, wagesOwed, partners: ps,
    ownTotal: sum(own), materialsTotal: sum(reimb), materialsOutstanding: sum(reimb, e => !e.reimbursed_on),
    debt: sum(expenses, e => e.reimburse_worker_id && !e.worker_reimbursed_on),
  }
}
export const dollars = v => (v < 0 ? '−' : '') + '$' + Math.round(Math.abs(v)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',')
