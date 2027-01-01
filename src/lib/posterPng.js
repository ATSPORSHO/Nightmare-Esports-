import { toPng } from 'html-to-image'

/**
 * Turn a poster element into a PNG image and start the download.
 * The output is always 1080 px wide, whatever size the poster is on screen.
 */
export async function downloadPosterPng(node, filename = 'poster.png', width = 1080) {
  if (!node) return
  const rect = node.getBoundingClientRect()
  const pixelRatio = Math.max(1, width / Math.max(1, rect.width))
  const dataUrl = await toPng(node, {
    pixelRatio,
    cacheBust: true,
    backgroundColor: '#0b0c0f',
    style: { margin: '0' },
  })
  const a = document.createElement('a')
  a.href = dataUrl
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
}

export function posterFileName(title, fallback = 'poster') {
  const slug = String(title || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return `${slug || fallback}.png`
}
