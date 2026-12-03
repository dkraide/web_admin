import { useEffect, useState } from 'react';
import { Button, Form, Modal, Spinner } from 'react-bootstrap';
import { toast } from 'react-toastify';
import { AxiosError } from 'axios';
import { chatwootPortalApi, MeuTokenChatwoot as StatusToken } from '@/services/chatwootPortalApi';

interface Props {
    show: boolean;
    onClose: () => void;
}

function erroMsg(e: unknown, padrao: string) {
    const err = e as AxiosError<any>;
    const d = err.response?.data;
    return (typeof d === 'string' ? d : d?.message) || err.message || padrao;
}

/**
 * Cadastro do token pessoal do Chatwoot. Com ele as mensagens do portal saem em nome do atendente
 * (o Chatwoot grava o nome dele e o Evolution assina com ele). Sem token, saem pelo usuário padrão.
 * O token só vai ao servidor: depois de salvo nunca volta para a tela.
 */
export default function MeuTokenChatwoot({ show, onClose }: Props) {
    const [status, setStatus] = useState<StatusToken | null>(null);
    const [carregando, setCarregando] = useState(false);
    const [token, setToken] = useState('');
    const [trocando, setTrocando] = useState(false);
    const [salvando, setSalvando] = useState(false);

    useEffect(() => {
        if (!show) return;
        setToken('');
        setTrocando(false);
        setStatus(null);
        setCarregando(true);
        chatwootPortalApi.meuToken()
            .then(setStatus)
            .catch(e => toast.error(erroMsg(e, 'Erro ao consultar o seu token.')))
            .finally(() => setCarregando(false));
    }, [show]);

    async function salvar() {
        if (!token.trim()) return;
        setSalvando(true);
        try {
            const r = await chatwootPortalApi.salvarMeuToken(token.trim());
            setStatus(r);
            setToken('');
            setTrocando(false);
            toast.success(`Token salvo. As mensagens saem como ${r.nome || 'você'}.`);
        } catch (e) {
            toast.error(erroMsg(e, 'Erro ao salvar o token.'));
        } finally {
            setSalvando(false);
        }
    }

    async function remover() {
        if (!window.confirm('Remover o seu token? As mensagens voltam a sair pelo usuário padrão do sistema.')) return;
        setSalvando(true);
        try {
            const r = await chatwootPortalApi.removerMeuToken();
            setStatus(r);
            toast.info('Token removido.');
        } catch (e) {
            toast.error(erroMsg(e, 'Erro ao remover o token.'));
        } finally {
            setSalvando(false);
        }
    }

    const conectado = !!status?.configurado && !!status.valido;
    const mostrarCampo = !!status && (!conectado || trocando);

    return (
        <Modal show={show} onHide={() => !salvando && onClose()} centered>
            <Modal.Header closeButton><Modal.Title>Meu token do Chatwoot</Modal.Title></Modal.Header>
            <Modal.Body>
                {carregando && <div><Spinner size="sm" /> Carregando…</div>}

                {status && !carregando && (
                    <>
                        {conectado && (
                            <div className="mb-3">
                                <b>Conectado como {status.nome || 'você'}.</b>
                                <div className="text-muted">As mensagens que você enviar por aqui saem com o seu nome.</div>
                            </div>
                        )}
                        {status.configurado && !status.valido && (
                            <div className="text-warning mb-3">
                                O token cadastrado não é mais válido (foi revogado ou não é desta conta). Cadastre de novo.
                            </div>
                        )}
                        {!status.configurado && (
                            <div className="mb-3 text-muted">
                                Hoje as suas mensagens saem em nome do usuário padrão do sistema. Cadastre o seu token para
                                que o cliente veja o seu nome.
                            </div>
                        )}

                        {mostrarCampo && (
                            <Form.Group>
                                <Form.Label>Token de acesso do Chatwoot</Form.Label>
                                <Form.Control type="password" autoComplete="off" value={token} disabled={salvando}
                                    placeholder="Cole o token aqui" onChange={e => setToken(e.target.value)} />
                                <Form.Text className="text-muted">
                                    No Chatwoot: clique na sua foto, em <b>Configurações do perfil</b>, e copie o <b>Token de acesso</b>.
                                    Você precisa ser agente da caixa de entrada do WhatsApp.
                                </Form.Text>
                            </Form.Group>
                        )}
                    </>
                )}
            </Modal.Body>
            <Modal.Footer>
                <Button variant="outline-secondary" disabled={salvando} onClick={onClose}>Fechar</Button>
                {status?.configurado && (
                    <Button variant="outline-danger" disabled={salvando} onClick={remover}>Remover</Button>
                )}
                {conectado && !trocando && (
                    <Button variant="outline-primary" disabled={salvando} onClick={() => setTrocando(true)}>Trocar token</Button>
                )}
                {mostrarCampo && (
                    <Button variant="success" disabled={salvando || !token.trim()} onClick={salvar}>
                        {salvando ? <Spinner size="sm" /> : 'Salvar'}
                    </Button>
                )}
            </Modal.Footer>
        </Modal>
    );
}
