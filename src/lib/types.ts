export type Status = 'todo' | 'doing' | 'review' | 'done'
export type Priority = 'baixa' | 'media' | 'alta'
export type Repeat = 'diaria' | 'semanal' | 'quinzenal' | 'mensal' | 'mensal_semana'

export interface Milestone { id: string; title: string; date?: string; done?: boolean }
export interface FileLink { id: string; name: string; url: string; kind: 'pasta' | 'arquivo' | 'link' }
export interface Project { id: string; name: string; color: string; desc?: string; milestones?: Milestone[]; links?: FileLink[] }
export interface Task {
  id: string; title: string; projectId?: string; status: Status; priority: Priority
  start?: string; due?: string; doneAt?: string; estimate?: number; tags: string[]; notes?: string
  createdAt: string
  repeat?: Repeat
  checklist?: { id: string; text: string; done: boolean }[]
  timeLog?: { start: string; end: string }[]
  /** lista compartilhada ao vivo (id do Gist) */
  shareId?: string
  /** só começa quando estas terminarem */
  dependeDe?: string[]
  /** quantas vezes o prazo foi empurrado para frente */
  adiamentos?: number
}
export interface CalEvent {
  id: string; title: string; date: string; start: string; end: string
  projectId?: string; location?: string; color?: string
  repeat?: Repeat; until?: string
  source?: 'outlook' | 'ics' | 'google'; extId?: string
}
export interface Note {
  id: string; title: string; body: string; folder: string; tags: string[]; updatedAt: string; pinned?: boolean
  parentId?: string; icon?: string; cover?: string; expanded?: boolean
  trashed?: boolean; wide?: boolean
  /** página travada: só leitura (evita editar sem querer) */
  locked?: boolean
  /** posição na lista lateral (arrastar para reordenar) */
  ordem?: number
  comments?: { id: string; text: string; at: string; done?: boolean; quote?: string }[]
  db?: DbSchema
  /** documento do editor (blocos); o body em Markdown é gerado a partir dele */
  doc?: unknown[]
  /** versões anteriores do texto (mais recente primeiro) */
  versions?: { at: string; title: string; body: string }[]
  props?: Record<string, string | number | boolean | undefined>
}
export type PropType = 'text' | 'number' | 'select' | 'date' | 'checkbox' | 'multi' | 'url' | 'progress' | 'created' | 'updated' | 'formula' | 'relation'
export interface Prop { id: string; name: string; type: PropType; options?: { name: string; color: string }[]; formula?: string; relDb?: string }
export type DbView = 'table' | 'board' | 'gallery' | 'list' | 'calendar' | 'timeline'
export type FilterOp = 'tem' | 'nao_tem' | 'igual' | 'diferente' | 'vazio' | 'preenchido' | 'maior' | 'menor'
export interface DbFilter { prop: string; op: FilterOp; value?: string }
export type Calc = 'contar' | 'soma' | 'media' | 'min' | 'max' | 'preenchidos' | 'vazios' | 'marcados'
export interface DbSchema { props: Prop[]; view: DbView; sort?: { prop: string; dir: 1 | -1 }; filters?: DbFilter[]; groupBy?: string; calc?: Record<string, Calc>; hidden?: string[] }
export interface Settings { theme: string; userName: string; weekStart: 0 | 1; autoExcel: boolean; autoCloud: boolean; onboarded?: boolean; reminders?: boolean; outlookAuto?: boolean; icsUrl?: string; lastOutlookSync?: string; kai?: { frase: string; intent: string }[]; kaiXp?: number; sounds?: boolean; kaiDismissed?: string[]; kaiOutfit?: string; diasDeUso?: string[]; ultimoRelatorioMes?: string; ultimaRevisao?: string; tourKai?: boolean; kaiAuto?: { frase: string; intent: string }[]; kaiStats?: { ok: number; erro: number }; limites?: Record<string, number>; kaiVoz?: 'off' | 'navegador' | 'elevenlabs'; kaiVozId?: string; kaiHist?: { d: string; a: number }[]; msOutlook?: boolean; msExcel?: boolean; listas?: string[]; googleIcs?: string; temaAuto?: { dia: string; noite: string; de?: number; ate?: number }; briefDia?: string; briefVoz?: boolean; pausaMin?: number; pinHash?: string; ultimoBackup?: string; kaiEstilo?: 'curto' | 'normal' | 'detalhado'; noiteDia?: string; conquistas?: string[]; sincSenha?: boolean; kaiFatos?: string[] }

export interface Data {
  version: 1
  projects: Project[]; tasks: Task[]; events: CalEvent[]; notes: Note[]
  settings: Settings
  updatedAt: string
  timer?: { taskId: string; start: string; mode: 'livre' | 'pomodoro' }
  /** lembretes pedidos à Kai ('me lembra de… às 15h') */
  lembretes?: { id: string; texto: string; at: string; done?: boolean }[]
  /** diário: humor do dia (1 a 5) e uma frase */
  diario?: { date: string; mood: 1 | 2 | 3 | 4 | 5; text?: string }[]
  /** hábitos com sequência (datas em que foi feito) */
  habitos?: { id: string; name: string; icon: string; days: string[]; archived?: boolean }[]
  /** gastos do dia a dia ('gastei 35 no mercado') */
  gastos?: Gasto[]
  /** metas grandes, ligadas a um projeto ou contadas à mão */
  metas?: Meta[]
  /** itens apagados (para a sincronização não "ressuscitar" o que você apagou) */
  apagados?: { id: string; at: string }[]
  /** indicadores próprios (OTIF, lead time…) com histórico */
  kpis?: Kpi[]
  /** lixeira de tarefas e eventos (30 dias) */
  lixeira?: { kind: 'task' | 'event'; item: Task | CalEvent; at: string }[]
}
export interface Kpi { id: string; nome: string; unidade?: string; meta?: number; maiorMelhor?: boolean; pontos: { date: string; v: number }[] }
export interface Gasto { id: string; valor: number; desc: string; cat: string; date: string }
export interface Meta { id: string; title: string; icon: string; due?: string; projectId?: string; alvo?: number; feito?: number; createdAt: string; done?: boolean }

export const STATUS_LABEL: Record<Status, string> = { todo: 'A fazer', doing: 'Em andamento', review: 'Revisão', done: 'Concluído' }
export const PRIORITY_LABEL: Record<Priority, string> = { baixa: 'Baixa', media: 'Média', alta: 'Alta' }

export const REPEAT_LABEL: Record<Repeat, string> = { diaria: 'Todo dia', semanal: 'Toda semana', quinzenal: 'A cada 15 dias', mensal: 'Todo mês', mensal_semana: 'Mesmo dia da semana no mês' }
