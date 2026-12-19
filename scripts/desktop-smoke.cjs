const assert = require('node:assert/strict')
const { once } = require('node:events')
const { app, BrowserWindow, session } = require('electron')

require('../desktop/main.cjs')

app.whenReady().then(async () => {
  const [window] = BrowserWindow.getAllWindows()
  await once(window.webContents, 'did-finish-load')
  assert.match(window.webContents.getTitle(), /OpenSkydive/i)
  const pages = [ '/how-it-works/', '/ecosystem/', '/benchmarks/', '/research/', '/for-ai/']
  for (const page of pages) {
    const url = new URL(page, 'openskydive://openskydive.ai/')
    await window.loadURL(url.href)
    assert.match(await window.webContents.executeJavaScript('document.title'), /OpenSkydive/i)
  }

  let routedForm = false
  session.defaultSession.webRequest.onBeforeRequest(
    { urls: ['https://openskydive.ai/api/waitlist'] },
    (details, respond) => {
      routedForm = details.method === 'POST'
      respond({ cancel: true })
    }
  )

  const result = await window.webContents.executeJavaScript(`
    (async () => {
      const film = await fetch('/assets/openskydive-launch-film.mp4', {
        headers: { Range: 'bytes=0-31' }
      })
      return {
        film: (await film.arrayBuffer()).byteLength,
        node: typeof require,
        missing: (await fetch('/does-not-exist')).status,
        form: (await fetch('/api/waitlist', { method: 'POST', body: '{}' })).status
      }
    })()
  `)
  assert.deepEqual(result, { film: 32, node: 'undefined', missing: 404, form: 502 })
  assert.ok(routedForm)
  console.log('Verified all six pages, media range requests, sandboxing, and waitlist routing.')
  app.exit(0)
}).catch(error => {
  console.error(error)
  app.exit(1)
})
