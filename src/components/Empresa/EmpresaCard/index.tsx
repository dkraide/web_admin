import { Form } from 'react-bootstrap';
import { format } from 'date-fns';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faPen, faAddressBook, faLock, faLockOpen } from '@fortawesome/free-solid-svg-icons';
import { faWhatsapp } from '@fortawesome/free-brands-svg-icons';
import IEmpresa from '@/interfaces/IEmpresa';
import styles from './styles.module.scss';

const brl = (n: number) => (n ?? 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const dt = (v?: Date | string) => {
    if (!v) return '-';
    const d = new Date(v);
    return d.getFullYear() > 1 ? format(d, 'dd/MM/yyyy') : '-';
};

export type ToggleTipo = 'status' | 'geraboleto' | 'geranfse' | 'enviaemail' | 'enviasms';

/** 11 dígitos viram 000.000.000-00; qualquer outra coisa volta como está. */
const fmtCpf = (v?: string) => {
    const d = (v || '').replace(/\D/g, '');
    return d.length === 11 ? d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4') : (v || '');
};

interface Props {
    empresa: IEmpresa;
    /** CPF do usuário dono (não vem na lista de empresas). */
    cpfDono?: string;
    onEdit: (id: number) => void;
    onToggle: (empresa: IEmpresa, tipo: ToggleTipo) => void;
    onConversa?: (empresa: IEmpresa) => void;
    onContatos?: (empresa: IEmpresa) => void;
}

function Field({ label, value, strong, color, wrap }: { label: string; value: React.ReactNode; strong?: boolean; color?: string; wrap?: boolean }) {
    return (
        <div className={styles.field}>
            <span className={styles.fLabel}>{label}</span>
            <span className={styles.fValue}
                style={{ fontWeight: strong ? 700 : 500, color, ...(wrap ? { whiteSpace: 'normal', wordBreak: 'break-word' } : {}) }}>{value}</span>
        </div>
    );
}

export default function EmpresaCard({ empresa, cpfDono, onEdit, onToggle, onConversa, onContatos }: Props) {
    const repasse = Math.max((empresa.valorMensal || 0) - (empresa.valorKrd || 0), 0);

    const switches: { label: string; tipo: ToggleTipo; on: boolean }[] = [
        { label: 'Gera boleto', tipo: 'geraboleto', on: empresa.geraBoleto },
        { label: 'Gera NFSe', tipo: 'geranfse', on: empresa.geraNfse },
        { label: 'Envia e-mail', tipo: 'enviaemail', on: empresa.enviaEmail },
        { label: 'Envia SMS', tipo: 'enviasms', on: empresa.enviaSms },
    ];

    return (
        <div className={styles.card}>
            {/* Coluna 1 — Ações */}
            <div className={`${styles.col} ${styles.actions}`}>
                <span className={styles.id}>#{empresa.id}</span>
                <button className={styles.editBtn} onClick={() => onEdit(empresa.id)}>
                    <FontAwesomeIcon icon={faPen} /> Editar
                </button>
                {onContatos && (
                    <button className={styles.editBtn} onClick={() => onContatos(empresa)} title="Funcionários que falam conosco">
                        <FontAwesomeIcon icon={faAddressBook} /> Contatos
                    </button>
                )}
                {onConversa && (
                    <button className={styles.chatBtn} onClick={() => onConversa(empresa)}
                        title="Iniciar conversa no WhatsApp">
                        <FontAwesomeIcon icon={faWhatsapp} /> Conversa
                    </button>
                )}
                <button
                    className={`${styles.statusBtn} ${empresa.statusPagamento ? styles.ativo : styles.bloqueado}`}
                    onClick={() => onToggle(empresa, 'status')}
                >
                    <FontAwesomeIcon icon={empresa.statusPagamento ? faLockOpen : faLock} />{' '}
                    {empresa.statusPagamento ? 'Ativo' : 'Bloqueado'}
                </button>
            </div>

            {/* Coluna 2 — Dados da empresa */}
            <div className={styles.col}>
                <div className={styles.colTitle}>Empresa</div>
                <div className={styles.nome}>{empresa.nomeFantasia}</div>
                <div className={styles.sub}>{empresa.cnpj || 'sem CNPJ'}</div>
                <Field label="Telefone" value={empresa.telefone || '-'} />
                <Field label="Usuário / CPF" wrap
                    value={`${empresa.usuarioDono || '-'} / ${cpfDono ? fmtCpf(cpfDono) : '-'}`} />
                <Field label="Supervisor" value={empresa.usuarioSupervisor || <i style={{ color: '#c00' }}>sem parceiro</i>} />
                <Field label="Versão" value={empresa.versao ?? '-'} />
            </div>

            {/* Coluna 3 — Dados de cobrança */}
            <div className={styles.col}>
                <div className={styles.colTitle}>Cobrança</div>
                <Field label="Criação" value={dt(empresa.dataCriacao)} />
                <Field label="Plano" value={<span className={styles.plano}>{empresa.plano || '-'}</span>} />
                <Field label="Início pagamento" value={dt(empresa.inicioPagamento)} />
                <Field label="Dia cobrança" value={empresa.diaCobranca || '-'} />
                <Field label="Valor mensal" value={brl(empresa.valorMensal)} strong />
                <Field label="Valor repasse" value={brl(repasse)} strong color="#1f9d5f" />
            </div>

            {/* Coluna 4 — Automações */}
            <div className={styles.col}>
                <div className={styles.colTitle}>Automações</div>
                {switches.map(s => (
                    <div key={s.tipo} className={styles.switchRow}>
                        <span>{s.label}</span>
                        <Form.Check
                            type="switch"
                            id={`sw-${empresa.id}-${s.tipo}`}
                            checked={s.on}
                            onChange={() => onToggle(empresa, s.tipo)}
                        />
                    </div>
                ))}
            </div>
        </div>
    );
}
