import { AxiosError } from "axios"
import { api } from "@/services/apiClient"

const BASE = '/admin/email'

export interface EmailConta {
    configurada: boolean
    endereco: string | null
    nomeExibicao: string | null
    /** Assinatura em HTML (o servidor já sanitizou). */
    assinaturaHtml?: string | null
    assinaturaAtiva?: boolean
    cssPadrao?: string | null
}

export interface EmailPessoa {
    nome: string | null
    endereco: string
}

export interface EmailPasta {
    caminho: string
    nome: string
    tipo: 'inbox' | 'sent' | 'drafts' | 'trash' | 'junk' | 'outra'
    naoLidas: number
    total: number
}

export interface EmailResumo {
    uid: number
    de: EmailPessoa | null
    para: EmailPessoa[]
    assunto: string
    data: string | null
    lida: boolean
    temAnexo: boolean
}

export interface EmailLista {
    itens: EmailResumo[]
    total: number
    pagina: number
    tamanho: number
}

export interface EmailAnexo {
    indice: number
    nome: string
    tipo: string
    tamanho: number
}

export interface EmailMensagem extends EmailResumo {
    cc: EmailPessoa[]
    responderPara: EmailPessoa | null
    messageId: string | null
    referencias: string | null
    /** HTML já sanitizado pelo servidor. */
    html: string | null
    texto: string | null
    anexos: EmailAnexo[]
}

export interface EnvioEmail {
    para: string
    cc?: string
    cco?: string
    assunto: string
    /** Corpo em HTML. */
    corpo: string
    /** CSS extra deste e-mail (o servidor soma ao CSS padrão e converte para inline). */
    css?: string
    emRespostaA?: string | null
    referencias?: string | null
    anexos: File[]
}

/** Mensagem de erro própria para o usuário (o servidor devolve { mensagem }). */
export function erroEmail(e: unknown, padrao: string) {
    const err = e as AxiosError<any>
    const d = err.response?.data
    return (typeof d === 'string' ? d : d?.mensagem || d?.message) || padrao
}

export const emailApi = {
    conta: () => api.get<EmailConta>(`${BASE}/conta`).then(r => r.data),

    /** Valida o login no servidor de e-mail antes de gravar. Senha vazia = mantém a atual. */
    salvarConta: (dados: { endereco: string; senha: string; nomeExibicao?: string }) =>
        api.put<EmailConta>(`${BASE}/conta`, dados, { timeout: 60000 }).then(r => r.data),

    /** Assinatura e CSS padrão. Não mexe nas credenciais. */
    salvarPersonalizacao: (dados: { assinaturaHtml: string; assinaturaAtiva: boolean; cssPadrao: string }) =>
        api.put<EmailConta>(`${BASE}/conta/personalizacao`, dados).then(r => r.data),

    removerConta: () => api.delete(`${BASE}/conta`),

    pastas: () => api.get<EmailPasta[]>(`${BASE}/pastas`, { timeout: 60000 }).then(r => r.data),

    listar: (pasta: string, pagina: number, busca?: string) =>
        api.get<EmailLista>(`${BASE}/mensagens`, {
            params: { pasta, pagina, tamanho: 30, busca: busca || undefined },
            timeout: 60000,
        }).then(r => r.data),

    ler: (pasta: string, uid: number) =>
        api.get<EmailMensagem>(`${BASE}/mensagens/${uid}`, { params: { pasta }, timeout: 60000 }).then(r => r.data),

    marcarLida: (pasta: string, uid: number, lida: boolean) =>
        api.post(`${BASE}/mensagens/${uid}/lida`, null, { params: { pasta, lida } }),

    excluir: (pasta: string, uid: number) =>
        api.delete(`${BASE}/mensagens/${uid}`, { params: { pasta } }),

    /** Baixa o anexo (a rota exige o token, então não dá para usar um link direto). */
    baixarAnexo: async (pasta: string, uid: number, anexo: EmailAnexo) => {
        const r = await api.get<Blob>(`${BASE}/mensagens/${uid}/anexos/${anexo.indice}`, {
            params: { pasta }, responseType: 'blob', timeout: 120000,
        })
        const url = URL.createObjectURL(r.data)
        const a = document.createElement('a')
        a.href = url
        a.download = anexo.nome
        document.body.appendChild(a)
        a.click()
        a.remove()
        URL.revokeObjectURL(url)
    },

    enviar: (e: EnvioEmail) => {
        const fd = new FormData()
        fd.append('para', e.para)
        if (e.cc) fd.append('cc', e.cc)
        if (e.cco) fd.append('cco', e.cco)
        fd.append('assunto', e.assunto)
        fd.append('corpo', e.corpo)
        fd.append('html', 'true')
        if (e.css) fd.append('css', e.css)
        if (e.emRespostaA) fd.append('emRespostaA', e.emRespostaA)
        if (e.referencias) fd.append('referencias', e.referencias)
        e.anexos.forEach(f => fd.append('anexos', f, f.name))
        return api.post(`${BASE}/enviar`, fd, { timeout: 180000 })
    },
}
