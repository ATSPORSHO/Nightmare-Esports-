import { useState } from 'react'
import { Download, Loader2 } from 'lucide-react'
import { downloadPosterPng } from '../lib/posterPng'

/** Small "PNG" button that sits on the corner of a poster and downloads it as an image. */
export default function PosterDownloadButton({ targetRef, filename = 'poster.png' }) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(false)

  const onClick = async (e) => {
    e.preventDefault()
    e.stopPropagation()
    if (busy) return
    setBusy(true)
    setErr(false)
    try {
      await downloadPosterPng(targetRef?.current, filename)
    } catch (error) {
      console.error('Poster PNG failed', error)
      setErr(true)
      setTimeout(() => setErr(false), 2500)
    } finally {
      setBusy(false)
    }
  }

  return (
    <button
      type="button"
      onClick={onClick}
      title="Download this poster as a PNG image"
      aria-label="Download poster as PNG"
      className="absolute right-2 top-2 z-30 inline-flex items-center gap-1 rounded-md border border-white/20 bg-black/75 px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-white backdrop-blur hover:bg-black/90 disabled:opacity-70"
      disabled={busy}
    >
      {busy ? <Loader2 size={12} className="animate-spin" /> : <Download size={12} />}
      {busy ? 'Saving…' : err ? 'Failed' : 'PNG'}
    </button>
  )
}
