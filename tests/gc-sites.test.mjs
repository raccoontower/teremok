// GC-экран объектов (/gc-sites). Против ЛОКАЛЬНОГО стека (Postgres + PostgREST), не прод-Supabase.
//   npm run test:gc            — собрать и прогнать
//   SKIP_BUILD=1 npm run test:gc
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { startStack, stopStack } from './stack.mjs'
import { ROOT, PW, build, startApp, login, req, text, seed } from './harness.mjs'

const STORE = mkdtempSync(join(tmpdir(), 'teremok-store-'))
let db, ids, app, base
const ck = {}
const one = async (sql, a) => (await db.query(sql, a)).rows[0]

before(async () => {
  if (!process.env.SKIP_BUILD) build(ROOT)
  db = await startStack()                     // все миграции, включая 0014
  ids = await seed(db.query)
  await db.query(`update sites set trench_feet=20, trench_rate=15 where id=$1`, [ids.s2])
  ids.hidden = (await one(`insert into sites(name,status) values ('Battery Site','active') returning id`)).id
  await db.query(`update sites set gc_hidden=true where id=$1`, [ids.hidden])
  await db.query(`insert into site_notes(site_id,body,photo_path) values ($1,'Conduit run finished, 100 ft trench backfilled','site-notes/x/open.jpg'),($2,'Truck repair','site-notes/x/hidden.jpg')`, [ids.s1, ids.hidden])
  ids.ownReceipt = 'own/r1.jpg'; ids.reimbReceipt = 'reimb/r1.jpg'
  await db.query(`update expenses set receipt_path=$1 where kind='own' and amount=300`, [ids.ownReceipt])
  await db.query(`update expenses set receipt_path=$1 where kind='reimbursable' and amount=150`, [ids.reimbReceipt])
  app = await startApp(ROOT, 3198, STORE); base = app.base
  for (const r of ['owner', 'gc']) { const l = await login(base, PW[r]); assert.equal(l.status, 200); ck[r] = l.cookie }
}, { timeout: 900000 })
after(async () => { try { await app?.stop() } catch {} await stopStack(); rmSync(STORE, { recursive: true, force: true }) })

test('GC: список — итог = база + футы × ставка, материалы одной строкой, скрытый объект не виден', async () => {
  const r = await req(base, '/gc-sites', { cookie: ck.gc }); assert.equal(r.status, 200)
  const t = text(r.text)
  assert.match(t, /DN-1001/); assert.match(t, /DN-1002/)
  assert.match(t, /\$11,500/)               // 10000 + 100 ft × $15 (seed)
  assert.match(t, /\$5,300/)                // 5000 + 20 × 15
  assert.match(t, /Materials \(\s*2 purchases\) \$250\.00/)   // все возмещаемые: 150 + 100
  assert.match(t, /paid back \$100\.00 outstanding \$150\.00/)
  assert.match(t, /\$17,050/)               // 11500 + 5300 + 250
  assert.doesNotMatch(t, /Battery Site/)
  for (const w of ['Profit', 'Wages', 'Income', 'Bob Builder', 'Evgenii']) assert.doesNotMatch(t, new RegExp(w))
})

test('GC: объект — все заметки, база + раскопки, без своих трат', async () => {
  const r = await req(base, `/gc-sites/${ids.s1}`, { cookie: ck.gc }); assert.equal(r.status, 200)
  const t = text(r.text)
  assert.match(t, /Conduit run finished/)
  assert.match(t, /Base price \$10,000/); assert.match(t, /Trench 100 ft × \$15 \$1,500/)
  assert.match(t, /Materials are billed together/)
  assert.doesNotMatch(t, /\$300\.00/)       // своя (fuel) — не видна
  for (const w of ['Profit', 'Wages', 'Who worked', 'Bob Builder', 'Income from GC']) assert.doesNotMatch(t, new RegExp(w))
  assert.equal((await req(base, `/gc-sites/${ids.hidden}`, { cookie: ck.gc })).status, 404)
  assert.equal((await req(base, `/gc/${ids.hidden}`, { cookie: ck.gc })).status, 404)
})

test('GC: /api/file — чек своей покупки и фото заметки скрытого объекта закрыты', async () => {
  const f = p => req(base, `/api/file?path=${encodeURIComponent(p)}`, { cookie: ck.gc }).then(r => r.status)
  assert.equal(await f(ids.ownReceipt), 403)
  assert.equal(await f('site-notes/x/hidden.jpg'), 403)
  // разрешённые проходят проверку; хранилища в тестовом стеке нет → 404, а не 403
  assert.equal(await f(ids.reimbReceipt), 404)
  assert.equal(await f('site-notes/x/open.jpg'), 404)
})

test('GC: закрытые адреса — 403 / редирект', async () => {
  for (const p of ['/', '/tx', '/sites', `/sites/${ids.s1}`, '/crew', '/week', '/split', '/add']) {
    const r = await req(base, p, { cookie: ck.gc })
    assert.equal(r.status, 307, p); assert.match(r.location || '', /\/materials$/, p)
  }
  for (const p of ['/api/export?type=partner&format=txt', '/api/payroll', '/api/payouts', '/api/income', '/api/expenses', '/api/workers'])
    assert.equal((await req(base, p, { cookie: ck.gc })).status, 403, p)
  for (const [m, p] of [['POST', `/api/sites/${ids.s1}/notes`], ['PATCH', `/api/sites/${ids.hidden}`], ['POST', '/api/expenses']])
    assert.equal((await req(base, p, { method: m, cookie: ck.gc, json: { gc_hidden: false } })).status, 403, m + p)
  assert.equal((await one(`select gc_hidden from sites where id=$1`, [ids.hidden])).gc_hidden, true)
})

test('владелец скрывает объект от GC', async () => {
  assert.equal((await req(base, `/api/sites/${ids.s2}`, { method: 'PATCH', cookie: ck.owner, json: { gc_hidden: true } })).status, 200)
  assert.doesNotMatch(text((await req(base, '/gc-sites', { cookie: ck.gc })).text), /DN-1002/)
  assert.equal((await req(base, `/api/sites/${ids.s2}`, { method: 'PATCH', cookie: ck.owner, json: { gc_hidden: false } })).status, 200)
})
