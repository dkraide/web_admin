import { useEffect, useState } from 'react';
import { Button, Modal } from 'react-bootstrap';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faMobileScreenButton } from '@fortawesome/free-solid-svg-icons';

type EventoInstalar = Event & {
    prompt: () => Promise<void>;
    userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

// O Android dispara o evento uma vez, logo na carga: guardado fora do componente para não se perder.
let eventoGuardado: EventoInstalar | null = null;
if (typeof window !== 'undefined') {
    window.addEventListener('beforeinstallprompt', e => {
        e.preventDefault();
        eventoGuardado = e as EventoInstalar;
    });
}

/** Botão "Instalar aplicativo": só aparece no celular e quando o sistema ainda não está aberto como app. */
export default function InstalarApp({ className }: { className?: string }) {
    const [sistema, setSistema] = useState<'ios' | 'android' | null>(null);
    const [ajudaAberta, setAjudaAberta] = useState(false);

    useEffect(() => {
        const comoApp = window.matchMedia('(display-mode: standalone)').matches
            || (navigator as Navigator & { standalone?: boolean }).standalone === true;
        if (comoApp) return;
        const ua = navigator.userAgent;
        // iPad recente se identifica como Mac; a tela de toque é o que diferencia.
        if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) setSistema('ios');
        else if (/Android/.test(ua)) setSistema('android');
    }, []);

    async function instalar() {
        const evento = eventoGuardado;
        if (!evento) {
            setAjudaAberta(true);
            return;
        }
        eventoGuardado = null; // o navegador só deixa usar o evento uma vez
        await evento.prompt();
        const { outcome } = await evento.userChoice;
        if (outcome === 'accepted') setSistema(null);
    }

    if (!sistema) return null;

    return (
        <>
            <Button type="button" variant="outline-primary" className={className} onClick={instalar}>
                <FontAwesomeIcon icon={faMobileScreenButton} /> Instalar aplicativo
            </Button>
            <Modal show={ajudaAberta} onHide={() => setAjudaAberta(false)} centered>
                <Modal.Header closeButton>
                    <Modal.Title>Instalar no celular</Modal.Title>
                </Modal.Header>
                <Modal.Body>
                    {sistema === 'ios' ? (
                        <ol className="ps-3 mb-0">
                            <li>Toque no botão <b>Compartilhar</b> (quadrado com uma seta para cima). Se não aparecer, toque antes nos <b>três pontinhos</b>.</li>
                            <li>Role a lista e toque em <b>Adicionar à Tela de Início</b>.</li>
                            <li>Toque em <b>Adicionar</b>.</li>
                        </ol>
                    ) : (
                        <ol className="ps-3 mb-0">
                            <li>Toque nos <b>três pontinhos</b> do navegador.</li>
                            <li>Toque em <b>Instalar app</b> ou <b>Adicionar à tela inicial</b>.</li>
                            <li>Confirme em <b>Instalar</b>.</li>
                        </ol>
                    )}
                    <p className="text-muted small mt-3 mb-0">
                        Não achou a opção? Abra <b>admin.krdsystem.com</b> no {sistema === 'ios' ? 'Safari' : 'Chrome'} e tente de novo.
                    </p>
                </Modal.Body>
            </Modal>
        </>
    );
}
