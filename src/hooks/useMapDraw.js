import { useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { clamp, dragRadius, shiftMark } from '../lib/mapCanvas'

/** Draw new markers on the map and drag existing markers to move them. */
export default function useMapDraw({ mapRef, canEdit, panMode, tool, insertMark, setMarks, setErr, setSelected }) {
  const [draft, setDraft] = useState(null)
  const draftRef = useRef(null)
  const moveRef = useRef(null)

  const posFromEvent = (e, el) => {
    const r = el.getBoundingClientRect()
    return {
      x: clamp(((e.clientX - r.left) / r.width) * 100),
      y: clamp(((e.clientY - r.top) / r.height) * 100),
    }
  }

  const handlePointerDown = async (e) => {
    if (panMode || !canEdit || e.button !== 0) return
    const el = e.currentTarget
    const p = posFromEvent(e, el)
    setSelected(null)
    if (!['zone', 'pencil', 'flight'].includes(tool)) {
      await insertMark({ type: tool, x: p.x, y: p.y })
      return
    }
    try { el.setPointerCapture(e.pointerId) } catch { /* ignore */ }
    const d = { tool, start: p, points: [p], cur: p }
    draftRef.current = d
    setDraft(d)
  }

  const handlePointerMove = (e) => {
    const d = draftRef.current
    if (!d) return
    const p = posFromEvent(e, e.currentTarget)
    if (d.tool === 'pencil') {
      const last = d.points[d.points.length - 1]
      if (Math.hypot(p.x - last.x, p.y - last.y) < 0.6) return
      const next = { ...d, points: [...d.points, p], cur: p }
      draftRef.current = next
      setDraft(next)
    } else {
      const next = { ...d, cur: p }
      draftRef.current = next
      setDraft(next)
    }
  }

  const handlePointerUp = async (e) => {
    const d = draftRef.current
    if (!d) return
    draftRef.current = null
    setDraft(null)
    const p = posFromEvent(e, e.currentTarget)
    if (d.tool === 'zone') {
      await insertMark({ type: 'zone', x: d.start.x, y: d.start.y, radius: dragRadius('zone', { ...d, cur: p }) })
    } else if (d.tool === 'flight') {
      if (Math.hypot(p.x - d.start.x, p.y - d.start.y) < 2) return
      await insertMark({ type: 'flight', x: d.start.x, y: d.start.y, points: [d.start, p] })
    } else if (d.tool === 'pencil') {
      const pts = [...d.points]
      const last = pts[pts.length - 1]
      if (Math.hypot(p.x - last.x, p.y - last.y) >= 0.6) pts.push(p)
      if (pts.length < 2) return
      await insertMark({ type: 'pencil', x: pts[0].x, y: pts[0].y, points: pts })
    }
  }

  const cancelDraft = () => { draftRef.current = null; setDraft(null) }

  // move an existing marker by a drag (dx, dy in map percent)
  const beginMove = (item, startPtr, initial) => {
    const el = mapRef.current
    if (!el || !canEdit) return
    setSelected(item)
    moveRef.current = { item, orig: item, startPtr, dx: 0, dy: 0, moved: false }
    const apply = (dx, dy) => {
      const mv = moveRef.current
      if (!mv) return
      mv.moved = true
      mv.dx = dx
      mv.dy = dy
      setMarks((prev) => prev.map((x) => (x.id === item.id ? shiftMark(item, dx, dy) : x)))
    }
    if (initial) apply(initial.dx, initial.dy)
    const onMove = (ev) => {
      const mv = moveRef.current
      if (!mv) return
      const p = posFromEvent(ev, el)
      const dx = p.x - mv.startPtr.x
      const dy = p.y - mv.startPtr.y
      if (!mv.moved && Math.hypot(dx, dy) < 0.5) return
      apply(dx, dy)
    }
    const onEnd = () => {
      const mv = moveRef.current
      if (!mv) return
      moveRef.current = null
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onEnd)
      window.removeEventListener('pointercancel', onEnd)
      if (!mv.moved) return
      const updated = shiftMark(mv.orig, mv.dx, mv.dy)
      const patch = { x: updated.x, y: updated.y }
      if (Array.isArray(updated.points)) patch.points = updated.points
      supabase.from('coach_marks').update(patch).eq('id', mv.item.id).then(({ error }) => {
        if (error) {
          setMarks((prev) => prev.map((x) => (x.id === mv.item.id ? mv.orig : x)))
          setErr(error.message)
        }
      })
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onEnd)
    window.addEventListener('pointercancel', onEnd)
  }

  // drag an existing marker to move it
  const startMove = (item, drawInside = false) => (e) => {
    if (panMode) return
    // zone tool: tap inside a zone circle draws a new circle there, drag moves the circle
    if (drawInside && tool === 'zone') {
      if (!canEdit || e.button !== 0) return
      e.stopPropagation()
      const el = mapRef.current
      if (!el) return
      const startPtr = posFromEvent(e, el)
      const onTapMove = (ev) => {
        const p = posFromEvent(ev, el)
        const dx = p.x - startPtr.x
        const dy = p.y - startPtr.y
        if (Math.hypot(dx, dy) < 0.8) return
        window.removeEventListener('pointermove', onTapMove)
        window.removeEventListener('pointerup', onTapEnd)
        window.removeEventListener('pointercancel', onTapEnd)
        cancelDraft()
        beginMove(item, startPtr, { dx, dy })
      }
      const onTapEnd = () => {
        window.removeEventListener('pointermove', onTapMove)
        window.removeEventListener('pointerup', onTapEnd)
        window.removeEventListener('pointercancel', onTapEnd)
      }
      window.addEventListener('pointermove', onTapMove)
      window.addEventListener('pointerup', onTapEnd)
      window.addEventListener('pointercancel', onTapEnd)
      return
    }
    e.stopPropagation()
    if (!canEdit || e.button !== 0) return
    const el = mapRef.current
    if (!el) return
    beginMove(item, posFromEvent(e, el))
  }

  return { draft, cancelDraft, handlePointerDown, handlePointerMove, handlePointerUp, startMove }
}
