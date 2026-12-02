import { useEffect, useRef, useState } from 'react';
import { Button, Form, Modal, Spinner } from 'react-bootstrap';
import { toast } from 'react-toastify';
import { AxiosError } from 'axios';
import SelectEmpresa from '@/components/Selects/SelectEmpresa';
import { chatwootPortalApi, ChatwootInbox } from '@/services/chatwootPortalApi';

export const MENSAGEM_PADRAO = 'Olá, sou da KRD System.';

/** "+5519992842549" -> "(19) 99284-2549" (para exibição; o backend normaliza de novo ao enviar). */
function fmtTelefone(e164: string | null | undefined) {
    const d = (e164 || '').replace(/\D/g, '').replace(/^55/, '');
    if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
    if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
    return e164 || '';
}

function erroMsg(e: unknown, padrao: string) {
    const err = e as AxiosError<any>;
    const d = err.response?.data;
    const validacao = d?.errors ? (Object.values(d.errors).flat()[0] as string | undefined) : undefined;
    return (typeof d === 'string' ? d : d?.message) || validacao || d?.title || err.message || padrao;
}

interface Props {
    show: boolean;
    onClose: () => void;
    /** Abre já com essa empresa selecionada (WhatsApp e nome preenchidos do cadastro). */
    empresaIdInicial?: number;
    /** Chamado depois que a mensagem foi enviada, com a conversa criada ou reaproveitada. */
    onCriada: (conversaId: number) => void;
}

/** Modal "Nova conversa": empresa (opcional) + telefone + mensagem. Usado no portal e na lista de empresas. */
export default function NovaConversa({ show, onClose, empresaIdInicial, onCriada }: Props) {
    const [inboxes, setInboxes] = useState<ChatwootInbox[]>([]);
    const [inboxPadrao, setInboxPadrao] = useState<number | undefined>();
    const [tel, setTel] = useState('');
    const [nome, setNome] = useState('');
    const [inbox, setInbox] = useState<number | undefined>();
    const [msg, setMsg] = useState(MENSAGEM_PADRAO);
    const [empresaId, setEmpresaId] = useState(0);
    const [temNumero, setTemNumero] = useState(false);
    const [editarTel, setEditarTel] = useState(false);
    const [carregandoEmpresa, setCarregandoEmpresa] = useState(false);
    const [criando, setCriando] = useState(false);
    const empresaReqRef = useRef(0);

    // caixas de entrada: uma vez, na primeira abertura
    useEffect(() => {
        if (!show || inboxes.length > 0) return;
        chatwootPortalApi.inboxes()
            .then(r => {
                setInboxes(r.inboxes);
                if (r.padraoId) { setInboxPadrao(r.padraoId); setInbox(r.padraoId); }
            })
            .catch(e => toast.error(erroMsg(e, 'Erro ao carregar as caixas de entrada.')));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [show]);

    function limparEmpresa() {
        empresaReqRef.current++;
        setEmpresaId(0);
        setTemNumero(false);
        setEditarTel(false);
        setTel('');
        setNome('');
        setCarregandoEmpresa(false);
    }

    /** Escolheu a empresa: puxa o WhatsApp e o nome do cadastro. Sem número, o usuário digita. */
    async function aoSelecionarEmpresa(id: number) {
        const req = ++empresaReqRef.current;
        setEmpresaId(id);
        setEditarTel(false);
        setCarregandoEmpresa(true);
        try {
            const e = await chatwootPortalApi.contatoDaEmpresa(id);
            if (req !== empresaReqRef.current) return; // escolheu outra enquanto carregava
            setNome(e.nome || '');
            setTemNumero(!!e.whatsapp);
            setTel(fmtTelefone(e.whatsapp));
        } catch (err) {
            if (req !== empresaReqRef.current) return;
            toast.error(erroMsg(err, 'Erro ao buscar o WhatsApp da empresa.'));
            setTemNumero(false);
            setTel('');
        } finally {
            if (req === empresaReqRef.current) setCarregandoEmpresa(false);
        }
    }

    // a cada abertura: começa limpo e, se veio empresa, já seleciona
    useEffect(() => {
        if (!show) return;
        limparEmpresa();
        setMsg(MENSAGEM_PADRAO);
        if (empresaIdInicial && empresaIdInicial > 0) aoSelecionarEmpresa(empresaIdInicial);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [show, empresaIdInicial]);

    function fechar() {
        if (!criando) onClose();
    }

    async function enviar() {
        if (!tel.trim() || !msg.trim()) {
            toast.warn('Informe o telefone e a mensagem.');
            return;
        }
        setCriando(true);
        try {
            const r = await chatwootPortalApi.iniciar({
                telefone: tel, nome: nome || undefined, inboxId: inbox,
                empresaId: empresaId || undefined, mensagem: msg,
            });
            toast.success(r.cadastroAtualizado
                ? 'Mensagem enviada. WhatsApp salvo no cadastro da empresa.'
                : 'Mensagem enviada.');
            onClose();
            onCriada(r.conversaId);
        } catch (e) {
            toast.error(erroMsg(e, 'Erro ao iniciar a conversa.'));
        } finally {
            setCriando(false);
        }
    }

    return (
        <Modal show={show} onHide={fechar} centered>
            <Modal.Header closeButton><Modal.Title>Nova conversa</Modal.Title></Modal.Header>
            <Modal.Body>
                <SelectEmpresa selected={empresaId} setSelected={aoSelecionarEmpresa} />
                {empresaId > 0 && (
                    <div className="mb-2">
                        <Button size="sm" variant="link" className="p-0" disabled={criando} onClick={limparEmpresa}>
                            Sem empresa (número avulso)
                        </Button>
                    </div>
                )}
                <Form.Group className="mb-2">
                    <Form.Label>Telefone (com DDD)</Form.Label>
                    <Form.Control placeholder="(19) 99999-9999" value={tel}
                        disabled={carregandoEmpresa || (empresaId > 0 && temNumero && !editarTel)}
                        onChange={e => setTel(e.target.value)} />
                    {empresaId > 0 && !carregandoEmpresa && (
                        temNumero ? (
                            editarTel ? (
                                <Form.Text className="text-muted">O novo número substituirá o do cadastro ao enviar.</Form.Text>
                            ) : (
                                <Form.Text className="text-muted">
                                    WhatsApp do cadastro.{' '}
                                    <Button size="sm" variant="link" className="p-0 align-baseline"
                                        onClick={() => setEditarTel(true)}>Alterar número</Button>
                                </Form.Text>
                            )
                        ) : (
                            <Form.Text className="text-warning">
                                Esta empresa não tem WhatsApp cadastrado. Informe o número: ele será salvo no cadastro ao enviar.
                            </Form.Text>
                        )
                    )}
                </Form.Group>
                <Form.Group className="mb-2">
                    <Form.Label>Nome do contato (opcional)</Form.Label>
                    <Form.Control value={nome} onChange={e => setNome(e.target.value)} />
                </Form.Group>
                {inboxes.length > 1 && (
                    <Form.Group className="mb-2">
                        <Form.Label>Caixa de entrada</Form.Label>
                        <Form.Select value={inbox ?? inboxPadrao ?? ''}
                            onChange={e => setInbox(e.target.value ? Number(e.target.value) : undefined)}>
                            {inboxes.map(i => <option key={i.id} value={i.id}>{i.nome}</option>)}
                        </Form.Select>
                    </Form.Group>
                )}
                <Form.Group>
                    <Form.Label>Mensagem</Form.Label>
                    <Form.Control as="textarea" rows={4} value={msg} onChange={e => setMsg(e.target.value)} />
                </Form.Group>
            </Modal.Body>
            <Modal.Footer>
                <Button variant="secondary" disabled={criando} onClick={fechar}>Cancelar</Button>
                <Button variant="success" disabled={criando || carregandoEmpresa} onClick={enviar}>
                    {criando ? <Spinner size="sm" /> : 'Enviar'}
                </Button>
            </Modal.Footer>
        </Modal>
    );
}
