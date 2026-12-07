import { useEffect, useMemo, useState } from 'react';
import { Button, Form, Modal, Spinner } from 'react-bootstrap';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { IconDefinition, faBarcode, faCheck, faCommentDots, faFileInvoice, faLayerGroup, faPen } from '@fortawesome/free-solid-svg-icons';
import { faPix } from '@fortawesome/free-brands-svg-icons';
import { toast } from 'react-toastify';
import { AxiosError } from 'axios';
import styles from './styles.module.scss';
import {
    chatwootPortalApi, FaturaPortal, ItemFatura, TipoMensagemFatura,
} from '@/services/chatwootPortalApi';
import { estaVencida, fmtData, fmtMoeda } from './formatos';
import AjustarFatura from './AjustarFatura';

interface Props {
    show: boolean;
    tipo: TipoMensagemFatura;
    /** Fatura escolhida na etapa anterior (vem da lista; aqui é recarregada com o texto sugerido). */
    fatura: FaturaPortal | null;
    conversaId: number | null;
    onClose: () => void;
    /** Volta para a lista de faturas. */
    onVoltar: () => void;
    onEnviado: () => void;
}

function erroMsg(e: unknown, padrao: string) {
    const err = e as AxiosError<any>;
    const d = err.response?.data;
    return (typeof d === 'string' ? d : d?.message) || err.message || padrao;
}

interface Bolinha {
    chave: ItemFatura;
    rotulo: string;
    icone: IconDefinition;
    disponivel: boolean;
    /** Texto quando está desabilitada. */
    ausente: string;
}

export default function SelecionarAnexoFatura({ show, tipo, fatura, conversaId, onClose, onVoltar, onEnviado }: Props) {
    const [atual, setAtual] = useState<FaturaPortal | null>(null);
    const [mensagem, setMensagem] = useState('');
    const [marcados, setMarcados] = useState<ItemFatura[]>([]);
    // A mensagem de texto também é opcional (ex.: só reenviar o boleto). Começa marcada.
    const [enviarMensagem, setEnviarMensagem] = useState(true);
    const [gerando, setGerando] = useState<ItemFatura | null>(null);
    const [enviando, setEnviando] = useState(false);
    // Painel de correção de valor/vencimento (boleto, Pix e NFS-e acompanham).
    const [ajustando, setAjustando] = useState(false);

    async function recarregar(id: number, manterMensagem: boolean) {
        const f = await chatwootPortalApi.fatura(id, tipo);
        setAtual(f);
        if (!manterMensagem) setMensagem(f.mensagemSugerida || '');
        // itens que deixaram de existir saem da seleção
        setMarcados(m => m.filter(i => (i === 'boleto' && f.temBoleto) || (i === 'nfse' && f.temNfse) || (i === 'pix' && f.temPix)));
        return f;
    }

    useEffect(() => {
        if (!show || !fatura) return;
        setAtual(fatura);
        setMensagem(fatura.mensagemSugerida || '');
        setMarcados([]);
        setEnviarMensagem(true);
        setAjustando(false);
        recarregar(fatura.id, false).catch(e => toast.error(erroMsg(e, 'Erro ao carregar a fatura.')));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [show, fatura?.id, tipo]);

    const bolinhas: Bolinha[] = useMemo(() => [
        { chave: 'boleto', rotulo: 'Boleto', icone: faBarcode, disponivel: !!atual?.temBoleto, ausente: 'Sem boleto' },
        { chave: 'pix', rotulo: 'Pix', icone: faPix, disponivel: !!atual?.temPix, ausente: 'Sem Pix' },
        { chave: 'nfse', rotulo: 'NFS-e', icone: faFileInvoice, disponivel: !!atual?.temNfse, ausente: 'Sem NFS-e' },
    ], [atual]);

    const disponiveis = bolinhas.filter(b => b.disponivel).map(b => b.chave);
    // "Todos" = a mensagem + tudo o que a fatura tem disponível
    const todosMarcados = enviarMensagem && disponiveis.length > 0 && disponiveis.every(i => marcados.includes(i));
    const temTexto = enviarMensagem && mensagem.trim().length > 0;
    const podeEnviar = temTexto || marcados.length > 0;
    const totalSelecionado = marcados.length + (temTexto ? 1 : 0);

    function alternar(chave: ItemFatura) {
        setMarcados(m => (m.includes(chave) ? m.filter(i => i !== chave) : [...m, chave]));
    }

    function alternarTodos() {
        setEnviarMensagem(!todosMarcados);
        setMarcados(todosMarcados ? [] : disponiveis);
    }

    /** Cria o item que faltava (mesmos endpoints do financeiro) e atualiza a fatura. */
    async function gerar(chave: ItemFatura) {
        if (!atual) return;
        const perguntas: Record<ItemFatura, string> = {
            boleto: `Gerar o boleto da fatura #${atual.id} (${fmtMoeda(atual.valor)}, venc. ${fmtData(atual.dataVencimento)})?`,
            nfse: `Emitir a NFS-e da fatura #${atual.id}? Isso gera a nota fiscal de verdade.`,
            pix: `Gerar o Pix da fatura #${atual.id} (${fmtMoeda(atual.valor)})? A cobrança é registrada no banco.`,
        };
        const nomes: Record<ItemFatura, string> = { boleto: 'o boleto', nfse: 'a NFS-e', pix: 'o Pix' };
        if (!window.confirm(perguntas[chave])) return;

        setGerando(chave);
        try {
            if (chave === 'boleto') await chatwootPortalApi.gerarBoleto(atual.id);
            else if (chave === 'nfse') await chatwootPortalApi.emitirNfse(atual.id);
            else await chatwootPortalApi.gerarPix(atual.id);

            const f = await recarregar(atual.id, true);
            if (chave === 'boleto' && f.temBoleto) toast.success('Boleto gerado.');
            else if (chave === 'nfse' && f.temNfse) toast.success('NFS-e emitida.');
            else if (chave === 'pix' && f.temPix) toast.success('Pix gerado.');
            else if (chave === 'nfse') toast.error(f.statusNfse || 'A NFS-e não foi autorizada.');
            else toast.error(`Não foi possível gerar ${nomes[chave]}.`);
        } catch (e) {
            toast.error(erroMsg(e, `Erro ao gerar ${nomes[chave]}.`));
        } finally {
            setGerando(null);
        }
    }

    async function confirmar() {
        if (!atual || conversaId == null || !podeEnviar) return;
        setEnviando(true);
        try {
            const r = await chatwootPortalApi.enviarFatura(conversaId, {
                duplicataId: atual.id, itens: marcados, mensagem: temTexto ? mensagem.trim() : undefined,
            });
            // O texto já foi (o servidor só segue para os itens depois dele): numa nova tentativa não repete.
            setEnviarMensagem(false);
            const falhas = r.resultados.filter(x => !x.ok);
            const nomes: Record<string, string> = { boleto: 'Boleto', nfse: 'NFS-e', pix: 'Pix' };
            falhas.forEach(x => toast.error(`${nomes[x.item] || x.item}: ${x.erro || 'falhou'}`));
            if (falhas.length < r.resultados.length) toast.success('Enviado.');
            onEnviado();
            if (falhas.length === 0) onClose();
            else setMarcados(falhas.map(x => x.item)); // deixa marcado só o que falhou, para tentar de novo
        } catch (e) {
            toast.error(erroMsg(e, 'Erro ao enviar.'));
        } finally {
            setEnviando(false);
        }
    }

    /** Depois do ajuste: recarrega (texto sugerido com o valor novo) e já marca o que mudou para reenviar. */
    async function aposAjuste(atualizados: ItemFatura[]) {
        if (!atual) return;
        setAjustando(false);
        // Só troca o texto se ninguém tinha mexido nele (o sugerido traz o valor antigo).
        const textoEraSugerido = mensagem.trim() === (atual.mensagemSugerida || '').trim();
        try {
            const f = await recarregar(atual.id, !textoEraSugerido);
            if (!textoEraSugerido) toast.info('A mensagem foi editada antes do ajuste: confira o valor no texto.');
            setMarcados(atualizados.filter(i => (i === 'boleto' && f.temBoleto) || (i === 'nfse' && f.temNfse) || (i === 'pix' && f.temPix)));
        } catch (e) {
            toast.error(erroMsg(e, 'Erro ao recarregar a fatura.'));
        }
        onEnviado(); // a lista de faturas por trás mostra o valor novo
    }

    const vencida = atual ? estaVencida(atual) : false;
    const podeAjustar = !!atual && !atual.isPago && !atual.isCancelado;

    return (
        <Modal show={show} onHide={() => !enviando && onClose()} centered size="lg" scrollable>
            <Modal.Header closeButton>
                <Modal.Title>{tipo === 'nova' ? 'Nova fatura' : 'Reenvio de fatura'}: o que enviar?</Modal.Title>
            </Modal.Header>
            <Modal.Body>
                {atual && (
                    <>
                        <div className={styles.detalhes}>
                            <div className={styles.faturaEmpresa}>{atual.empresaId} - {atual.nomeFantasia || 'Sem nome'}</div>
                            <div className={styles.faturaSub}>
                                Dono: {atual.usuarioDono || '—'} · Fatura #{atual.id}
                                {atual.tipo === 'Tef' ? ` · ${atual.descricao || 'TEF'}` : ''}
                            </div>
                            <div className={styles.detalhesValores}>
                                <span><small>Valor</small><b>{fmtMoeda(atual.valor)}</b></span>
                                <span><small>Vencimento</small><b>{fmtData(atual.dataVencimento)}</b></span>
                                <span><small>Emissão</small><b>{fmtData(atual.dataEmissao)}</b></span>
                                <span>
                                    <small>Situação</small>
                                    <b>{atual.isCancelado ? 'Cancelada' : atual.isPago ? 'Paga' : vencida ? 'Vencida' : 'Em aberto'}</b>
                                </span>
                            </div>
                            {(atual.isPago || atual.isCancelado) && (
                                <div className="text-warning mt-1">
                                    Atenção: esta fatura está {atual.isCancelado ? 'cancelada' : 'paga'}.
                                </div>
                            )}
                            {podeAjustar && !ajustando && (
                                <Button size="sm" variant="outline-secondary" className={styles.detalhesAjustar}
                                    disabled={enviando || gerando !== null} onClick={() => setAjustando(true)}
                                    title="Corrigir valor ou vencimento (boleto, Pix e NFS-e acompanham)">
                                    <FontAwesomeIcon icon={faPen} /> Ajustar valor/vencimento
                                </Button>
                            )}
                        </div>

                        {ajustando && (
                            <AjustarFatura fatura={atual} onCancelar={() => setAjustando(false)} onAjustado={aposAjuste} />
                        )}

                        <div className={styles.bolinhas}>
                            <div className={styles.bolinhaItem}>
                                <button type="button" disabled={enviando} aria-pressed={enviarMensagem}
                                    className={`${styles.bolinha} ${enviarMensagem ? styles.bolinhaOn : ''}`}
                                    onClick={() => setEnviarMensagem(v => !v)}>
                                    <FontAwesomeIcon icon={faCommentDots} />
                                    {enviarMensagem && <span className={styles.bolinhaCheck}><FontAwesomeIcon icon={faCheck} /></span>}
                                </button>
                                <span className={styles.bolinhaRotulo}>Mensagem</span>
                            </div>
                            {bolinhas.map(b => (
                                <div key={b.chave} className={styles.bolinhaItem}>
                                    <button type="button" disabled={!b.disponivel || enviando}
                                        aria-pressed={marcados.includes(b.chave)}
                                        className={`${styles.bolinha} ${marcados.includes(b.chave) ? styles.bolinhaOn : ''}`}
                                        onClick={() => alternar(b.chave)}>
                                        <FontAwesomeIcon icon={b.icone} />
                                        {marcados.includes(b.chave) && <span className={styles.bolinhaCheck}><FontAwesomeIcon icon={faCheck} /></span>}
                                    </button>
                                    <span className={styles.bolinhaRotulo}>{b.rotulo}</span>
                                    {!b.disponivel && (
                                        <Button size="sm" variant="outline-primary" className="py-0"
                                            disabled={gerando !== null || enviando || ajustando || atual.isCancelado || (b.chave === 'pix' && atual.isPago)}
                                            onClick={() => gerar(b.chave)}>
                                            {gerando === b.chave ? <Spinner size="sm" /> : 'Gerar'}
                                        </Button>
                                    )}
                                </div>
                            ))}
                            <div className={styles.bolinhaItem}>
                                <button type="button" disabled={disponiveis.length === 0 || enviando}
                                    aria-pressed={todosMarcados}
                                    className={`${styles.bolinha} ${todosMarcados ? styles.bolinhaOn : ''}`}
                                    onClick={alternarTodos}>
                                    <FontAwesomeIcon icon={faLayerGroup} />
                                    {todosMarcados && <span className={styles.bolinhaCheck}><FontAwesomeIcon icon={faCheck} /></span>}
                                </button>
                                <span className={styles.bolinhaRotulo}>Todos</span>
                            </div>
                        </div>

                        <Form.Group>
                            <Form.Label>Mensagem (vai antes dos arquivos){!enviarMensagem && ' — não será enviada'}</Form.Label>
                            <Form.Control as="textarea" rows={6} value={mensagem} disabled={enviando || !enviarMensagem}
                                onChange={e => setMensagem(e.target.value)} />
                        </Form.Group>
                    </>
                )}
                {!atual && <div className={styles.vazio}><Spinner size="sm" /> Carregando…</div>}
            </Modal.Body>
            <Modal.Footer>
                <Button variant="outline-secondary" disabled={enviando || ajustando} onClick={onVoltar}>Voltar</Button>
                <Button variant="success" disabled={enviando || ajustando || !podeEnviar || conversaId == null} onClick={confirmar}>
                    {enviando ? <Spinner size="sm" /> : `Confirmar${totalSelecionado ? ` (${totalSelecionado})` : ''}`}
                </Button>
            </Modal.Footer>
        </Modal>
    );
}
