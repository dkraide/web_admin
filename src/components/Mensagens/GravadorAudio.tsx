import { useEffect, useRef, useState } from 'react';
import { Button, Spinner } from 'react-bootstrap';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faPaperPlane, faTrash } from '@fortawesome/free-solid-svg-icons';
import { toast } from 'react-toastify';
import styles from './styles.module.scss';
import { escolherMime, fmtDuracao, mensagemErroMidia, MIMES_AUDIO, montarArquivo, pararStream } from './midia';

interface Props {
    /** Chamado com o áudio gravado quando o usuário clica em enviar. */
    onPronto: (arquivo: File) => void;
    onCancelar: () => void;
    enviando?: boolean;
}

/** Barra de gravação de voz: começa a gravar ao montar; "enviar" para e entrega o arquivo. */
export default function GravadorAudio({ onPronto, onCancelar, enviando }: Props) {
    const [segundos, setSegundos] = useState(0);
    const [pronto, setPronto] = useState(false);
    const recorderRef = useRef<MediaRecorder | null>(null);
    const streamRef = useRef<MediaStream | null>(null);
    const chunksRef = useRef<Blob[]>([]);
    const descartarRef = useRef(false);
    const mimeRef = useRef('audio/webm');
    const callbacks = useRef({ onPronto, onCancelar });
    callbacks.current = { onPronto, onCancelar };

    useEffect(() => {
        let cancelado = false;
        descartarRef.current = false;

        async function iniciar() {
            if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
                toast.error('Este navegador não suporta gravação de áudio (use HTTPS e um navegador atual).');
                callbacks.current.onCancelar();
                return;
            }
            try {
                const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
                if (cancelado) { pararStream(stream); return; }

                streamRef.current = stream;
                const mime = escolherMime(MIMES_AUDIO);
                mimeRef.current = mime || 'audio/webm';
                const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
                recorderRef.current = rec;
                chunksRef.current = [];

                rec.ondataavailable = e => { if (e.data.size > 0) chunksRef.current.push(e.data); };
                rec.onstop = () => {
                    pararStream(streamRef.current);
                    if (descartarRef.current || chunksRef.current.length === 0) return;
                    callbacks.current.onPronto(montarArquivo(chunksRef.current, rec.mimeType || mimeRef.current, 'audio'));
                };
                rec.start(250);
                setPronto(true);
            } catch (e) {
                toast.error(mensagemErroMidia(e, 'microfone'));
                callbacks.current.onCancelar();
            }
        }
        iniciar();

        return () => {
            cancelado = true;
            descartarRef.current = true;
            if (recorderRef.current && recorderRef.current.state !== 'inactive') recorderRef.current.stop();
            pararStream(streamRef.current);
        };
    }, []);

    useEffect(() => {
        if (!pronto) return;
        const t = setInterval(() => setSegundos(s => s + 1), 1000);
        return () => clearInterval(t);
    }, [pronto]);

    function enviar() {
        if (recorderRef.current && recorderRef.current.state !== 'inactive') recorderRef.current.stop();
    }

    return (
        <div className={styles.gravador}>
            <Button variant="outline-danger" title="Descartar gravação" disabled={enviando} onClick={onCancelar}>
                <FontAwesomeIcon icon={faTrash} />
            </Button>
            <div className={styles.gravadorStatus}>
                <span className={styles.gravadorPonto} />
                {pronto ? `Gravando… ${fmtDuracao(segundos)}` : 'Aguardando o microfone…'}
            </div>
            <Button variant="success" title="Enviar áudio" disabled={!pronto || enviando || segundos < 1} onClick={enviar}>
                {enviando ? <Spinner size="sm" /> : <FontAwesomeIcon icon={faPaperPlane} />}
            </Button>
        </div>
    );
}
