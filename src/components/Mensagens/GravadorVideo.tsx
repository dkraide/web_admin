import { useEffect, useRef, useState } from 'react';
import { Button, Modal } from 'react-bootstrap';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCircle, faStop, faRotateLeft, faCheck, faCameraRotate } from '@fortawesome/free-solid-svg-icons';
import { toast } from 'react-toastify';
import styles from './styles.module.scss';
import { escolherMime, fmtDuracao, mensagemErroMidia, MIMES_VIDEO, montarArquivo, pararStream } from './midia';

// ~1 Mbps x 90 s ≈ 11 MB: cabe no limite de 16 MB por arquivo do envio.
const MAX_SEGUNDOS = 90;
const BITRATE_VIDEO = 1_000_000;

interface Props {
    show: boolean;
    onClose: () => void;
    /** Recebe o vídeo gravado para entrar na lista de anexos (onde dá para escrever uma legenda). */
    onUsar: (arquivo: File) => void;
}

type Fase = 'iniciando' | 'previa' | 'gravando' | 'revisao';
type Lado = 'environment' | 'user';

export default function GravadorVideo({ show, onClose, onUsar }: Props) {
    const [fase, setFase] = useState<Fase>('iniciando');
    const [segundos, setSegundos] = useState(0);
    const [arquivo, setArquivo] = useState<File | null>(null);
    const [urlRevisao, setUrlRevisao] = useState<string | null>(null);
    const [ladoCamera, setLadoCamera] = useState<Lado>('environment');

    const videoRef = useRef<HTMLVideoElement>(null);
    const streamRef = useRef<MediaStream | null>(null);
    const recorderRef = useRef<MediaRecorder | null>(null);
    const chunksRef = useRef<Blob[]>([]);
    const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

    function limparTimer() {
        if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
    }

    function liberarCamera() {
        limparTimer();
        if (recorderRef.current && recorderRef.current.state !== 'inactive') {
            recorderRef.current.onstop = null;
            recorderRef.current.stop();
        }
        pararStream(streamRef.current);
        streamRef.current = null;
        recorderRef.current = null;
    }

    async function abrirCamera(lado: Lado = 'environment') {
        pararStream(streamRef.current);
        streamRef.current = null;
        setLadoCamera(lado);
        setFase('iniciando');
        setSegundos(0);
        setArquivo(null);
        if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
            toast.error('Este navegador não suporta gravação de vídeo (use HTTPS e um navegador atual).');
            onClose();
            return;
        }
        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                // Resolução moderada já na origem: menos bytes para subir pela rede do celular
                // (o servidor ainda recomprime para caber no limite do WhatsApp).
                // 'ideal' (e não 'exact'): no celular abre a traseira; no PC, sem traseira, usa a webcam.
                video: { facingMode: { ideal: lado }, width: { ideal: 960 }, height: { ideal: 540 } },
                audio: true,
            });
            streamRef.current = stream;
            setFase('previa');
        } catch (e) {
            toast.error(mensagemErroMidia(e, 'câmera'));
            onClose();
        }
    }

    // abre/fecha a câmera junto com o modal
    useEffect(() => {
        if (show) abrirCamera();
        else liberarCamera();
        return liberarCamera;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [show]);

    // liga o stream ao <video> de prévia quando ele aparece
    useEffect(() => {
        if (fase === 'previa' || fase === 'gravando') {
            const el = videoRef.current;
            if (el && streamRef.current && el.srcObject !== streamRef.current) {
                el.srcObject = streamRef.current;
                el.play().catch(() => { /* autoplay já cobre */ });
            }
        }
    }, [fase]);

    // URL do vídeo gravado para revisão (revogada ao trocar)
    useEffect(() => {
        if (!arquivo) { setUrlRevisao(null); return; }
        const url = URL.createObjectURL(arquivo);
        setUrlRevisao(url);
        return () => URL.revokeObjectURL(url);
    }, [arquivo]);

    function gravar() {
        const stream = streamRef.current;
        if (!stream) return;
        const mime = escolherMime(MIMES_VIDEO);
        const rec = new MediaRecorder(stream, {
            ...(mime ? { mimeType: mime } : {}),
            videoBitsPerSecond: BITRATE_VIDEO,
        });
        chunksRef.current = [];
        rec.ondataavailable = e => { if (e.data.size > 0) chunksRef.current.push(e.data); };
        rec.onstop = () => {
            limparTimer();
            if (chunksRef.current.length === 0) { setFase('previa'); return; }
            setArquivo(montarArquivo(chunksRef.current, rec.mimeType || mime || 'video/webm', 'video'));
            setFase('revisao');
        };
        recorderRef.current = rec;
        rec.start(500);
        setSegundos(0);
        setFase('gravando');
        timerRef.current = setInterval(() => {
            setSegundos(s => {
                if (s + 1 >= MAX_SEGUNDOS) pararGravacao();
                return s + 1;
            });
        }, 1000);
    }

    function pararGravacao() {
        if (recorderRef.current && recorderRef.current.state !== 'inactive') recorderRef.current.stop();
    }

    function regravar() {
        setArquivo(null);
        setFase('previa');
    }

    function usar() {
        if (arquivo) onUsar(arquivo);
        onClose();
    }

    return (
        <Modal show={show} onHide={onClose} centered size="lg" backdrop="static">
            <Modal.Header closeButton><Modal.Title>Gravar vídeo</Modal.Title></Modal.Header>
            <Modal.Body className={styles.videoCorpo}>
                {fase === 'iniciando' && <div className={styles.vazio}>Aguardando a câmera…</div>}
                {(fase === 'previa' || fase === 'gravando') && (
                    <div className={styles.videoCaixa}>
                        <video ref={videoRef} muted playsInline />
                        {fase === 'gravando' && (
                            <span className={styles.videoTempo}>
                                <span className={styles.gravadorPonto} /> {fmtDuracao(segundos)} / {fmtDuracao(MAX_SEGUNDOS)}
                            </span>
                        )}
                    </div>
                )}
                {fase === 'revisao' && urlRevisao && (
                    <div className={styles.videoCaixa}>
                        <video src={urlRevisao} controls playsInline />
                    </div>
                )}
            </Modal.Body>
            <Modal.Footer>
                {fase === 'previa' && (
                    <>
                        <Button variant="outline-secondary" title="Trocar câmera"
                            onClick={() => abrirCamera(ladoCamera === 'environment' ? 'user' : 'environment')}>
                            <FontAwesomeIcon icon={faCameraRotate} /> Virar
                        </Button>
                        <Button variant="danger" onClick={gravar}><FontAwesomeIcon icon={faCircle} /> Gravar</Button>
                    </>
                )}
                {fase === 'gravando' && (
                    <Button variant="dark" onClick={pararGravacao}><FontAwesomeIcon icon={faStop} /> Parar</Button>
                )}
                {fase === 'revisao' && (
                    <>
                        <Button variant="outline-secondary" onClick={regravar}><FontAwesomeIcon icon={faRotateLeft} /> Regravar</Button>
                        <Button variant="success" onClick={usar}><FontAwesomeIcon icon={faCheck} /> Usar vídeo</Button>
                    </>
                )}
                {fase !== 'revisao' && <Button variant="secondary" onClick={onClose}>Cancelar</Button>}
            </Modal.Footer>
        </Modal>
    );
}
