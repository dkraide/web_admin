import { useEffect, useMemo, useState } from 'react';
import { Button, Form, Modal, Spinner } from 'react-bootstrap';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faPen, faTrash, faPlus } from '@fortawesome/free-solid-svg-icons';
import { toast } from 'react-toastify';
import { AxiosError } from 'axios';
import { chatwootPortalApi, ModeloMensagem } from '@/services/chatwootPortalApi';

function erroMsg(e: unknown, padrao: string) {
    const err = e as AxiosError<any>;
    const d = err.response?.data;
    return (typeof d === 'string' ? d : d?.message) || d?.title || err.message || padrao;
}

/** Troca {nome} (primeiro nome do contato) e {empresa}; sem o dado, tira a variável e ajusta o espaço. */
export function aplicarVariaveis(texto: string, nomeContato?: string | null, empresa?: string | null) {
    const primeiro = (nomeContato || '').trim().split(/\s+/)[0] || '';
    return texto
        .replace(/\{nome\}/gi, primeiro)
        .replace(/\{empresa\}/gi, (empresa || '').trim())
        .replace(/[ \t]+([,.!?])/g, '$1')
        .replace(/[ \t]{2,}/g, ' ');
}

interface Props {
    show: boolean;
    nomeContato?: string | null;
    nomeEmpresa?: string | null;
    onClose: () => void;
    /** Texto já com as variáveis trocadas; o chat o envia direto para a conversa aberta. */
    onUsar: (texto: string) => void;
}

/** Respostas prontas da equipe: escolher para usar na conversa e cadastrar/editar/excluir. */
export default function ModelosMensagem({ show, nomeContato, nomeEmpresa, onClose, onUsar }: Props) {
    const [lista, setLista] = useState<ModeloMensagem[]>([]);
    const [carregando, setCarregando] = useState(false);
    const [busca, setBusca] = useState('');
    const [editando, setEditando] = useState<ModeloMensagem | 'novo' | null>(null);
    const [titulo, setTitulo] = useState('');
    const [categoria, setCategoria] = useState('');
    const [texto, setTexto] = useState('');
    const [salvando, setSalvando] = useState(false);

    async function carregar() {
        setCarregando(true);
        try {
            setLista(await chatwootPortalApi.modelos());
        } catch (e) {
            toast.error(erroMsg(e, 'Erro ao carregar os modelos.'));
        } finally {
            setCarregando(false);
        }
    }

    useEffect(() => {
        if (!show) return;
        setBusca('');
        setEditando(null);
        carregar();
    }, [show]);

    function abrirForm(m: ModeloMensagem | 'novo') {
        setEditando(m);
        setTitulo(m === 'novo' ? '' : m.titulo);
        setCategoria(m === 'novo' ? '' : m.categoria || '');
        setTexto(m === 'novo' ? '' : m.texto);
    }

    async function salvar() {
        if (!titulo.trim() || !texto.trim()) { toast.warn('Informe o título e o texto.'); return; }
        const dados = { titulo: titulo.trim(), categoria: categoria.trim() || undefined, texto: texto.trim() };
        setSalvando(true);
        try {
            if (editando && editando !== 'novo') await chatwootPortalApi.editarModelo(editando.id, dados);
            else await chatwootPortalApi.criarModelo(dados);
            setEditando(null);
            await carregar();
        } catch (e) {
            toast.error(erroMsg(e, 'Erro ao salvar o modelo.'));
        } finally {
            setSalvando(false);
        }
    }

    async function excluir(m: ModeloMensagem) {
        if (!window.confirm(`Excluir o modelo "${m.titulo}"?`)) return;
        try {
            await chatwootPortalApi.excluirModelo(m.id);
            await carregar();
        } catch (e) {
            toast.error(erroMsg(e, 'Erro ao excluir o modelo.'));
        }
    }

    const filtrada = useMemo(() => {
        const q = busca.trim().toLowerCase();
        return q
            ? lista.filter(m => `${m.titulo} ${m.categoria || ''} ${m.texto}`.toLowerCase().includes(q))
            : lista;
    }, [lista, busca]);

    return (
        <Modal show={show} onHide={onClose} centered size="lg" scrollable>
            <Modal.Header closeButton><Modal.Title>Respostas prontas</Modal.Title></Modal.Header>
            <Modal.Body>
                {editando ? (
                    <>
                        <Form.Group className="mb-2">
                            <Form.Label>Título</Form.Label>
                            <Form.Control value={titulo} maxLength={100} onChange={e => setTitulo(e.target.value)} />
                        </Form.Group>
                        <Form.Group className="mb-2">
                            <Form.Label>Categoria (opcional)</Form.Label>
                            <Form.Control placeholder="Ex.: Avisos, Tutoriais" value={categoria} maxLength={50}
                                list="categorias-modelos" onChange={e => setCategoria(e.target.value)} />
                            <datalist id="categorias-modelos">
                                {Array.from(new Set(lista.map(m => m.categoria).filter(Boolean))).map(c => <option key={c!} value={c!} />)}
                            </datalist>
                        </Form.Group>
                        <Form.Group>
                            <Form.Label>Mensagem</Form.Label>
                            <Form.Control as="textarea" rows={6} value={texto} onChange={e => setTexto(e.target.value)} />
                            <Form.Text className="text-muted">
                                Variáveis: <code>{'{nome}'}</code> (primeiro nome do contato) e <code>{'{empresa}'}</code>. Links vão direto no texto.
                            </Form.Text>
                        </Form.Group>
                    </>
                ) : (
                    <>
                        <div className="d-flex gap-2 mb-3">
                            <Form.Control placeholder="Buscar modelo" value={busca} onChange={e => setBusca(e.target.value)} />
                            <Button variant="dark" className="text-nowrap" onClick={() => abrirForm('novo')}>
                                <FontAwesomeIcon icon={faPlus} /> Novo
                            </Button>
                        </div>
                        {carregando && <div className="text-center"><Spinner size="sm" /> Carregando…</div>}
                        {!carregando && filtrada.length === 0 && (
                            <div className="text-muted">{lista.length ? 'Nenhum modelo encontrado.' : 'Nenhum modelo cadastrado ainda.'}</div>
                        )}
                        {filtrada.map(m => (
                            <div key={m.id} className="border rounded p-2 mb-2">
                                <div className="d-flex align-items-center gap-2">
                                    <strong className="flex-grow-1">{m.titulo}</strong>
                                    {m.categoria && <small className="text-muted">{m.categoria}</small>}
                                    <Button size="sm" variant="outline-secondary" title="Editar" onClick={() => abrirForm(m)}>
                                        <FontAwesomeIcon icon={faPen} />
                                    </Button>
                                    <Button size="sm" variant="outline-danger" title="Excluir" onClick={() => excluir(m)}>
                                        <FontAwesomeIcon icon={faTrash} />
                                    </Button>
                                    <Button size="sm" variant="success"
                                        onClick={() => { onUsar(aplicarVariaveis(m.texto, nomeContato, nomeEmpresa)); onClose(); }}>
                                        Enviar
                                    </Button>
                                </div>
                                <div className="small text-muted mt-1" style={{ whiteSpace: 'pre-wrap', maxHeight: 90, overflow: 'hidden' }}>
                                    {m.texto}
                                </div>
                            </div>
                        ))}
                    </>
                )}
            </Modal.Body>
            {editando && (
                <Modal.Footer>
                    <Button variant="secondary" disabled={salvando} onClick={() => setEditando(null)}>Voltar</Button>
                    <Button variant="success" disabled={salvando} onClick={salvar}>
                        {salvando ? <Spinner size="sm" /> : 'Salvar'}
                    </Button>
                </Modal.Footer>
            )}
        </Modal>
    );
}
