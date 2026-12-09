/*
 * Kai — a assistente do Kairotec feita de REGRAS (IA simbólica / sistema especialista).
 *
 * Como funciona:
 *  1. Normaliza a frase (minúsculas, sem acento).
 *  2. Confere primeiro as frases que VOCÊ ensinou (memória da Kai).
 *  3. Senão, testa cada "intenção" (SE a frase tem estas palavras ENTÃO é esta intenção) e fica com a de maior pontuação.
 *  4. Extrai os detalhes (data, hora, projeto, prioridade, qual tarefa) com o mesmo leitor da criação rápida.
 *  5. Responde e, quando for mudar algo, propõe ações que você aprova.
 *  Se nenhuma regra servir, ela pergunta o que você quis dizer — e aprende para a próxima vez.
 */
import type { Data, Task } from './types'
import type { Action } from './ai'
import { parseQuick } from './parse'
import { metrics } from './metrics'
import { eventsOn } from './recur'
import { addDays, fmt, iso, startOfWeek, WD } from './date'
import { accuracy, predict, train, type Model } from './kaiml'
import { lateForecast, predictHours, splitCompound, usualTime } from './kaiplus'
import { brl, goalProgress, parseGasto, weeklyReview, monthSpend } from './life'

export type Taught = { frase: string; intent: string; peso?: number }
export interface KaiReply {
  texto: string
  acoes: Action[]
  intent?: string
  naoEntendi?: boolean
  sugestoes?: { id: string; label: string }[]
  tema?: string
  recibo?: boolean
  reuniao?: string
  foco?: boolean
  confianca?: number
  ml?: boolean
}

export const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^\w\s#!~:/-]/g, ' ').replace(/\s+/g, ' ').trim()
const STOP = new Set(('a o as os de da do das dos e em no na nos nas um uma uns umas pra para por com que me meu minha meus minhas eu voce kai favor pfv ai la isso esse essa este esta ' +
  'bora vamos ver mostra mostre mostrar quais qual quero queria tem tenho tô to estou sao e ser foi vai faz faça fazer pode poderia consegue da dar algum alguma agora ja so tudo todos todas').split(' '))
const words = (s: string) => norm(s).split(' ').filter(w => w && !STOP.has(w))
/** Semelhança entre duas frases (0 a 1), contando palavras em comum. */
export function similar(a: string, b: string) {
  const A = new Set(words(a)), B = new Set(words(b)); if (!A.size || !B.size) return 0
  let inter = 0; A.forEach(w => { if (B.has(w)) inter++ })
  return inter / (A.size + B.size - inter)
}

const today = (now: Date) => iso(now)
const open = (d: Data) => d.tasks.filter(t => t.status !== 'done')
const P = (d: Data, id?: string) => d.projects.find(p => p.id === id)?.name
const list = (xs: string[], vazio: string) => xs.length ? xs.map(x => `• ${x}`).join('\n') : vazio
const plural = (n: number, s: string, p: string) => `${n} ${n === 1 ? s : p}`
const PRIO = { alta: 0, media: 1, baixa: 2 } as const

/** Acha a tarefa que a frase cita, pelas palavras em comum com o título. */
export function findTaskByText(d: Data, text: string, onlyOpen = true): Task | undefined {
  const q = new Set(words(text).filter(w => w.length > 2)); if (!q.size) return
  let best: Task | undefined, score = 0
  for (const t of onlyOpen ? open(d) : d.tasks) {
    const tw = words(t.title); const hit = tw.filter(w => q.has(w) || [...q].some(x => x.length > 4 && w.startsWith(x.slice(0, 5)))).length
    const s = hit / Math.max(tw.length, 1) + hit
    if (hit && s > score) { score = s; best = t }
  }
  return best
}

const dayText = (d: Data, ds: string, now: Date) => {
  const evs = eventsOn(d.events, ds).sort((a, b) => a.start.localeCompare(b.start))
  const due = open(d).filter(t => t.due === ds)
  const nome = ds === today(now) ? 'Hoje' : ds === iso(addDays(now, 1)) ? 'Amanhã' : `${WD[new Date(ds + 'T12:00').getDay()]}, ${fmt(ds)}`
  if (!evs.length && !due.length) return `${nome} está livre 🌿 Bom momento para foco.`
  return `${nome} você tem:\n${list([...evs.map(e => `${e.start} ${e.title}`), ...due.map(t => `entrega: ${t.title}${P(d, t.projectId) ? ` (${P(d, t.projectId)})` : ''}`)], '')}`
}

const priorities = (d: Data, now: Date) => [...open(d)].sort((a, b) => {
  const la = a.due && a.due < today(now) ? 0 : 1, lb = b.due && b.due < today(now) ? 0 : 1
  return la - lb || PRIO[a.priority] - PRIO[b.priority] || (a.due ?? '9').localeCompare(b.due ?? '9')
})

const clean = (s: string) => s.replace(/[?.,;]/g, ' ')
/** "me lembra de X às 15h / amanhã 9h / em 30 min / daqui 2 horas" → texto + horário. */
export function reminderFrom(d: Data, text: string, now = new Date()) {
  let t = text.replace(/^\s*(kai,?\s*)?(me\s+lembr\w*|lembre-me|me\s+avis\w*|me\s+notific\w*|lembrete:?|cria(r)?\s+(um\s+)?lembrete)\s*(de|para|pra|que|:)?\s*/i, '')
  let at: Date | undefined
  const rel = t.match(/\b(?:em|daqui(?: a)?)\s+(\d+|uma?|meia)\s*(min\w*|h\w*|hora\w*)\b/i)
  if (rel) {
    const k = rel[1] === 'meia' ? .5 : /^uma?$/i.test(rel[1]) ? 1 : +rel[1]
    at = new Date(now.getTime() + (/^min/i.test(rel[2]) ? k : k * 60) * 60000); t = t.replace(rel[0], ' ')
  } else if (/\bdaqui a pouco\b/i.test(t)) { at = new Date(now.getTime() + 15 * 60000); t = t.replace(/\bdaqui a pouco\b/i, ' ') }
  else {
    const p = parseQuick(clean(t), d.projects, now)
    if (p.date || p.start) {
      const [h, m] = (p.start ?? '09:00').split(':').map(Number), x = new Date((p.date ?? iso(now)) + 'T00:00'); x.setHours(h, m, 0, 0)
      if (x <= now && !p.date) x.setDate(x.getDate() + 1)
      at = x; t = p.title
    }
  }
  if (!at) at = new Date(now.getTime() + 60 * 60000)
  const texto = t.replace(/\s+(às|as|a)\s*$/i, '').replace(/\s+/g, ' ').trim().replace(/^(de|para|pra|que)\s+/i, '')
  const hm = at.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }), ds = iso(at)
  const quando = ds === iso(now) ? `hoje às ${hm}` : ds === iso(addDays(now, 1)) ? `amanhã às ${hm}` : `${WD[at.getDay()].toLowerCase()}, ${fmt(ds)} às ${hm}`
  return { texto: texto.charAt(0).toUpperCase() + texto.slice(1), at: at.toISOString(), quando }
}
const nextWorkday = (x: Date) => { let y = addDays(x, 1); while (y.getDay() === 0 || y.getDay() === 6) y = addDays(y, 1); return y }

type Ctx = { d: Data; text: string; n: string; now: Date }
type Intent = { id: string; label: string; exemplo: string; regras: RegExp[]; peso?: number; run: (c: Ctx) => KaiReply }

const CREATE = /^(cria|crie|criar|adiciona|adicione|adicionar|anota|anote|anotar|lembra|lembre|lembrar|me lembra|marca|marque|agenda|agende|nova|novo|coloca|coloque|bota|preciso)\b/

export const INTENTS: Intent[] = [
  { id: 'ajuda', label: 'O que você sabe fazer?', exemplo: 'o que você faz?', regras: [/\b(ajuda|help|o que (voce )?(sabe|faz|consegue)|comandos|como (te )?uso)\b/],
    run: () => ({ acoes: [], texto: `Eu sou a Kai 🌙 Entendo frases como:\n${INTENTS.filter(i => i.id !== 'ajuda' && i.id !== 'oi' && i.id !== 'valeu').map(i => `• “${i.exemplo}”`).join('\n')}\n\nSe eu não entender algo, você me ensina o que quis dizer e eu lembro da próxima vez.` }) },
  { id: 'oi', label: 'Cumprimentar', exemplo: 'oi', regras: [/^(oi|ola|bom dia|boa tarde|boa noite|e ai|hey|opa)\b/],
    run: ({ d, now }) => { const m = metrics(d); return { acoes: [], texto: `Oi${d.settings.userName ? `, ${d.settings.userName.split(' ')[0]}` : ''}! 💛 ${dayText(d, today(now), now)}${m.overdue ? `\n\n⚠ ${plural(m.overdue, 'entrega atrasada', 'entregas atrasadas')}.` : ''}` } } },
  { id: 'valeu', label: 'Agradecer', exemplo: 'obrigada', regras: [/\b(obrigad|valeu|brigad|thanks|amei|perfeito)\w*/],
    run: () => ({ acoes: [], texto: 'De nada! ✨ Tô aqui se precisar.' }) },

  { id: 'criar', label: 'Criar tarefa, evento ou nota', exemplo: 'cria tarefa revisar OTIF sexta !alta', peso: 2, regras: [CREATE],
    run: ({ d, text, now }) => {
      const n = norm(text)
      let rest = text.replace(/^\s*(me\s+)?\S+\s*/i, '').replace(/^(uma?\s+)?(tarefa|task|evento|reuniao|reunião|compromisso|nota|lembrete)\s*(de|para|pra|:)?\s*/i, '')
      const p = parseQuick(clean(rest), d.projects, now)
      const kind = /\b(evento|reuniao|compromisso|marca|marque|agenda|agende)\b/.test(n) ? 'event' : /\b(nota|anota|anote|anotar)\b/.test(n) ? 'note' : p.kind
      rest = p.title || rest
      if (!rest.trim()) return { acoes: [], texto: 'Claro! O que você quer criar? Ex.: “cria tarefa revisar OTIF sexta”.' }
      if (kind === 'event') {
        const data = p.date ?? today(now), inicio = p.start ?? usualTime(d, text) ?? '09:00', fim = p.end ?? `${String(Math.min(23, +inicio.slice(0, 2) + 1)).padStart(2, '0')}:${inicio.slice(3)}`
        return { acoes: [{ tipo: 'criar_evento', titulo: rest, data, inicio, fim }], texto: `Marco “${rest}” em ${fmt(data)} das ${inicio} às ${fim}?` }
      }
      if (kind === 'note') return { acoes: [{ tipo: 'criar_nota', titulo: rest, conteudo: `# ${rest}\n\n` }], texto: `Crio a nota “${rest}”?` }
      const prev = p.estimate ? undefined : predictHours(d, rest)
      return { acoes: [{ tipo: 'criar_tarefa', titulo: rest, prazo: p.date, prioridade: p.priority, horas: p.estimate ?? prev?.horas, projeto: P(d, p.projectId) }], texto: `Crio a tarefa “${rest}”${p.date ? ` para ${fmt(p.date)}` : ''}?${prev ? `\n⏱️ Pelas ${prev.base} parecidas que você já fez, deve levar uns ${prev.horas}h.` : ''}` }
    } },
  { id: 'mover', label: 'Mudar o prazo de uma tarefa', exemplo: 'adia o relatório para segunda', peso: 2, regras: [/\b(move|mova|mover|adia|adie|adiar|passa|passe|empurra|remarca|remarque|muda o prazo|mude o prazo|transfere|joga)\b/],
    run: ({ d, text, now }) => {
      const p = parseQuick(clean(text), d.projects, now), t = findTaskByText(d, p.title || text)
      if (!t) return { acoes: [], texto: 'Qual tarefa? Diga um pedaço do nome, ex.: “adia o relatório para segunda”.' }
      const prazo = p.date && p.date !== t.due ? p.date : iso(nextWorkday(new Date((t.due ?? today(now)) + 'T12:00')))
      return { acoes: [{ tipo: 'mover_prazo', id: t.id, prazo }], texto: `Mudo “${t.title}” de ${t.due ? fmt(t.due) : 'sem prazo'} para ${fmt(prazo)}?` }
    } },
  { id: 'concluir', label: 'Concluir uma tarefa', exemplo: 'terminei o dashboard', peso: 2, regras: [/\b(conclui|concluir|conclua|terminei|termina|finalizei|finaliza|acabei|feito|feita|fiz|entreguei|marca como feit\w*)\b/],
    run: ({ d, text }) => {
      const t = findTaskByText(d, text)
      return t ? { acoes: [{ tipo: 'concluir', id: t.id }], texto: `Uhuu! 🎉 Marco “${t.title}” como concluída?` } : { acoes: [], texto: 'Qual tarefa você terminou? Diga um pedaço do nome.' }
    } },
  { id: 'dia', label: 'Ver a agenda de um dia', exemplo: 'o que tenho amanhã?', regras: [/\b(hoje|amanha|agenda|compromisso|reunio|reuniao|o que tenho|tenho o que|dia)\b/, /\b(segunda|terca|quarta|quinta|sexta|sabado|domingo|\d{1,2}\/\d{1,2})\b/],
    run: ({ d, text, now }) => ({ acoes: [], texto: dayText(d, parseQuick(clean(text), d.projects, now).date ?? today(now), now) }) },
  { id: 'semana', label: 'Resumo da semana', exemplo: 'como está minha semana?', regras: [/\b(semana|proximos dias|7 dias)\b/],
    run: ({ d, now }) => ({ acoes: [], texto: `Sua semana:\n${Array.from({ length: 7 }, (_, i) => { const ds = iso(addDays(now, i)), e = eventsOn(d.events, ds).length, t = open(d).filter(x => x.due === ds).length; return `• ${WD[addDays(now, i).getDay()].slice(0, 3)} ${fmt(ds)}: ${e || t ? [e && plural(e, 'compromisso', 'compromissos'), t && plural(t, 'entrega', 'entregas')].filter(Boolean).join(' · ') : 'livre'}` }).join('\n')}` }) },
  { id: 'atrasadas', label: 'Ver o que está atrasado', exemplo: 'o que está atrasado?', regras: [/\b(atrasad|atraso|vencid|passou do prazo|perdi o prazo)\w*/],
    run: ({ d }) => { const m = metrics(d); return { acoes: [], texto: m.overdue ? `Estão atrasadas:\n${list(m.overdueList.map(t => `${t.title} — era ${fmt(t.due)}`), '')}\n\nQuer que eu adie? Diga “adia [tarefa] para [dia]”.` : 'Nada atrasado! 🎉' } } },
  { id: 'prioridade', label: 'O que fazer agora', exemplo: 'por onde eu começo?', regras: [/\b(prioridade|priorizar|comeco|começo|agora|primeiro|urgente|importante|o que (eu )?faco)\b/],
    run: ({ d, now }) => { const top = priorities(d, now).slice(0, 3); return { acoes: [], texto: top.length ? `Eu começaria por:\n${top.map((t, i) => `${i + 1}. ${t.title}${t.due ? ` — ${fmt(t.due)}` : ''}${t.priority === 'alta' ? ' 🔥' : ''}`).join('\n')}` : 'Nenhuma tarefa aberta. Aproveita! ☕' } } },
  { id: 'risco', label: 'Ver o que está em risco', exemplo: 'tem algo em risco?', regras: [/\b(risco|arriscad|perigo|apertad)\w*/],
    run: ({ d, now }) => {
      const m = metrics(d), f = lateForecast(d, now)
      const partes = [m.atRisk.length ? `Em risco (pouco tempo para as horas estimadas):\n${list(m.atRisk.map(t => `${t.title} — ${fmt(t.due)}`), '')}` : '',
        f.risco.length ? `🔮 No seu ritmo (~${f.ritmo}h por dia útil), estas devem atrasar:\n${list(f.risco.map(x => `${x.t.title} — ${fmt(x.t.due)} (faltam ~${x.falta}h)`), '')}` : '']
        .filter(Boolean)
      return { acoes: [], texto: partes.length ? partes.join('\n\n') : `Nada em risco agora 👍 No seu ritmo (~${f.ritmo}h por dia útil) dá tudo certo.` }
    } },
  { id: 'progresso', label: 'Ver meus números', exemplo: 'como estou indo?', regras: [/\b(quantas|quantos|progresso|como (eu )?(estou|to) indo|numeros|indicador|desempenho|no prazo)\b/],
    run: ({ d }) => { const m = metrics(d); return { acoes: [], texto: `Seus números:\n• ${plural(m.open, 'tarefa aberta', 'tarefas abertas')} (${m.openHours}h estimadas)\n• ${plural(m.overdue, 'atrasada', 'atrasadas')} · ${plural(m.atRisk.length, 'em risco', 'em risco')}\n• ${m.onTimeRate}% entregue no prazo` } } },
  { id: 'resumo', label: 'Relatório para o gestor', exemplo: 'faz um resumo pro gestor', regras: [/\b(resumo|relatorio|status|report|gestor|chefe|teams)\b/],
    run: ({ d, now }) => {
      const ws = iso(startOfWeek(now, d.settings.weekStart)), m = metrics(d)
      const done = d.tasks.filter(t => t.doneAt && t.doneAt >= ws), next = open(d).filter(t => t.due && t.due <= iso(addDays(now, 7)))
      const conteudo = [`# Status · semana de ${fmt(ws)}`, '', '## ✓ Concluído', ...(done.length ? done.map(t => `- ${t.title}`) : ['- —']), '', '## → Próximos passos', ...(next.length ? next.map(t => `- ${t.title} — ${fmt(t.due)}`) : ['- —']), '', '## ⚠ Riscos', ...([...m.overdueList, ...m.atRisk].length ? [...m.overdueList, ...m.atRisk].map(t => `- ${t.title} — ${fmt(t.due)}`) : ['- Sem riscos'])].join('\n')
      return { acoes: [{ tipo: 'criar_nota', titulo: `Status ${fmt(ws)}`, conteudo }], texto: `${conteudo.replace(/^#+ /gm, '')}\n\nQuer que eu salve como nota?` }
    } },
  { id: 'planejar', label: 'Planejar blocos de foco', exemplo: 'planeja minha semana', peso: 2, regras: [/\b(planeja|planejar|planeje|organiza|organizar|organize|bloco|blocos|distribui)\b/],
    run: ({ d, now }) => {
      const acoes: Action[] = []; let day = now.getHours() >= 15 ? nextWorkday(now) : now
      for (const t of priorities(d, now).slice(0, 4)) {
        while (day.getDay() === 0 || day.getDay() === 6) day = addDays(day, 1)
        const ds = iso(day), busy = eventsOn(d.events, ds).map(e => [e.start, e.end])
        const slot = ['09:00', '10:00', '14:00', '15:00'].find(s => { const e = `${String(+s.slice(0, 2) + 2).padStart(2, '0')}:00`; return !busy.some(([a, b]) => a < e && s < b) && !acoes.some(x => x.tipo === 'criar_evento' && x.data === ds && x.inicio === s) })
        if (!slot) { day = nextWorkday(day); continue }
        acoes.push({ tipo: 'criar_evento', titulo: `Foco: ${t.title}`, data: ds, inicio: slot, fim: `${String(+slot.slice(0, 2) + 2).padStart(2, '0')}:00` })
        if (acoes.filter(x => x.tipo === 'criar_evento' && x.data === ds).length >= 2) day = nextWorkday(day)
      }
      return { acoes, texto: acoes.length ? 'Separei blocos de foco de 2h nos horários livres para as tarefas mais importantes:' : 'Não achei tarefas abertas para planejar.' }
    } },
  { id: 'buscar', label: 'Procurar nas notas', exemplo: 'procura notas sobre estoque', regras: [/\b(procura|procure|busca|busque|acha|ache|encontra|onde (esta|fica|anotei))\b/],
    run: ({ d, text }) => {
      const q = words(text).filter(w => !/^(procura|procure|busca|busque|acha|ache|encontra|notas?|sobre|onde|esta|anotei)$/.test(w))
      const hits = d.notes.filter(n => !n.trashed && q.some(w => norm(n.title + ' ' + n.body).includes(w))).slice(0, 6)
      return { acoes: [], texto: hits.length ? `Achei nas notas:\n${list(hits.map(n => `${n.icon ?? '📄'} ${n.title}`), '')}` : `Não achei nada sobre “${q.join(' ')}” nas notas.` }
    } },
  { id: 'lembrete', label: 'Criar um lembrete', exemplo: 'me lembra de ligar pro fornecedor às 15h', peso: 3, regras: [/\b(me lembr\w*|lembre-me|me avis\w*|lembrete|me notific\w*)\b/],
    run: ({ d, text, now }) => {
      const r = reminderFrom(d, text, now)
      if (!r.texto) return { acoes: [], texto: 'Claro! Do que eu te lembro, e quando? Ex.: “me lembra de ligar pro fornecedor às 15h”.' }
      return { acoes: [{ tipo: 'lembrete', texto: r.texto, at: r.at }], texto: `Combinado! Te aviso ${r.quando} 🔔` }
    } },
  { id: 'reuniao', label: 'Começar uma reunião', exemplo: 'começar reunião de inbound', peso: 3, regras: [/\b(comec\w*|inicia\w*|abr\w*|modo)\s+(a\s+|uma\s+)?reuniao\b/],
    run: ({ text }) => ({ acoes: [], reuniao: text.replace(/^.*?reuni[aã]o\s*(de|sobre|com)?\s*/i, '').trim() || undefined, texto: 'Abrindo o modo reunião ⏱️ Eu anoto as tarefas no final!' }) },
  { id: 'recibo', label: 'Imprimir o recibo do dia', exemplo: 'imprime meu dia', peso: 2, regras: [/\b(imprime|imprimir|imprima|recibo|maquina de escrever|resumo do dia)\b/],
    run: () => ({ acoes: [], recibo: true, texto: 'Ligando a impressorinha… 🧾✨' }) },
  { id: 'gasto', label: 'Anotar um gasto', exemplo: 'gastei 35 no mercado', peso: 3, regras: [/\b(gastei|paguei|comprei|torrei|despesa|gasto de)\b/],
    run: ({ d, text, now }) => {
      if (/\b(quanto|resumo|total|meus gastos)\b/.test(norm(text))) {
        const m = monthSpend(d, iso(now).slice(0, 7))
        return { acoes: [], texto: m.total ? `Neste mês você gastou ${brl(m.total)} 💸\n${list(m.porCat.slice(0, 4).map(([c, v]) => `${c}: ${brl(v)}`), '')}` : 'Nenhum gasto anotado neste mês ainda 🌱' }
      }
      const g = parseGasto(text)
      if (!g) return { acoes: [], texto: 'Quanto foi e com o quê? Ex.: “gastei 35 no mercado”.' }
      return { acoes: [{ tipo: 'gasto', valor: g.valor, desc: g.desc, cat: g.cat, data: today(now) }], texto: `Anoto ${brl(g.valor)} em ${g.cat} (${g.desc})?` }
    } },
  { id: 'gastos', label: 'Ver meus gastos', exemplo: 'quanto gastei esse mês?', peso: 2, regras: [/\b(quanto gastei|meus gastos|gastos do mes|resumo (de|dos) gastos)\b/],
    run: ({ d, now }) => {
      const m = monthSpend(d, iso(now).slice(0, 7))
      return { acoes: [], texto: m.total ? `Neste mês você gastou ${brl(m.total)} 💸\n${list(m.porCat.slice(0, 4).map(([c, v]) => `${c}: ${brl(v)}`), '')}` : 'Nenhum gasto anotado neste mês ainda 🌱' }
    } },
  { id: 'meta', label: 'Criar ou ver metas', exemplo: 'minha meta é ler 4 livros até dezembro', peso: 2, regras: [/\b(meta|metas|objetivo|objetivos|okr)\b/],
    run: ({ d, text, now }) => {
      const n = norm(text), ms = (d.metas ?? []).filter(m => !m.done)
      if (/\b(como|quais|minhas|ver|status)\b/.test(n) && !/\b(e|sera)\s+\w/.test(n.replace(/^.*?\bmeta\b/, ''))) {
        return { acoes: [], texto: ms.length ? `Suas metas 🎯\n${list(ms.map(m => `${m.title} — ${Math.round(goalProgress(d, m) * 100)}%`), '')}` : 'Você ainda não tem metas. Diga, por ex.: “minha meta é ler 4 livros até dezembro”.' }
      }
      const rest = text.replace(/^.*?\b(meta|objetivo|okr)s?\b\s*(e|é|eh|de|:|nova|do mes)?\s*/i, '')
      const p = parseQuick(clean(rest), d.projects, now), alvo = rest.match(/\b(\d+)\s+\w+/)?.[1]
      const titulo = cap((p.title || rest).replace(/\s+(ate|até)\s*$/i, '').trim())
      if (!titulo) return { acoes: [], texto: 'Qual é a meta? Ex.: “minha meta é ler 4 livros até dezembro”.' }
      return { acoes: [{ tipo: 'criar_meta', titulo, prazo: p.date, alvo: alvo ? +alvo : undefined }], texto: `Que meta linda! 🎯 Crio “${titulo}”?` }
    } },
  { id: 'revisao', label: 'Revisão da semana', exemplo: 'faz minha revisão da semana', peso: 3, regras: [/\b(revisao|retrospectiva|retro)\b/, /\bcomo foi (a |minha )?semana\b/],
    run: ({ d, now }) => {
      const r = weeklyReview(d, now)
      return { acoes: [{ tipo: 'criar_nota', titulo: r.title, conteudo: r.body }], texto: `Montei sua revisão: ${r.feitas} ${r.feitas === 1 ? 'coisa feita' : 'coisas feitas'} e ${r.travadas} ${r.travadas === 1 ? 'pendência' : 'pendências'}. Salvo como nota? 📝` }
    } },
  { id: 'foco', label: 'Começar um foco (Pomodoro)', exemplo: 'quero focar 25 minutos', peso: 2, regras: [/\b(pomodoro|focar|modo foco|me concentrar|concentrar)\b/],
    run: ({ d, now }) => {
      const t = priorities(d, now)[0]
      return t ? { acoes: [], foco: true, texto: `Bora! 🍅 25 minutos em “${t.title}”. Eu fico quietinha aqui.` } : { acoes: [], texto: 'Você não tem tarefas abertas para focar 🌿 Cria uma e eu cronometro!' }
    } },
  { id: 'tema', label: 'Trocar o tema', exemplo: 'muda o tema para morango', regras: [/\b(tema|cor do app|visual)\b/],
    run: ({ n }) => {
      const T: Record<string, string> = { cafe: 'cafe', vinho: 'vinho', oliva: 'oliva', noite: 'noite', creme: 'creme', morango: 'morango', nuvem: 'nuvem', jardim: 'jardim', lavanda: 'lavanda', bruxinha: 'bruxinha', gotico: 'gotico', abobora: 'abobora', menta: 'menta', oceano: 'oceano', sakura: 'sakura' }
      const t = Object.keys(T).find(k => n.includes(k))
      return t ? { acoes: [], tema: T[t], texto: `Prontinho, tema ${t} ✨` } : { acoes: [], texto: `Qual tema? ${Object.keys(T).join(', ')}.` }
    } },
]

/** Frases de exemplo para o modelo de aprendizado de máquina (o que você ensina soma a isso). */
const BASE: Record<string, string[]> = {
  ajuda: ['o que voce sabe fazer', 'me ajuda', 'quais comandos', 'como funciona', 'o que da pra pedir', 'como te uso', 'quais sao suas funcoes', 'nao sei o que pedir', 'me ensina a usar'],
  oi: ['oi', 'ola kai', 'bom dia', 'e ai tudo bem', 'opa', 'boa tarde', 'boa noite', 'oie', 'tudo bom', 'cheguei'],
  valeu: ['obrigada', 'valeu', 'muito obrigado', 'amei', 'perfeito', 'brigadao', 'show', 'otimo obrigada', 'voce e demais'],
  criar: ['cria uma tarefa', 'adiciona tarefa', 'anota isso', 'marca uma reuniao', 'nova tarefa', 'coloca na agenda', 'preciso fazer', 'agenda uma call',
    'bota na lista', 'tenho que entregar', 'inclui uma atividade', 'registra uma pendencia', 'cadastra tarefa', 'quero adicionar uma tarefa', 'nova atividade pra sexta'],
  mover: ['adia essa tarefa', 'muda o prazo', 'passa pra semana que vem', 'empurra pra segunda', 'remarca o relatorio', 'joga pra frente', 'prorroga a entrega', 'nao vou conseguir hoje deixa pra amanha', 'troca a data', 'atrasa um dia'],
  concluir: ['terminei', 'ja fiz', 'pode marcar como feito', 'finalizei o relatorio', 'acabei', 'entreguei', 'pronto ta feito', 'resolvido', 'consegui terminar', 'fechei a planilha', 'enviei o relatorio'],
  dia: ['o que tenho hoje', 'minha agenda', 'tenho reuniao amanha', 'quais compromissos', 'o que tem pra sexta', 'como ta meu dia', 'tenho algo marcado', 'que horas e a reuniao', 'qual meu proximo compromisso', 'to livre amanha'],
  semana: ['como esta minha semana', 'proximos dias', 'visao da semana', 'resumo da semana', 'o que vem por ai', 'agenda da semana', 'semana que vem ta cheia'],
  atrasadas: ['o que esta atrasado', 'tarefas vencidas', 'perdi algum prazo', 'o que passou do prazo', 'pendencias atrasadas', 'to devendo alguma coisa', 'esqueci algo', 'o que ficou pra tras'],
  prioridade: ['por onde comeco', 'o que faco agora', 'qual a prioridade', 'o que e mais urgente', 'me da um foco', 'to perdida', 'o que e mais importante', 'qual a proxima tarefa', 'me orienta'],
  risco: ['tem algo em risco', 'o que pode atrasar', 'ta apertado', 'algum perigo', 'vou dar conta', 'tem gargalo', 'capacidade da semana'],
  progresso: ['como estou indo', 'meus numeros', 'quantas tarefas tenho', 'meu desempenho', 'estou produtiva', 'quantas entreguei', 'meu otif', 'minha taxa de entrega'],
  resumo: ['faz um resumo pro gestor', 'status da semana', 'relatorio pro chefe', 'report pro teams', 'texto pra mandar pra lider', 'status report', 'atualizacao pro time'],
  planejar: ['planeja minha semana', 'organiza meu dia', 'distribui as tarefas', 'cria blocos de foco', 'monta minha agenda', 'encaixa as tarefas no calendario', 'me ajuda a organizar'],
  buscar: ['procura nas notas', 'onde anotei', 'acha a nota', 'busca sobre estoque', 'tenho alguma anotacao sobre', 'encontra o documento', 'pesquisa nas paginas'],
  lembrete: ['me lembra de ligar', 'me avisa daqui a pouco', 'lembrete pra amanha', 'me lembra em 30 minutos', 'nao me deixa esquecer', 'me cutuca depois', 'avisa quando der 15h', 'me chama em uma hora'],
  reuniao: ['comecar reuniao', 'abre o modo reuniao', 'vou entrar numa call', 'ata da reuniao', 'inicia a reuniao de alinhamento'],
  recibo: ['imprime meu dia', 'quero o recibo', 'imprime o resumo', 'maquina de escrever', 'extrato do dia', 'cupom do dia'],
  tema: ['muda o tema', 'troca a cor', 'quero outro visual', 'tema morango', 'deixa rosa', 'modo escuro', 'muda a aparencia'],
  gasto: ['gastei 30 no mercado', 'paguei a conta de luz', 'comprei um lanche', 'anota um gasto', 'uber 25 reais', 'despesa com farmacia', 'torrei 50 no ifood', 'foi 80 de gasolina'],
  gastos: ['quanto gastei', 'meus gastos do mes', 'resumo financeiro', 'onde to gastando mais', 'quanto foi com comida', 'como estao minhas financas'],
  meta: ['minha meta e', 'quero criar um objetivo', 'como estao minhas metas', 'meta do mes', 'objetivo do trimestre', 'quero ler 5 livros esse ano', 'progresso das metas'],
  revisao: ['revisao da semana', 'como foi minha semana', 'retrospectiva', 'faz uma retro', 'fechamento da semana', 'o que deu certo essa semana'],
  foco: ['quero focar', 'comeca um pomodoro', 'modo foco', 'preciso me concentrar', 'liga o cronometro', '25 minutos de foco', 'me ajuda a nao procrastinar'],
}
/** Quanto o modelo acerta frases que nunca viu (validação "deixa um de fora"), em %. */
/** Exemplos de fábrica + o exemplo e o nome de cada intenção. */
const TREINO: Record<string, string[]> = Object.fromEntries(Object.entries(BASE).map(([k, xs]) => { const i = INTENTS.find(x => x.id === k); return [k, i ? [...xs, i.exemplo, i.label] : xs] }))
export function brainAccuracy(taught: Taught[] = []) {
  const samples = [...Object.entries(TREINO).flatMap(([label, xs]) => xs.map(text => ({ text, label }))), ...taught.map(t => ({ text: t.frase, label: t.intent, weight: t.peso ?? 2 }))]
  return Math.round(accuracy(samples) * 100)
}
export const brainSize = (taught: Taught[] = []) => Object.values(TREINO).reduce((n, xs) => n + xs.length, 0) + taught.length
let cache: { key: string; m: Model } | null = null
/** Treina (ou reaproveita) o modelo com os exemplos + o que você ensinou. */
export function brain(taught: Taught[] = []) {
  const key = taught.map(t => t.frase + t.intent + (t.peso ?? '')).join('|')
  if (cache?.key === key) return cache.m
  const samples = [...Object.entries(TREINO).flatMap(([label, xs]) => xs.map(text => ({ text, label }))), ...taught.map(t => ({ text: t.frase, label: t.intent, weight: t.peso ?? 2 }))]
  cache = { key, m: train(samples) }; return cache.m
}

/** Escolhe a intenção: primeiro o que você ensinou, depois as regras e, se elas não bastarem, o modelo de ML. */
export function detect(text: string, taught: Taught[] = []): { intent?: Intent; score: number; ml?: boolean; top?: { label: string; p: number }[] } {
  const n = norm(text)
  let best: Taught | undefined, bs = 0
  for (const t of taught) { const s = t.frase === n ? 1 : similar(t.frase, n) * (t.peso === 1 ? .9 : 1); if (s > bs) { bs = s; best = t } }
  if (best && bs >= 0.6) return { intent: INTENTS.find(i => i.id === best!.intent), score: 10 }
  let win: Intent | undefined, ws = 0
  for (const i of INTENTS) {
    const hits = i.regras.filter(r => r.test(n)).length
    const s = hits * (i.peso ?? 1)
    if (s > ws) { ws = s; win = i }
  }
  const p = predict(brain(taught), text)
  if (!win) {
    if (p.label && p.conf >= 0.45 && p.known >= 0.4) return { intent: INTENTS.find(i => i.id === p.label), score: p.conf, ml: true, top: p.top }
  } else if (ws <= 1 && p.label && p.label !== win.id && p.conf >= 0.8 && p.known >= 0.7) {
    // regra fraca (1 pista) contra um modelo muito confiante: o modelo desempata
    return { intent: INTENTS.find(i => i.id === p.label), score: p.conf, ml: true, top: p.top }
  }
  return { intent: win, score: ws, top: p.top }
}

/** Responde a uma frase — se forem vários pedidos ("cria X e me lembra às 15h"), resolve um por um. */
/** Contexto da conversa: o último assunto (tarefa) de que se falou, para entender "isso", "ela", "essa tarefa". */
const ctx: { titulo?: string } = {}
export const kaiContext = () => ctx.titulo
export function resolveRefs(text: string, titulo?: string): string {
  if (!titulo) return text
  return text.replace(/\b(essa tarefa|esta tarefa|essa entrega|a [uú]ltima( tarefa)?|isso|isto|ela|dela)\b/i, m => /^dela$/i.test(m) ? `de ${titulo}` : titulo)
}
export function kai(d: Data, text: string, taught: Taught[] = [], now = new Date()): KaiReply {
  // pronomes só valem se a frase não tem outro assunto claro
  if (ctx.titulo && /\b(essa tarefa|esta tarefa|essa entrega|a [uú]ltima|isso|isto|ela|dela)\b/i.test(text) && text.split(/\s+/).length <= 9) text = resolveRefs(text, ctx.titulo)
  const r = kaiAll(d, text, taught, now)
  const a = r.acoes.find(x => (x as { titulo?: string }).titulo) as { titulo?: string } | undefined
  const t = (r.acoes.find(x => 'id' in x) as { id?: string } | undefined)?.id
  if (a?.titulo) ctx.titulo = a.titulo; else if (t) ctx.titulo = d.tasks.find(x => x.id === t || x.id.startsWith(t))?.title ?? ctx.titulo
  return r
}
function kaiAll(d: Data, text: string, taught: Taught[] = [], now = new Date()): KaiReply {
  const parts = splitCompound(text)
  if (parts.length < 2) return kaiOne(d, text, taught, now)
  // "cria X e me lembra às 15h": o lembrete sem assunto herda o assunto do pedido anterior
  let last = ''
  const rs = parts.map(p => {
    let r = kaiOne(d, p, taught, now)
    if (r.intent === 'lembrete' && !r.acoes.length && last) r = kaiOne(d, `me lembra de ${last} ${p.replace(/^.*?(lembr\w*|avis\w*)\s*(de|que)?\s*/i, '')}`, taught, now)
    const a = r.acoes[0] as { titulo?: string } | undefined; if (a?.titulo) last = a.titulo
    return r
  })
  if (rs.every(r => r.naoEntendi)) return kaiOne(d, text, taught, now)
  const ok = rs.filter(r => !r.naoEntendi)
  return { ...ok[0], acoes: ok.flatMap(r => r.acoes), texto: `Entendi ${ok.length} pedidos 🧩\n\n${ok.map((r, i) => `${i + 1}. ${r.texto}`).join('\n')}${rs.length > ok.length ? '\n\n(uma parte eu não entendi — pode repetir separado?)' : ''}`, intent: ok[0].intent }
}
function kaiOne(d: Data, text: string, taught: Taught[] = [], now = new Date()): KaiReply {
  const { intent, ml, score, top } = detect(text, taught)
  if (!intent) {
    // sugestões: primeiro o palpite do modelo, depois a semelhança com os exemplos
    const fromMl = (top ?? []).filter(t => t.p > .08).map(t => t.label)
    const ranked = INTENTS.filter(i => !['oi', 'valeu'].includes(i.id)).map(i => ({ i, s: similar(i.exemplo + ' ' + i.label, text) + (fromMl.includes(i.id) ? 1 - fromMl.indexOf(i.id) * .2 : 0) })).sort((a, b) => b.s - a.s)
    return { acoes: [], naoEntendi: true, texto: 'Hmm, ainda não sei fazer isso 😅 Você quis dizer algum destes? Se escolher, eu aprendo essa frase.', sugestoes: ranked.slice(0, 6).map(r => ({ id: r.i.id, label: r.i.label })) }
  }
  return { ...intent.run({ d, text, n: norm(text), now }), intent: intent.id, ml, confianca: ml ? score : 1 }
}

/** Roda uma intenção escolhida (quando você ensina a Kai). */
export const runIntent = (id: string, d: Data, text: string, now = new Date()): KaiReply => {
  const i = INTENTS.find(x => x.id === id)!; return { ...i.run({ d, text, n: norm(text), now }), intent: id }
}

/*
 * Organizar um "despejo" de ideias (falado ou digitado).
 * Quebra em frases e, para cada uma, decide por regras:
 *  • "fiz / terminei / entreguei X"     → conclui a tarefa X (ou registra como feito)
 *  • "preciso / tenho que / lembrar X"  → nova tarefa (com data, se tiver)
 *  • "reunião / call ... amanhã 14h"    → novo evento
 *  • o resto                             → vai para a nota de ideias
 */
export interface Organized { acoes: Action[]; ideias: string[]; resumo: string }
const DONE_RE = /^(eu\s+)?(ja\s+)?(fiz|terminei|finalizei|conclui|acabei|entreguei|mandei|enviei|resolvi|revisei|atualizei|montei|publiquei)\b/
const TODO_RE = /^(eu\s+)?(preciso|tenho que|tenho de|devo|vou|lembrar de|lembrar|nao esquecer de|nao esquecer|falta|fazer|quero)\b/
const EVENT_RE = /\b(reuniao|call|meet|encontro|alinhamento|daily|consulta|apresentacao)\b/

export function splitIdeas(text: string) {
  return text.replace(/\r/g, '').split(/(?:[.;?\n]+|!+(?=\s|$)|\s+(?:e depois|depois disso|alem disso|tambem|e tambem|ai depois)\s+)/i)
    .map(s => s.replace(/^[\s,\-•*]+|[\s,]+$/g, '').replace(/^(e|ah|tipo|entao|bom|ok)\s+/i, '').trim()).filter(s => s.length > 2)
}

export function organize(d: Data, text: string, now = new Date()): Organized {
  const acoes: Action[] = [], ideias: string[] = []
  let feitos = 0, tarefas = 0, eventos = 0
  for (const f0 of splitIdeas(text)) {
    const frase = f0.replace(/^(hoje|ontem|agora|de manh[aã]|[aà] tarde|mais cedo|j[aá])\s+/i, '')
    const n = norm(frase)
    if (DONE_RE.test(n)) {
      const rest = frase.replace(/^\s*(eu\s+)?(j[aá]\s+)?\S+\s*/i, '')
      const t = findTaskByText(d, rest), already = !t && findTaskByText(d, rest, false)
      if (t) acoes.push({ tipo: 'concluir', id: t.id }); else if (!already || already.status !== 'done') acoes.push({ tipo: 'registrar_feito', titulo: cap(rest || frase) })
      feitos++; continue
    }
    const p = parseQuick(clean(frase), d.projects, now)
    if (EVENT_RE.test(n) && p.start) {
      const inicio = p.start, fim = p.end ?? `${String(Math.min(23, +inicio.slice(0, 2) + 1)).padStart(2, '0')}:${inicio.slice(3)}`
      acoes.push({ tipo: 'criar_evento', titulo: cap(p.title || frase), data: p.date ?? today(now), inicio, fim }); eventos++; continue
    }
    if (TODO_RE.test(n) || p.date || p.priority) {
      const titulo = cap((p.title || frase).replace(/^(eu\s+)?(preciso|tenho que|tenho de|devo|vou|lembrar de|lembrar|n[aã]o esquecer de|n[aã]o esquecer|falta|fazer|quero)\s+/i, ''))
      acoes.push({ tipo: 'criar_tarefa', titulo, prazo: p.date, prioridade: p.priority, horas: p.estimate, projeto: P(d, p.projectId) }); tarefas++; continue
    }
    ideias.push(cap(frase))
  }
  if (ideias.length) acoes.push({ tipo: 'criar_nota', titulo: `Ideias · ${fmt(today(now))}`, conteudo: `# Ideias · ${fmt(today(now))}\n\n${ideias.map(i => `- ${i}`).join('\n')}` })
  const partes = [feitos && plural(feitos, 'coisa feita', 'coisas feitas'), tarefas && plural(tarefas, 'tarefa nova', 'tarefas novas'), eventos && plural(eventos, 'compromisso', 'compromissos'), ideias.length && plural(ideias.length, 'ideia guardada', 'ideias guardadas')].filter(Boolean)
  return { acoes, ideias, resumo: partes.length ? `Entendi ${partes.join(', ')}.` : 'Não achei nada para organizar.' }
}
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/*
 * Kai percebe rotinas: tarefas com o mesmo "jeitão" de título (sem números/datas),
 * feitas ou com prazo no mesmo dia da semana, pelo menos 2 vezes, e que ainda não repetem sozinhas.
 */
export interface RoutineHint { key: string; title: string; weekday: number; count: number; projectId?: string }
const stem = (t: string) => norm(t).replace(/\b\d+[/\-.]?\d*\b/g, '').replace(/\b(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)\w*\b/g, '').replace(/\s+/g, ' ').trim()
export function routineHints(d: Data, dismissed: string[] = []): RoutineHint[] {
  const groups = new Map<string, { title: string; days: number[]; projectId?: string; repeating: boolean }>()
  for (const t of d.tasks) {
    const k = stem(t.title); if (k.length < 4) continue
    const ref = t.doneAt ?? t.due; if (!ref) continue
    const g = groups.get(k) ?? { title: t.title.replace(/\s*\d+[/\-.]\d+([/\-.]\d+)?\s*/g, ' ').trim(), days: [], projectId: t.projectId, repeating: false }
    g.days.push(new Date(ref + 'T12:00').getDay()); if (t.repeat) g.repeating = true
    groups.set(k, g)
  }
  const out: RoutineHint[] = []
  for (const [k, g] of groups) {
    if (g.repeating || g.days.length < 2 || dismissed.includes(k)) continue
    const freq = new Map<number, number>(); g.days.forEach(x => freq.set(x, (freq.get(x) ?? 0) + 1))
    const [weekday, count] = [...freq].sort((a, b) => b[1] - a[1])[0]
    if (count >= 2) out.push({ key: k, title: g.title, weekday, count, projectId: g.projectId })
  }
  return out.sort((a, b) => b.count - a.count).slice(0, 3)
}
