import { useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import type { Note } from '../lib/types'

/** Mapa de como as páginas se ligam (subpáginas e links [[ ]]). Layout de forças simples, calculado uma vez. */
export function layoutGraph(notes: Note[], W = 800, H = 560) {
  const ns = notes.filter(n => !n.trashed && !notes.find(p => p.id === n.parentId)?.db).slice(0, 150)
  const byTitle = new Map(ns.map(n => [n.title.trim().toLowerCase(), n.id]))
  const edges: [string, string, 'filho' | 'link'][] = []
  for (const n of ns) {
    if (n.parentId && ns.some(p => p.id === n.parentId)) edges.push([n.parentId, n.id, 'filho'])
    for (const m of n.body.matchAll(/\[\[([^\]]+)\]\]/g)) { const t = byTitle.get(m[1].trim().toLowerCase()); if (t && t !== n.id) edges.push([n.id, t, 'link']) }
  }
  const pos = new Map(ns.map((n, i) => { const a = i * 2.39996; const r = 30 + 14 * Math.sqrt(i); return [n.id, { x: W / 2 + r * Math.cos(a), y: H / 2 + r * Math.sin(a), vx: 0, vy: 0 }] }))
  const deg = new Map<string, number>(); for (const [a, b] of edges) { deg.set(a, (deg.get(a) ?? 0) + 1); deg.set(b, (deg.get(b) ?? 0) + 1) }
  for (let it = 0; it < 220; it++) {
    const k = 1 - it / 220
    for (const a of ns) for (const b of ns) { if (a.id >= b.id) continue
      const p = pos.get(a.id)!, q = pos.get(b.id)!; let dx = p.x - q.x, dy = p.y - q.y; const d2 = Math.max(60, dx * dx + dy * dy), f = 1800 / d2
      const d = Math.sqrt(d2); dx /= d; dy /= d; p.vx += dx * f; p.vy += dy * f; q.vx -= dx * f; q.vy -= dy * f }
    for (const [a, b] of edges) { const p = pos.get(a)!, q = pos.get(b)!; const dx = q.x - p.x, dy = q.y - p.y; const d = Math.sqrt(dx * dx + dy * dy) || 1, f = (d - 70) * .02
      p.vx += dx / d * f; p.vy += dy / d * f; q.vx -= dx / d * f; q.vy -= dy / d * f }
    for (const p of pos.values()) { p.vx += (W / 2 - p.x) * .002; p.vy += (H / 2 - p.y) * .002; p.x += p.vx * k; p.y += p.vy * k; p.vx *= .5; p.vy *= .5
      p.x = Math.max(30, Math.min(W - 30, p.x)); p.y = Math.max(24, Math.min(H - 24, p.y)) }
  }
  return { nodes: ns.map(n => ({ n, ...pos.get(n.id)!, deg: deg.get(n.id) ?? 0 })), edges, W, H }
}

export function PageMap({ notes, open, current }: { notes: Note[]; open: (id: string) => void; current?: string }) {
  const g = useMemo(() => layoutGraph(notes), [notes])
  const [hov, setHov] = useState<string>()
  const near = new Set(hov ? g.edges.filter(e => e[0] === hov || e[1] === hov).flatMap(e => [e[0], e[1]]) : [])
  const P = new Map(g.nodes.map(x => [x.n.id, x]))
  if (!g.nodes.length) return <div className="muted" style={{ padding: 20 }}>Crie páginas e ligue com [[ para ver o mapa.</div>
  return <svg className="pmap" viewBox={`0 0 ${g.W} ${g.H}`}>
    {g.edges.map(([a, b, k], i) => { const p = P.get(a)!, q = P.get(b)!
      return <line key={i} x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke={hov && (near.has(a) && near.has(b)) ? 'var(--accent)' : 'var(--line)'} strokeWidth={k === 'link' ? 1.6 : 1} strokeDasharray={k === 'link' ? '' : '3 3'} /> })}
    {g.nodes.map(({ n, x, y, deg }, i) => <motion.g key={n.id} initial={{ opacity: 0, scale: .5 }} animate={{ opacity: hov && !near.has(n.id) && hov !== n.id ? .35 : 1, scale: 1 }} transition={{ delay: Math.min(i * .01, .6) }}
      style={{ cursor: 'pointer', transformOrigin: `${x}px ${y}px` }} onClick={() => open(n.id)} onMouseEnter={() => setHov(n.id)} onMouseLeave={() => setHov(undefined)}>
      <circle cx={x} cy={y} r={7 + Math.min(10, deg * 1.6)} fill={n.id === current ? 'var(--accent)' : 'var(--card-2)'} stroke="var(--accent)" strokeWidth={1.5} />
      <text x={x} y={y + 4} textAnchor="middle" fontSize={11}>{n.icon ?? '📄'}</text>
      <text x={x} y={y + 22 + Math.min(10, deg * 1.6)} textAnchor="middle" fontSize={10.5} fill="var(--muted)">{(n.title || 'Sem título').slice(0, 22)}</text>
    </motion.g>)}
  </svg>
}
