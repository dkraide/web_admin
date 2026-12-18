import { useCallback, useEffect, useMemo, useState } from 'react'
import { Button, Form, InputGroup, Spinner } from 'react-bootstrap'
import { toast } from 'react-toastify'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faPaperclip, faPen, faRotateRight, faGear, faPenNib } from '@fortawesome/free-solid-svg-icons'
import { canSSRAuth } from '@/utils/CanSSRAuth'
import {
    emailApi, erroEmail,
    EmailConta, EmailPasta, EmailResumo, EmailMensagem, EmailPessoa,
} from '@/services/emailApi'
import ConfigurarConta from '@/components/Email/ConfigurarConta'
import ComporEmail, { RascunhoEmail } from '@/components/Email/ComporEmail'
import PersonalizarEmail from '@/components/Email/PersonalizarEmail'
import { esc } from '@/components/Email/modelos'
import styles from './styles.module.scss'

const nomeDe = (p: EmailPessoa | null | undefined) => p ? (p.nome || p.endereco) : '(sem remetente)'
const listaPessoas = (l: EmailPessoa[]) => l.map(p => p.nome ? `${p.nome} <${p.endereco}>` : p.endereco).join(', ')

function fmtData(iso: string | null, completa = false) {
    if (!iso) return ''
    const d = new Date(iso)
    const hoje = new Date()
    if (!completa && d.toDateString() === hoje.toDateString())
        return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
    return d.toLocaleString('pt-BR', completa
        ? { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }
        : { day: '2-digit', month: '2-digit' })
}

const tamanhoLegivel = (b: number) => b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`

// O HTML do e-mail roda num iframe sem scripts e sem mesma origem; links abrem em nova aba.
const moldura = (html: string) =>
    `<!doctype html><html><head><meta charset="utf-8"><base target="_blank">` +
    `<style>body{font-family:Arial,sans-serif;font-size:14px;margin:16px;word-break:break-word}img{max-width:100%;height:auto}</style>` +
    `</head><body>${html}</body></html>`

export default function EmailPage() {
    const [conta, setConta] = useState<EmailConta | null>(null)
    const [carregandoConta, setCarregandoConta] = useState(true)
    const [configurando, setConfigurando] = useState(false)

    const [pastas, setPastas] = useState<EmailPasta[]>([])
    const [pasta, setPasta] = useState('INBOX')
    const [itens, setItens] = useState<EmailResumo[]>([])
    const [total, setTotal] = useState(0)
    const [pagina, setPagina] = useState(1)
    const [buscaTexto, setBuscaTexto] = useState('')
    const [busca, setBusca] = useState('')
    const [carregandoLista, setCarregandoLista] = useState(false)

    const [selecionado, setSelecionado] = useState<number | null>(null)
    const [mensagem, setMensagem] = useState<EmailMensagem | null>(null)
    const [carregandoMsg, setCarregandoMsg] = useState(false)

    const [compondo, setCompondo] = useState(false)
    const [rascunho, setRascunho] = useState<RascunhoEmail>({})
    const [personalizando, setPersonalizando] = useState(false)

    const tamanho = 30
    const totalPaginas = Math.max(1, Math.ceil(total / tamanho))
    const configurada = !!conta?.configurada

    // ---- carga ----

    useEffect(() => {
        emailApi.conta()
            .then(setConta)
            .catch(e => toast.error(erroEmail(e, 'Não foi possível carregar sua conta de e-mail.')))
            .finally(() => setCarregandoConta(false))
    }, [])

    const carregarPastas = useCallback(async () => {
        try { setPastas(await emailApi.pastas()) }
        catch (e) { toast.error(erroEmail(e, 'Não foi possível listar as pastas.')) }
    }, [])

    const carregarLista = useCallback(async () => {
        setCarregandoLista(true)
        try {
            const r = await emailApi.listar(pasta, pagina, busca)
            setItens(r.itens)
            setTotal(r.total)
        } catch (e) {
            toast.error(erroEmail(e, 'Não foi possível carregar os e-mails.'))
        } finally {
            setCarregandoLista(false)
        }
    }, [pasta, pagina, busca])

    useEffect(() => { if (configurada) carregarPastas() }, [configurada, carregarPastas])
    useEffect(() => { if (configurada) carregarLista() }, [configurada, carregarLista])

    const atualizar = () => { carregarPastas(); carregarLista() }

    const abrirPasta = (caminho: string) => {
        setPasta(caminho); setPagina(1); setBusca(''); setBuscaTexto('')
        setSelecionado(null); setMensagem(null)
    }

    const abrirMensagem = async (m: EmailResumo) => {
        setSelecionado(m.uid)
        setMensagem(null)
        setCarregandoMsg(true)
        try {
            const r = await emailApi.ler(pasta, m.uid)
            setMensagem(r)
            if (!m.lida) {
                setItens(l => l.map(x => x.uid === m.uid ? { ...x, lida: true } : x))
                setPastas(p => p.map(x => x.caminho === pasta ? { ...x, naoLidas: Math.max(0, x.naoLidas - 1) } : x))
            }
        } catch (e) {
            toast.error(erroEmail(e, 'Não foi possível abrir o e-mail.'))
            setSelecionado(null)
        } finally {
            setCarregandoMsg(false)
        }
    }

    // ---- ações ----

    const excluir = async () => {
        if (!mensagem) return
        const pastaAtual = pastas.find(p => p.caminho === pasta)
        const definitivo = pastaAtual?.tipo === 'trash'
        if (definitivo && !window.confirm('Excluir definitivamente este e-mail?')) return
        try {
            await emailApi.excluir(pasta, mensagem.uid)
            toast.success(definitivo ? 'E-mail excluído.' : 'Movido para a lixeira.')
            setMensagem(null); setSelecionado(null)
            atualizar()
        } catch (e) {
            toast.error(erroEmail(e, 'Não foi possível excluir.'))
        }
    }

    const marcarNaoLida = async () => {
        if (!mensagem) return
        try {
            await emailApi.marcarLida(pasta, mensagem.uid, false)
            setItens(l => l.map(x => x.uid === mensagem.uid ? { ...x, lida: false } : x))
            setMensagem(null); setSelecionado(null)
            carregarPastas()
        } catch (e) {
            toast.error(erroEmail(e, 'Não foi possível marcar como não lida.'))
        }
    }

    const novoEmail = () => { setRascunho({ titulo: 'Novo e-mail' }); setCompondo(true) }

    /** Mensagem original em HTML, com cabeçalho, para ir recolhida abaixo da resposta. */
    const citar = (m: EmailMensagem, encaminhando: boolean) => {
        const original = m.html ?? esc(m.texto ?? '').replace(/\n/g, '<br>')
        const cab = encaminhando
            ? `<div style="margin-top:18px;color:#555;font-size:13px">---------- Mensagem encaminhada ----------<br>` +
              `<b>De:</b> ${esc(nomeDe(m.de))} &lt;${esc(m.de?.endereco ?? '')}&gt;<br><b>Data:</b> ${esc(fmtData(m.data, true))}<br>` +
              `<b>Assunto:</b> ${esc(m.assunto)}<br><b>Para:</b> ${esc(listaPessoas(m.para))}</div>`
            : `<div style="margin-top:18px;color:#555;font-size:13px">Em ${esc(fmtData(m.data, true))}, ${esc(nomeDe(m.de))} &lt;${esc(m.de?.endereco ?? '')}&gt; escreveu:</div>`
        return cab + `<blockquote style="margin:8px 0 0 0;padding:0 0 0 14px;border-left:3px solid #cbd5e1;color:#555">${original}</blockquote>`
    }

    const responder = (todos: boolean) => {
        if (!mensagem) return
        const destino = mensagem.responderPara ?? mensagem.de
        const meu = conta?.endereco?.toLowerCase()
        const cc = todos
            ? [...mensagem.para, ...mensagem.cc].map(p => p.endereco)
                .filter(e => e.toLowerCase() !== meu && e.toLowerCase() !== destino?.endereco.toLowerCase())
            : []
        setRascunho({
            titulo: todos ? 'Responder a todos' : 'Responder',
            para: destino ? [destino.endereco] : [],
            cc,
            assunto: /^re:/i.test(mensagem.assunto) ? mensagem.assunto : `Re: ${mensagem.assunto}`,
            citadoHtml: citar(mensagem, false),
            emRespostaA: mensagem.messageId,
            referencias: mensagem.referencias,
        })
        setCompondo(true)
    }

    const encaminhar = () => {
        if (!mensagem) return
        setRascunho({
            titulo: 'Encaminhar',
            assunto: /^(enc|fwd?):/i.test(mensagem.assunto) ? mensagem.assunto : `Enc: ${mensagem.assunto}`,
            citadoHtml: citar(mensagem, true),
        })
        setCompondo(true)
    }

    const sugestoes = useMemo(() => {
        const set = new Set<string>()
        itens.forEach(m => { if (m.de?.endereco) set.add(m.de.endereco); m.para.forEach(p => set.add(p.endereco)) })
        if (mensagem) { if (mensagem.de) set.add(mensagem.de.endereco); mensagem.para.forEach(p => set.add(p.endereco)); mensagem.cc.forEach(p => set.add(p.endereco)) }
        if (conta?.endereco) set.delete(conta.endereco)
        return Array.from(set)
    }, [itens, mensagem, conta])

    const srcDoc = useMemo(() => (mensagem?.html ? moldura(mensagem.html) : null), [mensagem])

    // ---- render ----

    if (carregandoConta) {
        return <div className="p-4 text-center"><Spinner animation="border" /></div>
    }

    return (
        <div className="p-3">
            <ConfigurarConta
                show={configurando || !configurada}
                obrigatorio={!configurada}
                conta={conta}
                onClose={() => setConfigurando(false)}
                onSalvo={c => { setConta(c); setConfigurando(false); abrirPasta('INBOX') }}
                onRemovido={() => { setConta({ configurada: false, endereco: null, nomeExibicao: null }); setConfigurando(false); setItens([]); setPastas([]); setMensagem(null) }}
            />
            <PersonalizarEmail
                show={personalizando}
                conta={conta}
                onClose={() => setPersonalizando(false)}
                onSalvo={c => { setConta(c); setPersonalizando(false) }}
            />
            <ComporEmail
                show={compondo}
                rascunho={rascunho}
                conta={conta}
                sugestoes={sugestoes}
                onEditarAssinatura={() => setPersonalizando(true)}
                onClose={() => setCompondo(false)}
                onEnviado={() => { setCompondo(false); carregarPastas(); if (pastas.find(p => p.caminho === pasta)?.tipo === 'sent') carregarLista() }}
            />

            {configurada && (
                <div className={styles.wrap}>
                    {/* pastas */}
                    <aside className={styles.pastas}>
                        <Button className="w-100 mb-3" onClick={novoEmail}>
                            <FontAwesomeIcon icon={faPen} className="me-2" />Novo e-mail
                        </Button>
                        {pastas.map(p => (
                            <button key={p.caminho} className={`${styles.pasta} ${p.caminho === pasta ? styles.ativa : ''}`}
                                onClick={() => abrirPasta(p.caminho)}>
                                <span className="text-truncate">{p.nome}</span>
                                {p.naoLidas > 0 && p.tipo !== 'trash' && <span className="badge text-bg-primary">{p.naoLidas}</span>}
                            </button>
                        ))}
                        <hr />
                        <div className="small text-muted text-truncate px-2" title={conta?.endereco ?? ''}>{conta?.endereco}</div>
                        <Button variant="link" size="sm" onClick={() => setPersonalizando(true)}>
                            <FontAwesomeIcon icon={faPenNib} className="me-1" />Assinatura e estilo
                        </Button>
                        <Button variant="link" size="sm" onClick={() => setConfigurando(true)}>
                            <FontAwesomeIcon icon={faGear} className="me-1" />Minha caixa
                        </Button>
                    </aside>

                    {/* lista */}
                    <section className={styles.lista}>
                        <form className="p-2 border-bottom" onSubmit={e => { e.preventDefault(); setPagina(1); setBusca(buscaTexto.trim()) }}>
                            <InputGroup size="sm">
                                <Form.Control placeholder="Buscar remetente ou assunto" value={buscaTexto} onChange={e => setBuscaTexto(e.target.value)} />
                                <Button type="submit" variant="outline-secondary">Buscar</Button>
                                <Button variant="outline-secondary" onClick={atualizar} title="Atualizar">
                                    <FontAwesomeIcon icon={faRotateRight} spin={carregandoLista} />
                                </Button>
                            </InputGroup>
                        </form>
                        <div className={styles.itens}>
                            {carregandoLista && itens.length === 0 && <div className="p-4 text-center"><Spinner animation="border" size="sm" /></div>}
                            {!carregandoLista && itens.length === 0 && <div className="p-4 text-center text-muted">{busca ? 'Nada encontrado.' : 'Pasta vazia.'}</div>}
                            {itens.map(m => (
                                <button key={m.uid} onClick={() => abrirMensagem(m)}
                                    className={`${styles.item} ${m.uid === selecionado ? styles.ativo : ''} ${!m.lida ? styles.naoLida : ''}`}>
                                    <div className={styles.linha}>
                                        <span className={styles.remetente}>{pastas.find(p => p.caminho === pasta)?.tipo === 'sent' ? `Para: ${nomeDe(m.para[0])}` : nomeDe(m.de)}</span>
                                        <span className={styles.data}>{m.temAnexo && <FontAwesomeIcon icon={faPaperclip} className="me-1" />}{fmtData(m.data)}</span>
                                    </div>
                                    <div className={styles.assunto}>{m.assunto || '(sem assunto)'}</div>
                                </button>
                            ))}
                        </div>
                        <div className="d-flex justify-content-between align-items-center p-2 border-top small">
                            <Button size="sm" variant="outline-secondary" disabled={pagina <= 1 || carregandoLista} onClick={() => setPagina(p => p - 1)}>‹</Button>
                            <span>{total === 0 ? '0' : `${(pagina - 1) * tamanho + 1}–${Math.min(pagina * tamanho, total)}`} de {total}</span>
                            <Button size="sm" variant="outline-secondary" disabled={pagina >= totalPaginas || carregandoLista} onClick={() => setPagina(p => p + 1)}>›</Button>
                        </div>
                    </section>

                    {/* leitura */}
                    <section className={styles.leitura}>
                        {carregandoMsg && <div className={styles.vazio}><Spinner animation="border" /></div>}
                        {!carregandoMsg && !mensagem && <div className={styles.vazio}>Selecione um e-mail para ler.</div>}
                        {!carregandoMsg && mensagem && (
                            <>
                                <div className={styles.cabecalho}>
                                    <div className="d-flex justify-content-between align-items-start gap-2">
                                        <h5 className="mb-1">{mensagem.assunto || '(sem assunto)'}</h5>
                                        <div className="d-flex gap-1 flex-shrink-0">
                                            <Button size="sm" onClick={() => responder(false)}>Responder</Button>
                                            <Button size="sm" variant="outline-primary" onClick={() => responder(true)}>Responder a todos</Button>
                                            <Button size="sm" variant="outline-secondary" onClick={encaminhar}>Encaminhar</Button>
                                            <Button size="sm" variant="outline-secondary" onClick={marcarNaoLida}>Não lida</Button>
                                            <Button size="sm" variant="outline-danger" onClick={excluir}>Excluir</Button>
                                        </div>
                                    </div>
                                    <div className="small"><strong>{nomeDe(mensagem.de)}</strong> &lt;{mensagem.de?.endereco}&gt; · {fmtData(mensagem.data, true)}</div>
                                    <div className="small text-muted">Para: {listaPessoas(mensagem.para)}</div>
                                    {mensagem.cc.length > 0 && <div className="small text-muted">Cc: {listaPessoas(mensagem.cc)}</div>}
                                    {mensagem.anexos.length > 0 && (
                                        <div className="d-flex flex-wrap gap-2 mt-2">
                                            {mensagem.anexos.map(a => (
                                                <Button key={a.indice} size="sm" variant="outline-secondary"
                                                    onClick={() => emailApi.baixarAnexo(pasta, mensagem.uid, a).catch(e => toast.error(erroEmail(e, 'Não foi possível baixar o anexo.')))}>
                                                    <FontAwesomeIcon icon={faPaperclip} className="me-1" />{a.nome} <span className="text-muted">({tamanhoLegivel(a.tamanho)})</span>
                                                </Button>
                                            ))}
                                        </div>
                                    )}
                                </div>
                                <div className={styles.corpo}>
                                    {srcDoc
                                        ? <iframe className={styles.frame} title="Mensagem" sandbox="allow-popups allow-popups-to-escape-sandbox" srcDoc={srcDoc} />
                                        : <div className={styles.texto}>{mensagem.texto || '(mensagem vazia)'}</div>}
                                </div>
                            </>
                        )}
                    </section>
                </div>
            )}
        </div>
    )
}

export const getServerSideProps = canSSRAuth(['ADMINISTRADOR', 'SUPORTE'])
