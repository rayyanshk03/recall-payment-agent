// The stop link in the morning email. It works without signing in.
// Opening it only shows a button, because some mail apps open every link to check it.
import { answer, database } from './_shared.js'

const page = (title, body, status = 200) =>
  new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><meta name="referrer" content="no-referrer"><title>${title} | Recall</title>
<style>body{margin:0;min-height:100vh;display:grid;align-content:center;justify-items:start;gap:20px;padding:24px max(24px,calc((100vw - 680px)/2));box-sizing:border-box;background:#d6ff6b;color:#141518;font:19px/1.5 system-ui,sans-serif}h1{margin:0;font-size:clamp(40px,8vw,72px);line-height:1;letter-spacing:-.04em}p{margin:0}button{padding:16px 28px;border:0;border-radius:99px;background:#141518;color:#fff;font:600 18px system-ui;cursor:pointer}a{color:inherit}</style></head>
<body><h1>${title}</h1>${body}</body></html>`, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } })

const idOf = (request) => {
  const id = new URL(request.url, 'http://local').searchParams.get('id') ?? ''
  return /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id) ? id : null
}
const broken = () => page('This link is not complete', '<p>Open the whole link from your email, or turn the email off on the Today page in Recall.</p>', 400)

export function GET(request) {
  return idOf(request) ? page('Stop the morning email?', '<form method="post"><button>Yes, stop it</button></form>') : broken()
}

export async function POST(request) {
  const id = idOf(request)
  if (!id) return broken()
  try {
    await answer(database().from('reminders').delete().eq('stop', id))
  } catch (error) {
    console.error('Stop failed:', error.code, error.message)
    return page('That did not work', '<p>Go back and try again in a minute.</p>', 500)
  }
  return page('Stopped', '<p>You will not get the morning email any more. You can turn it on again on the Today page in <a href="/?mine#desk">Recall</a>.</p>')
}
