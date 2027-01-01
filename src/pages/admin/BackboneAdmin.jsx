import { useState } from 'react'
import { Plus, Pencil, Trash2 } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { useData } from '../../lib/hooks'
import { Card, ErrorBox, Field, Modal, Spinner } from '../../components/ui'
import ImageField from '../../components/ImageField'

const MAX = 4

export default function BackboneAdmin() {
  const { data, loading, error, reload } = useData(() => supabase.from('backbone').select('*').order('sort_order').order('created_at'))
  const [editing, setEditing] = useState(null)
  const rows = data || []

  const remove = async (p) => {
    if (!window.confirm(`Remove "${p.name}" from the organization members?`)) return
    await supabase.from('backbone').delete().eq('id', p.id)
    reload()
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-slate-400">
          The "Organization Members" shown on the home page. Everyone, including guests, can see them. You can add up to {MAX} people.
        </p>
        {rows.length < MAX ? (
          <button className="btn-primary" onClick={() => setEditing({})}><Plus size={16} /> Add member</button>
        ) : (
          <span className="rounded-lg border border-ink-600 bg-ink-800/60 px-3 py-2 text-xs text-slate-400">All {MAX} slots are full. Edit or remove one to add another.</span>
        )}
      </div>
      <ErrorBox>{error}</ErrorBox>
      <Card>
        {loading ? <Spinner /> : (
          <ul className="divide-y divide-ink-700/60">
            {rows.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-3 py-3">
                {p.photo_url
                  ? <img src={p.photo_url} alt="" className="h-12 w-12 rounded-full border border-red-900/60 object-cover" />
                  : <span className="flex h-12 w-12 items-center justify-center rounded-full bg-accent/30 font-display text-lg font-bold text-white">{(p.name || '?')[0].toUpperCase()}</span>}
                <div className="min-w-[160px] flex-1">
                  <div className="font-medium text-white">{p.name}</div>
                  <div className="text-xs text-slate-500">{p.role_title || 'No title'}</div>
                  {p.quote && <div className="mt-1 line-clamp-2 text-xs italic text-slate-400">“{p.quote}”</div>}
                </div>
                <button className="btn-ghost btn-sm" onClick={() => setEditing(p)}><Pencil size={13} /></button>
                <button className="btn-ghost btn-sm text-red-300" onClick={() => remove(p)}><Trash2 size={13} /></button>
              </li>
            ))}
            {!rows.length && <li className="py-6 text-center text-slate-500">No organization members yet — add up to {MAX}.</li>}
          </ul>
        )}
      </Card>
      {editing && (
        <Form
          row={editing}
          count={rows.length}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); reload() }}
        />
      )}
    </div>
  )
}

function Form({ row, count, onClose, onSaved }) {
  const [f, setF] = useState({ name: '', role_title: '', quote: '', photo_url: null, sort_order: 0, ...row })
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })

  const save = async (e) => {
    e.preventDefault()
    if (!row.id && count >= MAX) { setErr(`Only ${MAX} organization members are allowed.`); return }
    setBusy(true); setErr('')
    const payload = {
      name: f.name.trim(),
      role_title: f.role_title?.trim() || null,
      quote: f.quote?.trim() || null,
      photo_url: f.photo_url || null,
      sort_order: Number(f.sort_order || 0),
    }
    const q = supabase.from('backbone')
    const { error } = row.id ? await q.update(payload).eq('id', row.id) : await q.insert(payload)
    setBusy(false)
    if (error) setErr(error.message); else onSaved()
  }

  return (
    <Modal title={row.id ? 'Edit organization member' : 'Add organization member'} onClose={onClose}>
      <form onSubmit={save} className="space-y-3">
        <Field label="Name"><input className="input" required value={f.name} onChange={set('name')} placeholder="Full name or IGN" /></Field>
        <Field label="Title / Position"><input className="input" value={f.role_title || ''} onChange={set('role_title')} placeholder="Founder, CEO, Manager, Coach" /></Field>
        <Field label="Quote (optional)">
          <textarea className="input min-h-[70px]" value={f.quote || ''} onChange={set('quote')} placeholder="A short message from this person" maxLength={300} />
          <span className="mt-1 block text-[11px] text-slate-500">Shown on the home page under this person's name.</span>
        </Field>
        <Field label="Order (small number shows first)"><input className="input" type="number" value={f.sort_order ?? 0} onChange={set('sort_order')} /></Field>
        <ImageField label="Photo" folder="backbone" value={f.photo_url} onChange={(v) => setF({ ...f, photo_url: v })} hint="A square photo works best." />
        <ErrorBox>{err}</ErrorBox>
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
        </div>
      </form>
    </Modal>
  )
}
