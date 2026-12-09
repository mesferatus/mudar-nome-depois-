/*
 * "Cérebro grande" da Kai — um modelo de linguagem de verdade (tipo GPT), para conversar livre,
 * entender pedidos que as regras não pegam e responder sobre os SEUS dados.
 *
 *  • local  → roda no próprio aparelho (WebGPU). Baixa uma vez (~0,4 a 1,1 GB), depois funciona sem internet
 *             e nada sai do aparelho. Bom no PC; no celular só em aparelhos com WebGPU.
 *  • nuvem  → usa a SUA chave da Anthropic (Claude). Mais inteligente e rápido em qualquer aparelho.
 *             A chave fica só neste aparelho (localStorage), nunca vai para backup/sincronização.
 *
 * A resposta pode trazer ações (criar tarefa, lembrete…) num bloco JSON; elas aparecem para você
 * aprovar, como sempre — nada muda sozinho.
 */
import type { Data } from './types'
import type { Action } from './ai'
import { iso, addDays } from './date'
import { eventsOn } from './recur'
import { estimateBias } from './more'

export type LlmMode = 'off' | 'local' | 'nuvem'
export const LOCAL_MODELS = [
  { id: 'Qwen2.5-0.5B-Instruct-q4f16_1-MLC', nome: 'Leve (~400 MB) · celular', mb: 400 },
  { id: 'Qwen2.5-1.5B-Instruct-q4f16_1-MLC', nome: 'Equilibrado (~1 GB) · PC', mb: 1000 },
  { id: 'Qwen2.5-3B-Instruct-q4f16_1-MLC', nome: 'Esperto (~2 GB) · PC bom', mb: 2000 },
]
const K = { mode: 'kairotec:llm-mode', model: 'kairotec:llm-model', key: 'kairotec:llm-key' }
const get = (k: string) => { try { return localStorage.getItem(k) ?? '' } catch { return '' } }
const set = (k: string, v: string) => { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k) } catch { /* ignore */ } }
export const llmMode = (): LlmMode => (get(K.mode) as LlmMode) || 'off'
export const llmModel = () => get(K.model) || LOCAL_MODELS[1].id
export const hasKey = () => !!get(K.key)
export function setLlm(p: { mode?: LlmMode; model?: string; key?: string }) {
  if (p.mode !== undefined) set(K.mode, p.mode === 'off' ? '' : p.mode)
  if (p.model !== undefined) set(K.model, p.model)
  if (p.key !== undefined) set(K.key, p.key.trim())
}
export const webgpuOk = () => typeof navigator !== 'undefined' && 'gpu' in navigator

// ---------------- motor local (WebLLM) ----------------
type Engine = { chat: { completions: { create: (r: unknown) => Promise<{ choices: { message: { content: string } }[] }> } } }
let engine: Promise<Engine> | null = null, engineId = ''
export function loadLocal(onProg?: (p: number, txt: string) => void): Promise<Engine> {
  const id = llmModel()
  if (engine && engineId === id) return engine
  engineId = id
  engine = import('@mlc-ai/web-llm').then(m => m.CreateMLCEngine(id, { initProgressCallback: r => onProg?.(r.progress, r.text) }) as unknown as Promise<Engine>)
  engine.catch(() => { engine = null })
  return engine
}

// ---------------- contexto: o que a Kai sabe de você ----------------
export function contextOf(d: Data, now = new Date()): string {
  const t = iso(now)
  const open = d.tasks.filter(x => x.status !== 'done').sort((a, b) => (a.due ?? '9').localeCompare(b.due ?? '9')).slice(0, 40)
  const proj = (id?: string) => d.projects.find(p => p.id === id)?.name
  const evs = Array.from({ length: 7 }, (_, i) => iso(addDays(now, i))).flatMap(ds => eventsOn(d.events, ds).map(e => `${ds} ${e.start}-${e.end} ${e.title}`)).slice(0, 30)
  const done7 = d.tasks.filter(x => x.doneAt && x.doneAt >= iso(addDays(now, -7))).length
  const bias = estimateBias(d)
  return [
    `Hoje: ${now.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' })} (${t}), ${now.toTimeString().slice(0, 5)}.`,
    `Nome: ${d.settings.userName || '(não informado)'}.`,
    (d.settings.kaiFatos ?? []).length ? `Coisas que ela pediu para você lembrar:\n${d.settings.kaiFatos!.map(f => '- ' + f).join('\n')}` : '',
    `Tarefas abertas (id · título · prazo · prioridade · projeto · status):\n${open.map(x => `- ${x.id.slice(0, 6)} · ${x.title} · ${x.due ?? 'sem prazo'} · ${x.priority} · ${proj(x.projectId) ?? '-'} · ${x.status}${(x.adiamentos ?? 0) >= 3 ? ` · adiada ${x.adiamentos}x` : ''}`).join('\n') || '(nenhuma)'}`,
    `Agenda dos próximos 7 dias:\n${evs.join('\n') || '(vazia)'}`,
    `Concluídas nos últimos 7 dias: ${done7}.${bias ? ` Ela costuma levar ${bias.toFixed(1)}x o tempo estimado.` : ''}`,
    `Projetos: ${d.projects.map(p => p.name).join(', ') || '(nenhum)'}.`,
    `Páginas de notas: ${d.notes.filter(n => !n.trashed).slice(0, 30).map(n => n.title).join(', ') || '(nenhuma)'}.`,
  ].filter(Boolean).join('\n\n')
}

const SYSTEM = (d: Data) => `Você é a Kai, assistente pessoal fofa e muito competente dentro do app Kairotec (planner de entregas, agenda e caderno). Fale português do Brasil, de forma ${d.settings.kaiEstilo === 'curto' ? 'bem curta (1-3 frases)' : d.settings.kaiEstilo === 'detalhado' ? 'completa e detalhada' : 'clara e objetiva'}, calorosa, com no máximo 1 emoji. Use os dados abaixo para responder sobre o dia, prazos, prioridades e planejamento. Pode responder perguntas gerais também (explicar, escrever, resumir, dar ideias). Nunca invente tarefas ou eventos que não estão nos dados.

Se a pessoa pedir para FAZER algo no app, termine a resposta com um bloco exatamente assim:
\`\`\`acoes
[ ...lista JSON de ações... ]
\`\`\`
Ações possíveis (datas AAAA-MM-DD, horas HH:MM, "id" = id curto da tarefa):
{"tipo":"criar_tarefa","titulo":"...","prazo":"...","prioridade":"alta|media|baixa","horas":2}
{"tipo":"mover_prazo","id":"...","prazo":"..."}
{"tipo":"concluir","id":"..."}
{"tipo":"subtarefas","id":"...","itens":["...","..."]}
{"tipo":"criar_evento","titulo":"...","data":"...","inicio":"09:00","fim":"10:00"}
{"tipo":"criar_nota","titulo":"...","conteudo":"texto em markdown"}
{"tipo":"lembrete","texto":"...","at":"AAAA-MM-DDTHH:MM"}
Só inclua o bloco se for para agir. As ações serão mostradas para ela aprovar.

DADOS DELA:
${contextOf(d)}`

export type ChatMsg = { role: 'user' | 'assistant'; content: string }

const TIPOS = new Set(['criar_tarefa', 'mover_prazo', 'concluir', 'subtarefas', 'criar_evento', 'criar_nota', 'lembrete', 'registrar_feito', 'gasto', 'criar_meta'])
/** Separa o texto das ações (bloco ```acoes```) e valida o que veio. */
export function parseReply(raw: string, d: Data): { texto: string; acoes: Action[] } {
  const m = raw.match(/```(?:acoes|json)?\s*(\[[\s\S]*?\])\s*```/)
  let acoes: Action[] = []
  if (m) {
    try {
      const xs = JSON.parse(m[1]) as Record<string, unknown>[]
      acoes = xs.filter(a => a && TIPOS.has(String(a.tipo))).map(a => {
        if ('id' in a) { const t = d.tasks.find(x => x.id === a.id || x.id.startsWith(String(a.id))); return t ? { ...a, id: t.id } : null }
        if (a.tipo === 'lembrete' && typeof a.at === 'string') return { ...a, at: new Date(a.at).toISOString() }
        return a
      }).filter(Boolean) as Action[]
    } catch { /* ignora ações malformadas */ }
  }
  return { texto: raw.replace(/```[\s\S]*?```/g, '').trim() || (acoes.length ? 'Preparei isso para você 👇' : '…'), acoes }
}

/** Pergunta ao cérebro grande. Devolve texto + ações para aprovar. */
export async function askLlm(d: Data, hist: ChatMsg[], onProg?: (p: number, txt: string) => void): Promise<{ texto: string; acoes: Action[] }> {
  const msgs = hist.slice(-10)
  const mode = llmMode()
  if (mode === 'nuvem') {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': get(K.key), 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
      body: JSON.stringify({ model: 'claude-haiku-5-5', max_tokens: 1200, system: SYSTEM(d), messages: msgs }),
    })
    if (r.status === 401) throw new Error('Chave da IA inválida')
    if (!r.ok) throw new Error(`A IA respondeu ${r.status}`)
    const j = await r.json() as { content: { type: string; text?: string }[] }
    return parseReply(j.content.filter(c => c.type === 'text').map(c => c.text).join(''), d)
  }
  if (mode === 'local') {
    const e = await loadLocal(onProg)
    const r = await e.chat.completions.create({ messages: [{ role: 'system', content: SYSTEM(d) }, ...msgs], temperature: .4, max_tokens: 700 })
    return parseReply(r.choices[0]?.message.content ?? '', d)
  }
  throw new Error('Cérebro grande desligado')
}

/** "lembre que meu chefe é o Paulo" → fato guardado para a Kai usar nas conversas. */
export function factFrom(text: string): string | null {
  const m = text.trim().match(/^(?:kai[, ]+)?(?:lembre|lembra|guarde|guarda|grave|memorize|anote|anota)(?:-se)?\s+(?:que|isso:?)\s+(.{4,240})$/i)
  if (!m || /\b(\d{1,2}\s*h|\d{1,2}:\d{2}|[àa]s \d|amanh[ãa]|hoje|depois de amanh)/i.test(m[1])) return null
  return m[1].replace(/[.!]+$/, '')
}
