import { useEffect, useRef, useState } from 'react';
import { Button, Form, Modal, Spinner } from 'react-bootstrap';
import { toast } from 'react-toastify';
import { AxiosError } from 'axios';
import styles from './styles.module.scss';
import { chatwootPortalApi, FaturaPortal, TipoMensagemFatura } from '@/services/chatwootPortalApi';
import { estaVencida, fmtData, fmtMoeda } from './formatos';

interface Props {
    show: boolean;
    tipo: TipoMensagemFatura;
    /** Telefone do contato da conversa aberta: marca (e opcionalmente filtra) as empresas com esse WhatsApp. */
    telefone?: string | null;
    onClose: () => void;
    onSelecionar: (fatura: FaturaPortal) => void;
}

function erroMsg(e: unknown) {
    const err = e as AxiosError<any>;
    const d = err.response?.data;
    return (typeof d === 'string' ? d : d?.message) || err.message || 'Erro ao carregar as faturas.';
}

export default function SelecionarFatura({ show, tipo, telefone, onClose, onSelecionar }: Props) {
    const [busca, setBusca] = useState('');
    const [buscaAplicada, setBuscaAplicada] = useState('');
    const [soEsteNumero, setSoEsteNumero] = useState(false);
    const [faturas, setFaturas] = useState<FaturaPortal[]>([]);
    const [pagina, setPagina] = useState(1);
    const [temMais, setTemMais] = useState(false);
    const [carregando, setCarregando] = useState(false);
    const reqRef = useRef(0);

    // zera o estado ao abrir
    useEffect(() => {
        if (show) { setBusca(''); setBuscaAplicada(''); setSoEsteNumero(false); }
    }, [show]);

    useEffect(() => {
        const t = setTimeout(() => setBuscaAplicada(busca.trim()), 400);
        return () => clearTimeout(t);
    }, [busca]);

    async function carregar(p: number) {
        const req = ++reqRef.current;
        setCarregando(true);
        try {
            const r = await chatwootPortalApi.faturas({
                q: buscaAplicada, telefone: telefone || undefined, soEsteNumero, pagina: p,
            });
            if (req !== reqRef.current) return; // chegou depois de uma busca mais nova
            setFaturas(atuais => (p === 1 ? r.itens : [...atuais, ...r.itens]));
            setPagina(p);
            setTemMais(r.temMais);
        } catch (e) {
            if (req === reqRef.current) toast.error(erroMsg(e));
        } finally {
            if (req === reqRef.current) setCarregando(false);
        }
    }

    useEffect(() => {
        if (show) carregar(1);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [show, buscaAplicada, soEsteNumero]);

    return (
        <Modal show={show} onHide={onClose} centered size="lg" scrollable>
            <Modal.Header closeButton>
                <Modal.Title>{tipo === 'nova' ? 'Nova fatura' : 'Reenvio de fatura'}: escolha a fatura</Modal.Title>
            </Modal.Header>

            <div className={styles.faturaBusca}>
                <Form.Control autoFocus placeholder="Buscar por id da empresa, nome fantasia ou usuário dono"
                    value={busca} onChange={e => setBusca(e.target.value)} />
                {telefone && (
                    <Form.Check className="mt-2" type="checkbox" id="so-este-numero"
                        label="Somente empresas com o WhatsApp desta conversa"
                        checked={soEsteNumero} onChange={e => setSoEsteNumero(e.target.checked)} />
                )}
            </div>

            <Modal.Body className="p-0">
                {faturas.map(f => {
                    const vencida = estaVencida(f);
                    return (
                        <div key={f.id} role="button" tabIndex={0} className={styles.faturaLinha}
                            onClick={() => onSelecionar(f)}
                            onKeyDown={e => { if (e.key === 'Enter') onSelecionar(f); }}>
                            <div className={styles.faturaPrincipal}>
                                <div className={styles.faturaEmpresa}>
                                    {f.empresaId} - {f.nomeFantasia || 'Sem nome'}
                                    {f.mesmoNumero && <span className={`${styles.selo} ${styles.seloVerde}`}>Deste número</span>}
                                </div>
                                <div className={styles.faturaSub}>
                                    Dono: {f.usuarioDono || '—'} · Fatura #{f.id}
                                    {f.tipo === 'Tef' ? ` · ${f.descricao || 'TEF'}` : ''}
                                </div>
                                <div className={styles.faturaSelos}>
                                    {f.isCancelado && <span className={`${styles.selo} ${styles.seloCinza}`}>Cancelada</span>}
                                    {f.isPago && <span className={`${styles.selo} ${styles.seloVerde}`}>Paga</span>}
                                    {vencida && <span className={`${styles.selo} ${styles.seloVermelho}`}>Vencida</span>}
                                    <span className={`${styles.selo} ${f.temBoleto ? styles.seloAzul : styles.seloApagado}`}>Boleto</span>
                                    <span className={`${styles.selo} ${f.temNfse ? styles.seloAzul : styles.seloApagado}`}>NFS-e</span>
                                    <span className={`${styles.selo} ${f.temPix ? styles.seloAzul : styles.seloApagado}`}>Pix</span>
                                </div>
                            </div>
                            <div className={styles.faturaValores}>
                                <div className={styles.faturaValor}>{fmtMoeda(f.valor)}</div>
                                <div className={styles.faturaSub}>Venc. {fmtData(f.dataVencimento)}</div>
                                <div className={styles.faturaSub}>Emitida {fmtData(f.dataEmissao)}</div>
                            </div>
                        </div>
                    );
                })}

                {carregando && <div className={styles.vazio}><Spinner size="sm" /> Carregando…</div>}
                {!carregando && faturas.length === 0 && <div className={styles.vazio}>Nenhuma fatura encontrada.</div>}
                {!carregando && temMais && (
                    <div className={styles.vazio}>
                        <Button size="sm" variant="outline-secondary" onClick={() => carregar(pagina + 1)}>Carregar mais</Button>
                    </div>
                )}
            </Modal.Body>
        </Modal>
    );
}
