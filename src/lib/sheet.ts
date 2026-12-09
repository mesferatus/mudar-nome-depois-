/*
 * Importar planilha → tarefas.
 * Aceita .xlsx, .csv ou texto colado do Excel/Power BI (separado por TAB, ; ou ,).
 * Descobre sozinho qual coluna é o quê pelo nome do cabeçalho.
 */
import type { Data, Priority, Status, Task } from './types'
import { parseCsv } from './notion'

export type Field = 'titulo' | 'prazo' | 'projeto' | 'prioridade' | 'status' | 'horas' | 'notas' | 'ignorar'
export const FIELD_LABEL: Record<Field, string> = { titulo: 'Título', prazo: 'Prazo', projeto: 'Projeto', prioridade: 'Prioridade', status: 'Status', horas: 'Horas', notas: 'Observações', ignorar: '— ignorar —' }
const n = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()

const GUESS: [Field, RegExp][] = [
  ['prazo', /prazo|vencimento|data|deadline|due|entrega em|dt/],
  ['projeto', /projeto|project|area|cliente|frente/],
  ['prioridade', /prioridade|priority|urgencia|criticidade/],
  ['status', /status|situacao|estado|etapa/],
  ['horas', /horas|estimativa|esforco|hh|duracao|tempo/],
  ['notas', /obs|nota|descricao|detalhe|comentario|description/],
  ['titulo', /titulo|tarefa|atividade|entrega|nome|item|task|assunto|acao|demanda/],
]
export function guessFields(header: string[]): Field[] {
  const used = new Set<Field>()
  const out = header.map(h => { const k = n(h); const f = GUESS.find(([f, re]) => !used.has(f) && re.test(k))?.[0] ?? 'ignorar'; if (f !== 'ignorar') used.add(f); return f })
  if (!out.includes('titulo')) { const i = out.indexOf('ignorar'); if (i >= 0) out[i] = 'titulo' }
  return out
}

/** Texto colado/CSV → linhas. Detecta o separador. */
export function parseTable(text: string): string[][] {
  const t = text.replace(/\r/g, '').trim(); if (!t) return []
  const first = t.split('\n')[0]
  const sep = first.includes('\t') ? '\t' : (first.split(';').length > first.split(',').length ? ';' : ',')
  if (sep === ',') return parseCsv(t).filter(r => r.some(c => c.trim()))
  return t.split('\n').map(l => l.split(sep).map(c => c.replace(/^"|"$/g, '').trim())).filter(r => r.some(Boolean))
}

/** Datas em dd/mm/aaaa, dd/mm, aaaa-mm-dd, ou número de série do Excel. */
export function toIsoDate(v: unknown, now = new Date()): string | undefined {
  if (v instanceof Date && !isNaN(+v)) return v.toISOString().slice(0, 10)
  const s = String(v ?? '').trim(); if (!s) return
  let m: RegExpMatchArray | null
  if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`
  if ((m = s.match(/^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?$/))) { const y = m[3] ? (m[3].length === 2 ? '20' + m[3] : m[3]) : String(now.getFullYear()); return `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` }
  if (/^\d{5}(\.\d+)?$/.test(s)) { const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(+s) * 864e5); return d.toISOString().slice(0, 10) }
}
const toPrio = (v: string): Priority | undefined => { const k = n(v); return /alta|high|urgent|critic|1/.test(k) ? 'alta' : /baixa|low|3/.test(k) ? 'baixa' : /media|normal|medium|2/.test(k) ? 'media' : undefined }
const toStatus = (v: string): Status | undefined => { const k = n(v); return /conclu|feito|done|finaliz|ok|entregue/.test(k) ? 'done' : /andamento|doing|fazendo|progress|execu/.test(k) ? 'doing' : /revis|review|valida|aprova/.test(k) ? 'review' : /fazer|todo|pendente|aberto|novo|backlog/.test(k) ? 'todo' : undefined }

export interface ImportPreview { tasks: Omit<Task, 'id' | 'createdAt'>[]; newProjects: string[]; skipped: number; dupes: number; problemas: { linha: number; motivo: string }[] }
export function buildImport(d: Data, rows: string[][], fields: Field[], hasHeader = true): ImportPreview {
  const body = hasHeader ? rows.slice(1) : rows
  const have = new Set(d.tasks.map(t => n(t.title)))
  const newProjects = new Set<string>(); let skipped = 0, dupes = 0
  const tasks: ImportPreview['tasks'] = []
  const problemas: ImportPreview['problemas'] = []
  body.forEach((r, idx) => {
    const linha = idx + (hasHeader ? 2 : 1)
    const get = (f: Field) => { const i = fields.indexOf(f); return i >= 0 ? (r[i] ?? '').trim() : '' }
    const title = get('titulo')
    if (!title) { if (r.some(c => c?.trim())) { skipped++; problemas.push({ linha, motivo: 'sem título' }) } return }
    if (have.has(n(title))) { dupes++; problemas.push({ linha, motivo: `“${title}” já existe` }); return }
    const pz = get('prazo'); if (pz && !toIsoDate(pz)) problemas.push({ linha, motivo: `prazo “${pz}” não entendido (importada sem prazo)` })
    const hs = get('horas'); if (hs && isNaN(parseFloat(hs.replace(',', '.')))) problemas.push({ linha, motivo: `horas “${hs}” não é número` })
    have.add(n(title))
    const proj = get('projeto'); const pid = proj ? d.projects.find(p => n(p.name) === n(proj))?.id : undefined
    if (proj && !pid) newProjects.add(proj)
    const st = toStatus(get('status')) ?? 'todo', h = parseFloat(get('horas').replace(',', '.'))
    tasks.push({ title, due: toIsoDate(get('prazo')), projectId: pid ?? (proj ? `new:${proj}` : undefined), priority: toPrio(get('prioridade')) ?? 'media', status: st,
      estimate: isNaN(h) ? undefined : h, notes: get('notas') || undefined, tags: ['importado'], ...(st === 'done' ? { doneAt: toIsoDate(get('prazo')) ?? new Date().toISOString().slice(0, 10) } : {}) })
  })
  return { tasks, newProjects: [...newProjects], skipped, dupes, problemas }
}

const COLORS = ['#5b8def', '#e0a458', '#6fbf8e', '#c97b9b', '#9b7fd1', '#4fb3b3', '#d0705a']
/** Aplica a importação (cria projetos novos e as tarefas). */
export function applyImport(d: Data, p: ImportPreview): Data {
  const now = new Date().toISOString(), id = () => 'im' + Math.random().toString(36).slice(2, 9)
  const projects = [...d.projects], map: Record<string, string> = {}
  p.newProjects.forEach((name, i) => { const pid = id(); map[`new:${name}`] = pid; projects.push({ id: pid, name, color: COLORS[(d.projects.length + i) % COLORS.length] }) })
  const tasks: Task[] = [...d.tasks, ...p.tasks.map(t => ({ ...t, id: id(), createdAt: now, start: now.slice(0, 10), projectId: t.projectId?.startsWith('new:') ? map[t.projectId] : t.projectId }))]
  return { ...d, projects, tasks, updatedAt: now }
}

/** Lê um .xlsx (primeira aba) em linhas de texto. */
export async function readXlsx(file: File): Promise<string[][]> {
  const ExcelJS = (await import('exceljs')).default
  const wb = new ExcelJS.Workbook(); await wb.xlsx.load(await file.arrayBuffer())
  const ws = wb.worksheets[0]; const out: string[][] = []
  ws.eachRow({ includeEmpty: false }, row => {
    const vals = (row.values as unknown[]).slice(1).map(v => v instanceof Date ? v.toISOString().slice(0, 10) : v && typeof v === 'object' ? String((v as { text?: string; result?: unknown }).text ?? (v as { result?: unknown }).result ?? '') : String(v ?? ''))
    out.push(vals)
  })
  return out
}
