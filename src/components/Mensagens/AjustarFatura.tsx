import { useEffect, useState } from 'react';
import { Button, Form, Spinner } from 'react-bootstrap';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faBarcode, faFileInvoice, faHandshake, faTriangleExclamation } from '@fortawesome/free-solid-svg-icons';
import { faPix } from '@fortawesome/free-brands-svg-icons';
import { toast } from 'react-toastify';
import { AxiosError } from 'axios';
import styles from './styles.module.scss';
import { chatwootPortalApi, FaturaPortal, ItemFatura, ResultadoAjusteFatura } from '@/services/chatwootPortalApi';
import { fmtData, fmtMoeda } from './formatos';

interface Props {
    fatura: FaturaPortal;
    onCancelar: () => void;
    /** Ajuste aplicado (mesmo que Pix/NFS-e tenham falhado): itens que foram atualizados e convém reenviar. */
    onAjustado: (atualizados: ItemFatura[]) => void;
}

function erroMsg(e: unknown, padrao: string) {
    const err = e as AxiosError<any>;
    const d = err.response?.data;
    return (typeof d === 'string' ? d : d?.message) || err.message || padrao;
}

/** "1.234,56" / "1234.56" / "70" -> número (ou NaN). */
function lerValor(texto: string) {
    const t = texto.trim().replace(/[R$\s]/g, '');
    if (!t) return NaN;
    const normal = t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t;
    return /^\d+(\.\d{1,2})?$/.test(normal) ? Number(normal) : NaN;
}

const hojeIso = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/**
 * Corrige valor/vencimento de uma fatura em aberto. O que já foi gerado acompanha: boleto e Pix são alterados
 * no banco; a NFS-e (se houver) é cancelada e emitida outra.
 */
export default function AjustarFatura({ fatura, onCancelar, onAjustado }: Props) {
    const vencAtual = fatura.dataVencimento.slice(0, 10);
    const [valorTexto, setValorTexto] = useState(fatura.valor.toFixed(2).replace('.', ','));
    const [venc, setVenc] = useState(vencAtual);
    const [reemitirNfse, setReemitirNfse] = useState(true);
    const [aplicando, setAplicando] = useState(false);

    useEffect(() => {
        setValorTexto(fatura.valor.toFixed(2).replace('.', ','));
        setVenc(vencAtual);
        setReemitirNfse(true);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [fatura.id]);

    const valor = lerValor(valorTexto);
    const valorValido = !Number.isNaN(valor) && valor > 0;
    const valorMudou = valorValido && Math.round(valor * 100) !== Math.round(fatura.valor * 100);
    const vencMudou = !!venc && venc !== vencAtual;
    const vencNoPassado = vencMudou && venc < hojeIso();
    // Com NFS-e emitida, mudar o valor exige reemitir: nota com o valor errado não pode ficar valendo.
    const nfseBloqueia = fatura.temNfse && valorMudou && !reemitirNfse;
    const podeAplicar = valorValido && (valorMudou || vencMudou) && !vencNoPassado && !nfseBloqueia && !aplicando;

    const novoValorFmt = valorValido ? fmtMoeda(valor) : '—';
    // Mesma regra do servidor: o repasse acompanha o valor na mesma proporção.
    const temRepasse = (fatura.valorRepasse || 0) > 0;
    const novoRepasse = temRepasse && valorMudou && fatura.valor > 0
        ? Math.min(valor, Math.round((fatura.valorRepasse * valor / fatura.valor) * 100) / 100)
        : null;
    const mudancas = [
        valorMudou && `valor ${fmtMoeda(fatura.valor)} → ${novoValorFmt}`,
        vencMudou && `vencimento ${fmtData(fatura.dataVencimento)} → ${fmtData(venc)}`,
    ].filter(Boolean).join(' e ');

    async function aplicar() {
        if (!podeAplicar) return;
        const reemitir = fatura.temNfse && reemitirNfse;
        const avisos = [
            `Alterar a fatura #${fatura.id}: ${mudancas}?`,
            fatura.temBoleto && '• O boleto será alterado no banco.',
            fatura.temPix && '• O Pix será alterado no banco.',
            reemitir && '• A NFS-e atual será CANCELADA e uma nova nota será emitida (nota fiscal de verdade).',
        ].filter(Boolean).join('\n');
        if (!window.confirm(avisos)) return;

        setAplicando(true);
        try {
            const r = await chatwootPortalApi.ajustarFatura(fatura.id, {
                valor: valorMudou ? valor : undefined,
                dataVencimento: vencMudou ? venc : undefined,
                reemitirNfse: reemitir,
            });
            mostrarResultados(r.resultados);
            onAjustado(r.resultados
                .filter(x => x.ok && (x.item === 'boleto' || x.item === 'pix' || x.item === 'nfse'))
                .map(x => x.item as ItemFatura));
        } catch (e) {
            toast.error(erroMsg(e, 'Erro ao ajustar a fatura.'), { autoClose: false });
        } finally {
            setAplicando(false);
        }
    }

    return (
        <div className={styles.ajuste}>
            <div className={styles.ajusteTitulo}>Ajustar fatura</div>
            <div className={styles.ajusteCampos}>
                <Form.Group>
                    <Form.Label>Novo valor (R$)</Form.Label>
                    <Form.Control value={valorTexto} inputMode="decimal" disabled={aplicando} autoFocus
                        isInvalid={!valorValido} onChange={e => setValorTexto(e.target.value)} />
                    <Form.Control.Feedback type="invalid">Informe um valor maior que zero.</Form.Control.Feedback>
                </Form.Group>
                <Form.Group>
                    <Form.Label>Vencimento</Form.Label>
                    <Form.Control type="date" value={venc} min={hojeIso()} disabled={aplicando}
                        isInvalid={vencNoPassado} onChange={e => setVenc(e.target.value)} />
                    <Form.Control.Feedback type="invalid">Não pode ser uma data que já passou.</Form.Control.Feedback>
                </Form.Group>
            </div>

            <div className={styles.ajusteEfeitos}>
                <small>O que acontece ao aplicar:</small>
                <ul>
                    {novoRepasse != null && (
                        <li><FontAwesomeIcon icon={faHandshake} /> <b>Repasse ao parceiro</b>: {fmtMoeda(fatura.valorRepasse)} → {fmtMoeda(novoRepasse)}
                            {' '}(acompanha o valor). Se já entrou num pagamento ao parceiro, não é alterado.</li>
                    )}
                    {fatura.temBoleto && (
                        <li><FontAwesomeIcon icon={faBarcode} /> <b>Boleto</b>: alterado no banco Inter. A linha digitável muda;
                            reenvie o PDF. Se o banco recusar, nada é alterado.</li>
                    )}
                    {fatura.temPix && (
                        <li><FontAwesomeIcon icon={faPix} /> <b>Pix</b>: alterado no banco. Se o banco não aceitar, o Pix antigo é
                            cancelado para o valor errado não poder ser pago (aí é só gerar outro).</li>
                    )}
                    {fatura.temNfse && (
                        <li>
                            <FontAwesomeIcon icon={faFileInvoice} /> <b>NFS-e</b>:
                            <Form.Check type="checkbox" id="ajuste-reemitir-nfse" className="d-inline-block ms-2"
                                disabled={aplicando} checked={reemitirNfse} onChange={e => setReemitirNfse(e.target.checked)}
                                label="cancelar a nota atual e emitir outra com os novos dados" />
                            {nfseBloqueia && (
                                <div className="text-danger small">
                                    <FontAwesomeIcon icon={faTriangleExclamation} /> A NFS-e foi emitida com {fmtMoeda(fatura.valor)}:
                                    para mudar o valor é preciso cancelar e emitir outra.
                                </div>
                            )}
                        </li>
                    )}
                    {!fatura.temBoleto && !fatura.temPix && !fatura.temNfse && novoRepasse == null && (
                        <li>Nada foi gerado ainda: só a fatura muda.</li>
                    )}
                </ul>
            </div>

            <div className={styles.ajusteBotoes}>
                <Button size="sm" variant="outline-secondary" disabled={aplicando} onClick={onCancelar}>Cancelar</Button>
                <Button size="sm" variant="primary" disabled={!podeAplicar} onClick={aplicar}>
                    {aplicando ? <><Spinner size="sm" /> Aplicando…</> : 'Aplicar ajuste'}
                </Button>
            </div>
        </div>
    );
}

function mostrarResultados(resultados: ResultadoAjusteFatura[]) {
    resultados.forEach(r => {
        if (r.ok) toast.success(r.mensagem);
        // Falha aqui pode deixar algo com o valor antigo no banco: fica na tela até a pessoa fechar.
        else toast.error(r.mensagem, { autoClose: false });
    });
}
