import { useState } from 'react';
import { Button, Form, Modal, Spinner } from 'react-bootstrap';
import { toast } from 'react-toastify';
import { AxiosError } from 'axios';
import styles from './styles.module.scss';
import SelectEmpresa from '@/components/Selects/SelectEmpresa';
import { chatwootPortalApi, FaturasAtrasadasResposta } from '@/services/chatwootPortalApi';
import { fmtData, fmtMoeda } from './formatos';

interface Props {
    show: boolean;
    /** Conversa aberta que recebe a mensagem e o Pix. */
    conversaId: number | null;
    onClose: () => void;
    onEnviado: () => void;
}

function erroMsg(e: unknown, padrao: string) {
    const err = e as AxiosError<any>;
    const d = err.response?.data;
    return (typeof d === 'string' ? d : d?.message) || err.message || padrao;
}

/** Dias de atraso a partir de "2026-12-02T00:00:00" (sem passar por Date com fuso). */
function diasAtraso(iso: string) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
    if (!m) return 0;
    const venc = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);
    return Math.max(Math.round((hoje.getTime() - venc.getTime()) / 86400000), 0);
}

/**
 * Mensagem pronta "Fatura(s) atrasada(s)": escolhe a empresa, mostra o que está vencido e envia o texto
 * de cobrança. Só o texto vai de imediato; o Pix (um por fatura, cobv) é gerado e enviado à parte,
 * quando o cliente pedir. Nunca gera boleto nem NFS-e.
 */
export default function FaturasAtrasadas({ show, conversaId, onClose, onEnviado }: Props) {
    const [empresaId, setEmpresaId] = useState(0);
    const [dados, setDados] = useState<FaturasAtrasadasResposta | null>(null);
    const [mensagem, setMensagem] = useState('');
    const [carregando, setCarregando] = useState(false);
    const [ocupado, setOcupado] = useState<'mensagem' | 'gerar' | 'pix' | null>(null);
    const [mensagemEnviada, setMensagemEnviada] = useState(false);

    async function carregar(id: number, manterMensagem: boolean) {
        setCarregando(true);
        try {
            const r = await chatwootPortalApi.faturasAtrasadas(id);
            setDados(r);
            if (!manterMensagem) setMensagem(r.mensagemSugerida || '');
        } catch (e) {
            setDados(null);
            toast.error(erroMsg(e, 'Erro ao carregar as faturas em atraso.'));
        } finally {
            setCarregando(false);
        }
    }

    function aoEscolherEmpresa(id: number) {
        setEmpresaId(id);
        setMensagemEnviada(false);
        setDados(null);
        if (id > 0) carregar(id, false);
    }

    function fechar() {
        if (ocupado) return;
        setEmpresaId(0);
        setDados(null);
        setMensagem('');
        setMensagemEnviada(false);
        onClose();
    }

    const itens = dados?.itens ?? [];
    const semPix = itens.filter(f => !f.temPix);
    const comPix = itens.filter(f => f.temPix);

    async function enviarMensagem() {
        if (conversaId == null || !mensagem.trim()) return;
        setOcupado('mensagem');
        try {
            await chatwootPortalApi.enviar(conversaId, mensagem.trim());
            setMensagemEnviada(true);
            toast.success('Mensagem enviada.');
            onEnviado();
        } catch (e) {
            toast.error(erroMsg(e, 'Erro ao enviar a mensagem.'));
        } finally {
            setOcupado(null);
        }
    }

    /** Um Pix (cobv) por fatura, o mesmo da mensagem de fatura. Quem já tem Pix ativo é reaproveitado. */
    async function gerarPixTodas() {
        if (!dados || semPix.length === 0) return;
        const total = semPix.reduce((s, f) => s + f.valor, 0);
        if (!window.confirm(`Gerar o Pix de ${semPix.length} fatura(s), ${fmtMoeda(total)} no total? As cobranças são registradas no banco.`)) return;

        setOcupado('gerar');
        let falhas = 0;
        for (const f of semPix) {
            try {
                await chatwootPortalApi.gerarPix(f.id);
            } catch (e) {
                falhas++;
                toast.error(`Fatura ${fmtData(f.dataVencimento)}: ${erroMsg(e, 'não foi possível gerar o Pix.')}`);
            }
        }
        await carregar(dados.empresaId, true);
        if (falhas === 0) toast.success('Pix gerado para todas as faturas.');
        setOcupado(null);
    }

    /** Manda o Pix de cada fatura (rótulo com o vencimento + código sozinho), da mais antiga para a mais nova. */
    async function enviarPix() {
        if (conversaId == null || comPix.length === 0) return;
        setOcupado('pix');
        let enviados = 0;
        for (const f of comPix) {
            try {
                const r = await chatwootPortalApi.enviarFatura(conversaId, { duplicataId: f.id, itens: ['pix'] });
                const falha = r.resultados.find(x => !x.ok);
                if (falha) toast.error(`Fatura ${fmtData(f.dataVencimento)}: ${falha.erro || 'falhou'}`);
                else enviados++;
            } catch (e) {
                toast.error(`Fatura ${fmtData(f.dataVencimento)}: ${erroMsg(e, 'erro ao enviar o Pix.')}`);
            }
        }
        if (enviados > 0) {
            toast.success(enviados === comPix.length ? 'Pix enviado.' : `Pix enviado de ${enviados} de ${comPix.length} fatura(s).`);
            onEnviado();
        }
        setOcupado(null);
    }

    const semConversa = conversaId == null;

    return (
        <Modal show={show} onHide={fechar} centered size="lg" scrollable>
            <Modal.Header closeButton><Modal.Title>Fatura(s) atrasada(s)</Modal.Title></Modal.Header>
            <Modal.Body>
                <Form.Label>Empresa</Form.Label>
                <SelectEmpresa selected={empresaId} setSelected={aoEscolherEmpresa} />

                {carregando && <div className={styles.vazio}><Spinner size="sm" /> Carregando…</div>}

                {dados && !carregando && itens.length === 0 && (
                    <div className={styles.vazio}>Esta empresa não tem faturas em atraso nem que vençam hoje.</div>
                )}

                {dados && !carregando && itens.length > 0 && (
                    <>
                        <div className={`${styles.detalhes} mt-3`}>
                            <div className={styles.faturaEmpresa}>{dados.empresaId} - {dados.nomeFantasia || 'Sem nome'}</div>
                            <div className={styles.detalhesValores}>
                                <span><small>Faturas em atraso</small><b>{itens.length}</b></span>
                                <span><small>Total</small><b>{fmtMoeda(dados.total)}</b></span>
                                <span><small>Com Pix gerado</small><b>{comPix.length} de {itens.length}</b></span>
                            </div>
                        </div>

                        <div className="mb-3">
                            {itens.map(f => (
                                <div key={f.id} className={styles.atrasadaLinha}>
                                    <div className={styles.faturaPrincipal}>
                                        <div className={styles.faturaEmpresa}>
                                            Venc. {fmtData(f.dataVencimento)}
                                            {diasAtraso(f.dataVencimento) === 0
                                                ? <span className={`${styles.selo} ${styles.seloAmarelo}`}>Vence hoje</span>
                                                : <span className={`${styles.selo} ${styles.seloVermelho}`}>{diasAtraso(f.dataVencimento)} dia(s) em atraso</span>}
                                            <span className={`${styles.selo} ${f.temPix ? styles.seloAzul : styles.seloApagado}`}>Pix</span>
                                        </div>
                                        <div className={styles.faturaSub}>
                                            Fatura #{f.id}{f.tipo === 'Tef' ? ` · ${f.descricao || 'TEF'}` : ''}
                                        </div>
                                    </div>
                                    <div className={styles.faturaValor}>{fmtMoeda(f.valor)}</div>
                                </div>
                            ))}
                        </div>

                        <Form.Group>
                            <Form.Label>
                                Mensagem{mensagemEnviada && <span className={`${styles.selo} ${styles.seloVerde} ms-2`}>Já enviada</span>}
                            </Form.Label>
                            <Form.Control as="textarea" rows={9} value={mensagem} disabled={ocupado !== null}
                                onChange={e => setMensagem(e.target.value)} />
                            <Form.Text className="text-muted">
                                Boleto e NFS-e não são enviados. O Pix só vai quando o cliente pedir: use "Enviar Pix" depois.
                            </Form.Text>
                        </Form.Group>
                    </>
                )}

                {semConversa && (
                    <div className="text-warning mt-2">Abra uma conversa para poder enviar.</div>
                )}
            </Modal.Body>
            <Modal.Footer className="flex-wrap">
                <Button variant="outline-secondary" disabled={ocupado !== null} onClick={fechar}>Fechar</Button>
                <Button variant="outline-primary" disabled={ocupado !== null || semPix.length === 0}
                    onClick={gerarPixTodas}>
                    {ocupado === 'gerar' ? <Spinner size="sm" /> : `Gerar Pix de todas${semPix.length ? ` (${semPix.length})` : ''}`}
                </Button>
                <Button variant="primary" disabled={ocupado !== null || semConversa || comPix.length === 0}
                    onClick={enviarPix}>
                    {ocupado === 'pix' ? <Spinner size="sm" /> : `Enviar Pix${comPix.length ? ` (${comPix.length})` : ''}`}
                </Button>
                <Button variant="success" disabled={ocupado !== null || semConversa || !mensagem.trim() || itens.length === 0}
                    onClick={enviarMensagem}>
                    {ocupado === 'mensagem' ? <Spinner size="sm" /> : 'Enviar mensagem'}
                </Button>
            </Modal.Footer>
        </Modal>
    );
}
