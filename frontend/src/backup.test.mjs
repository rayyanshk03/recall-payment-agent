// Run: node src/backup.test.mjs
// A nightly copy made through the real database client, against a small stand-in for Supabase.
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { GET, backup } from '../api/backup.js'
import { database } from '../api/_shared.js'
import { customersOf, open, restoreSql, shopOf } from '../../database/restore.mjs'

const rows = Array.from({ length: 1203 }, (_, n) => ({ owner: n < 1200 ? 'o1' : 'o2', id: `c${String(n).padStart(5, '0')}`, doc: { id: `c${n}`, name: n ? 'रमेश' : "D'Souza", business: 'B', invoices: [{ id: 'I1', amount: 500.5 }], events: [] }, version: 4, created_at: '2026-12-01T00:00:00+00:00' }))
const users = [{ id: 'o1', email: 'Asha@x.test', user_metadata: { shop_name: 'Asha', upi_id: 'a@ok', picture: 'never kept' } }, { id: 'o2', email: 'b@x.test', user_metadata: {} }]
let hide = 0 // how many counts come back wrong, as when a customer is added part-way
let keys = []
const server = createServer((request, response) => {
  const url = new URL(request.url, 'http://x')
  keys.push(request.headers.apikey)
  const send = (body, headers = {}) => { response.writeHead(200, { 'content-type': 'application/json', ...headers }); response.end(request.method === 'HEAD' ? undefined : JSON.stringify(body)) }
  if (url.pathname === '/auth/v1/admin/users') return send({ users: url.searchParams.get('page') === '1' ? users : [] })
  if (url.pathname !== '/rest/v1/customers') return response.writeHead(404).end('{}')
  if (request.method === 'HEAD') return send(null, { 'content-range': `*/${rows.length + (hide-- > 0 ? 1 : 0)}` })
  assert.equal(url.searchParams.get('order'), 'owner.asc,id.asc')
  const from = Number(url.searchParams.get('offset') ?? 0)
  send(rows.slice(from, from + Number(url.searchParams.get('limit'))))
}).listen(0, '127.0.0.1')
await new Promise((ok) => server.once('listening', ok))
process.env.VITE_SUPABASE_URL = `http://127.0.0.1:${server.address().port}`
process.env.SUPABASE_SECRET_KEY = 'secret'

const box = new Map()
const store = { write: async (name, body) => box.set(name, Buffer.from(body)), read: async (name) => box.get(name) }
const night = new Date('2027-01-02T20:00:05Z')
assert.deepEqual(await backup(database(), store, night), { name: 'daily/2027-01-02T20-00-05.json.gz', shops: 2, customers: 1203 })
const copy = open(box.get('daily/2027-01-02T20-00-05.json.gz'))
assert.deepEqual(copy.customers, rows, 'every customer, exactly')
assert.ok(!JSON.stringify(copy.shops).includes('never kept'))
assert.ok(keys.every((k) => k === 'secret'))

hide = 1
assert.equal((await backup(database(), store, night)).customers, 1203, 'reads again after a change')
hide = 9
await assert.rejects(backup(database(), store, night), /kept changing/)
hide = 0
await assert.rejects(backup(database(), { ...store, read: async () => box.get([...box.keys()][0]).subarray(0, 50) }, night), undefined, 'a cut file is noticed')

const shop = shopOf(copy, 'asha@X.test')
assert.equal(customersOf(copy, shop).length, 1200)
assert.match(restoreSql(shop, customersOf(copy, shop).slice(0, 1)), /D''Souza.*, 5, /)

delete process.env.CRON_SECRET
assert.equal((await GET(new Request('https://x.test/api/backup', { headers: { authorization: 'Bearer undefined' } }))).status, 401)
server.close()
console.log('Backup checks passed.')
