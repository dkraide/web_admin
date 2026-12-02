import { Modal } from 'react-bootstrap';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faFileInvoiceDollar, faRotateRight } from '@fortawesome/free-solid-svg-icons';
import styles from './styles.module.scss';
import { TipoMensagemFatura } from '@/services/chatwootPortalApi';

interface Props {
    show: boolean;
    onClose: () => void;
    onEscolher: (tipo: TipoMensagemFatura) => void;
}

/** Lista de mensagens prontas. Hoje só as de fatura; novas entram aqui como mais um item. */
export default function MensagensProntas({ show, onClose, onEscolher }: Props) {
    return (
        <Modal show={show} onHide={onClose} centered>
            <Modal.Header closeButton><Modal.Title>Mensagens prontas</Modal.Title></Modal.Header>
            <Modal.Body className={styles.prontasLista}>
                <button type="button" className={styles.pronta} onClick={() => onEscolher('nova')}>
                    <FontAwesomeIcon icon={faFileInvoiceDollar} />
                    <span>
                        <b>Nova fatura</b>
                        <small>Avisa que a fatura está disponível e envia boleto, Pix e NFS-e.</small>
                    </span>
                </button>
                <button type="button" className={styles.pronta} onClick={() => onEscolher('reenvio')}>
                    <FontAwesomeIcon icon={faRotateRight} />
                    <span>
                        <b>Reenvio de fatura</b>
                        <small>Reenvia a fatura (o texto muda se estiver em atraso).</small>
                    </span>
                </button>
            </Modal.Body>
        </Modal>
    );
}
