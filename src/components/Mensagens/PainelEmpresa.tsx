import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Button, Offcanvas, Spinner, Badge } from 'react-bootstrap';
import { toast } from 'react-toastify';
import { chatwootPortalApi, EmpresaResumo } from '@/services/chatwootPortalApi';

const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const dia = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('pt-BR') : '—');
const cpf = (v: string) => {
    const d = v.replace(/\D/g, '');
    return d.length === 11 ? d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4') : v;
};

interface Props {
    show: boolean;
    empresaId: number | null;
    onClose: () => void;
    onCobrar: () => void;
    onTrocar: () => void;
}

/** Painel lateral com o que a equipe precisa saber da empresa enquanto conversa: cadastro, financeiro e contatos. */
export default function PainelEmpresa({ show, empresaId, onClose, onCobrar, onTrocar }: Props) {
    const [dados, setDados] = useState<EmpresaResumo | null>(null);
    const [carregando, setCarregando] = useState(false);

    useEffect(() => {
        if (!show || !empresaId) return;
        let cancelado = false;
        setDados(null);
        setCarregando(true);
        chatwootPortalApi.resumoEmpresa(empresaId)
            .then(r => !cancelado && setDados(r))
            .catch(() => toast.error('Erro ao carregar os dados da empresa.'))
            .finally(() => !cancelado && setCarregando(false));
        return () => { cancelado = true; };
    }, [show, empresaId]);

    const e = dados?.empresa;
    const f = dados?.financeiro;

    return (
        <Offcanvas show={show} onHide={onClose} placement="end">
            <Offcanvas.Header closeButton>
                <Offcanvas.Title>{e?.nomeFantasia || 'Empresa'}</Offcanvas.Title>
            </Offcanvas.Header>
            <Offcanvas.Body>
                {carregando && <div className="text-center"><Spinner size="sm" /> Carregando…</div>}
                {e && f && dados && (
                    <>
                        <div className="mb-3">
                            <Badge bg={e.ativa ? 'success' : 'secondary'} className="me-1">{e.ativa ? 'Ativa' : 'Inativa'}</Badge>
                            <Badge bg="light" text="dark">{e.plano}</Badge>
                            <div className="small text-muted mt-2">{e.razaoSocial}</div>
                            <div className="small">{e.cnpj}</div>
                            <div className="small">{[e.cidade, e.uf].filter(Boolean).join(' / ')}</div>
                            {e.email && <div className="small">{e.email}</div>}
                            {e.usuarioDono && (
                                <div className="small mt-2">
                                    Usuário: <strong>{e.usuarioDono}</strong>
                                    {e.usuarioDonoNome && <div className="text-muted">{e.usuarioDonoNome}</div>}
                                    <div>CPF: {e.usuarioDonoCpf ? cpf(e.usuarioDonoCpf) : '—'}</div>
                                </div>
                            )}
                            {e.vendedor && <div className="small">Vendedor: {e.vendedor}</div>}
                        </div>

                        <h6>Financeiro</h6>
                        <div className="mb-1">Mensalidade: <strong>{brl(e.valorMensal)}</strong> (dia {e.diaCobranca})</div>
                        {f.atrasadasQtd > 0 ? (
                            <div className="text-danger mb-2">
                                {f.atrasadasQtd} fatura(s) em atraso: <strong>{brl(f.atrasadasTotal)}</strong>
                                <div className="small">Mais antiga venceu em {dia(f.maisAntigaVencimento)}</div>
                                <Button size="sm" variant="outline-danger" className="mt-1" onClick={onCobrar}>Cobrar nesta conversa</Button>
                            </div>
                        ) : (
                            <div className="text-success mb-2">Sem faturas em atraso.</div>
                        )}
                        <div className="small text-muted mb-3">Última fatura paga: {dia(f.ultimaPagaVencimento)}</div>

                        <h6>Contatos ({dados.contatos.length})</h6>
                        {dados.contatos.length === 0 && <div className="small text-muted mb-2">Nenhum contato associado ainda.</div>}
                        <ul className="list-unstyled mb-3">
                            {dados.contatos.map(c => (
                                <li key={c.id} className="small mb-1">
                                    <strong>{c.nome || c.telefone}</strong>{c.cargo ? ` · ${c.cargo}` : ''}
                                    <div className="text-muted">{c.telefone}</div>
                                </li>
                            ))}
                        </ul>

                        <div className="d-flex gap-2">
                            <Link href="/empresa" className="btn btn-sm btn-outline-secondary" target="_blank">Empresas</Link>
                            <Button size="sm" variant="outline-secondary" onClick={onTrocar}>Trocar empresa</Button>
                        </div>
                    </>
                )}
            </Offcanvas.Body>
        </Offcanvas>
    );
}
