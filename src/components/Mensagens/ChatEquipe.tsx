import { useCallback, useEffect, useRef, useState } from 'react';
import { Button, Form, Offcanvas, Spinner } from 'react-bootstrap';
import { toast } from 'react-toastify';
import { AxiosError } from 'axios';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faArrowLeft, faPaperPlane } from '@fortawesome/free-solid-svg-icons';
import { equipeChatApi, EquipeMensagem, EquipeUsuario } from '@/services/equipeChatApi';
import styles from './styles.module.scss';

interface Props {
    show: boolean;
    onClose: () => void;
    /** Conversa de cliente aberta no momento, para poder citá-la na mensagem. */
    conversaAtual: { id: number; nome: string } | null;
    /** Abre direto o chat com este usuário (clique na notificação). */
    usuarioInicial: string | null;
    onAbrirConversa: (conversaId: number) => void;
}

const POLL_MS = 5000;

function erroMsg(e: unknown, padrao: string) {
    const err = e as AxiosError<any>;
    const d = err.response?.data;
    return (typeof d === 'string' ? d : d?.message) || err.message || padrao;
}

function fmt(data: string) {
    return new Date(data).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

/** Chat privado entre atendentes. O cliente nunca vê. */
export default function ChatEquipe({ show, onClose, conversaAtual, usuarioInicial, onAbrirConversa }: Props) {
    const [usuarios, setUsuarios] = useState<EquipeUsuario[]>([]);
    const [carregando, setCarregando] = useState(false);
    const [usuarioId, setUsuarioId] = useState<string | null>(null);
    const [mensagens, setMensagens] = useState<EquipeMensagem[]>([]);
    const [temAntigas, setTemAntigas] = useState(false);
    const [texto, setTexto] = useState('');
    const [citar, setCitar] = useState(false);
    const [enviando, setEnviando] = useState(false);
    const fimRef = useRef<HTMLDivElement>(null);
    const usuarioRef = useRef<string | null>(null);
    usuarioRef.current = usuarioId;

    const usuario = usuarios.find(u => u.id === usuarioId) || null;

    useEffect(() => {
        if (show && usuarioInicial) setUsuarioId(usuarioInicial);
    }, [show, usuarioInicial]);

    const carregarUsuarios = useCallback(() => equipeChatApi.usuarios().then(setUsuarios), []);

    useEffect(() => {
        if (!show) return;
        setCarregando(true);
        carregarUsuarios()
            .catch(e => toast.error(erroMsg(e, 'Erro ao carregar a equipe.')))
            .finally(() => setCarregando(false));
        const t = setInterval(() => carregarUsuarios().catch(() => { }), POLL_MS);
        return () => clearInterval(t);
    }, [show, carregarUsuarios]);

    /** Junta o que chegou com o que já estava (as antigas carregadas continuam na tela). */
    function mesclar(novas: EquipeMensagem[]) {
        setMensagens(atuais => {
            const mapa = new Map<number, EquipeMensagem>();
            atuais.forEach(m => mapa.set(m.id, m));
            novas.forEach(m => mapa.set(m.id, m));
            return Array.from(mapa.values()).sort((a, b) => a.id - b.id);
        });
    }

    useEffect(() => {
        setMensagens([]);
        setTemAntigas(false);
        setTexto('');
        setCitar(false);
        if (!show || !usuarioId) return;

        const buscar = (primeira: boolean) => equipeChatApi.mensagens(usuarioId)
            .then(msgs => {
                if (usuarioRef.current !== usuarioId) return;
                mesclar(msgs);
                if (primeira) setTemAntigas(msgs.length >= 50);
            });

        buscar(true).catch(e => toast.error(erroMsg(e, 'Erro ao carregar as mensagens.')));
        const t = setInterval(() => buscar(false).catch(() => { }), POLL_MS);
        return () => clearInterval(t);
    }, [show, usuarioId]);

    // rola para o fim só quando chega mensagem nova (carregar antigas não mexe na posição)
    const ultimaId = mensagens.length ? mensagens[mensagens.length - 1].id : 0;
    useEffect(() => { fimRef.current?.scrollIntoView({ block: 'end' }); }, [ultimaId]);

    async function carregarAntigas() {
        if (!usuarioId || !mensagens.length) return;
        try {
            const antigas = await equipeChatApi.mensagens(usuarioId, mensagens[0].id);
            mesclar(antigas);
            setTemAntigas(antigas.length >= 50);
        } catch (e) {
            toast.error(erroMsg(e, 'Erro ao carregar mensagens anteriores.'));
        }
    }

    async function enviar() {
        const conteudo = texto.trim();
        if (!conteudo || !usuarioId || enviando) return;
        setEnviando(true);
        try {
            const m = await equipeChatApi.enviar(usuarioId, conteudo, citar ? conversaAtual?.id : undefined);
            mesclar([m]);
            setTexto('');
            setCitar(false);
        } catch (e) {
            toast.error(erroMsg(e, 'Erro ao enviar a mensagem.'));
        } finally {
            setEnviando(false);
        }
    }

    return (
        <Offcanvas show={show} onHide={onClose} placement="end">
            <Offcanvas.Header closeButton>
                <Offcanvas.Title className="d-flex align-items-center gap-2">
                    {usuarioId && (
                        <Button size="sm" variant="light" aria-label="Voltar" onClick={() => setUsuarioId(null)}>
                            <FontAwesomeIcon icon={faArrowLeft} />
                        </Button>
                    )}
                    {usuarioId ? usuario?.nome || 'Chat privado' : 'Chat da equipe'}
                </Offcanvas.Title>
            </Offcanvas.Header>

            {!usuarioId ? (
                <Offcanvas.Body className="p-0">
                    {carregando && <div className="p-3 text-center"><Spinner size="sm" /></div>}
                    {!carregando && usuarios.length === 0 && <div className="p-3 text-muted">Nenhum outro usuário na equipe.</div>}
                    {usuarios.map(u => (
                        <button type="button" key={u.id} className={styles.equipeItem} onClick={() => setUsuarioId(u.id)}>
                            <span className={styles.equipeInfo}>
                                <strong>{u.nome}</strong>
                                <small>{u.ultimaMensagem || 'Sem mensagens'}</small>
                            </span>
                            {u.naoLidas > 0 && <span className="badge bg-success rounded-pill">{u.naoLidas}</span>}
                        </button>
                    ))}
                </Offcanvas.Body>
            ) : (
                <Offcanvas.Body className="d-flex flex-column p-0">
                    <div className={styles.equipeMensagens}>
                        {temAntigas && <Button size="sm" variant="light" onClick={carregarAntigas}>Carregar mensagens anteriores</Button>}
                        {mensagens.map(m => (
                            <div key={m.id} className={`${styles.equipeBolha} ${m.minha ? styles.equipeMinha : ''}`}>
                                {m.conversaId && (
                                    <button type="button" className={styles.equipeCitacao} onClick={() => onAbrirConversa(m.conversaId!)}>
                                        Abrir conversa do cliente #{m.conversaId}
                                    </button>
                                )}
                                {m.conteudo}
                                <small>{fmt(m.enviadaEm)}{m.minha && m.lida ? ' · lida' : ''}</small>
                            </div>
                        ))}
                        <div ref={fimRef} />
                    </div>
                    <div className="p-2 border-top">
                        {conversaAtual && (
                            <Form.Check className="mb-2 small" id="citar-conversa" checked={citar}
                                onChange={e => setCitar(e.target.checked)}
                                label={`Anexar a conversa de ${conversaAtual.nome}`} />
                        )}
                        <div className="d-flex gap-2 align-items-end">
                            <Form.Control as="textarea" rows={2} value={texto} maxLength={4000} placeholder="Mensagem privada"
                                onChange={e => setTexto(e.target.value)}
                                onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); enviar(); } }} />
                            <Button variant="success" aria-label="Enviar" disabled={!texto.trim() || enviando} onClick={enviar}>
                                {enviando ? <Spinner size="sm" /> : <FontAwesomeIcon icon={faPaperPlane} />}
                            </Button>
                        </div>
                    </div>
                </Offcanvas.Body>
            )}
        </Offcanvas>
    );
}
