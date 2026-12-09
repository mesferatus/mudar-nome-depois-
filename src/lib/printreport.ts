import type { Data } from './types'
import { monthKey, monthlyReport } from './monthly'

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const inline = (s: string) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\*(.+?)\*/g, '<i>$1</i>')

/** Markdown simples → HTML (títulos, listas, citações, tabelas, parágrafos). */
export function mdToHtml(md: string): string {
  const out: string[] = []; let list = false, table = false
  const close = () => { if (list) { out.push('</ul>'); list = false } if (table) { out.push('</table>'); table = false } }
  for (const raw of md.split('\n')) {
    const l = raw.trimEnd()
    let m: RegExpExecArray | null
    if ((m = /^(#{1,4})\s+(.*)/.exec(l))) { close(); out.push(`<h${m[1].length}>${inline(m[2])}</h${m[1].length}>`) }
    else if ((m = /^\s*[-*]\s+(?:\[( |x)\]\s+)?(.*)/.exec(l))) { if (table) close(); if (!list) { out.push('<ul>'); list = true } out.push(`<li>${m[1] ? (m[1] === 'x' ? '☑ ' : '☐ ') : ''}${inline(m[2])}</li>`) }
    else if (/^\|.*\|$/.test(l)) { if (list) close(); if (/^\|[\s:|-]+\|$/.test(l)) continue; if (!table) { out.push('<table>'); table = true } out.push('<tr>' + l.slice(1, -1).split('|').map(c => `<td>${inline(c.trim())}</td>`).join('') + '</tr>') }
    else if ((m = /^>\s?(.*)/.exec(l))) { close(); out.push(`<blockquote>${inline(m[1])}</blockquote>`) }
    else if (!l.trim()) close()
    else { close(); out.push(`<p>${inline(l)}</p>`) }
  }
  close(); return out.join('\n')
}

/** Abre o relatório do mês pronto para salvar em PDF (janela de impressão). */
export function printMonthReport(d: Data, key = monthKey(new Date())) {
  const r = monthlyReport(d, key)
  const html = `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>${esc(r.title)}</title>
<style>body{font-family:system-ui,-apple-system,Segoe UI,sans-serif;color:#222;max-width:760px;margin:32px auto;padding:0 20px;line-height:1.55}
h1{font-size:26px;border-bottom:3px solid #e6a87c;padding-bottom:8px}h2{font-size:18px;margin-top:26px;color:#6b4a2f}
table{border-collapse:collapse;width:100%;margin:10px 0}td{border:1px solid #ddd;padding:6px 10px;font-size:14px}tr:first-child td{font-weight:700;background:#faf3ec}
blockquote{margin:10px 0;padding:8px 14px;background:#faf3ec;border-left:4px solid #e6a87c;border-radius:6px}
footer{margin-top:40px;font-size:12px;color:#888}@page{margin:18mm}</style>
${r.empty ? `<h1>${esc(r.title)}</h1><p>Ainda não há entregas neste mês.</p>` : mdToHtml(r.body)}
<footer>Gerado pelo Kairotec em ${new Date().toLocaleString('pt-BR')}</footer></html>`
  const f = document.createElement('iframe')
  f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'
  document.body.appendChild(f)
  const w = f.contentWindow!; w.document.open(); w.document.write(html); w.document.close()
  setTimeout(() => { w.focus(); w.print(); setTimeout(() => f.remove(), 1000) }, 250)
}
