import { api } from './apiClient';

const BASE = '/admin/equipe-chat';

export interface EquipeUsuario {
    id: string
    nome: string
    naoLidas: number
    ultimaMensagem: string | null
    ultimaEm: string | null
}

export interface EquipeMensagem {
    id: number
    minha: boolean
    conteudo: string
    conversaId: number | null
    enviadaEm: string
    lida: boolean
}

export const equipeChatApi = {
    usuarios: () => api.get<EquipeUsuario[]>(`${BASE}/usuarios`).then(r => r.data),
    naoLidas: () => api.get<{ total: number }>(`${BASE}/nao-lidas`).then(r => r.data.total),
    mensagens: (usuarioId: string, antesDe?: number) =>
        api.get<EquipeMensagem[]>(`${BASE}/${usuarioId}/mensagens`, { params: { antesDe } }).then(r => r.data),
    enviar: (usuarioId: string, conteudo: string, conversaId?: number) =>
        api.post<EquipeMensagem>(`${BASE}/${usuarioId}/mensagens`, { conteudo, conversaId }).then(r => r.data),
};
