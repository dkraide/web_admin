import { useContext, useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import { Alert, Button, Col, Form, Modal, Row, Spinner } from 'react-bootstrap';
import { toast } from 'react-toastify';
import SelectEmpresa from '@/components/Selects/SelectEmpresa';
import { AuthContext } from '@/contexts/AuthContext';
import { chatwootPortalApi, ChatwootConversa, SugestaoAtendimento } from '@/services/chatwootPortalApi';
import { createChamado, updateChamadoStatus, CHAMADO_STATUS, STATUS_LABEL, ChamadoStatus } from '@/services/chamadoApi';

interface Props {
    show: boolean;
    conversa: ChatwootConversa | null;
    onClose: () => void;
    /** O chamado já nasceu resolvido/fechado e a conversa foi resolvida junto. */
    onResolvida: (conversaId: number) => void;
}

const PERIODOS = [
    { dias: 1, nome: 'Hoje' },
    { dias: 3, nome: 'Últimos 3 dias' },
    { dias: 7, nome: 'Últimos 7 dias' },
    { dias: 30, nome: 'Últimos 30 dias' },
];

/** Meia-noite de (dias - 1) dias atrás. */
function inicioDoPeriodo(dias: number) {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - (dias - 1));
    return d.toISOString();
}

function mensagemDeErro(e: any, padrao: string) {
    const d = e?.response?.data;
    return (typeof d === 'string' ? d : d?.message) || d?.title || e?.message || padrao;
}

export default function CriarAtendimento({ show, conversa, onClose, onResolvida }: Props) {
    const router = useRouter();
    const { user } = useContext(AuthContext);
    const [dias, setDias] = useState(1);
    const [incluirRegistradas, setIncluirRegistradas] = useState(false);
    const [gerando, setGerando] = useState(false);
    const [salvando, setSalvando] = useState(false);
    const [sugestao, setSugestao] = useState<SugestaoAtendimento | null>(null);
    const [titulo, setTitulo] = useState('');
    const [descricao, setDescricao] = useState('');
    const [empresaId, setEmpresaId] = useState(0);
    const [nome, setNome] = useState('');
    const [contato, setContato] = useState('');
    const [status, setStatus] = useState<ChamadoStatus>('Aberto');
    const [erro, setErro] = useState<string | null>(null);

    // Cada abertura começa do zero, com os dados da conversa (o polling não sobrescreve o que foi editado).
    useEffect(() => {
        if (!show || !conversa) return;
        setDias(1);
        setIncluirRegistradas(false);
        setSugestao(null);
        setTitulo('');
        setDescricao('');
        setStatus('Aberto');
        setErro(null);
        setEmpresaId(conversa.empresa?.id ?? 0);
        setNome(conversa.empresa?.contatoNome || conversa.contato?.nome || '');
        setContato(conversa.contato?.telefone || '');
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [show, conversa?.id]);

    async function gerar() {
        if (!conversa) return;
        setGerando(true);
        setErro(null);
        try {
            const s = await chatwootPortalApi.sugerirAtendimento(conversa.id, inicioDoPeriodo(dias), incluirRegistradas);
            setSugestao(s);
            setTitulo(s.titulo);
            setDescricao(s.descricao);
        } catch (e) {
            setErro(mensagemDeErro(e, 'Erro ao gerar o atendimento.'));
        } finally {
            setGerando(false);
        }
    }

    /**
     * Nota privada dizendo até qual mensagem já virou atendimento, para o próximo não repetir.
     * O backend (AtendimentoIAService) procura este começo de texto: mudou aqui, mude lá.
     */
    async function marcarConversa(conversaId: number, titulo: string) {
        try {
            // Sem análise da IA (preenchido à mão), vale a última mensagem que existe agora.
            const ate = sugestao?.ultimaMensagemId
                ?? Math.max(...(await chatwootPortalApi.mensagens(conversaId)).map(m => m.id));
            await chatwootPortalApi.enviarNota(conversaId, `🎫 Atendimento criado (até a mensagem #${ate}): ${titulo}`);
        } catch (e) {
            toast.warn('Chamado criado, mas não marquei a conversa: o próximo atendimento pode repetir estas mensagens.');
        }
    }

    const encerraConversa = status === 'Resolvido' || status === 'Fechado';

    async function resolverConversa(conversaId: number) {
        try {
            await chatwootPortalApi.alterarStatus(conversaId, 'resolved');
            onResolvida(conversaId);
        } catch (e) {
            toast.warn(mensagemDeErro(e, 'Chamado resolvido, mas a conversa continua aberta.'));
        }
    }

    async function confirmar(e: React.FormEvent) {
        e.preventDefault();
        if (!empresaId) { setErro('Selecione a empresa.'); return; }
        if (!titulo.trim() || !nome.trim()) { setErro('Informe o título e o nome do contato.'); return; }
        setSalvando(true);
        setErro(null);
        try {
            const chamado = await createChamado({
                title: titulo.trim(),
                description: descricao.trim() || null,
                empresaId,
                employerName: nome.trim().slice(0, 100),
                employerContact: contato.trim().slice(0, 100) || null,
                userCreateId: user.id,
            });
            if (conversa) await marcarConversa(conversa.id, titulo.trim());
            // A criação sempre nasce "Aberto"; outro status é aplicado em seguida.
            if (status !== 'Aberto') {
                try {
                    await updateChamadoStatus(chamado.id, status);
                    if (conversa && encerraConversa) await resolverConversa(conversa.id);
                } catch (e) {
                    toast.warn(mensagemDeErro(e, 'Chamado criado, mas o status ficou "Aberto".'));
                }
            }
            toast.success(
                <span role="button" onClick={() => router.push(`/chamados/view?id=${chamado.id}`)}>
                    Atendimento criado. Clique para abrir.
                </span>
            );
            onClose();
        } catch (e) {
            setErro(mensagemDeErro(e, 'Erro ao criar o atendimento.'));
        } finally {
            setSalvando(false);
        }
    }

    const ocupado = gerando || salvando;

    return (
        <Modal show={show} onHide={() => !ocupado && onClose()} size="lg" centered backdrop="static">
            <Modal.Header closeButton>
                <Modal.Title>Criar atendimento</Modal.Title>
            </Modal.Header>
            <Form onSubmit={confirmar}>
                <Modal.Body className="d-flex flex-column gap-3">
                    {erro && <Alert variant="danger" className="mb-0">{erro}</Alert>}

                    <div className="d-flex gap-2">
                        <Form.Select value={dias} onChange={e => setDias(Number(e.target.value))} disabled={ocupado}
                            aria-label="Período da conversa a analisar">
                            {PERIODOS.map(p => <option key={p.dias} value={p.dias}>{p.nome}</option>)}
                        </Form.Select>
                        <Button type="button" variant={sugestao ? 'outline-primary' : 'primary'} className="text-nowrap"
                            onClick={gerar} disabled={ocupado}>
                            {gerando ? <><Spinner size="sm" /> Analisando…</> : sugestao ? 'Gerar de novo' : 'Gerar com IA'}
                        </Button>
                    </div>

                    <Form.Check id="incluir-registradas" label="Incluir mensagens que já entraram em outro atendimento"
                        checked={incluirRegistradas} disabled={ocupado}
                        onChange={e => setIncluirRegistradas(e.target.checked)} />

                    {sugestao?.ultimoAtendimentoEm && (
                        <Alert variant="info" className="mb-0">
                            Analisei só o que chegou depois do último atendimento, criado em{' '}
                            {new Date(sugestao.ultimoAtendimentoEm).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}.
                        </Alert>
                    )}

                    {sugestao && (
                        <small className="text-muted">
                            {sugestao.mensagensAnalisadas} mensagens analisadas
                            {sugestao.audiosTranscritos > 0 && `, ${sugestao.audiosTranscritos} áudios transcritos`}. Revise antes de confirmar.
                        </small>
                    )}
                    {sugestao && (sugestao.truncado || sugestao.audiosNaoTranscritos > 0) && (
                        <Alert variant="warning" className="mb-0">
                            {sugestao.truncado && <div>O período é grande: só as mensagens mais recentes foram analisadas.</div>}
                            {sugestao.audiosNaoTranscritos > 0 && <div>{sugestao.audiosNaoTranscritos} áudio(s) não foram transcritos.</div>}
                        </Alert>
                    )}

                    <Form.Group>
                        <Form.Label>Título</Form.Label>
                        <Form.Control value={titulo} maxLength={200} onChange={e => setTitulo(e.target.value)} disabled={gerando} />
                    </Form.Group>
                    <Form.Group>
                        <Form.Label>Descrição</Form.Label>
                        <Form.Control as="textarea" rows={6} value={descricao} onChange={e => setDescricao(e.target.value)} disabled={gerando} />
                    </Form.Group>

                    <SelectEmpresa selected={empresaId} setSelected={(id: any) => setEmpresaId(Number(id))} />

                    <Row className="g-3">
                        <Col md={4}>
                            <Form.Label>Contato</Form.Label>
                            <Form.Control value={nome} maxLength={100} onChange={e => setNome(e.target.value)} />
                        </Col>
                        <Col md={4}>
                            <Form.Label>Telefone</Form.Label>
                            <Form.Control value={contato} maxLength={100} onChange={e => setContato(e.target.value)} />
                        </Col>
                        <Col md={4}>
                            <Form.Label>Status</Form.Label>
                            <Form.Select value={status} onChange={e => setStatus(e.target.value as ChamadoStatus)}>
                                {CHAMADO_STATUS.map(s => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
                            </Form.Select>
                            {encerraConversa && <Form.Text className="text-muted">A conversa também será resolvida.</Form.Text>}
                        </Col>
                    </Row>
                </Modal.Body>
                <Modal.Footer>
                    <Button type="button" variant="outline-secondary" onClick={onClose} disabled={ocupado}>Cancelar</Button>
                    <Button type="submit" variant="success" disabled={ocupado}>
                        {salvando ? <><Spinner size="sm" /> Salvando…</> : 'Confirmar'}
                    </Button>
                </Modal.Footer>
            </Form>
        </Modal>
    );
}
