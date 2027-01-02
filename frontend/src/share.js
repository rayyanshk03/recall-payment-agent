// What came from WhatsApp: a chat shared to Recall, a file somebody chose, or a message they copied.
const BOX = 'recall-shared'
const FRESH = 30 * 60 * 1000 // long enough to sign in first, short enough not to surprise anyone later
const MOST = 20 * 1024 * 1024

// The .txt inside an exported .zip. Photos and everything else in it are never opened.
export async function textInZip(buffer) {
  const view = new DataView(buffer)
  let end = buffer.byteLength - 22
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--
  if (end < 0) return ''
  let at = view.getUint32(end + 16, true)
  for (let n = view.getUint16(end + 10, true); n > 0; n--) {
    const [method, packed, size, name, extra, note, start] = [[10, 2], [20, 4], [24, 4], [28, 2], [30, 2], [32, 2], [42, 4]].map(([o, wide]) => (wide === 2 ? view.getUint16(at + o, true) : view.getUint32(at + o, true)))
    if (/\.txt$/i.test(new TextDecoder().decode(new Uint8Array(buffer, at + 46, name))) && size <= MOST && (method === 0 || method === 8)) {
      const body = new Blob([new Uint8Array(buffer, start + 30 + view.getUint16(start + 26, true) + view.getUint16(start + 28, true), packed)])
      return method ? new Response(body.stream().pipeThrough(new DecompressionStream('deflate-raw'))).text() : body.text()
    }
    at += 46 + name + extra + note
  }
  return ''
}

// Text from a chat file. Empty when there is none to read.
export async function readChatFile(file) {
  try {
    const zip = (await file.slice(0, 2).text()) === 'PK'
    return zip ? await textInZip(await file.arrayBuffer()) : file.size <= MOST ? await file.text() : ''
  } catch {
    return ''
  }
}

// Messages copied inside WhatsApp can come without a year: "[2/1, 7:45 pm] Sanjay: Friday pakka".
export const withYear = (text, today) => text.replace(/^(\W?\[)(\d{1,2})\/(\d{1,2}),/gm, (_, open, day, month) => {
  const year = Number(today.slice(0, 4))
  const ahead = `${month.padStart(2, '0')}-${day.padStart(2, '0')}` > today.slice(5)
  return `${open}${day}/${month}/${ahead ? year - 1 : year},`
})

export const clearShared = async () => {
  try {
    await caches.delete(BOX)
  } catch {
    /* this browser keeps nothing */
  }
}

// What the phone just shared, once. public/sw.js put it there.
export async function takeShared(now = Date.now()) {
  try {
    const found = await (await caches.open(BOX)).match('/shared')
    await clearShared()
    if (!found || now - Number(found.headers.get('x-at')) > FRESH) return null
    return { text: (await readChatFile(await found.blob())).trim(), name: decodeURIComponent(found.headers.get('x-name')) }
  } catch {
    return null
  }
}
