import { describe, it, expect } from 'vitest'
import ExcelJS from 'exceljs'
import { buildWorkbook, applyExcelEdits } from '../lib/excel'
import type { Data } from '../lib/types'

const d = {
  version: 1, updatedAt: '', notes: [], events: [], projects: [],
  settings: { theme: 'cafe', userName: '', weekStart: 1, autoExcel: true, autoCloud: true },
  tasks: [{ id: 'a', title: 'Painel OTIF', status: 'todo', priority: 'media', tags: [], createdAt: '', due: '2026-12-10' }],
} as Data

describe('Excel ao vivo', () => {
  it('o que muda no Excel volta para o app', async () => {
    const blob = await buildWorkbook(d)
    const wb = new ExcelJS.Workbook(); await wb.xlsx.load(await blob.arrayBuffer())
    const ws = wb.getWorksheet('Tarefas')!
    ws.getRow(5).getCell(3).value = 'Concluído'
    ws.getRow(6).values = ['Nova do Excel', '—', 'A fazer', 'Alta', '', new Date('2026-12-20T12:00:00Z')]
    const buf = new Uint8Array(await wb.xlsx.writeBuffer() as ArrayBuffer)
    const r = await applyExcelEdits(d, buf)
    expect(r.changed).toBe(2)
    expect(r.data.tasks.find(t => t.id === 'a')!.status).toBe('done')
    expect(r.data.tasks.find(t => t.title === 'Nova do Excel')).toMatchObject({ priority: 'alta', due: '2026-12-20' })
  })
})
