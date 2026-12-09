/** Lê o texto de um PDF no próprio aparelho (pdf.js, carregado só quando precisa). */
export async function pdfText(bytes: ArrayBuffer, maxPages = 60): Promise<{ text: string; pages: number }> {
  const pdfjs = await import('pdfjs-dist')
  const worker = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
  pdfjs.GlobalWorkerOptions.workerSrc = worker
  const doc = await pdfjs.getDocument({ data: new Uint8Array(bytes) }).promise
  const out: string[] = []
  for (let i = 1; i <= Math.min(doc.numPages, maxPages); i++) {
    const page = await doc.getPage(i)
    const c = await page.getTextContent()
    let line = '', lastY: number | undefined
    const lines: string[] = []
    for (const it of c.items as { str: string; transform: number[]; hasEOL?: boolean }[]) {
      const y = it.transform?.[5]
      if (lastY !== undefined && y !== undefined && Math.abs(y - lastY) > 2 && line.trim()) { lines.push(line.trim()); line = '' }
      line += it.str + (it.hasEOL ? '\n' : ''); lastY = y
    }
    if (line.trim()) lines.push(line.trim())
    out.push(lines.join('\n'))
  }
  return { text: out.join('\n\n').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim(), pages: doc.numPages }
}

/** Monta o corpo da página: resumo, depois o texto. */
export function pdfToMd(name: string, text: string, resumo: string[]): string {
  const body = text.split(/\n{2,}/).map(p => p.replace(/\n/g, ' ').trim()).filter(Boolean).join('\n\n')
  return (resumo.length ? `> **Resumo da Kai:** ${resumo.join(' ')}\n\n` : '') + `*Importado de ${name}*\n\n${body}`
}
