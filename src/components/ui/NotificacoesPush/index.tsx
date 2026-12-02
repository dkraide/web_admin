import { useCallback, useEffect, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faBell, faBellSlash } from '@fortawesome/free-solid-svg-icons';
import { toast } from 'react-toastify';
import { api } from '@/services/apiClient';
import { obterFcmToken, onForegroundMessage } from '@/services/firebase';

const CHAVE_DESLIGADO = 'krd_push_desligado';
const CHAVE_TOKEN = 'krd_push_token';

type Estado = 'carregando' | 'ligado' | 'desligado' | 'bloqueado' | 'indisponivel';

function ehIos() {
    return /iphone|ipad|ipod/i.test(navigator.userAgent);
}

/** Sininho da barra superior: liga/desliga as notificações push da equipe neste navegador. */
export default function NotificacoesPush({ className }: { className?: string }) {
    const [estado, setEstado] = useState<Estado>('carregando');
    const [ocupado, setOcupado] = useState(false);

    /** Pega o token do navegador e entrega ao servidor (também renova quando o Firebase troca o token). */
    const registrar = useCallback(async (): Promise<boolean> => {
        const token = await obterFcmToken();
        if (!token) return false;
        try {
            await api.post('/User/PushTokenEquipe', { token, plataforma: 'web' });
            localStorage.setItem(CHAVE_TOKEN, token);
            localStorage.removeItem(CHAVE_DESLIGADO);
            return true;
        } catch {
            return false;
        }
    }, []);

    // Ao abrir: se já tinha permissão (e não desligou), renova o token em silêncio.
    useEffect(() => {
        if (typeof window === 'undefined') return;
        if (!('Notification' in window) || !('serviceWorker' in navigator)) {
            setEstado('indisponivel');
            return;
        }
        if (Notification.permission === 'denied') { setEstado('bloqueado'); return; }
        if (Notification.permission !== 'granted' || localStorage.getItem(CHAVE_DESLIGADO)) {
            setEstado('desligado');
            return;
        }
        registrar().then(ok => setEstado(ok ? 'ligado' : 'desligado'));
    }, [registrar]);

    // Aba aberta e em primeiro plano: o FCM não mostra nada sozinho, então vira um aviso na tela.
    useEffect(() => {
        if (estado !== 'ligado') return;
        let cancelar: (() => void) | undefined;
        let vivo = true;
        onForegroundMessage(payload => {
            const d = payload.data || {};
            toast.info(
                <div>
                    <b>{d.title}</b>
                    <div style={{ fontSize: 13 }}>{d.body}</div>
                </div>,
                { autoClose: 6000, onClick: () => { if (d.url) window.location.href = d.url; } },
            );
        }).then(fn => { if (vivo) cancelar = fn; else fn(); });
        return () => { vivo = false; cancelar?.(); };
    }, [estado]);

    async function ligar() {
        const permissao = await Notification.requestPermission();
        if (permissao !== 'granted') {
            setEstado(permissao === 'denied' ? 'bloqueado' : 'desligado');
            if (permissao === 'denied') toast.warn('Notificações bloqueadas. Libere nas configurações do navegador para este site.');
            return;
        }
        const ok = await registrar();
        setEstado(ok ? 'ligado' : 'desligado');
        if (ok) toast.success('Notificações ativadas neste aparelho.');
        else toast.error('Não foi possível ativar as notificações.');
    }

    async function desligar() {
        const token = localStorage.getItem(CHAVE_TOKEN);
        localStorage.setItem(CHAVE_DESLIGADO, '1');
        if (token) {
            try { await api.delete(`/User/PushToken?token=${encodeURIComponent(token)}`); } catch { /* o servidor limpa o token inválido sozinho */ }
        }
        setEstado('desligado');
        toast.info('Notificações desativadas neste aparelho.');
    }

    async function aoClicar() {
        if (ocupado) return;
        if (estado === 'indisponivel') {
            toast.warn(ehIos()
                ? 'No iPhone, instale o sistema na Tela de Início (Compartilhar > Adicionar à Tela de Início) e abra por lá para ativar as notificações.'
                : 'Este navegador não suporta notificações push (é preciso HTTPS e um navegador atual).');
            return;
        }
        if (estado === 'bloqueado') {
            toast.warn('Notificações bloqueadas. Libere nas configurações do navegador para este site.');
            return;
        }
        setOcupado(true);
        try {
            if (estado === 'ligado') await desligar();
            else await ligar();
        } finally {
            setOcupado(false);
        }
    }

    if (estado === 'carregando') return null;

    const ligado = estado === 'ligado';
    return (
        <a className={className} onClick={aoClicar} style={{ cursor: 'pointer', opacity: ocupado ? 0.5 : 1 }}
            title={ligado ? 'Notificações ativadas (clique para desativar)' : 'Ativar notificações'}>
            <FontAwesomeIcon icon={ligado ? faBell : faBellSlash} color={ligado ? 'var(--main)' : '#999'} />
        </a>
    );
}
