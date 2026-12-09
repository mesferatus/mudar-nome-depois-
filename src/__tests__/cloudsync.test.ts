import { describe, it, expect } from 'vitest'
import { mergeData } from '../lib/cloudsync'
import type { Data } from '../lib/types'

const base = { version: 1, projects: [], events: [], notes: [], settings: { theme: 'cafe', userName: '', weekStart: 1, autoExcel: true, autoCloud: true } } as unknown as Data
const t = (id: string, title: string) => ({ id, title, status: 'todo', priority: 'media', tags: [], createdAt: '' }) as Data['tasks'][number]

describe('mergeData', () => {
  it('não perde itens criados em aparelhos diferentes e prefere a versão local no mesmo item', () => {
    const local = { ...base, updatedAt: '2', tasks: [t('a', 'A (PC)'), t('b', 'B')] }
    const remote = { ...base, updatedAt: '3', tasks: [t('a', 'A (celular)'), t('c', 'C do celular')] }
    const m = mergeData(local, remote)
    expect(m.tasks.map(x => x.id).sort()).toEqual(['a', 'b', 'c'])
    expect(m.tasks.find(x => x.id === 'a')!.title).toBe('A (PC)')
  })
})

import { pairCode, applyPairCode, syncConnected, disconnectSync } from '../lib/cloudsync'
describe('código de pareamento', () => {
  it('gera no PC e conecta no celular', () => {
    const store: Record<string, string> = {}
    globalThis.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v) }, removeItem: k => { delete store[k] } } as Storage
    expect(pairCode()).toBeUndefined()
    store['kairotec:sync-token'] = 'ghp_abc+/='; store['kairotec:sync-gist'] = 'g123'
    const code = pairCode()!
    expect(code).toMatch(/^KT1\.[\w-]+$/)
    disconnectSync(); expect(syncConnected()).toBe(false)
    expect(applyPairCode(code)).toBe(true); expect(syncConnected()).toBe(true)
    expect(store['kairotec:sync-token']).toBe('ghp_abc+/=')
    expect(applyPairCode('qualquer coisa')).toBe(false)
  })
})

describe('mergeData — apagados e hábitos', () => {
  it('o que foi apagado em um aparelho não volta; dias de hábito se somam', () => {
    const local = { ...base, updatedAt: '2', tasks: [t('b', 'B')], apagados: [{ id: 'a', at: '2026-12-09' }], habitos: [{ id: 'h', name: 'Água', icon: '💧', days: ['2026-12-01'] }] }
    const remote = { ...base, updatedAt: '3', tasks: [t('a', 'A'), t('b', 'B')], habitos: [{ id: 'h', name: 'Água', icon: '💧', days: ['2026-12-02'] }] }
    const m = mergeData(local as Data, remote as Data)
    expect(m.tasks.map(x => x.id)).toEqual(['b'])
    expect(m.habitos![0].days).toEqual(['2026-12-01', '2026-12-02'])
  })
})
