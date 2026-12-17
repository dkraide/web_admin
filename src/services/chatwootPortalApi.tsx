import { api } from "@/services/apiClient"

const BASE = '/admin/chatwoot'

export interface ChatwootInbox {
    id: number
    nome: string
    canal: string
}

export interface ChatwootContato {
    id: number
    nome: string | null
    telefone: string | null
    email: string | null
    avatar: string | null
}

/** Empresa do sistema associada ao contato da conversa. */
export interface EmpresaVinculo {
    id: number
    nome: string | null
    contatoId: number | null
    contatoNome: string | null
    cargo: string | null
    /** 'contato' = EmpresaContato (dá para desvincular) | 'cadastro' = veio do WhatsApp/contato da própria empresa */
    origem: 'contato' | 'cadastro'
}

export interface ModeloMensagem {
    id: number
    titulo: string
    categoria: string | null
    texto: string
}

export interface DadosModeloMensagem {
    titulo: string
    categoria?: string
    texto: string
}

export interface AutomacaoMensagens {
    saudacaoAtiva: boolean
    saudacaoTexto: string
    saudacaoIntervaloHoras: number
    autoResolverAtivo: boolean
    autoResolverHoras: number
}

export interface ContatoEmpresa {
    id: number
    nome: string | null
    cargo: string | null
    telefone: string | null
    chatwootContactId: number | null
}

export interface DadosContatoEmpresa {
    nome: string
    cargo?: string
    telefone?: string
}

export interface EmpresaResumo {
    empresa: {
        id: number
        nomeFantasia: string | null
        razaoSocial: string | null
        cnpj: string | null
        cidade: string | null
        uf: string | null
        email: string | null
        telefone: string | null
        whatsapp: string | null
        vendedor: string | null
        usuarioDono: string | null
        usuarioDonoNome: string | null
        usuarioDonoCpf: string | null
        ativa: boolean
        valorMensal: number
        diaCobranca: number
        plano: string
        tipoSistema: string
        dataCriacao: string
    }
    financeiro: {
        atrasadasQtd: number
        atrasadasTotal: number
        maisAntigaVencimento: string | null
        ultimaPagaVencimento: string | null
    }
    contatos: { id: number; nome: string | null; cargo: string | null; telefone: string | null; chatwootContactId: number | null }[]
}

export interface ChatwootConversa {
    empresa: EmpresaVinculo | null
    id: number
    inboxId: number
    status: 'open' | 'resolved' | 'pending' | 'snoozed' | string
    naoLidas: number
    ultimaAtividadeEm: number
    contato: ChatwootContato | null
    atendenteNome: string | null
    timeNome: string | null
    ultimaMensagem: string | null
    ultimaMensagemTipo: number | null
}

export interface ChatwootDestino {
    id: number
    nome: string
}

export interface ChatwootConversasPagina {
    itens: ChatwootConversa[]
    pagina: number
    totalTodas: number
    totalMinhas: number
    totalSemAtendente: number
}

export interface ChatwootAnexo {
    id: number
    tipo: 'image' | 'audio' | 'video' | 'file' | string
    url: string | null
    miniatura: string | null
    tamanho: number | null
    extensao: string | null
}

export interface ChatwootMensagem {
    id: number
    conteudo: string | null
    /** 0 = recebida, 1 = enviada, 2 = atividade (sistema), 3 = template */
    tipo: number
    privada: boolean
    criadaEm: number
    status: string | null
    erroEnvio: string | null
    remetenteNome: string | null
    remetenteTipo: string | null
    anexos: ChatwootAnexo[]
}

export interface FaturaPortal {
    id: number
    empresaId: number
    nomeFantasia: string | null
    usuarioDono: string | null
    whatsapp: string | null
    tipo: 'Mensalidade' | 'Tef' | string
    descricao: string | null
    valor: number
    dataEmissao: string
    dataVencimento: string
    isPago: boolean
    isCancelado: boolean
    temBoleto: boolean
    temNfse: boolean
    statusNfse: string | null
    /** Parte da mensalidade que vai para o parceiro (0 = sem parceiro). */
    valorRepasse: number
    temPix: boolean
    mesmoNumero: boolean
    mensagemSugerida: string | null
}

export interface FaturasAtrasadasResposta {
    empresaId: number
    nomeFantasia: string | null
    itens: FaturaPortal[]
    total: number
    mensagemSugerida: string | null
}

export interface MeuTokenChatwoot {
    configurado: boolean
    /** false = o token cadastrado foi recusado pelo Chatwoot (revogado ou de outra conta). */
    valido?: boolean
    /** Nome do dono do token no Chatwoot. */
    nome?: string | null
}

export type TipoMensagemFatura = 'nova' | 'reenvio'
export type ItemFatura = 'boleto' | 'nfse' | 'pix'

export interface ResultadoItemFatura {
    item: ItemFatura
    ok: boolean
    erro: string | null
}

export interface ResultadoAjusteFatura {
    item: 'fatura' | 'repasse' | ItemFatura
    ok: boolean
    mensagem: string
}

export interface SugestaoAtendimento {
    titulo: string
    descricao: string
    mensagensAnalisadas: number
    audiosTranscritos: number
    audiosNaoTranscritos: number
    truncado: boolean
    /** Até onde a análise foi (vai na marca gravada ao confirmar). */
    ultimaMensagemId: number
    /** Preenchido quando a análise começou depois de um atendimento anterior. */
    ultimoAtendimentoEm: string | null
}

export interface FiltroConversas {
    status: string
    inboxId?: number
    atendente: string
    q: string
    pagina: number
}

export const chatwootPortalApi = {
    inboxes: () =>
        api.get<{ padraoId: number | null; inboxes: ChatwootInbox[] }>(`${BASE}/inboxes`).then(r => r.data),

    conversas: (f: FiltroConversas) =>
        api.get<ChatwootConversasPagina>(`${BASE}/conversas`, {
            params: { status: f.status, inboxId: f.inboxId, atendente: f.atendente, q: f.q || undefined, pagina: f.pagina },
        }).then(r => r.data),

    mensagens: (conversaId: number, antesDe?: number) =>
        api.get<ChatwootMensagem[]>(`${BASE}/conversas/${conversaId}/mensagens`, { params: { antesDe } }).then(r => r.data),

    /** Título e descrição de chamado sugeridos pela IA a partir das mensagens desde a data. Não grava nada. */
    sugerirAtendimento: (conversaId: number, desde: string, incluirRegistradas: boolean) =>
        api.post<SugestaoAtendimento>(`${BASE}/conversas/${conversaId}/atendimento/sugestao`, { desde, incluirRegistradas }, { timeout: 180000 })
            .then(r => r.data),

    enviar: (conversaId: number, conteudo: string) =>
        api.post(`${BASE}/conversas/${conversaId}/mensagens`, { conteudo }).then(r => r.data),

    enviarAnexos: (conversaId: number, arquivos: File[], legenda: string) => {
        const form = new FormData()
        if (legenda) form.append('conteudo', legenda)
        arquivos.forEach(a => form.append('arquivos', a, a.name))
        return api.post(`${BASE}/conversas/${conversaId}/anexos`, form).then(r => r.data)
    },

    iniciar: (dados: { telefone: string; nome?: string; inboxId?: number; empresaId?: number; mensagem: string }) =>
        api.post<{ conversaId: number; contatoId: number; cadastroAtualizado: boolean }>(`${BASE}/conversas/iniciar`, dados).then(r => r.data),

    /** WhatsApp cadastrado (E.164, pode vir vazio) e nome da empresa. */
    contatoDaEmpresa: (empresaId: number) =>
        api.get<{ id: number; nome: string | null; whatsapp: string | null }>(`${BASE}/empresas/${empresaId}/contato`).then(r => r.data),

    // ── empresa da conversa ──────────────────────────────
    /** Associa o contato do Chatwoot (a pessoa) a uma empresa do sistema. */
    vincularEmpresa: (contatoId: number, dados: { empresaId: number; telefone?: string | null; nome?: string | null; cargo?: string }) =>
        api.put<EmpresaVinculo>(`${BASE}/contatos/${contatoId}/empresa`, dados).then(r => r.data),

    desvincularEmpresa: (contatoId: number) => api.delete(`${BASE}/contatos/${contatoId}/empresa`),

    resumoEmpresa: (empresaId: number) =>
        api.get<EmpresaResumo>(`${BASE}/empresas/${empresaId}/resumo`).then(r => r.data),

    // ── contatos (funcionários) da empresa ───────────────
    contatosDaEmpresa: (empresaId: number) =>
        api.get<ContatoEmpresa[]>(`${BASE}/empresas/${empresaId}/contatos`).then(r => r.data),
    criarContatoEmpresa: (empresaId: number, d: DadosContatoEmpresa) =>
        api.post<ContatoEmpresa>(`${BASE}/empresas/${empresaId}/contatos`, d).then(r => r.data),
    editarContatoEmpresa: (empresaId: number, id: number, d: DadosContatoEmpresa) =>
        api.put<ContatoEmpresa>(`${BASE}/empresas/${empresaId}/contatos/${id}`, d).then(r => r.data),
    excluirContatoEmpresa: (empresaId: number, id: number) =>
        api.delete(`${BASE}/empresas/${empresaId}/contatos/${id}`),

    // ── modelos (respostas prontas da equipe) ────────────
    modelos: () => api.get<ModeloMensagem[]>(`${BASE}/modelos`).then(r => r.data),
    criarModelo: (d: DadosModeloMensagem) => api.post<ModeloMensagem>(`${BASE}/modelos`, d).then(r => r.data),
    editarModelo: (id: number, d: DadosModeloMensagem) => api.put<ModeloMensagem>(`${BASE}/modelos/${id}`, d).then(r => r.data),
    excluirModelo: (id: number) => api.delete(`${BASE}/modelos/${id}`),

    // ── remetente: token pessoal do atendente (o token nunca volta do servidor) ──
    meuToken: () => api.get<MeuTokenChatwoot>(`${BASE}/meu-token`).then(r => r.data),
    salvarMeuToken: (token: string) => api.put<MeuTokenChatwoot>(`${BASE}/meu-token`, { token }).then(r => r.data),
    removerMeuToken: () => api.delete<MeuTokenChatwoot>(`${BASE}/meu-token`).then(r => r.data),

    /** Nota privada: aparece na conversa só para a equipe. */
    enviarNota: (conversaId: number, conteudo: string) =>
        api.post(`${BASE}/conversas/${conversaId}/mensagens`, { conteudo, privada: true }),

    marcarLida: (conversaId: number) => api.post(`${BASE}/conversas/${conversaId}/lida`),

    marcarNaoLida: (conversaId: number) => api.post(`${BASE}/conversas/${conversaId}/nao-lida`),

    destinos: () => api.get<{ times: ChatwootDestino[]; atendentes: ChatwootDestino[] }>(`${BASE}/destinos`).then(r => r.data),
    transferir: (conversaId: number, dados: { timeId?: number; atendenteId?: number; recado?: string }) =>
        api.post(`${BASE}/conversas/${conversaId}/transferir`, dados),

    alterarStatus: (conversaId: number, status: string) =>
        api.post(`${BASE}/conversas/${conversaId}/status`, { status }),

    // ── saudação automática e auto-resolver ──────────────
    automacao: () => api.get<AutomacaoMensagens>(`${BASE}/automacao`).then(r => r.data),
    salvarAutomacao: (d: AutomacaoMensagens) => api.put<AutomacaoMensagens>(`${BASE}/automacao`, d).then(r => r.data),

    // ── mensagens prontas de fatura ──────────────────────
    faturas: (p: { q?: string; telefone?: string; soEsteNumero?: boolean; pagina: number }) =>
        api.get<{ itens: FaturaPortal[]; temMais: boolean }>(`${BASE}/faturas`, {
            params: { q: p.q || undefined, telefone: p.telefone || undefined, soEsteNumero: p.soEsteNumero || undefined, pagina: p.pagina },
        }).then(r => r.data),

    fatura: (id: number, tipo: TipoMensagemFatura) =>
        api.get<FaturaPortal>(`${BASE}/faturas/${id}`, { params: { tipo } }).then(r => r.data),

    /** Faturas vencidas (não pagas, não canceladas) de uma empresa, com total e texto de cobrança sugerido. */
    faturasAtrasadas: (empresaId: number) =>
        api.get<FaturasAtrasadasResposta>(`${BASE}/faturas/atrasadas`, { params: { empresaId } }).then(r => r.data),

    enviarFatura: (conversaId: number, dados: { duplicataId: number; itens: ItemFatura[]; mensagem?: string }) =>
        api.post<{ resultados: ResultadoItemFatura[] }>(`${BASE}/conversas/${conversaId}/fatura`, dados).then(r => r.data),

    /** Pix com vencimento da fatura (cobv no banco). Se já existe um ativo, devolve o mesmo. */
    gerarPix: (duplicataId: number) =>
        api.post<{ id: number; vencimento: string; valorTotal: number }>(`${BASE}/faturas/${duplicataId}/pix`).then(r => r.data),

    // Reaproveita os endpoints do financeiro (o portal só chama; a regra continua lá).
    /**
     * Corrige valor e/ou vencimento e leva a correção ao boleto e ao Pix no banco; com reemitirNfse, cancela a
     * NFS-e e emite outra. Se o banco recusar alterar o boleto, nada muda (erro 502).
     */
    ajustarFatura: (duplicataId: number, dados: { valor?: number; dataVencimento?: string; reemitirNfse: boolean }) =>
        api.post<{ resultados: ResultadoAjusteFatura[]; fatura: FaturaPortal }>(`${BASE}/faturas/${duplicataId}/ajustar`, dados)
            .then(r => r.data),

    gerarBoleto: (duplicataId: number) => api.post('/Boleto/CreateBoleto', null, { params: { DuplicataId: duplicataId } }),
    emitirNfse: (duplicataId: number) => api.post(`/NFSe/${duplicataId}/Create`),

    contatos: (q: string) => api.get<ChatwootContato[]>(`${BASE}/contatos`, { params: { q } }).then(r => r.data),
}
