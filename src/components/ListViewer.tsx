import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { readShared, type SharedList } from '../lib/sharelist'
import { KaiFace } from './Kai'

/** Página de quem recebeu o link de uma lista compartilhada: atualiza sozinha a cada minuto (limite do GitHub sem login). */
export function ListViewer({ id }: { id: string }) {
  const [l, setL] = useState<SharedList | null | undefined>()
  const [mine, setMine] = useState<Record<string, boolean>>(() => { try { return JSON.parse(localStorage.getItem('kairotec:lista:' + id) ?? '{}') } catch { return {} } })
  useEffect(() => { try { localStorage.setItem('kairotec:lista:' + id, JSON.stringify(mine)) } catch { /* ignore */ } }, [id, mine])
  useEffect(() => { let on = true; const go = () => readShared(id).then(x => on && setL(x)).catch(() => on && setL(x => x ?? null)); go(); const i = setInterval(go, 75000); return () => { on = false; clearInterval(i) } }, [id])
  return <div className="lv">
    <div className="lv-card">
      <div className="row" style={{ gap: 10 }}><KaiFace size={44} mood={l ? 'happy' : 'think'} /><div><h1>{l?.title ?? (l === null ? 'Lista não encontrada' : 'Carregando…')}</h1>
        <small className="muted">{l ? `${l.by ? `de ${l.by} · ` : ''}atualizada ${new Date(l.at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })} · ao vivo 🟢` : l === null ? 'O link pode ter sido desativado.' : ''}</small></div></div>
      <ul><AnimatePresence initial={false}>{l?.items.map((it, i) => { const done = it.done || !!mine[it.text]
        return <motion.li key={it.text + i} layout initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} className={done ? 'done' : ''}>
          <label><input type="checkbox" checked={done} disabled={it.done} onChange={e => setMine(m => ({ ...m, [it.text]: e.target.checked }))} /><span>{it.text}</span></label></motion.li> })}</AnimatePresence></ul>
      <small className="muted">Marcar aqui vale só neste aparelho. Feito com o <a href={location.pathname}>Kairotec</a> 🌙</small>
    </div>
  </div>
}
