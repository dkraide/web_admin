import { useEffect, useState } from 'react';
import { Button, Form, Modal, Spinner } from 'react-bootstrap';
import { toast } from 'react-toastify';
import { AxiosError } from 'axios';
import { chatwootPortalApi, ChatwootDestino } from '@/services/chatwootPortalApi';

interface Props {
    show: boolean;
    conversaId: number | null;
    onClose: () => void;
    onTransferida: (conversaId: number) => void;
}

function erroMsg(e: unknown, padrao: string) {
    const err = e as AxiosError<any>;
    const d = err.response?.data;
    return (typeof d === 'string' ? d : d?.message) || err.message || padrao;
}

/** Passa a conversa para um setor ou atendente, com um recado que só a equipe vê. */
export default function TransferirConversa({ show, conversaId, onClose, onTransferida }: Props) {
    const [times, setTimes] = useState<ChatwootDestino[]>([]);
    const [atendentes, setAtendentes] = useState<ChatwootDestino[]>([]);
    const [carregando, setCarregando] = useState(false);
    const [destino, setDestino] = useState(''); // "time:ID" ou "atendente:ID"
    const [recado, setRecado] = useState('');
    const [salvando, setSalvando] = useState(false);

    useEffect(() => {
        if (!show) return;
        setDestino('');
        setRecado('');
        setCarregando(true);
        chatwootPortalApi.destinos()
            .then(r => { setTimes(r.times); setAtendentes(r.atendentes); })
            .catch(e => toast.error(erroMsg(e, 'Erro ao carregar setores e atendentes.')))
            .finally(() => setCarregando(false));
    }, [show]);

    async function transferir() {
        if (!destino || conversaId == null) return;
        const [tipo, id] = destino.split(':');
        setSalvando(true);
        try {
            await chatwootPortalApi.transferir(conversaId, {
                timeId: tipo === 'time' ? Number(id) : undefined,
                atendenteId: tipo === 'atendente' ? Number(id) : undefined,
                recado: recado.trim() || undefined,
            });
            toast.success('Conversa transferida.');
            onTransferida(conversaId);
        } catch (e) {
            toast.error(erroMsg(e, 'Erro ao transferir a conversa.'));
        } finally {
            setSalvando(false);
        }
    }

    return (
        <Modal show={show} onHide={onClose} centered>
            <Modal.Header closeButton>
                <Modal.Title>Transferir conversa</Modal.Title>
            </Modal.Header>
            <Modal.Body>
                {carregando ? <Spinner size="sm" /> : (
                    <>
                        <Form.Group className="mb-3">
                            <Form.Label>Para</Form.Label>
                            <Form.Select value={destino} onChange={e => setDestino(e.target.value)}>
                                <option value="">Escolha o setor ou atendente</option>
                                {times.length > 0 && (
                                    <optgroup label="Setores">
                                        {times.map(t => <option key={t.id} value={`time:${t.id}`}>{t.nome}</option>)}
                                    </optgroup>
                                )}
                                {atendentes.length > 0 && (
                                    <optgroup label="Atendentes">
                                        {atendentes.map(a => <option key={a.id} value={`atendente:${a.id}`}>{a.nome}</option>)}
                                    </optgroup>
                                )}
                            </Form.Select>
                        </Form.Group>
                        <Form.Group>
                            <Form.Label>Recado interno (opcional)</Form.Label>
                            <Form.Control as="textarea" rows={3} value={recado} onChange={e => setRecado(e.target.value)}
                                placeholder="Ex.: cliente quer a 2ª via do boleto" />
                            <Form.Text>Só a equipe vê. O cliente não recebe.</Form.Text>
                        </Form.Group>
                    </>
                )}
            </Modal.Body>
            <Modal.Footer>
                <Button variant="outline-secondary" onClick={onClose}>Cancelar</Button>
                <Button variant="dark" disabled={!destino || salvando} onClick={transferir}>
                    {salvando ? <Spinner size="sm" /> : 'Transferir'}
                </Button>
            </Modal.Footer>
        </Modal>
    );
}
