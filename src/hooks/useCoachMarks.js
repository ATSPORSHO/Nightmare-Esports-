import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

/** Shared marks for one lineup: load, realtime sync, online users, insert/delete/undo/clear. */
export default function useCoachMarks({ lineupId, profile, displayName, scopeKey, activeTeam, canEdit, mapName, planLabel }) {
  const [marks, setMarks] = useState([])
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState('')
  const [online, setOnline] = useState([])

  // initial load
  useEffect(() => {
    let alive = true
    setLoading(true)
    const base = supabase.from('coach_marks').select('*').order('created_at', { ascending: true })
    const q = lineupId ? base.eq('lineup_id', lineupId) : base.is('lineup_id', null)
    q.then(({ data, error }) => {
      if (!alive) return
      if (error) {
        setErr(/does not exist|schema cache/i.test(error.message || '')
          ? 'The shared canvas is not set up yet. Ask the admin to run supabase/coaching-canvas.sql.'
          : error.message)
        setMarks([])
      } else {
        setMarks(data || [])
      }
      setLoading(false)
    })
    return () => { alive = false }
  }, [lineupId])

  // realtime: everyone on the same canvas + who is online
  useEffect(() => {
    if (!lineupId) return undefined
    const ch = supabase.channel(`coach-map-${lineupId}`, { config: { presence: { key: profile?.id || `guest-${Math.random().toString(36).slice(2, 8)}` } } })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'coach_marks', filter: `lineup_id=eq.${lineupId}` }, (payload) => {
        if (payload.eventType === 'INSERT') {
          setMarks((prev) => (prev.some((m) => m.id === payload.new.id) ? prev : [...prev, payload.new]))
        } else if (payload.eventType === 'UPDATE') {
          setMarks((prev) => prev.map((m) => (m.id === payload.new.id ? payload.new : m)))
        } else if (payload.eventType === 'DELETE') {
          setMarks((prev) => prev.filter((m) => m.id !== payload.old.id))
        }
      })
      .on('presence', { event: 'sync' }, () => {
        const state = ch.presenceState()
        const names = Object.values(state).flat().map((p) => p.name).filter(Boolean)
        setOnline([...new Set(names)])
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED' && displayName) {
          try { await ch.track({ name: displayName }) } catch { /* ignore */ }
        }
      })
    return () => { supabase.removeChannel(ch) }
  }, [lineupId, profile?.id, displayName])

  const insertMark = async (row) => {
    setErr('')
    const { data, error } = await supabase.from('coach_marks').insert({
      lineup_id: lineupId, map: scopeKey, team: activeTeam, author: displayName || null, ...row,
    }).select().single()
    if (error) { setErr(error.message); return }
    if (data) setMarks((prev) => (prev.some((m) => m.id === data.id) ? prev : [...prev, data]))
  }

  const deleteMark = async (id) => {
    if (!canEdit) return
    setErr('')
    const { error } = await supabase.from('coach_marks').delete().eq('id', id)
    if (error) { setErr(error.message); return }
    setMarks((prev) => prev.filter((m) => m.id !== id))
  }

  const undo = async (mapMarks) => {
    if (!canEdit || !mapMarks.length) return
    const mine = [...mapMarks].reverse().find((m) => m.created_by && m.created_by === profile?.id)
    const target = mine || mapMarks[mapMarks.length - 1]
    await deleteMark(target.id)
  }

  const clearAll = async (mapMarks) => {
    if (!canEdit || !mapMarks.length) return
    if (!window.confirm(`Remove all ${mapMarks.length} markers from ${mapName} (${planLabel}) for the whole team?`)) return
    setErr('')
    const base = supabase.from('coach_marks').delete().eq('map', scopeKey)
    const q = lineupId ? base.eq('lineup_id', lineupId) : base.is('lineup_id', null)
    const { error } = await q
    if (error) { setErr(error.message); return }
    setMarks((prev) => prev.filter((m) => m.map !== scopeKey))
  }

  return { marks, setMarks, loading, err, setErr, online, insertMark, deleteMark, undo, clearAll }
}
