// Where the recordings and the comments are. The build puts the address of the files here.
export const FILES = 'https://files.openskydive.ai/v1', API = '/api/dataset'
// Safari does not download from a link to another address, so the button fetches the file and saves it.
export async function save(e) {
  e.preventDefault(); const { href, download } = e.currentTarget
  try { const r = await fetch(href); if (!r.ok) throw Error(r.status); const a = document.createElement('a'); a.href = URL.createObjectURL(await r.blob()); a.download = download; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000) } catch { location.href = href }
}
