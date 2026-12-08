/*
 * Ferramentas da Kai dentro das páginas (inspiradas no AI do AppFlowy/Notion), feitas com técnicas leves e offline:
 *  • resumo extrativo: pontua cada frase pelas palavras mais frequentes da página e escolhe as melhores
 *  • extrair tarefas: reaproveita o organizador de ideias + itens de checklist abertos
 *  • checklist: quebra um texto em itens
 *  • tags: palavras que mais distinguem esta página das outras (TF-IDF)
 */
import type { Data } from './types'
import type { Action } from './ai'
import { organize } from './kai'

const STOP = new Set(('a o as os de da do das dos e em no na nos nas um uma uns umas pra para por com que se sem ao aos à às mais mas como ou ja já foi ser ter tem está esta este essa esse isso isto ele ela eles elas nao não sim muito pouco também tambem quando onde porque pois entre sobre até ate depois antes ainda só so seu sua seus suas meu minha nosso nossa vai vou pode cada todo toda todos todas outro outra mesmo bem aqui lá la então entao há ha era são sao fazer feito').split(' '))
const plain = (md: string) => md.replace(/```[\s\S]*?```/g, ' ').replace(/<[^>]+>/g, ' ').replace(/!\[[^\]]*\]\([^)]*\)/g, ' ').replace(/@banco\([^)]*\)/g, ' ')
  .replace(/^\s*(#{1,3}|[-*]|\d+\.|>|- \[[ x]\])\s*/gm, '').replace(/[*_~=`]|\{(?:vermelho|laranja|verde|azul|roxo|rosa):|\}|\[\[|\]\]/g, '')
const words = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().match(/[a-z0-9]{3,}/g)?.filter(w => !STOP.has(w)) ?? []
export const sentences = (md: string) => plain(md).split(/(?<=[.!?])\s+|\n+/).map(s => s.trim()).filter(s => s.split(/\s+/).length >= 4)

/** Resumo extrativo: as N frases mais representativas, na ordem em que aparecem. */
export function summarize(md: string, n = 3): string[] {
  const ss = sentences(md); if (ss.length <= n) return ss
  const freq: Record<string, number> = {}; for (const w of words(md)) freq[w] = (freq[w] ?? 0) + 1
  const max = Math.max(1, ...Object.values(freq))
  const scored = ss.map((s, i) => { const ws = words(s); return { s, i, v: ws.reduce((a, w) => a + freq[w] / max, 0) / Math.max(4, ws.length) + (i === 0 ? .15 : 0) } })
  return scored.sort((a, b) => b.v - a.v).slice(0, n).sort((a, b) => a.i - b.i).map(x => x.s)
}

/** Tarefas, eventos e feitos escondidos no texto da página. */
export function extractActions(d: Data, md: string): Action[] {
  const open = [...md.matchAll(/^\s*- \[ \]\s+(.+)$/gm)].map(m => m[1].trim())
  const rest = md.replace(/^\s*- \[[ x]\]\s+.+$/gm, '')
  const r = organize(d, plain(rest)).acoes.filter(a => a.tipo !== 'criar_nota')
  const have = new Set(d.tasks.map(t => t.title.toLowerCase()))
  const fromChecklist: Action[] = open.filter(t => !have.has(t.toLowerCase())).map(t => ({ tipo: 'criar_tarefa', titulo: t }))
  return [...fromChecklist, ...r]
}

/** Quebra um texto em itens de checklist. */
export const toChecklist = (text: string) => plain(text).split(/[\n;]+|(?<=[.!?])\s+|,\s+(?=[a-záéíóú])/i).map(s => s.replace(/^(e|depois|também|tambem)\s+/i, '').replace(/[.]+$/, '').trim()).filter(s => s.length > 1)

/** Tags sugeridas: palavras frequentes aqui e raras nas outras páginas. */
export function suggestTags(md: string, others: string[], n = 3): string[] {
  const tf: Record<string, number> = {}; for (const w of words(md)) tf[w] = (tf[w] ?? 0) + 1
  const docs = others.map(o => new Set(words(o)))
  return Object.entries(tf).map(([w, f]) => [w, f * Math.log((docs.length + 1) / (1 + docs.filter(s => s.has(w)).length))] as const)
    .filter(([w]) => w.length > 3 && !/^\d+$/.test(w)).sort((a, b) => b[1] - a[1]).slice(0, n).map(([w]) => w)
}
