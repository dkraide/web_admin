import { useEffect, useState } from 'react';
import { Button, Form, Modal, Spinner } from 'react-bootstrap';
import { toast } from 'react-toastify';
import { AxiosError } from 'axios';
import SelectEmpresa from '@/components/Selects/SelectEmpresa';
import { chatwootPortalApi, ChatwootConversa, EmpresaVinculo } from '@/services/chatwootPortalApi';

function erroMsg(e: unknown, padrao: string) {
    const err = e as AxiosError<any>;
    const d = err.response?.data;
    return (typeof d === 'string' ? d : d?.message) || d?.title || err.message || padrao;
}

interface Props {
    show: boolean;
    conversa: ChatwootConversa | null;
    onClose: () => void;
    onAssociada: (contatoId: number, vinculo: EmpresaVinculo | null) => void;
}

/** Associa (ou troca/desfaz) a empresa do contato da conversa. O mesmo contato vale para todas as conversas dele. */
export default function AssociarEmpresa({ show, conversa, onClose, onAssociada }: Props) {
    const [empresaId, setEmpresaId] = useState(0);
    const [nome, setNome] = useState('');
    const [cargo, setCargo] = useState('');
    const [salvando, setSalvando] = useState(false);

    const contato = conversa?.contato ?? null;
    const atual = conversa?.empresa ?? null;

    useEffect(() => {
        if (!show) return;
        setEmpresaId(atual?.id ?? 0);
        setNome(atual?.contatoNome || contato?.nome || '');
        setCargo(atual?.cargo || '');
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [show]);

    async function salvar() {
        if (!contato) return;
        if (!empresaId) { toast.warn('Selecione a empresa.'); return; }
        setSalvando(true);
        try {
            const v = await chatwootPortalApi.vincularEmpresa(contato.id, {
                empresaId, telefone: contato.telefone, nome: nome.trim() || null, cargo: cargo.trim() || undefined,
            });
            toast.success('Conversa associada à empresa.');
            onAssociada(contato.id, v);
            onClose();
        } catch (e) {
            toast.error(erroMsg(e, 'Erro ao associar a empresa.'));
        } finally {
            setSalvando(false);
        }
    }

    async function desvincular() {
        if (!contato) return;
        setSalvando(true);
        try {
            await chatwootPortalApi.desvincularEmpresa(contato.id);
            toast.success('Associação removida.');
            onAssociada(contato.id, null);
            onClose();
        } catch (e) {
            toast.error(erroMsg(e, 'Erro ao remover a associação.'));
        } finally {
            setSalvando(false);
        }
    }

    return (
        <Modal show={show} onHide={() => !salvando && onClose()} centered>
            <Modal.Header closeButton><Modal.Title>Empresa do contato</Modal.Title></Modal.Header>
            <Modal.Body>
                <p className="text-muted small mb-2">
                    {contato?.nome || contato?.telefone}: todas as conversas desta pessoa ficam ligadas à empresa escolhida.
                    Uma empresa pode ter vários contatos (funcionários).
                </p>
                <SelectEmpresa selected={empresaId} setSelected={setEmpresaId} />
                <Form.Group className="mt-2">
                    <Form.Label>Nome da pessoa</Form.Label>
                    <Form.Control value={nome} onChange={e => setNome(e.target.value)} />
                </Form.Group>
                <Form.Group className="mt-2">
                    <Form.Label>Cargo (opcional)</Form.Label>
                    <Form.Control placeholder="Ex.: financeiro, gerente" value={cargo} onChange={e => setCargo(e.target.value)} />
                </Form.Group>
            </Modal.Body>
            <Modal.Footer>
                {atual?.origem === 'contato' && (
                    <Button variant="outline-danger" className="me-auto" disabled={salvando} onClick={desvincular}>Desassociar</Button>
                )}
                <Button variant="secondary" disabled={salvando} onClick={onClose}>Cancelar</Button>
                <Button variant="success" disabled={salvando || !empresaId} onClick={salvar}>
                    {salvando ? <Spinner size="sm" /> : 'Salvar'}
                </Button>
            </Modal.Footer>
        </Modal>
    );
}
