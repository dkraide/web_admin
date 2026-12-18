// Modelos de assinatura, molduras de e-mail e trechos de CSS.
// Tudo com estilo inline e tabelas: é o que Gmail e Outlook renderizam igual.

export const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export type LayoutAssinatura = 'classica' | 'moderna' | 'minimal'

export interface DadosAssinatura {
    nome: string
    cargo: string
    empresa: string
    telefone: string
    email: string
    site: string
    cor: string
    layout: LayoutAssinatura
}

export const ASSINATURA_VAZIA: DadosAssinatura = {
    nome: '', cargo: '', empresa: '', telefone: '', email: '', site: '', cor: '#1f4fd8', layout: 'moderna',
}

const FONTE = "font-family:Arial,Helvetica,sans-serif"

const linkSite = (site: string, cor: string) => {
    if (!site) return ''
    const href = /^https?:\/\//i.test(site) ? site : `https://${site}`
    return `<a href="${esc(href)}" style="color:${cor};text-decoration:none">${esc(site.replace(/^https?:\/\//i, ''))}</a>`
}

const linkEmail = (email: string, cor: string) =>
    email ? `<a href="mailto:${esc(email)}" style="color:${cor};text-decoration:none">${esc(email)}</a>` : ''

/** Monta as linhas de contato (telefone · e-mail · site) separadas por um ponto. */
const contatos = (d: DadosAssinatura, sep: string) =>
    [d.telefone ? esc(d.telefone) : '', linkEmail(d.email, d.cor), linkSite(d.site, d.cor)].filter(Boolean).join(sep)

export function gerarAssinatura(d: DadosAssinatura): string {
    const cor = d.cor || '#1f4fd8'
    const cargoEmpresa = [d.cargo, d.empresa].filter(Boolean).map(esc).join(' · ')

    if (d.layout === 'minimal') {
        return `<table cellpadding="0" cellspacing="0" style="${FONTE};font-size:13px;color:#444;margin-top:18px"><tr><td>` +
            `<strong style="color:#111">${esc(d.nome)}</strong>` +
            (cargoEmpresa ? ` <span style="color:#888">— ${cargoEmpresa}</span>` : '') +
            (contatos(d, ' &nbsp;|&nbsp; ') ? `<br><span style="color:#666">${contatos(d, ' &nbsp;|&nbsp; ')}</span>` : '') +
            `</td></tr></table>`
    }

    if (d.layout === 'classica') {
        return `<table cellpadding="0" cellspacing="0" style="${FONTE};font-size:13px;color:#444;margin-top:20px;border-top:2px solid ${cor};padding-top:10px"><tr><td style="padding-top:10px">` +
            `<div style="font-size:16px;font-weight:bold;color:${cor}">${esc(d.nome)}</div>` +
            (cargoEmpresa ? `<div style="color:#666;margin:2px 0 8px">${cargoEmpresa}</div>` : '') +
            (contatos(d, '<br>') ? `<div style="line-height:1.6">${contatos(d, '<br>')}</div>` : '') +
            `</td></tr></table>`
    }

    // moderna: barra de cor à esquerda
    return `<table cellpadding="0" cellspacing="0" style="${FONTE};font-size:13px;color:#444;margin-top:20px"><tr>` +
        `<td style="width:4px;background:${cor};border-radius:4px"></td>` +
        `<td style="padding-left:14px">` +
        `<div style="font-size:17px;font-weight:bold;color:#111;letter-spacing:.2px">${esc(d.nome)}</div>` +
        (cargoEmpresa ? `<div style="color:${cor};font-weight:bold;font-size:12px;text-transform:uppercase;letter-spacing:.6px;margin:3px 0 9px">${cargoEmpresa}</div>` : '') +
        (contatos(d, ' &nbsp;·&nbsp; ') ? `<div style="line-height:1.7;color:#555">${contatos(d, ' &nbsp;·&nbsp; ')}</div>` : '') +
        `</td></tr></table>`
}

// ---------- molduras ----------

export type Moldura = 'nenhuma' | 'corporativo' | 'destaque'

export const MOLDURAS: { id: Moldura; nome: string; descricao: string }[] = [
    { id: 'nenhuma', nome: 'Simples', descricao: 'Só o seu texto, como um e-mail normal' },
    { id: 'corporativo', nome: 'Corporativo', descricao: 'Faixa de cor no topo e cartão branco' },
    { id: 'destaque', nome: 'Destaque', descricao: 'Cartão com barra lateral de cor' },
]

export function aplicarMoldura(m: Moldura, html: string, cor: string): string {
    if (m === 'corporativo') {
        return `<table width="100%" cellpadding="0" cellspacing="0" style="background:#f3f5f9;padding:24px 0"><tr><td align="center">` +
            `<table width="620" cellpadding="0" cellspacing="0" style="max-width:620px;width:100%;background:#ffffff;border-radius:10px;overflow:hidden;border:1px solid #e3e7ef">` +
            `<tr><td style="height:8px;background:${cor};font-size:0;line-height:0">&nbsp;</td></tr>` +
            `<tr><td style="padding:28px 32px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#222">${html}</td></tr>` +
            `</table></td></tr></table>`
    }
    if (m === 'destaque') {
        return `<table width="100%" cellpadding="0" cellspacing="0"><tr><td>` +
            `<table cellpadding="0" cellspacing="0" style="max-width:620px;width:100%;background:#fafbfd;border-radius:8px;border:1px solid #e3e7ef"><tr>` +
            `<td style="width:6px;background:${cor};border-radius:8px 0 0 8px"></td>` +
            `<td style="padding:22px 26px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#222">${html}</td>` +
            `</tr></table></td></tr></table>`
    }
    return html
}

// ---------- CSS ----------

export const CSS_EXEMPLOS: { nome: string; css: string }[] = [
    {
        nome: 'Links sem sublinhado',
        css: 'a { color: #1f4fd8; text-decoration: none; font-weight: bold; }',
    },
    {
        nome: 'Título elegante',
        css: 'h1, h2, h3 { font-family: Georgia, serif; color: #14213d; letter-spacing: .3px; }',
    },
    {
        nome: 'Citação destacada',
        css: 'blockquote { border-left: 4px solid #1f4fd8; background: #f4f7ff; padding: 10px 16px; margin: 14px 0; color: #374151; }',
    },
    {
        nome: 'Tabela zebrada',
        css: 'table.dados { border-collapse: collapse; width: 100%; }\ntable.dados td, table.dados th { border: 1px solid #e5e7eb; padding: 8px 10px; }\ntable.dados tr:nth-child(even) td { background: #f9fafb; }',
    },
    {
        nome: 'Parágrafos mais arejados',
        css: 'p { margin: 0 0 14px 0; line-height: 1.7; }',
    },
]

export const CORES_DESTAQUE = ['#1f4fd8', '#0f766e', '#b91c1c', '#7c3aed', '#c2410c', '#111827']

export const FONTES_EMAIL = [
    { nome: 'Padrão', valor: '' },
    { nome: 'Arial', valor: 'Arial, Helvetica, sans-serif' },
    { nome: 'Verdana', valor: 'Verdana, Geneva, sans-serif' },
    { nome: 'Tahoma', valor: 'Tahoma, Geneva, sans-serif' },
    { nome: 'Trebuchet', valor: "'Trebuchet MS', sans-serif" },
    { nome: 'Georgia', valor: 'Georgia, serif' },
    { nome: 'Times', valor: "'Times New Roman', Times, serif" },
    { nome: 'Courier', valor: "'Courier New', monospace" },
]

export const TAMANHOS_EMAIL = ['12px', '13px', '14px', '16px', '18px', '22px', '28px', '36px']

/** Documento completo para a pré-visualização (o servidor faz o equivalente, com CSS inline, no envio). */
export function documentoPrevia(corpo: string, css: string): string {
    return `<!doctype html><html><head><meta charset="utf-8"><base target="_blank">` +
        `<style>body{margin:0;padding:16px;font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#222;word-break:break-word}img{max-width:100%;height:auto}${css}</style>` +
        `</head><body>${corpo}</body></html>`
}

export const htmlVazio = (html: string) => html.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim().length === 0 && !/<img/i.test(html)
