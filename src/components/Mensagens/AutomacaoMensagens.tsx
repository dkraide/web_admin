import { useEffect, useState } from 'react';
import { Button, Form, Modal, Spinner } from 'react-bootstrap';
import { toast } from 'react-toastify';
import { AxiosError } from 'axios';
import { chatwootPortalApi, AutomacaoMensagens as Config } from '@/services/chatwootPortalApi';

interface Props {
    show: boolean;
    onClose: () => void;
}

function erroMsg(e: unknown, padrao: string) {
    const err = e as AxiosError<any>;
    const d = err.response?.data;
    return (typeof d === 'string' ? d : d?.message) || err.message || padrao;
}

const HORAS = [1, 2, 3, 4, 6, 8, 12, 24, 48, 72];

/** Saudação automática e auto-resolver. Vale para toda a equipe e roda no servidor. */
export default function AutomacaoMensagens({ show, onClose }: Props) {
    const [cfg, setCfg] = useState<Config | null>(null);
    const [salvando, setSalvando] = useState(false);

    useEffect(() => {
        if (!show) return;
        setCfg(null);
        chatwootPortalApi.automacao()
            .then(setCfg)
            .catch(e => { toast.error(erroMsg(e, 'Erro ao carregar as automações.')); onClose(); });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [show]);

    const mudar = (parte: Partial<Config>) => setCfg(atual => atual && { ...atual, ...parte });

    async function salvar() {
        if (!cfg) return;
        setSalvando(true);
        try {
            await chatwootPortalApi.salvarAutomacao(cfg);
            toast.success('Automações salvas.');
            onClose();
        } catch (e) {
            toast.error(erroMsg(e, 'Erro ao salvar.'));
        } finally {
            setSalvando(false);
        }
    }

    const opcoes = HORAS.map(h => <option key={h} value={h}>{h === 1 ? '1 hora' : `${h} horas`}</option>);

    return (
        <Modal show={show} onHide={() => !salvando && onClose()} centered>
            <Modal.Header closeButton><Modal.Title>Automações</Modal.Title></Modal.Header>
            <Modal.Body>
                {!cfg && <div><Spinner size="sm" /> Carregando…</div>}
                {cfg && (
                    <>
                        <Form.Check type="switch" id="saudacaoAtiva" label={<b>Mensagem automática ao cliente</b>}
                            checked={cfg.saudacaoAtiva} onChange={e => mudar({ saudacaoAtiva: e.target.checked })} />
                        <Form.Control as="textarea" rows={3} maxLength={1000} className="my-2"
                            value={cfg.saudacaoTexto} onChange={e => mudar({ saudacaoTexto: e.target.value })} />
                        <Form.Label className="mb-1">Enviar quando o cliente escrever depois de ficar sem mensagens por</Form.Label>
                        <Form.Select size="sm" value={cfg.saudacaoIntervaloHoras}
                            onChange={e => mudar({ saudacaoIntervaloHoras: Number(e.target.value) })}>
                            {opcoes}
                        </Form.Select>

                        <hr />

                        <Form.Check type="switch" id="autoResolverAtivo" label={<b>Resolver conversas paradas</b>}
                            checked={cfg.autoResolverAtivo} onChange={e => mudar({ autoResolverAtivo: e.target.checked })} />
                        <Form.Label className="mt-2 mb-1">Resolver quando o cliente não responder a nossa mensagem em</Form.Label>
                        <Form.Select size="sm" value={cfg.autoResolverHoras}
                            onChange={e => mudar({ autoResolverHoras: Number(e.target.value) })}>
                            {opcoes}
                        </Form.Select>
                        <Form.Text className="text-muted">
                            Conversas em que o cliente está esperando resposta nunca são resolvidas. Ao ligar, as
                            conversas antigas que já passaram desse tempo também são resolvidas.
                        </Form.Text>
                    </>
                )}
            </Modal.Body>
            <Modal.Footer>
                <Button variant="outline-secondary" disabled={salvando} onClick={onClose}>Fechar</Button>
                <Button variant="success" disabled={!cfg || salvando || !cfg.saudacaoTexto.trim()} onClick={salvar}>
                    {salvando ? <Spinner size="sm" /> : 'Salvar'}
                </Button>
            </Modal.Footer>
        </Modal>
    );
}
