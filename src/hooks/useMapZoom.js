import { useEffect, useRef, useState } from 'react'

/** Zoom (buttons, wheel, pinch) and map move (pan) for the coaching map. */
export default function useMapZoom() {
  const [zoom, setZoom] = useState(1)
  const zoomRef = useRef(1)
  const [panMode, setPanMode] = useState(false)
  const scrollRef = useRef(null)
  const mapRef = useRef(null)
  const panRef = useRef(null)
  const pointersRef = useRef(new Map())
  const pinchRef = useRef(null)

  const applyZoom = (next, clientX, clientY) => {
    const outer = scrollRef.current
    const el = mapRef.current
    const z = Math.min(4, Math.max(1, next))
    if (!outer || !el) { zoomRef.current = z; setZoom(z); return }
    const r = el.getBoundingClientRect()
    const sr = outer.getBoundingClientRect()
    const fx = r.width ? (clientX - r.left) / r.width : 0.5
    const fy = r.height ? (clientY - r.top) / r.height : 0.5
    zoomRef.current = z
    setZoom(z)
    requestAnimationFrame(() => {
      const o = scrollRef.current
      if (!o) return
      const newW = o.clientWidth * z
      o.scrollLeft = fx * newW - (clientX - sr.left)
      o.scrollTop = fy * newW - (clientY - sr.top)
    })
  }

  const zoomBy = (delta) => {
    const o = scrollRef.current
    const r = o?.getBoundingClientRect()
    applyZoom(zoomRef.current + delta, r ? r.left + r.width / 2 : 0, r ? r.top + r.height / 2 : 0)
  }

  const resetZoom = () => { zoomRef.current = 1; setZoom(1) }

  // free zoom: mouse wheel / trackpad zoom around the pointer
  useEffect(() => {
    const el = scrollRef.current
    if (!el) return undefined
    const onWheel = (e) => {
      e.preventDefault()
      applyZoom(zoomRef.current * (e.deltaY < 0 ? 1.15 : 1 / 1.15), e.clientX, e.clientY)
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])

  // free move: drag the map to pan (two fingers also pinch zoom on touch)
  const onPanDown = (e) => {
    if (e.pointerType === 'touch') {
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (pointersRef.current.size === 2) {
        const pts = [...pointersRef.current.values()]
        pinchRef.current = { dist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1, zoom: zoomRef.current }
        panRef.current = null
        return
      }
    }
    if (!panMode) return
    const o = scrollRef.current
    if (!o || pointersRef.current.size > 1) return
    panRef.current = { x: e.clientX, y: e.clientY, left: o.scrollLeft, top: o.scrollTop }
    try { o.setPointerCapture(e.pointerId) } catch { /* ignore */ }
  }

  const onPanMove = (e) => {
    if (e.pointerType === 'touch' && pointersRef.current.has(e.pointerId)) {
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
      const pn = pinchRef.current
      if (pn && pointersRef.current.size >= 2) {
        const pts = [...pointersRef.current.values()]
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1
        applyZoom(pn.zoom * (dist / pn.dist), (pts[0].x + pts[1].x) / 2, (pts[0].y + pts[1].y) / 2)
        return
      }
    }
    const pn = panRef.current
    const o = scrollRef.current
    if (!pn || !o) return
    o.scrollLeft = pn.left - (e.clientX - pn.x)
    o.scrollTop = pn.top - (e.clientY - pn.y)
  }

  const onPanUp = (e) => {
    pointersRef.current.delete(e.pointerId)
    if (pointersRef.current.size < 2) pinchRef.current = null
    panRef.current = null
  }

  return { zoom, panMode, setPanMode, scrollRef, mapRef, zoomBy, resetZoom, onPanDown, onPanMove, onPanUp }
}
