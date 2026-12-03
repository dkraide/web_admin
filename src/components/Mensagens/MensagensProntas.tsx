import { Modal } from 'react-bootstrap';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faFileInvoiceDollar, faRotateRight, faTriangleExclamation } from '@fortawesome/free-solid-svg-icons';
import styles from './styles.module.scss';
import { TipoMensagemFatura } from '@/services/chatwootPortalApi';

interface Props {
    show: boolean;
    onClose: () => void;
    onEscolher: (tipo: TipoMensagemFatura) => void;
    onAtrasadas: () => void;
}

/** Lista de mensagens prontas. Hoje só as de fatura; novas entram aqui como mais um item. */
export default function MensagensProntas({ show, onClose, onEscolher, onAtrasadas }: Props) {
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
                <button type="button" className={styles.pronta} onClick={onAtrasadas}>
                    <FontAwesomeIcon icon={faTriangleExclamation} />
                    <span>
                        <b>Fatura(s) atrasada(s)</b>
                        <small>Cobra as faturas vencidas de uma empresa. O Pix é enviado só quando o cliente pedir.</small>
                    </span>
                </button>
            </Modal.Body>
        </Modal>
    );
}
