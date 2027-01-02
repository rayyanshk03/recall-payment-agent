// Brings customers back from a backup. It changes nothing itself: it writes SQL to run in the Supabase SQL editor.
// 1. In Vercel, open Storage, recall-backups, daily, and download a file.
// 2. node database/restore.mjs <file>                          lists the shops in it
//    node database/restore.mjs <file> <email>                  lists that shop's customers
//    node database/restore.mjs <file> <email> <customer id>    writes restore.sql for one customer, or "all"
// Customers the shop still has are left as they are. The shop must have signed in at least once.
import { readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { gunzipSync } from 'node:zlib'

const quote = (text) => `'${String(text).replaceAll("'", "''")}'`

export const open = (bytes) => {
  const copy = JSON.parse(gunzipSync(bytes))
  if (copy.format !== 1) throw new Error('This file is not a Recall backup')
  return copy
}

export const shopOf = (copy, email) => copy.shops.find((s) => s.email?.toLowerCase() === email.toLowerCase())
export const customersOf = (copy, shop) => copy.customers.filter((c) => c.owner === shop.id)

export function restoreSql(shop, rows) {
  const owner = `(select id from auth.users where lower(email) = ${quote(shop.email.toLowerCase())})`
  // The version goes up, so a phone with an old copy takes this one.
  const values = rows.map((r) => `  (${owner}, ${quote(r.id)}, ${quote(JSON.stringify(r.doc))}::jsonb, ${Number(r.version) + 1}, ${quote(r.created_at)})`)
  return `insert into public.customers (owner, id, doc, version, created_at) values\n${values.join(',\n')}\non conflict (owner, id) do nothing\nreturning id, doc ->> 'name' as brought_back;\n`
}

function main([file, email, which]) {
  if (!file) return console.log('Usage: node database/restore.mjs <file> [email] [customer id or all]')
  const copy = open(readFileSync(file))
  console.log(`Copy made at ${copy.made_at}`)
  if (!email) return copy.shops.forEach((s) => console.log(`${s.email}  ${s.shop_name ?? ''}  ${customersOf(copy, s).length} customers`))
  const shop = shopOf(copy, email)
  if (!shop) return console.log('No shop with that email in this copy.')
  const rows = customersOf(copy, shop)
  if (!which) return rows.forEach((r) => console.log(`${r.id}  ${r.doc.name}, ${r.doc.business}  ${r.doc.invoices.length} bills, ${r.doc.events.length} entries`))
  const chosen = which === 'all' ? rows : rows.filter((r) => r.id === which)
  if (!chosen.length) return console.log('No such customer in this copy.')
  writeFileSync('restore.sql', restoreSql(shop, chosen), { mode: 0o600 })
  console.log(`restore.sql brings back ${chosen.length}. Run it in the Supabase SQL editor, then delete it and the backup file: they hold customer details.`)
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2))
