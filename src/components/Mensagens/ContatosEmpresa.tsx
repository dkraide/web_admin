import { useCallback, useEffect, useState } from 'react';
import { Button, Form, Modal, Spinner, Table } from 'react-bootstrap';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faPen, faTrash } from '@fortawesome/free-solid-svg-icons';
import { toast } from 'react-toastify';
import { AxiosError } from 'axios';
import { chatwootPortalApi, ContatoEmpresa } from '@/services/chatwootPortalApi';

function erroMsg(e: unknown, padrao: string) {
    const err = e as AxiosError<any>;
    const d = err.response?.data;
    return (typeof d === 'string' ? d : d?.message) || d?.title || err.message || padrao;
}

function fmtTelefone(e164: string | null | undefined) {
    const d = (e164 || '').replace(/\D/g, '').replace(/^55/, '');
    if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
    if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
    return e164 || '';
}

interface Props {
    show: boolean;
    empresaId: number;
    empresaNome?: string;
    onClose: () => void;
}

/** Cadastro dos contatos (funcionários) de uma empresa: quem fala com a gente pelo WhatsApp. */
export default function ContatosEmpresa({ show, empresaId, empresaNome, onClose }: Props) {
    const [lista, setLista] = useState<ContatoEmpresa[]>([]);
    const [carregando, setCarregando] = useState(false);
    const [salvando, setSalvando] = useState(false);
    const [editandoId, setEditandoId] = useState(0); // 0 = novo
    const [nome, setNome] = useState('');
    const [cargo, setCargo] = useState('');
    const [telefone, setTelefone] = useState('');

    const carregar = useCallback(async () => {
        setCarregando(true);
        try {
            setLista(await chatwootPortalApi.contatosDaEmpresa(empresaId));
        } catch (e) {
            toast.error(erroMsg(e, 'Erro ao carregar os contatos.'));
        } finally {
            setCarregando(false);
        }
    }, [empresaId]);

    function limpar() {
        setEditandoId(0); setNome(''); setCargo(''); setTelefone('');
    }

    useEffect(() => {
        if (!show || !empresaId) return;
        limpar();
        carregar();
    }, [show, empresaId, carregar]);

    function editar(c: ContatoEmpresa) {
        setEditandoId(c.id);
        setNome(c.nome || '');
        setCargo(c.cargo || '');
        setTelefone(fmtTelefone(c.telefone));
    }

    async function salvar() {
        if (!nome.trim()) { toast.warn('Informe o nome do contato.'); return; }
        const dados = { nome: nome.trim(), cargo: cargo.trim() || undefined, telefone: telefone.trim() || undefined };
        setSalvando(true);
        try {
            if (editandoId) await chatwootPortalApi.editarContatoEmpresa(empresaId, editandoId, dados);
            else await chatwootPortalApi.criarContatoEmpresa(empresaId, dados);
            toast.success('Contato salvo.');
            limpar();
            await carregar();
        } catch (e) {
            toast.error(erroMsg(e, 'Erro ao salvar o contato.'));
        } finally {
            setSalvando(false);
        }
    }

    async function excluir(c: ContatoEmpresa) {
        if (!window.confirm(`Excluir o contato "${c.nome || c.telefone}"?`)) return;
        try {
            await chatwootPortalApi.excluirContatoEmpresa(empresaId, c.id);
            if (editandoId === c.id) limpar();
            await carregar();
        } catch (e) {
            toast.error(erroMsg(e, 'Erro ao excluir o contato.'));
        }
    }

    return (
        <Modal show={show} onHide={onClose} centered size="lg">
            <Modal.Header closeButton>
                <Modal.Title>Contatos{empresaNome ? ` · ${empresaNome}` : ''}</Modal.Title>
            </Modal.Header>
            <Modal.Body>
                {carregando ? <div className="text-center"><Spinner size="sm" /> Carregando…</div> : (
                    <Table size="sm" className="align-middle">
                        <thead><tr><th>Nome</th><th>Cargo</th><th>WhatsApp</th><th /></tr></thead>
                        <tbody>
                            {lista.length === 0 && (
                                <tr><td colSpan={4} className="text-muted">Nenhum contato cadastrado.</td></tr>
                            )}
                            {lista.map(c => (
                                <tr key={c.id}>
                                    <td>{c.nome}</td>
                                    <td>{c.cargo}</td>
                                    <td>{fmtTelefone(c.telefone)}</td>
                                    <td className="text-end text-nowrap">
                                        <Button size="sm" variant="outline-secondary" className="me-1" title="Editar" onClick={() => editar(c)}>
                                            <FontAwesomeIcon icon={faPen} />
                                        </Button>
                                        <Button size="sm" variant="outline-danger" title="Excluir" onClick={() => excluir(c)}>
                                            <FontAwesomeIcon icon={faTrash} />
                                        </Button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </Table>
                )}

                <h6 className="mt-3">{editandoId ? 'Editar contato' : 'Novo contato'}</h6>
                <div className="d-flex gap-2 flex-wrap">
                    <Form.Control style={{ flex: '2 1 180px' }} placeholder="Nome" value={nome} onChange={e => setNome(e.target.value)} />
                    <Form.Control style={{ flex: '1 1 130px' }} placeholder="Cargo" value={cargo} onChange={e => setCargo(e.target.value)} />
                    <Form.Control style={{ flex: '1 1 150px' }} placeholder="(19) 99999-9999" value={telefone} onChange={e => setTelefone(e.target.value)} />
                </div>
                {editandoId > 0 && telefone !== '' && (
                    <Form.Text className="text-muted">Trocar o número desfaz a ligação com o contato antigo do WhatsApp; ela é refeita ao associar a conversa no chat.</Form.Text>
                )}
            </Modal.Body>
            <Modal.Footer>
                {editandoId > 0 && <Button variant="outline-secondary" disabled={salvando} onClick={limpar}>Cancelar edição</Button>}
                <Button variant="success" disabled={salvando} onClick={salvar}>
                    {salvando ? <Spinner size="sm" /> : editandoId ? 'Salvar' : 'Adicionar'}
                </Button>
                <Button variant="secondary" onClick={onClose}>Fechar</Button>
            </Modal.Footer>
        </Modal>
    );
}
