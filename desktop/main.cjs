const { app, BrowserWindow, Menu, MenuItem, net, protocol, shell } = require('electron')
const { stat } = require('node:fs/promises')
const path = require('node:path')
const { pathToFileURL } = require('node:url')

const hostname = 'openskydive.ai'
const scheme = 'openskydive'
const home = `${scheme}://${hostname}/`
const siteRoot = path.join(__dirname, '..', 'site')
const formPaths = new Set(['/api/interest', '/api/waitlist'])

protocol.registerSchemesAsPrivileged([
  { scheme, privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }
])

function isLocal(url) {
  return url.protocol === `${scheme}:` && url.host === hostname
}

async function serveSite(request) {
  const url = new URL(request.url)
  if (!isLocal(url)) return new Response(null, { status: 404 })

  if (request.method === 'POST' && formPaths.has(url.pathname)) {
    try {
      return await net.fetch(`https://${hostname}${url.pathname}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: await request.text(),
        redirect: 'error'
      })
    } catch {
      return Response.json({ error: 'Could not reach OpenSkydive. Try again when you are online.' }, { status: 502 })
    }
  }

  if (request.method !== 'GET') return new Response(null, { status: 405 })

  try {
    let file = path.resolve(siteRoot, '.' + decodeURIComponent(url.pathname))
    if (file !== siteRoot && !file.startsWith(siteRoot + path.sep)) {
      return new Response(null, { status: 404 })
    }
    if ((await stat(file)).isDirectory()) file = path.join(file, 'index.html')
    return await net.fetch(pathToFileURL(file).href, { headers: request.headers })
  } catch {
    return new Response(null, { status: 404 })
  }
}

function openExternal(url) {
  if (url.protocol === 'https:' || url.protocol === 'http:') {
    void shell.openExternal(url.href).catch(console.error)
  }
}

function createWindow() {
  const window = new BrowserWindow({
    title: 'OpenSkydive',
    width: 1280,
    height: 900,
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false }
  })

  window.webContents.on('will-navigate', (event, destination) => {
    const url = new URL(destination)
    if (isLocal(url)) return
    event.preventDefault()
    openExternal(url)
  })

  window.webContents.setWindowOpenHandler(({ url: destination }) => {
    const url = new URL(destination)
    if (isLocal(url)) {
      void window.loadURL(url.href).catch(console.error)
    } else {
      openExternal(url)
    }
    return { action: 'deny' }
  })

  void window.loadURL(home).catch(console.error)
}

app.whenReady().then(() => {
  protocol.handle(scheme, serveSite)
  const menu = Menu.getApplicationMenu()
  menu.append(new MenuItem({
    label: 'Navigate',
    submenu: [
      {
        label: 'Back',
        accelerator: 'CmdOrCtrl+[',
        click: (_, window) => window?.webContents.navigationHistory.goBack()
      },
      {
        label: 'Forward',
        accelerator: 'CmdOrCtrl+]',
        click: (_, window) => window?.webContents.navigationHistory.goForward()
      }
    ]
  }))
  Menu.setApplicationMenu(menu)
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
