// Run: node src/share.test.mjs
import assert from 'node:assert/strict'
import { deflateRawSync } from 'node:zlib'
import { readFileSync } from 'node:fs'
import { readChatFile, takeShared, withYear } from './share.js'
import { parseChat } from './whatsapp.js'

const chat = '12/12/26, 7:45 pm - Sanjay: कल पक्का'
const zip = (files) => {
  const parts = [], list = []
  let at = 0
  for (const [name, text, method] of files) {
    const n = Buffer.from(name), raw = Buffer.from(text), body = method ? deflateRawSync(raw) : raw
    const local = Buffer.alloc(30); local.writeUInt32LE(0x04034b50); local.writeUInt16LE(n.length, 26)
    const entry = Buffer.alloc(46); entry.writeUInt32LE(0x02014b50); entry.writeUInt16LE(method, 10); entry.writeUInt32LE(body.length, 20); entry.writeUInt32LE(raw.length, 24); entry.writeUInt16LE(n.length, 28); entry.writeUInt32LE(at, 42)
    parts.push(local, n, body); list.push(entry, n); at += 30 + n.length + body.length
  }
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(at, 16)
  return new Blob([...parts, ...list, end])
}
assert.equal(await readChatFile(new Blob([chat])), chat)
assert.equal(await readChatFile(zip([['IMG.jpg', 'x', 0], ['_chat.txt', chat, 8]])), chat, 'photos are passed over')
assert.equal(await readChatFile(zip([['WhatsApp Chat with संजय.txt', chat, 0]])), chat)
assert.equal(await readChatFile(zip([['a.jpg', 'x', 0]])), '')
assert.equal(await readChatFile(new Blob(['PK broken'])), '')

// Copied messages have no year. A day still ahead of us was last year.
const copied = withYear('[2/1, 7:45 pm] Sanjay: Friday pakka\n[30/12, 9:00 am] Shop: payment?', '2027-01-02')
assert.deepEqual(parseChat(copied).map((l) => l.date), ['2027-01-02', '2026-12-30'])
assert.equal(withYear('kal pakka 2/1', '2027-01-02'), 'kal pakka 2/1')
assert.equal(withYear('[02/01/27, 7:45 pm] A: hi', '2027-01-02'), '[02/01/27, 7:45 pm] A: hi')

// Read once, and never after half an hour.
let kept
globalThis.caches = { open: async () => ({ match: async () => kept }), delete: async () => { kept = undefined } }
const put = (at) => { kept = new Response(chat, { headers: { 'x-name': encodeURIComponent('संजय.txt'), 'x-at': String(at) } }) }
put(1000)
assert.deepEqual(await takeShared(2000), { text: chat, name: 'संजय.txt' })
assert.equal(await takeShared(2000), null)
put(1000)
assert.equal(await takeShared(1000 + 31 * 60000), null)
assert.equal(kept, undefined, 'an old one is removed too')

const app = JSON.parse(readFileSync(new URL('../public/manifest.webmanifest', import.meta.url)))
assert.equal(app.share_target.params.files[0].name, 'chat')
console.log('Share checks passed.')
