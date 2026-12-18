import { useEffect, useMemo, useRef, useState } from 'react'
import { Modal, Spinner } from 'react-bootstrap'
import { toast } from 'react-toastify'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faPaperPlane, faPaperclip, faMobileScreen, faDesktop, faPenNib } from '@fortawesome/free-solid-svg-icons'
import { emailApi, erroEmail, EmailConta } from '@/services/emailApi'
import EditorRico from './EditorRico'
import DestinatariosInput, { emailValido } from './DestinatariosInput'
import {
    aplicarMoldura, CORES_DESTAQUE, CSS_EXEMPLOS, documentoPrevia, htmlVazio, Moldura, MOLDURAS,
} from './modelos'
import styles from './email.module.scss'

export interface RascunhoEmail {
    para?: string[]
    cc?: string[]
    assunto?: string
    /** Texto já escrito (HTML) que entra no editor. */
    corpoHtml?: string
    /** Mensagem original (HTML), mostrada recolhida e enviada abaixo da resposta. */
    citadoHtml?: string
    emRespostaA?: string | null
    referencias?: string | null
    titulo?: string
}

interface Props {
    show: boolean
    rascunho: RascunhoEmail
    conta: EmailConta | null
    sugestoes: string[]
    onClose: () => void
    onEnviado: () => void
    onEditarAssinatura: () => void
}

const LIMITE_MB = 25
type Aba = 'escrever' | 'css' | 'previa'

const tamanhoLegivel = (b: number) => b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`

export default function ComporEmail({ show, rascunho, conta, sugestoes, onClose, onEnviado, onEditarAssinatura }: Props) {
    const [para, setPara] = useState<string[]>([])
    const [cc, setCc] = useState<string[]>([])
    const [cco, setCco] = useState<string[]>([])
    const [verCc, setVerCc] = useState(false)
    const [assunto, setAssunto] = useState('')
    const [html, setHtml] = useState('')
    const [css, setCss] = useState('')
    const [aba, setAba] = useState<Aba>('escrever')
    const [usarAssinatura, setUsarAssinatura] = useState(true)
    const [moldura, setMoldura] = useState<Moldura>('nenhuma')
    const [cor, setCor] = useState(CORES_DESTAQUE[0])
    const [mostrarCitado, setMostrarCitado] = useState(false)
    const [anexos, setAnexos] = useState<File[]>([])
    const [celular, setCelular] = useState(false)
    const [arrastando, setArrastando] = useState(false)
    const [enviando, setEnviando] = useState(false)
    const [chaveEditor, setChaveEditor] = useState(0)
    const inputArquivo = useRef<HTMLInputElement>(null)

    const assinatura = conta?.assinaturaHtml ?? ''
    const temAssinatura = assinatura.trim().length > 0

    useEffect(() => {
        if (!show) return
        setPara(rascunho.para ?? [])
        setCc(rascunho.cc ?? [])
        setCco([])
        setVerCc((rascunho.cc?.length ?? 0) > 0)
        setAssunto(rascunho.assunto ?? '')
        setHtml(rascunho.corpoHtml ?? '')
        setCss('')
        setAba('escrever')
        setUsarAssinatura(conta?.assinaturaAtiva ?? true)
        setMoldura('nenhuma')
        setMostrarCitado(false)
        setAnexos([])
        setChaveEditor(k => k + 1) // remonta o editor com o texto novo
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [show, rascunho])

    const totalMb = anexos.reduce((s, f) => s + f.size, 0) / 1024 / 1024

    /** Corpo final: moldura(texto + assinatura) + mensagem original. */
    const corpoFinal = useMemo(() => {
        const miolo = html + (usarAssinatura && temAssinatura ? assinatura : '')
        return aplicarMoldura(moldura, miolo, cor) + (rascunho.citadoHtml ?? '')
    }, [html, usarAssinatura, temAssinatura, assinatura, moldura, cor, rascunho.citadoHtml])

    const cssTotal = [conta?.cssPadrao ?? '', css].filter(x => x.trim()).join('\n')
    const srcPrevia = useMemo(() => documentoPrevia(corpoFinal, cssTotal), [corpoFinal, cssTotal])

    const addArquivos = (lista: FileList | File[]) => setAnexos(a => [...a, ...Array.from(lista)])

    const enviar = async () => {
        const invalidos = [...para, ...cc, ...cco].filter(e => !emailValido(e))
        if (para.length === 0) { toast.warn('Informe o destinatário.'); return }
        if (invalidos.length) { toast.warn(`Endereço inválido: ${invalidos[0]}`); return }
        if (totalMb > LIMITE_MB) { toast.warn(`Os anexos passam de ${LIMITE_MB} MB.`); return }
        if (htmlVazio(html) && anexos.length === 0 && !window.confirm('O e-mail está sem texto. Enviar mesmo assim?')) return
        if (!assunto.trim() && !window.confirm('Enviar sem assunto?')) return
        setEnviando(true)
        try {
            await emailApi.enviar({
                para: para.join(', '), cc: cc.join(', '), cco: cco.join(', '),
                assunto, corpo: corpoFinal, css, anexos,
                emRespostaA: rascunho.emRespostaA, referencias: rascunho.referencias,
            })
            toast.success('E-mail enviado.')
            onEnviado()
        } catch (e) {
            toast.error(erroEmail(e, 'Não foi possível enviar o e-mail.'))
        } finally {
            setEnviando(false)
        }
    }

    const fechar = () => {
        if (enviando) return
        const sujo = para.length > 0 || assunto.trim() || !htmlVazio(html) || anexos.length > 0
        if (sujo && !window.confirm('Descartar este e-mail?')) return
        onClose()
    }

    return (
        <Modal show={show} onHide={fechar} size="xl" backdrop="static" centered dialogClassName={styles.janela}>
            <div
                style={{ position: 'relative' }}
                onKeyDown={ev => { if ((ev.ctrlKey || ev.metaKey) && ev.key === 'Enter') { ev.preventDefault(); enviar() } }}
                onDragOver={ev => { if (ev.dataTransfer.types.includes('Files')) { ev.preventDefault(); setArrastando(true) } }}
                onDragLeave={ev => { if (ev.currentTarget === ev.target) setArrastando(false) }}
                onDrop={ev => { if (ev.dataTransfer.files.length) { ev.preventDefault(); addArquivos(ev.dataTransfer.files) } setArrastando(false) }}
            >
                {arrastando && <div className={styles.soltar}>Solte os arquivos para anexar</div>}

                <div className={styles.topo}>
                    <h5>{rascunho.titulo ?? 'Novo e-mail'}</h5>
                    <span className={styles.de} title={conta?.endereco ?? ''}>
                        De: {conta?.nomeExibicao ? `${conta.nomeExibicao} · ` : ''}{conta?.endereco}
                    </span>
                    <button type="button" className={styles.fechar} onClick={fechar} aria-label="Fechar">×</button>
                </div>

                <div className={styles.corpoJanela}>
                    <div className={styles.campos}>
                        <div className={styles.linhaCampo}>
                            <label>Para</label>
                            <DestinatariosInput valor={para} onChange={setPara} sugestoes={sugestoes} autoFocus={para.length === 0}
                                placeholder="nome@empresa.com" />
                            {!verCc && (
                                <div className={styles.linksCopia}>
                                    <button type="button" onClick={() => setVerCc(true)}>Cc / Cco</button>
                                </div>
                            )}
                        </div>
                        {verCc && (
                            <>
                                <div className={styles.linhaCampo}>
                                    <label>Cc</label>
                                    <DestinatariosInput valor={cc} onChange={setCc} sugestoes={sugestoes} />
                                </div>
                                <div className={styles.linhaCampo}>
                                    <label>Cco</label>
                                    <DestinatariosInput valor={cco} onChange={setCco} sugestoes={sugestoes} />
                                </div>
                            </>
                        )}
                        <div className={styles.linhaCampo}>
                            <label>Assunto</label>
                            <input className={styles.campoTexto} value={assunto} onChange={e => setAssunto(e.target.value)} placeholder="Assunto do e-mail" />
                        </div>
                    </div>

                    <div className={styles.barraAbas}>
                        <div className={styles.abas}>
                            {([['escrever', 'Escrever'], ['css', 'Estilo (CSS)'], ['previa', 'Pré-visualizar']] as [Aba, string][]).map(([id, nome]) => (
                                <button key={id} type="button" className={`${styles.aba} ${aba === id ? styles.abaOn : ''}`} onClick={() => setAba(id)}>{nome}</button>
                            ))}
                        </div>
                        <div className={styles.opcoes}>
                            <span>Modelo</span>
                            <select value={moldura} onChange={e => setMoldura(e.target.value as Moldura)} title={MOLDURAS.find(m => m.id === moldura)?.descricao}>
                                {MOLDURAS.map(m => <option key={m.id} value={m.id}>{m.nome}</option>)}
                            </select>
                            {moldura !== 'nenhuma' && (
                                <span className={styles.cores}>
                                    {CORES_DESTAQUE.map(c => (
                                        <button key={c} type="button" title={c} className={`${styles.cor} ${cor === c ? styles.corOn : ''}`}
                                            style={{ background: c }} onClick={() => setCor(c)} />
                                    ))}
                                </span>
                            )}
                        </div>
                    </div>

                    {/* O editor fica montado nas três abas para não perder o texto e o histórico. */}
                    <div className={styles.painelAba} style={{ display: aba === 'escrever' ? 'block' : 'none' }}>
                        <EditorRico key={chaveEditor} value={rascunho.corpoHtml ?? ''} onChange={setHtml} minHeight={230} />

                        <div className={styles.bloco}>
                            <div className={styles.blocoTopo}>
                                <span>
                                    <FontAwesomeIcon icon={faPenNib} className="me-2" />
                                    Assinatura {temAssinatura ? '' : '(ainda não criada)'}
                                </span>
                                <span>
                                    {temAssinatura && (
                                        <label style={{ cursor: 'pointer' }}>
                                            <input type="checkbox" className="me-1" checked={usarAssinatura} onChange={e => setUsarAssinatura(e.target.checked)} />
                                            Incluir neste e-mail
                                        </label>
                                    )}
                                    <button type="button" onClick={onEditarAssinatura}>{temAssinatura ? 'Editar assinatura' : 'Criar assinatura'}</button>
                                </span>
                            </div>
                            {temAssinatura && usarAssinatura && (
                                <div className={styles.blocoConteudo} dangerouslySetInnerHTML={{ __html: assinatura }} />
                            )}
                        </div>

                        {rascunho.citadoHtml && (
                            <div className={styles.bloco}>
                                <div className={styles.blocoTopo}>
                                    <span>Mensagem original (vai junto, abaixo da sua resposta)</span>
                                    <button type="button" onClick={() => setMostrarCitado(v => !v)}>{mostrarCitado ? 'Recolher' : 'Mostrar'}</button>
                                </div>
                                {mostrarCitado && <div className={styles.blocoConteudo} dangerouslySetInnerHTML={{ __html: rascunho.citadoHtml }} />}
                            </div>
                        )}
                    </div>

                    {aba === 'css' && (
                        <div className={styles.painelAba}>
                            <div className={styles.exemplos}>
                                {CSS_EXEMPLOS.map(x => (
                                    <button key={x.nome} type="button" onClick={() => setCss(c => (c.trim() ? c.trimEnd() + '\n\n' : '') + x.css)}>+ {x.nome}</button>
                                ))}
                            </div>
                            <textarea className={styles.cssEditor} spellCheck={false} value={css} onChange={e => setCss(e.target.value)}
                                placeholder={'/* CSS só deste e-mail */\np { line-height: 1.7; }\na { color: #1f4fd8; }'} />
                            <p className={styles.dica}>
                                Ao enviar, o CSS vira estilo direto em cada elemento, então funciona no Gmail, Outlook e no celular.
                                {conta?.cssPadrao?.trim() ? ' Seu CSS padrão também é aplicado.' : ' Para valer em todos os e-mails, salve em “Assinatura e estilo”.'}
                                {' '}Scripts, @import e recursos externos são removidos.
                            </p>
                        </div>
                    )}

                    {aba === 'previa' && (
                        <div className={styles.painelAba}>
                            <div className={styles.previaTopo}>
                                <span>Assim o destinatário vê (a tela de leitura de cada programa pode variar um pouco).</span>
                                <span className={styles.abas}>
                                    <button type="button" className={`${styles.aba} ${!celular ? styles.abaOn : ''}`} onClick={() => setCelular(false)}>
                                        <FontAwesomeIcon icon={faDesktop} className="me-1" />Computador
                                    </button>
                                    <button type="button" className={`${styles.aba} ${celular ? styles.abaOn : ''}`} onClick={() => setCelular(true)}>
                                        <FontAwesomeIcon icon={faMobileScreen} className="me-1" />Celular
                                    </button>
                                </span>
                            </div>
                            <div className={styles.previaMoldura}>
                                <iframe className={styles.previaFrame} title="Pré-visualização" sandbox="allow-popups"
                                    style={{ width: celular ? 375 : '100%' }} srcDoc={srcPrevia} />
                            </div>
                        </div>
                    )}
                </div>

                {anexos.length > 0 && (
                    <div className={styles.anexos} style={{ paddingTop: 10 }}>
                        {anexos.map((f, i) => (
                            <span key={i} className={styles.anexo}>
                                <FontAwesomeIcon icon={faPaperclip} />{f.name} <small>{tamanhoLegivel(f.size)}</small>
                                <button type="button" title="Remover" onClick={() => setAnexos(a => a.filter((_, j) => j !== i))}>×</button>
                            </span>
                        ))}
                        <span className={styles.anexo} style={{ borderColor: 'transparent', background: 'transparent', color: totalMb > LIMITE_MB ? '#b91c1c' : undefined }}>
                            {totalMb.toFixed(1)} de {LIMITE_MB} MB
                        </span>
                    </div>
                )}

                <div className={styles.rodape}>
                    <div>
                        <input ref={inputArquivo} type="file" multiple hidden onChange={e => { if (e.target.files) addArquivos(e.target.files); e.target.value = '' }} />
                        <button type="button" className={styles.btnClaro} onClick={() => inputArquivo.current?.click()}>
                            <FontAwesomeIcon icon={faPaperclip} className="me-2" />Anexar
                        </button>
                        <span className="ms-3 small text-muted d-none d-md-inline">Ctrl + Enter envia</span>
                    </div>
                    <div className="d-flex align-items-center gap-2">
                        <button type="button" className={styles.btnFantasma} onClick={fechar} disabled={enviando}>Descartar</button>
                        <button type="button" className={styles.btnEnviar} onClick={enviar} disabled={enviando}>
                            {enviando ? <Spinner size="sm" animation="border" /> : <FontAwesomeIcon icon={faPaperPlane} />}
                            {enviando ? 'Enviando…' : 'Enviar'}
                        </button>
                    </div>
                </div>
            </div>
        </Modal>
    )
}
