import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/router';
import { AxiosError } from 'axios';
import { toast } from 'react-toastify';
import { Button, Collapse, Form, Modal, Spinner } from 'react-bootstrap';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faPaperPlane, faPlus, faCheck, faRotateLeft, faPaperclip, faXmark, faMicrophone, faVideo, faSliders, faArrowLeft, faKey, faBuilding, faBolt, faEnvelope, faShare, faUsers, faLock, faTicket, faRobot } from '@fortawesome/free-solid-svg-icons';
import styles from './styles.module.scss';
import dynamic from 'next/dynamic';

const EmojiPicker = dynamic(() => import('emoji-picker-react'), { ssr: false });
import { canSSRAuth } from '@/utils/CanSSRAuth';
import NovaConversa from '@/components/Mensagens/NovaConversa';
import GravadorAudio from '@/components/Mensagens/GravadorAudio';
import GravadorVideo from '@/components/Mensagens/GravadorVideo';
import MensagensProntas from '@/components/Mensagens/MensagensProntas';
import SelecionarFatura from '@/components/Mensagens/SelecionarFatura';
import SelecionarAnexoFatura from '@/components/Mensagens/SelecionarAnexoFatura';
import FaturasAtrasadas from '@/components/Mensagens/FaturasAtrasadas';
import MeuTokenChatwoot from '@/components/Mensagens/MeuTokenChatwoot';
import AssociarEmpresa from '@/components/Mensagens/AssociarEmpresa';
import PainelEmpresa from '@/components/Mensagens/PainelEmpresa';
import ModelosMensagem from '@/components/Mensagens/ModelosMensagem';
import TransferirConversa from '@/components/Mensagens/TransferirConversa';
import ChatEquipe from '@/components/Mensagens/ChatEquipe';
import CriarAtendimento from '@/components/Mensagens/CriarAtendimento';
import AutomacaoMensagens from '@/components/Mensagens/AutomacaoMensagens';
import { equipeChatApi } from '@/services/equipeChatApi';
import {
    chatwootPortalApi,
    EmpresaVinculo,
    ChatwootConversa,
    ChatwootInbox,
    ChatwootMensagem,
    FaturaPortal,
    TipoMensagemFatura,
} from '@/services/chatwootPortalApi';

const POLL_CONVERSAS_MS = 8000;
const POLL_MENSAGENS_MS = 4000;
const TAMANHO_PAGINA = 25;
const MAX_ARQUIVOS = 5;
// Limite de ENTRADA (igual ao do backend). O servidor comprime vídeo/áudio e só então
// confere os 16 MB que o WhatsApp aceita, por isso um vídeo cru do celular ainda passa aqui.
const MAX_MB_ARQUIVO = 90;

const STATUS_CONVERSA: Record<string, { texto: string; classe: string }> = {
    open: { texto: 'Aberta', classe: styles.statusAberta },
    resolved: { texto: 'Resolvida', classe: styles.statusResolvida },
    pending: { texto: 'Pendente', classe: styles.statusEspera },
    snoozed: { texto: 'Adiada', classe: styles.statusEspera },
};

function fmtTamanho(bytes: number) {
    return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function erroMsg(e: unknown, padrao: string) {
    const err = e as AxiosError<any>;
    const d = err.response?.data;
    // erro de validação do ASP.NET: { errors: { campo: ["mensagem"] }, title }
    const validacao = d?.errors ? (Object.values(d.errors).flat()[0] as string | undefined) : undefined;
    return (typeof d === 'string' ? d : d?.message) || validacao || d?.title || err.message || padrao;
}

function fmtHora(unix: number) {
    if (!unix) return '';
    const d = new Date(unix * 1000);
    const hoje = new Date();
    if (d.toDateString() === hoje.toDateString())
        return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
}

function fmtDataHora(unix: number) {
    return new Date(unix * 1000).toLocaleString('pt-BR', {
        day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
    });
}

function mesclarMensagens(atuais: ChatwootMensagem[], novas: ChatwootMensagem[]) {
    const mapa = new Map<number, ChatwootMensagem>();
    atuais.forEach(m => mapa.set(m.id, m));
    novas.forEach(m => mapa.set(m.id, m));
    return Array.from(mapa.values()).sort((a, b) => a.criadaEm - b.criadaEm || a.id - b.id);
}

function nomeContato(c: ChatwootConversa) {
    return c.contato?.nome || c.contato?.telefone || `Conversa #${c.id}`;
}

function Avatar({ conversa }: { conversa: ChatwootConversa }) {
    const nome = nomeContato(conversa);
    return (
        <div className={styles.avatar}>
            {conversa.contato?.avatar
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={conversa.contato.avatar} alt={nome} />
                : nome.replace(/[^\p{L}\p{N}]/gu, '').charAt(0).toUpperCase() || '?'}
        </div>
    );
}

function Anexo({ a, onImagem }: { a: ChatwootMensagem['anexos'][number]; onImagem: (url: string) => void }) {
    if (!a.url) return null;
    if (a.tipo === 'image')
        // Abre ampliada aqui mesmo (modal), sem mandar para outra aba.
        // eslint-disable-next-line @next/next/no-img-element
        return <img src={a.miniatura || a.url} alt="Imagem" style={{ cursor: 'zoom-in' }} onClick={() => onImagem(a.url!)} />;
    if (a.tipo === 'audio') return <audio controls src={a.url} />;
    if (a.tipo === 'video') return <video controls src={a.url} />;
    return <a href={a.url} target="_blank" rel="noreferrer">📎 Arquivo{a.extensao ? ` (.${a.extensao})` : ''}</a>;
}

export default function Mensagens() {
    const router = useRouter();
    // ── lista de conversas ────────────────────────────────
    const [status, setStatus] = useState('open');
    const [atendente, setAtendente] = useState('all');
    const [inboxId, setInboxId] = useState<number | undefined>();
    const [busca, setBusca] = useState('');
    const [buscaAplicada, setBuscaAplicada] = useState('');
    const [inboxes, setInboxes] = useState<ChatwootInbox[]>([]);
    const [conversas, setConversas] = useState<ChatwootConversa[]>([]);
    const [pagina, setPagina] = useState(1);
    const [temMais, setTemMais] = useState(false);
    const [carregandoLista, setCarregandoLista] = useState(true);

    // Altura = tudo o que sobra da tela abaixo do ponto onde o container começa, encostando no fim da janela
    // (navbar, margens e a barra do navegador do celular variam; chutar um valor em CSS deixa sobra).
    const containerRef = useRef<HTMLDivElement>(null);
    useEffect(() => {
        function ajustarAltura() {
            const el = containerRef.current;
            if (!el) return;
            const topo = el.getBoundingClientRect().top + window.scrollY;
            el.style.height = `${Math.max(420, Math.floor(window.innerHeight - topo))}px`;
        }
        ajustarAltura();
        window.addEventListener('resize', ajustarAltura);
        window.addEventListener('orientationchange', ajustarAltura);
        return () => {
            window.removeEventListener('resize', ajustarAltura);
            window.removeEventListener('orientationchange', ajustarAltura);
        };
    }, []);

    // Filtros recolhidos por padrão (ocupam muito espaço, principalmente no celular).
    // O selo no botão conta quantos filtros diferem do padrão.
    const [filtrosAbertos, setFiltrosAbertos] = useState(false);
    const filtrosAtivos = (status !== 'open' ? 1 : 0) + (atendente !== 'all' ? 1 : 0) + (inboxId ? 1 : 0);

    // ── conversa aberta ───────────────────────────────────
    const [selecionadaId, setSelecionadaId] = useState<number | null>(null);
    const [mensagens, setMensagens] = useState<ChatwootMensagem[]>([]);
    const [carregandoMsgs, setCarregandoMsgs] = useState(false);
    const [temMaisAntigas, setTemMaisAntigas] = useState(false);
    const [carregandoAntigas, setCarregandoAntigas] = useState(false);
    const [textoResposta, setTextoResposta] = useState('');
    // Nota privada tem rascunho próprio: assim um recado da equipe nunca vai parar na resposta ao cliente.
    const [modoNota, setModoNota] = useState(false);
    const [textoNota, setTextoNota] = useState('');
    const texto = modoNota ? textoNota : textoResposta;
    const setTexto = modoNota ? setTextoNota : setTextoResposta;
    const [enviando, setEnviando] = useState(false);
    const [arquivos, setArquivos] = useState<File[]>([]);
    const inputArquivoRef = useRef<HTMLInputElement>(null);
    // mensagens prontas: lista -> escolha da fatura -> escolha dos anexos
    const [prontasAberto, setProntasAberto] = useState(false);
    const [tipoPronta, setTipoPronta] = useState<TipoMensagemFatura>('nova');
    const [seletorFaturaAberto, setSeletorFaturaAberto] = useState(false);
    const [faturaEscolhida, setFaturaEscolhida] = useState<FaturaPortal | null>(null);
    const [anexoFaturaAberto, setAnexoFaturaAberto] = useState(false);
    const [atrasadasAberto, setAtrasadasAberto] = useState(false);
    const [gravandoAudio, setGravandoAudio] = useState(false);
    const [gravandoVideo, setGravandoVideo] = useState(false);

    // ── empresa da conversa ───────────────────────────────
    const [painelEmpresaAberto, setPainelEmpresaAberto] = useState(false);
    const [associarAberto, setAssociarAberto] = useState(false);
    const [modelosAberto, setModelosAberto] = useState(false);
    const [transferirAberto, setTransferirAberto] = useState(false);
    const [atendimentoAberto, setAtendimentoAberto] = useState(false);

    // ── chat privado da equipe ────────────────────────────
    const [equipeAberto, setEquipeAberto] = useState(false);
    const [equipeUsuario, setEquipeUsuario] = useState<string | null>(null);
    const [equipeNaoLidas, setEquipeNaoLidas] = useState(0);
    useEffect(() => {
        const buscar = () => equipeChatApi.naoLidas().then(setEquipeNaoLidas).catch(() => { /* polling silencioso */ });
        buscar();
        const t = setInterval(buscar, POLL_CONVERSAS_MS);
        return () => clearInterval(t);
    }, [equipeAberto]);

    /** Vale para todas as conversas do mesmo contato (a lista e a aberta atualizam juntas). */
    function aoAssociarEmpresa(contatoId: number, vinculo: EmpresaVinculo | null) {
        setConversas(atuais => atuais.map(c => c.contato?.id === contatoId ? { ...c, empresa: vinculo } : c));
    }

    // ── nova conversa ─────────────────────────────────────
    const [novaAberta, setNovaAberta] = useState(false);
    const [tokenAberto, setTokenAberto] = useState(false);
    const [automacaoAberta, setAutomacaoAberta] = useState(false);
    const [imagemAberta, setImagemAberta] = useState<string | null>(null);
    // zoom da imagem ampliada: duplo clique (ou duplo toque) alterna; ampliada, rola para ver os cantos
    const [zoom, setZoom] = useState(false);
    const zoomAreaRef = useRef<HTMLDivElement>(null);
    const ultimoCliqueRef = useRef(0);

    function abrirImagem(url: string) {
        setZoom(false);
        setImagemAberta(url);
    }

    function cliqueNaImagem(e: React.MouseEvent<HTMLImageElement>) {
        const agora = Date.now();
        const duplo = agora - ultimoCliqueRef.current < 320;
        ultimoCliqueRef.current = duplo ? 0 : agora;
        if (!duplo) return;

        const img = e.currentTarget;
        const r = img.getBoundingClientRect();
        // ponto clicado, em fração da imagem: ao ampliar, ele fica no centro da área visível
        const fx = r.width ? (e.clientX - r.left) / r.width : 0.5;
        const fy = r.height ? (e.clientY - r.top) / r.height : 0.5;
        const ampliar = !zoom;
        setZoom(ampliar);
        requestAnimationFrame(() => {
            const area = zoomAreaRef.current;
            if (!area) return;
            if (ampliar) {
                area.scrollLeft = fx * area.scrollWidth - area.clientWidth / 2;
                area.scrollTop = fy * area.scrollHeight - area.clientHeight / 2;
            } else {
                area.scrollLeft = 0;
                area.scrollTop = 0;
            }
        });
    }

    // campo de texto de uma linha que cresce com o conteúdo (até ~5 linhas)
    const campoTextoRef = useRef<HTMLTextAreaElement>(null);
    useEffect(() => {
        const el = campoTextoRef.current;
        if (!el) return;
        el.style.height = 'auto';
        el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
    }, [texto, selecionadaId, gravandoAudio]);

    // ao abrir uma conversa, já foca no campo de mensagem
    useEffect(() => {
        if (selecionadaId === null) return;
        const t = setTimeout(() => campoTextoRef.current?.focus(), 50);
        return () => clearTimeout(t);
    }, [selecionadaId]);

    const [emojisAberto, setEmojisAberto] = useState(false);
    const emojiWrapRef = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (!emojisAberto) return;
        function fora(e: MouseEvent | TouchEvent) {
            if (!emojiWrapRef.current?.contains(e.target as Node)) setEmojisAberto(false);
        }
        document.addEventListener('mousedown', fora);
        document.addEventListener('touchstart', fora);
        return () => {
            document.removeEventListener('mousedown', fora);
            document.removeEventListener('touchstart', fora);
        };
    }, [emojisAberto]);
    function inserirEmoji(emoji: string) {
        const el = campoTextoRef.current;
        const ini = el?.selectionStart ?? texto.length;
        const fim = el?.selectionEnd ?? texto.length;
        setTexto(texto.slice(0, ini) + emoji + texto.slice(fim));
        requestAnimationFrame(() => {
            el?.focus();
            el?.setSelectionRange(ini + emoji.length, ini + emoji.length);
        });
    }

    // miniaturas das imagens pendentes (revogadas ao trocar a lista, para não vazar memória)
    const [previews, setPreviews] = useState<string[]>([]);
    useEffect(() => {
        const urls = arquivos.map(f => (f.type.startsWith('image/') ? URL.createObjectURL(f) : ''));
        setPreviews(urls);
        return () => urls.forEach(u => u && URL.revokeObjectURL(u));
    }, [arquivos]);

    const selecionadaRef = useRef<number | null>(null);
    const fimRef = useRef<HTMLDivElement>(null);
    const rolarParaFim = useRef(true);
    selecionadaRef.current = selecionadaId;

    const selecionada = useMemo(
        () => conversas.find(c => c.id === selecionadaId) || null,
        [conversas, selecionadaId]);

    // ── inboxes ───────────────────────────────────────────
    useEffect(() => {
        chatwootPortalApi.inboxes()
            .then(r => {
                setInboxes(r.inboxes);
            })
            .catch(e => toast.error(erroMsg(e, 'Erro ao carregar as caixas de entrada.')));
    }, []);

    // ── busca com debounce ────────────────────────────────
    useEffect(() => {
        const t = setTimeout(() => setBuscaAplicada(busca.trim()), 500);
        return () => clearTimeout(t);
    }, [busca]);

    // ── lista: primeira página (e polling) ────────────────
    const carregarPrimeiraPagina = useCallback(async (silencioso: boolean) => {
        if (!silencioso) setCarregandoLista(true);
        try {
            const r = await chatwootPortalApi.conversas({ status, inboxId, atendente, q: buscaAplicada, pagina: 1 });
            setConversas(atuais => {
                if (!silencioso) return r.itens;
                // mantém o que já foi paginado e atualiza o que veio de novo
                const mapa = new Map<number, ChatwootConversa>();
                atuais.forEach(c => mapa.set(c.id, c));
                r.itens.forEach(c => mapa.set(c.id, c));
                return Array.from(mapa.values()).sort((a, b) => b.ultimaAtividadeEm - a.ultimaAtividadeEm);
            });
            if (!silencioso) { setPagina(1); setTemMais(r.itens.length >= TAMANHO_PAGINA); }
        } catch (e) {
            // lista vazia no erro: senão ficariam as conversas do filtro anterior
            if (!silencioso) { setConversas([]); setTemMais(false); toast.error(erroMsg(e, 'Erro ao carregar as conversas.')); }
        } finally {
            if (!silencioso) setCarregandoLista(false);
        }
    }, [status, inboxId, atendente, buscaAplicada]);

    useEffect(() => { carregarPrimeiraPagina(false); }, [carregarPrimeiraPagina]);

    useEffect(() => {
        const t = setInterval(() => carregarPrimeiraPagina(true), POLL_CONVERSAS_MS);
        return () => clearInterval(t);
    }, [carregarPrimeiraPagina]);

    async function carregarMais() {
        const proxima = pagina + 1;
        try {
            const r = await chatwootPortalApi.conversas({ status, inboxId, atendente, q: buscaAplicada, pagina: proxima });
            setConversas(atuais => {
                const ids = new Set(atuais.map(c => c.id));
                return [...atuais, ...r.itens.filter(c => !ids.has(c.id))];
            });
            setPagina(proxima);
            setTemMais(r.itens.length >= TAMANHO_PAGINA);
        } catch (e) {
            toast.error(erroMsg(e, 'Erro ao carregar mais conversas.'));
        }
    }

    // ── mensagens da conversa aberta ──────────────────────
    useEffect(() => {
        setMensagens([]);
        setTemMaisAntigas(false);
        setArquivos([]);
        setModoNota(false);
        setTextoNota('');
        setGravandoAudio(false);
        setGravandoVideo(false);
        setProntasAberto(false);
        setSeletorFaturaAberto(false);
        setAnexoFaturaAberto(false);
        setAtendimentoAberto(false);
        if (selecionadaId == null) return;

        let cancelado = false;
        rolarParaFim.current = true;
        setCarregandoMsgs(true);
        chatwootPortalApi.mensagens(selecionadaId)
            .then(msgs => {
                if (cancelado) return;
                setMensagens(msgs);
                setTemMaisAntigas(msgs.length >= 20);
            })
            .catch(e => toast.error(erroMsg(e, 'Erro ao carregar as mensagens.')))
            .finally(() => !cancelado && setCarregandoMsgs(false));
        chatwootPortalApi.marcarLida(selecionadaId).catch(() => { /* não crítico */ });

        const t = setInterval(() => {
            chatwootPortalApi.mensagens(selecionadaId)
                .then(msgs => {
                    if (selecionadaRef.current !== selecionadaId) return;
                    setMensagens(atuais => {
                        const chegouRecebida = msgs.some(m => m.tipo === 0 && !atuais.some(a => a.id === m.id));
                        if (chegouRecebida) chatwootPortalApi.marcarLida(selecionadaId).catch(() => { });
                        return mesclarMensagens(atuais, msgs);
                    });
                })
                .catch(() => { /* polling silencioso */ });
        }, POLL_MENSAGENS_MS);

        return () => { cancelado = true; clearInterval(t); };
    }, [selecionadaId]);

    // rola para o fim quando chegam mensagens novas (ou ao abrir a conversa)
    const ultimaMsgId = mensagens.length ? mensagens[mensagens.length - 1].id : 0;
    useEffect(() => {
        if (rolarParaFim.current) fimRef.current?.scrollIntoView({ block: 'end' });
    }, [ultimaMsgId, carregandoMsgs]);

    function aoRolar(e: React.UIEvent<HTMLDivElement>) {
        const el = e.currentTarget;
        rolarParaFim.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    }

    async function carregarAntigas() {
        if (selecionadaId == null || !mensagens.length) return;
        setCarregandoAntigas(true);
        rolarParaFim.current = false;
        try {
            const antigas = await chatwootPortalApi.mensagens(selecionadaId, mensagens[0].id);
            setMensagens(atuais => mesclarMensagens(atuais, antigas));
            setTemMaisAntigas(antigas.length >= 20);
        } catch (e) {
            toast.error(erroMsg(e, 'Erro ao carregar mensagens anteriores.'));
        } finally {
            setCarregandoAntigas(false);
        }
    }

    // ── ações ─────────────────────────────────────────────
    function abrirConversa(c: ChatwootConversa) {
        setSelecionadaId(c.id);
        setConversas(atuais => atuais.map(x => x.id === c.id ? { ...x, naoLidas: 0 } : x));
    }

    /** Devolve a conversa para a fila de não lidas e a fecha (aberta, ela voltaria a ser marcada como lida). */
    async function marcarNaoLida() {
        if (!selecionada) return;
        const id = selecionada.id;
        setSelecionadaId(null);
        try {
            await chatwootPortalApi.marcarNaoLida(id);
            setConversas(atuais => atuais.map(x => x.id === id ? { ...x, naoLidas: x.naoLidas || 1 } : x));
            toast.success('Conversa marcada como não lida.');
        } catch (e) {
            toast.error(erroMsg(e, 'Erro ao marcar como não lida.'));
        }
    }

    /** Fecha a conversa transferida; se um filtro de atendente estiver ativo, o polling a traz de volta se ainda couber. */
    function aoTransferir(conversaId: number) {
        setTransferirAberto(false);
        setSelecionadaId(null);
        if (atendente !== 'all') setConversas(atuais => atuais.filter(c => c.id !== conversaId));
        carregarPrimeiraPagina(true);
    }

    function adicionarArquivos(novos: File[]) {
        if (!novos.length) return;
        const grande = novos.find(f => f.size > MAX_MB_ARQUIVO * 1024 * 1024);
        if (grande) {
            toast.warn(`“${grande.name}” passa de ${MAX_MB_ARQUIVO} MB.`);
            novos = novos.filter(f => f !== grande);
        }
        setArquivos(atuais => {
            const todos = [...atuais, ...novos];
            if (todos.length > MAX_ARQUIVOS) toast.warn(`Máximo de ${MAX_ARQUIVOS} arquivos por envio.`);
            return todos.slice(0, MAX_ARQUIVOS);
        });
    }

    function aoColar(e: React.ClipboardEvent) {
        const files = Array.from(e.clipboardData.files);
        if (!files.length) return;
        e.preventDefault();
        if (modoNota) toast.warn('A nota privada é só texto.');
        else adicionarArquivos(files);
    }

    /** Depois de enviar uma fatura: traz as mensagens novas e atualiza a lista. */
    async function recarregarAposFatura() {
        if (selecionadaId == null) return;
        rolarParaFim.current = true;
        try {
            const msgs = await chatwootPortalApi.mensagens(selecionadaId);
            setMensagens(atuais => mesclarMensagens(atuais, msgs));
        } catch { /* o polling alcança */ }
        carregarPrimeiraPagina(true);
    }

    /** Envia o áudio gravado na hora (como nota de voz), sem passar pela lista de anexos. */
    async function enviarAudio(arquivo: File) {
        if (selecionadaId == null) { setGravandoAudio(false); return; }
        setEnviando(true);
        try {
            await chatwootPortalApi.enviarAnexos(selecionadaId, [arquivo], '');
            setGravandoAudio(false);
            rolarParaFim.current = true;
            const msgs = await chatwootPortalApi.mensagens(selecionadaId);
            setMensagens(atuais => mesclarMensagens(atuais, msgs));
            carregarPrimeiraPagina(true);
        } catch (e) {
            toast.error(erroMsg(e, 'Erro ao enviar o áudio.'));
            setGravandoAudio(false);
        } finally {
            setEnviando(false);
        }
    }

    async function enviar() {
        const conteudo = texto.trim();
        if ((!conteudo && arquivos.length === 0) || selecionadaId == null || enviando) return;
        setEnviando(true);
        try {
            if (modoNota) {
                await chatwootPortalApi.enviarNota(selecionadaId, conteudo);
            } else if (arquivos.length) {
                await chatwootPortalApi.enviarAnexos(selecionadaId, arquivos, conteudo);
                setArquivos([]);
            } else {
                await chatwootPortalApi.enviar(selecionadaId, conteudo);
            }
            setTexto('');
            rolarParaFim.current = true;
            const msgs = await chatwootPortalApi.mensagens(selecionadaId);
            setMensagens(atuais => mesclarMensagens(atuais, msgs));
            carregarPrimeiraPagina(true);
        } catch (e) {
            toast.error(erroMsg(e, 'Erro ao enviar a mensagem.'));
        } finally {
            setEnviando(false);
        }
    }

    /** Resposta pronta: vai direto para a conversa, sem passar pelo campo de texto (o rascunho fica como está). */
    async function enviarModelo(conteudo: string) {
        if (selecionadaId == null || !conteudo.trim() || enviando) return;
        setEnviando(true);
        try {
            await chatwootPortalApi.enviar(selecionadaId, conteudo.trim());
            rolarParaFim.current = true;
            const msgs = await chatwootPortalApi.mensagens(selecionadaId);
            setMensagens(atuais => mesclarMensagens(atuais, msgs));
            carregarPrimeiraPagina(true);
        } catch (e) {
            toast.error(erroMsg(e, 'Erro ao enviar a mensagem.'));
        } finally {
            setEnviando(false);
        }
    }

    async function alternarStatus() {
        if (!selecionada) return;
        const novo = selecionada.status === 'resolved' ? 'open' : 'resolved';
        try {
            await chatwootPortalApi.alterarStatus(selecionada.id, novo);
            setConversas(atuais => atuais.map(x => x.id === selecionada.id ? { ...x, status: novo } : x));
            toast.success(novo === 'resolved' ? 'Conversa resolvida.' : 'Conversa reaberta.');
        } catch (e) {
            toast.error(erroMsg(e, 'Erro ao alterar o status.'));
        }
    }

    /** Nova conversa enviada: mostra a conversa (pode estar fora do filtro atual, então zera os filtros). */
    async function aoCriarConversa(conversaId: number) {
        setStatus('all'); setAtendente('all'); setInboxId(undefined); setBusca('');
        await carregarPrimeiraPagina(false);
        setSelecionadaId(conversaId);
    }

    // Vindo de outra tela (ex.: /empresa -> "Conversa"): abre direto a conversa de ?conversa=ID
    useEffect(() => {
        if (!router.isReady) return;
        const id = Number(Array.isArray(router.query.conversa) ? router.query.conversa[0] : router.query.conversa);
        if (!id) return;
        router.replace('/mensagens', undefined, { shallow: true });
        aoCriarConversa(id);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [router.isReady, router.query.conversa]);

    // Clique na notificação de mensagem privada: /mensagens?equipe=ID
    useEffect(() => {
        if (!router.isReady) return;
        const id = Array.isArray(router.query.equipe) ? router.query.equipe[0] : router.query.equipe;
        if (!id) return;
        router.replace('/mensagens', undefined, { shallow: true });
        setEquipeUsuario(id);
        setEquipeAberto(true);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [router.isReady, router.query.equipe]);

    // ── render ────────────────────────────────────────────
    return (
        <div ref={containerRef} className={`${styles.container} ${selecionada ? styles.comConversa : ''}`}>
            <aside className={styles.lista}>
                <div className={styles.listaTopo}>
                    <div className={styles.listaTopoLinha}>
                        <Form.Control size="sm" placeholder="Buscar nome, telefone ou mensagem"
                            value={busca} onChange={e => setBusca(e.target.value)} />
                        <Button size="sm" variant={filtrosAbertos ? 'secondary' : 'outline-secondary'}
                            title="Filtros" aria-expanded={filtrosAbertos}
                            className={styles.botaoFiltro}
                            onClick={() => setFiltrosAbertos(v => !v)}>
                            <FontAwesomeIcon icon={faSliders} />
                            {filtrosAtivos > 0 && <span className={styles.filtroBadge}>{filtrosAtivos}</span>}
                        </Button>
                        <Button size="sm" variant="outline-secondary" title="Chat da equipe (privado)" aria-label="Chat da equipe"
                            className={styles.botaoFiltro}
                            onClick={() => { setEquipeUsuario(null); setEquipeAberto(true); }}>
                            <FontAwesomeIcon icon={faUsers} />
                            {equipeNaoLidas > 0 && <span className={styles.filtroBadge}>{equipeNaoLidas}</span>}
                        </Button>
                        <Button size="sm" variant="outline-secondary" title="Meu token do Chatwoot (remetente das mensagens)"
                            onClick={() => setTokenAberto(true)}>
                            <FontAwesomeIcon icon={faKey} />
                        </Button>
                        <Button size="sm" variant="outline-secondary" title="Mensagem automática e auto-resolver"
                            aria-label="Mensagem automática e auto-resolver" onClick={() => setAutomacaoAberta(true)}>
                            <FontAwesomeIcon icon={faRobot} />
                        </Button>
                        <Button size="sm" variant="dark" title="Nova conversa" onClick={() => setNovaAberta(true)}>
                            <FontAwesomeIcon icon={faPlus} />
                        </Button>
                    </div>
                    <Collapse in={filtrosAbertos}>
                        <div>
                            <div className={styles.filtros}>
                                <div className={styles.listaTopoLinha}>
                                    <Form.Select size="sm" value={status} onChange={e => setStatus(e.target.value)}>
                                        <option value="open">Abertas</option>
                                        <option value="pending">Pendentes</option>
                                        <option value="snoozed">Adiadas</option>
                                        <option value="resolved">Resolvidas</option>
                                        <option value="all">Todas</option>
                                    </Form.Select>
                                    <Form.Select size="sm" value={atendente} onChange={e => setAtendente(e.target.value)}>
                                        <option value="all">Todos</option>
                                        <option value="me">Minhas</option>
                                        <option value="unassigned">Sem atendente</option>
                                        <option value="assigned">Com atendente</option>
                                    </Form.Select>
                                </div>
                                {inboxes.length > 1 && (
                                    <Form.Select size="sm" value={inboxId ?? ''}
                                        onChange={e => setInboxId(e.target.value ? Number(e.target.value) : undefined)}>
                                        <option value="">Todas as caixas</option>
                                        {inboxes.map(i => <option key={i.id} value={i.id}>{i.nome}</option>)}
                                    </Form.Select>
                                )}
                            </div>
                        </div>
                    </Collapse>
                </div>

                <div className={styles.listaCorpo}>
                    {carregandoLista && <div className={styles.vazio}><Spinner size="sm" /> Carregando…</div>}
                    {!carregandoLista && conversas.length === 0 && (
                        <div className={styles.vazio}>Nenhuma conversa encontrada.</div>
                    )}
                    {conversas.map(c => (
                        <div key={c.id}
                            className={`${styles.item} ${c.id === selecionadaId ? styles.itemAtivo : ''}`}
                            onClick={() => abrirConversa(c)}>
                            <Avatar conversa={c} />
                            <div className={styles.itemInfo}>
                                <div className={styles.itemLinha}>
                                    <span className={styles.itemNome}>{nomeContato(c)}</span>
                                    <span className={styles.itemHora}>{fmtHora(c.ultimaAtividadeEm)}</span>
                                </div>
                                {c.empresa && <div className={styles.itemEmpresa} title={c.empresa.nome || ''}>{c.empresa.nome}</div>}
                                {(c.timeNome || c.atendenteNome) && (
                                    <div className={styles.itemEmpresa}>
                                        ↪ {[c.timeNome, c.atendenteNome].filter(Boolean).join(' · ')}
                                    </div>
                                )}
                                {STATUS_CONVERSA[c.status] && (
                                    <span className={`${styles.status} ${STATUS_CONVERSA[c.status].classe}`}>
                                        {STATUS_CONVERSA[c.status].texto}
                                    </span>
                                )}
                                <div className={styles.itemLinha}>
                                    <span className={styles.itemPreview}>
                                        {c.ultimaMensagemTipo === 1 ? 'Você: ' : ''}{c.ultimaMensagem || '—'}
                                    </span>
                                    {c.naoLidas > 0 && <span className={styles.badge}>{c.naoLidas}</span>}
                                </div>
                            </div>
                        </div>
                    ))}
                    {temMais && !carregandoLista && (
                        <div className={styles.vazio}>
                            <Button size="sm" variant="outline-secondary" onClick={carregarMais}>Carregar mais</Button>
                        </div>
                    )}
                </div>
            </aside>

            <section className={styles.conversa}>
                {!selecionada ? (
                    <div className={styles.conversaVazia}>Selecione uma conversa ou inicie uma nova.</div>
                ) : (
                    <>
                        <div className={styles.cabecalho}>
                            <Button size="sm" variant="light" className={styles.botaoVoltar}
                                title="Voltar para a lista" aria-label="Voltar para a lista"
                                onClick={() => setSelecionadaId(null)}>
                                <FontAwesomeIcon icon={faArrowLeft} />
                            </Button>
                            <Avatar conversa={selecionada} />
                            <div className={styles.cabecalhoInfo}>
                                <div className={styles.cabecalhoNome}>{nomeContato(selecionada)}</div>
                                <div className={styles.cabecalhoSub}>
                                    {selecionada.contato?.telefone}
                                    {selecionada.empresa?.nome ? ` · ${selecionada.empresa.nome}` : ''}
                                    {selecionada.timeNome ? ` · Setor: ${selecionada.timeNome}` : ''}
                                    {selecionada.atendenteNome ? ` · Atendente: ${selecionada.atendenteNome}` : ''}
                                </div>
                            </div>
                            <div className={styles.cabecalhoAcoes}>
                            <Button size="sm" variant={selecionada.empresa ? 'outline-primary' : 'outline-warning'}
                                className={styles.botaoEmpresa}
                                title={selecionada.empresa ? `Empresa: ${selecionada.empresa.nome}` : 'Associar a uma empresa'}
                                onClick={() => selecionada.empresa ? setPainelEmpresaAberto(true) : setAssociarAberto(true)}>
                                <FontAwesomeIcon icon={faBuilding} />{' '}
                                <span className={styles.botaoEmpresaTexto}>{selecionada.empresa?.nome || 'Associar empresa'}</span>
                            </Button>
                            <Button size="sm" variant="outline-primary" title="Criar atendimento"
                                aria-label="Criar atendimento" onClick={() => setAtendimentoAberto(true)}>
                                <FontAwesomeIcon icon={faTicket} />
                            </Button>
                            <Button size="sm" variant="outline-secondary" title="Transferir"
                                aria-label="Transferir" onClick={() => setTransferirAberto(true)}>
                                <FontAwesomeIcon icon={faShare} />
                            </Button>
                            <Button size="sm" variant="outline-secondary" title="Marcar como não lida"
                                aria-label="Marcar como não lida" onClick={marcarNaoLida}>
                                <FontAwesomeIcon icon={faEnvelope} />
                            </Button>
                            <Button size="sm" variant={selecionada.status === 'resolved' ? 'outline-secondary' : 'outline-success'}
                                onClick={alternarStatus}>
                                <FontAwesomeIcon icon={selecionada.status === 'resolved' ? faRotateLeft : faCheck} />{' '}
                                {selecionada.status === 'resolved' ? 'Reabrir' : 'Resolver'}
                            </Button>
                            </div>
                        </div>

                        <div className={styles.mensagens} onScroll={aoRolar}>
                            {carregandoMsgs && <div className={styles.vazio}><Spinner size="sm" /> Carregando…</div>}
                            {temMaisAntigas && !carregandoMsgs && (
                                <Button size="sm" variant="light" className={styles.maisAntigas}
                                    disabled={carregandoAntigas} onClick={carregarAntigas}>
                                    {carregandoAntigas ? <Spinner size="sm" /> : 'Carregar mensagens anteriores'}
                                </Button>
                            )}
                            {mensagens.map(m => {
                                if (m.tipo === 2)
                                    return <div key={m.id} className={styles.atividade}>{m.conteudo}</div>;
                                const classe = m.privada ? styles.privada : m.tipo === 0 ? styles.recebida : styles.enviada;
                                return (
                                    <div key={m.id} className={`${styles.bolha} ${classe}`}>
                                        {m.privada && <div className={styles.meta}>Nota privada{m.remetenteNome ? ` · ${m.remetenteNome}` : ''}</div>}
                                        {m.anexos.map(a => <Anexo key={a.id} a={a} onImagem={abrirImagem} />)}
                                        {m.conteudo}
                                        {m.erroEnvio && <div className={styles.erro}>Falha no envio: {m.erroEnvio}</div>}
                                        <div className={styles.meta}>{fmtDataHora(m.criadaEm)}</div>
                                    </div>
                                );
                            })}
                            <div ref={fimRef} />
                        </div>

                        {arquivos.length > 0 && (
                            <div className={styles.anexosPendentes}>
                                {arquivos.map((f, i) => (
                                    <span key={`${f.name}-${i}`} className={styles.anexoChip} title={f.name}>
                                        {f.type.startsWith('image/')
                                            // eslint-disable-next-line @next/next/no-img-element
                                            ? <img src={previews[i]} alt="" />
                                            : '📎'}
                                        <span className={styles.anexoNome}>{f.name}</span>
                                        <small>{fmtTamanho(f.size)}</small>
                                        <button type="button" disabled={enviando} aria-label="Remover arquivo"
                                            onClick={() => setArquivos(a => a.filter((_, j) => j !== i))}>
                                            <FontAwesomeIcon icon={faXmark} />
                                        </button>
                                    </span>
                                ))}
                            </div>
                        )}
                        <div className={`${styles.compositor} ${modoNota ? styles.compositorNota : ''}`}>
                            {gravandoAudio ? (
                                <GravadorAudio enviando={enviando} onPronto={enviarAudio} onCancelar={() => setGravandoAudio(false)} />
                            ) : (
                                <>
                                    <input ref={inputArquivoRef} type="file" multiple hidden
                                        onChange={e => { adicionarArquivos(Array.from(e.target.files || [])); e.target.value = ''; }} />
                                    <div className={styles.ferramentas}>
                                        <Button size="sm" variant="outline-secondary" title="Anexar arquivo" disabled={enviando || modoNota}
                                            onClick={() => inputArquivoRef.current?.click()}>
                                            <FontAwesomeIcon icon={faPaperclip} />
                                        </Button>
                                        <Button size="sm" variant="outline-secondary" title="Gravar vídeo" disabled={enviando || modoNota}
                                            onClick={() => setGravandoVideo(true)}>
                                            <FontAwesomeIcon icon={faVideo} />
                                        </Button>
                                        <Button size="sm" variant="outline-secondary" title="Gravar áudio" disabled={enviando || modoNota}
                                            onClick={() => setGravandoAudio(true)}>
                                            <FontAwesomeIcon icon={faMicrophone} />
                                        </Button>
                                        <Button size="sm" variant="outline-secondary" title="Respostas prontas" disabled={enviando || modoNota}
                                            onClick={() => setModelosAberto(true)}>
                                            <FontAwesomeIcon icon={faBolt} />
                                        </Button>
                                        <Button size="sm" variant="outline-secondary" title="Mensagens prontas (faturas)" disabled={enviando || modoNota}
                                            onClick={() => setProntasAberto(true)}>
                                            <FontAwesomeIcon icon={faPlus} />
                                        </Button>
                                        <Button size="sm" variant={modoNota ? 'warning' : 'outline-secondary'}
                                            aria-pressed={modoNota} className="ms-auto"
                                            title={arquivos.length ? 'Remova os anexos para escrever uma nota privada' : 'Nota privada (só a equipe vê)'}
                                            disabled={enviando || arquivos.length > 0}
                                            onClick={() => { setModoNota(v => !v); campoTextoRef.current?.focus(); }}>
                                            <FontAwesomeIcon icon={faLock} /> Nota privada
                                        </Button>
                                    </div>
                                    <div className={styles.linhaTexto}>
                                        <div className={styles.campoComEmoji} ref={emojiWrapRef}>
                                            <Form.Control as="textarea" rows={1} ref={campoTextoRef}
                                                placeholder={modoNota ? 'Nota privada: o cliente não vê' : arquivos.length ? 'Legenda (opcional)' : 'Digite a mensagem'}
                                                value={texto} onChange={e => setTexto(e.target.value)} onPaste={aoColar}
                                                onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); enviar(); } }} />
                                            <button type="button" className={styles.botaoEmoji} title="Emojis"
                                                onClick={() => setEmojisAberto(v => !v)}>😊</button>
                                            {emojisAberto && (
                                                <div className={styles.painelEmojis}>
                                                    <EmojiPicker lazyLoadEmojis width="100%" height={380}
                                                        searchPlaceHolder="Buscar emoji"
                                                        onEmojiClick={d => inserirEmoji(d.emoji)} />
                                                </div>
                                            )}
                                        </div>
                                        <Button variant={modoNota ? 'warning' : 'success'} disabled={enviando || (!texto.trim() && arquivos.length === 0)} onClick={enviar} title={modoNota ? 'Salvar nota privada (Enter)' : 'Enviar (Enter)'}>
                                            {enviando ? <Spinner size="sm" /> : <FontAwesomeIcon icon={faPaperPlane} />}
                                        </Button>
                                    </div>
                                </>
                            )}
                        </div>
                    </>
                )}
            </section>

            <MensagensProntas show={prontasAberto} onClose={() => setProntasAberto(false)}
                onEscolher={tipo => { setTipoPronta(tipo); setProntasAberto(false); setSeletorFaturaAberto(true); }}
                onAtrasadas={() => { setProntasAberto(false); setAtrasadasAberto(true); }} />

            <FaturasAtrasadas show={atrasadasAberto} conversaId={selecionadaId}
                onClose={() => setAtrasadasAberto(false)} onEnviado={recarregarAposFatura} />

            <SelecionarFatura show={seletorFaturaAberto} tipo={tipoPronta} telefone={selecionada?.contato?.telefone}
                onClose={() => setSeletorFaturaAberto(false)}
                onSelecionar={f => { setFaturaEscolhida(f); setSeletorFaturaAberto(false); setAnexoFaturaAberto(true); }} />

            <SelecionarAnexoFatura show={anexoFaturaAberto} tipo={tipoPronta} fatura={faturaEscolhida}
                conversaId={selecionadaId} onClose={() => setAnexoFaturaAberto(false)}
                onVoltar={() => { setAnexoFaturaAberto(false); setSeletorFaturaAberto(true); }}
                onEnviado={recarregarAposFatura} />

            <GravadorVideo show={gravandoVideo} onClose={() => setGravandoVideo(false)}
                onUsar={arq => adicionarArquivos([arq])} />

            <Modal show={imagemAberta !== null} onHide={() => setImagemAberta(null)} centered size="xl">
                <Modal.Header closeButton className="border-0 pb-0" />
                <Modal.Body className={`${styles.lightbox} pt-0`}>
                    {imagemAberta && (
                        <div ref={zoomAreaRef} className={`${styles.lightboxArea} ${zoom ? styles.lightboxZoom : ''}`}>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={imagemAberta} alt="Imagem ampliada" onClick={cliqueNaImagem} draggable={false} />
                        </div>
                    )}
                    <div className={styles.lightboxDica}>Duplo clique na imagem para ampliar ou reduzir</div>
                </Modal.Body>
                <Modal.Footer className="border-0 pt-0">
                    {imagemAberta && <a href={imagemAberta} target="_blank" rel="noreferrer">Abrir original em nova aba</a>}
                </Modal.Footer>
            </Modal>

            <ModelosMensagem show={modelosAberto} nomeContato={selecionada?.contato?.nome}
                nomeEmpresa={selecionada?.empresa?.nome} onClose={() => setModelosAberto(false)}
                onUsar={enviarModelo} />

            <PainelEmpresa show={painelEmpresaAberto} empresaId={selecionada?.empresa?.id ?? null}
                onClose={() => setPainelEmpresaAberto(false)}
                onCobrar={() => { setPainelEmpresaAberto(false); setAtrasadasAberto(true); }}
                onTrocar={() => { setPainelEmpresaAberto(false); setAssociarAberto(true); }} />

            <AssociarEmpresa show={associarAberto} conversa={selecionada}
                onClose={() => setAssociarAberto(false)} onAssociada={aoAssociarEmpresa} />

            <ChatEquipe show={equipeAberto} onClose={() => setEquipeAberto(false)} usuarioInicial={equipeUsuario}
                conversaAtual={selecionada ? { id: selecionada.id, nome: nomeContato(selecionada) } : null}
                onAbrirConversa={id => { setEquipeAberto(false); aoCriarConversa(id); }} />

            <TransferirConversa show={transferirAberto} conversaId={selecionadaId}
                onClose={() => setTransferirAberto(false)} onTransferida={aoTransferir} />

            <CriarAtendimento show={atendimentoAberto} conversa={selecionada}
                onClose={() => setAtendimentoAberto(false)}
                onResolvida={id => setConversas(atuais => atuais.map(x => x.id === id ? { ...x, status: 'resolved' } : x))} />

            <AutomacaoMensagens show={automacaoAberta} onClose={() => setAutomacaoAberta(false)} />

            <MeuTokenChatwoot show={tokenAberto} onClose={() => setTokenAberto(false)} />

            <NovaConversa show={novaAberta} onClose={() => setNovaAberta(false)} onCriada={aoCriarConversa} />
        </div>
    );
}

export const getServerSideProps = canSSRAuth(['ADMINISTRADOR', 'SUPORTE']);
