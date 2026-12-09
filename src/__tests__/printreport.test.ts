import { describe, it, expect } from 'vitest'
import { mdToHtml } from '../lib/printreport'
import { pdfToMd } from '../lib/pdf'

describe('relatório e PDF', () => {
  it('markdown vira HTML seguro', () => {
    const h = mdToHtml('# Título\n\n- **a**\n- [x] b\n\n| x | y |\n|---|---|\n| 1 | 2 |\n\n<script>')
    expect(h).toContain('<h1>Título</h1>'); expect(h).toContain('<li><b>a</b></li>'); expect(h).toContain('☑ b')
    expect(h).toContain('<td>1</td>'); expect(h).not.toContain('<script>')
  })
  it('PDF vira página com resumo', () => {
    const md = pdfToMd('a.pdf', 'linha um\ncontinua\n\noutro parágrafo', ['Resumo.'])
    expect(md).toMatch(/^> \*\*Resumo da Kai:\*\* Resumo\./); expect(md).toContain('linha um continua')
  })
})
