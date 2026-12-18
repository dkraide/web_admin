import { useEffect, useMemo, useState } from 'react'
import { Modal, Spinner } from 'react-bootstrap'
import { toast } from 'react-toastify'
import { emailApi, erroEmail, EmailConta } from '@/services/emailApi'
import {
    ASSINATURA_VAZIA, CORES_DESTAQUE, CSS_EXEMPLOS, DadosAssinatura, documentoPrevia, gerarAssinatura, LayoutAssinatura,
} from './modelos'
import styles from './email.module.scss'

interface Props {
    show: boolean
    conta: EmailConta | null
    onClose: () => void
    onSalvo: (c: EmailConta) => void
}

type Aba = 'assinatura' | 'css'

const LAYOUTS: { id: LayoutAssinatura; nome: string }[] = [
    { id: 'moderna', nome: 'Moderna' },
    { id: 'classica', nome: 'Clássica' },
    { id: 'minimal', nome: 'Minimalista' },
]

const chaveLocal = (endereco: string | null) => `email.assinatura.dados.${endereco ?? ''}`

/**
 * Assinatura (gerador com visual ao vivo ou HTML livre) e CSS padrão do usuário.
 * Os campos do gerador ficam só neste navegador; o servidor guarda o HTML pronto.
 */
export default function PersonalizarEmail({ show, conta, onClose, onSalvo }: Props) {
    const [aba, setAba] = useState<Aba>('assinatura')
    const [dados, setDados] = useState<DadosAssinatura>(ASSINATURA_VAZIA)
    const [html, setHtml] = useState('')
    const [manual, setManual] = useState(false)
    const [ativa, setAtiva] = useState(true)
    const [css, setCss] = useState('')
    const [salvando, setSalvando] = useState(false)
    // O quadro de prévia só nasce depois da animação do modal: criado durante ela, o navegador pode não pintá-lo.
    const [pronto, setPronto] = useState(false)
    useEffect(() => {
        if (!show) { setPronto(false); return }
        const t = setTimeout(() => setPronto(true), 350)
        return () => clearTimeout(t)
    }, [show])

    useEffect(() => {
        if (!show || !conta) return
        let d: DadosAssinatura = { ...ASSINATURA_VAZIA, nome: conta.nomeExibicao ?? '', email: conta.endereco ?? '' }
        try {
            const salvo = localStorage.getItem(chaveLocal(conta.endereco))
            if (salvo) d = { ...d, ...JSON.parse(salvo) }
        } catch { /* dados locais corrompidos: segue com o padrão */ }
        setDados(d)
        const existente = conta.assinaturaHtml ?? ''
        setHtml(existente || (d.nome ? gerarAssinatura(d) : ''))
        setManual(false)
        setAtiva(conta.assinaturaAtiva ?? true)
        setCss(conta.cssPadrao ?? '')
        setAba('assinatura')
    }, [show, conta])

    const mudar = (parcial: Partial<DadosAssinatura>) => {
        const novo = { ...dados, ...parcial }
        setDados(novo)
        setManual(false)
        setHtml(novo.nome.trim() ? gerarAssinatura(novo) : '')
    }

    const previa = useMemo(() => documentoPrevia(html || '<p style="color:#9ca3af">Preencha o nome para ver a assinatura.</p>', ''), [html])

    const salvar = async () => {
        if (!conta) return
        setSalvando(true)
        try {
            const c = await emailApi.salvarPersonalizacao({ assinaturaHtml: html, assinaturaAtiva: ativa, cssPadrao: css })
            try { localStorage.setItem(chaveLocal(conta.endereco), JSON.stringify(dados)) } catch { /* sem espaço local: ignora */ }
            toast.success('Personalização salva.')
            onSalvo(c)
        } catch (e) {
            toast.error(erroEmail(e, 'Não foi possível salvar.'))
        } finally {
            setSalvando(false)
        }
    }

    const campo = (rotulo: string, chave: keyof DadosAssinatura, placeholder = '') => (
        <div className="mb-2">
            <label className={styles.rotulo}>{rotulo}</label>
            <input className="form-control form-control-sm" value={dados[chave] as string} placeholder={placeholder}
                onChange={e => mudar({ [chave]: e.target.value } as Partial<DadosAssinatura>)} />
        </div>
    )

    return (
        <Modal show={show} onHide={salvando ? undefined : onClose} size="lg" centered dialogClassName={styles.janela}>
            <div className={styles.topo}>
                <h5>Assinatura e estilo</h5>
                <button type="button" className={styles.fechar} onClick={onClose} aria-label="Fechar">×</button>
            </div>

            <div className={styles.barraAbas} style={{ paddingBottom: 4 }}>
                <div className={styles.abas}>
                    <button type="button" className={`${styles.aba} ${aba === 'assinatura' ? styles.abaOn : ''}`} onClick={() => setAba('assinatura')}>Assinatura</button>
                    <button type="button" className={`${styles.aba} ${aba === 'css' ? styles.abaOn : ''}`} onClick={() => setAba('css')}>CSS padrão</button>
                </div>
            </div>

            <div className={styles.painelAba} style={{ maxHeight: 'calc(100vh - 260px)', overflowY: 'auto' }}>
                {aba === 'assinatura' && (
                    <div className={styles.grade}>
                        <div>
                            <label className={styles.rotulo}>Layout</label>
                            <div className={styles.layouts}>
                                {LAYOUTS.map(l => (
                                    <button key={l.id} type="button" className={`${styles.layoutCard} ${dados.layout === l.id ? styles.layoutOn : ''}`}
                                        onClick={() => mudar({ layout: l.id })}>{l.nome}</button>
                                ))}
                            </div>
                            {campo('Nome', 'nome', 'Fulano de Tal')}
                            <div className="row g-2">
                                <div className="col">{campo('Cargo', 'cargo', 'Analista de suporte')}</div>
                                <div className="col">{campo('Empresa', 'empresa', 'KRD System')}</div>
                            </div>
                            <div className="row g-2">
                                <div className="col">{campo('Telefone', 'telefone', '(11) 99999-9999')}</div>
                                <div className="col">{campo('Site', 'site', 'krdsystem.com')}</div>
                            </div>
                            {campo('E-mail exibido', 'email')}
                            <label className={styles.rotulo}>Cor de destaque</label>
                            <div className="d-flex align-items-center gap-2 mb-3">
                                <span className={styles.cores}>
                                    {CORES_DESTAQUE.map(c => (
                                        <button key={c} type="button" className={`${styles.cor} ${dados.cor === c ? styles.corOn : ''}`}
                                            style={{ background: c }} onClick={() => mudar({ cor: c })} />
                                    ))}
                                </span>
                                <input type="color" value={dados.cor} onChange={e => mudar({ cor: e.target.value })}
                                    style={{ width: 30, height: 26, border: 0, padding: 0, background: 'none' }} title="Outra cor" />
                            </div>
                            <label className="d-flex align-items-center gap-2 small" style={{ cursor: 'pointer' }}>
                                <input type="checkbox" checked={ativa} onChange={e => setAtiva(e.target.checked)} />
                                Incluir a assinatura automaticamente nos e-mails
                            </label>
                        </div>

                        <div>
                            <div className={styles.previaAssinatura}>
                                <div className={styles.previaAssinaturaTopo}>Como vai aparecer</div>
                                {pronto ? <iframe title="Assinatura" sandbox="allow-popups" srcDoc={previa} /> : <div style={{ height: 230 }} />}
                            </div>
                            <button type="button" className={`${styles.btnClaro} mt-3`} onClick={() => setManual(m => !m)}>
                                {manual ? 'Fechar HTML' : 'Editar o HTML da assinatura'}
                            </button>
                            {manual && (
                                <>
                                    <textarea className={`${styles.cssEditor} mt-2`} style={{ minHeight: 170 }} spellCheck={false}
                                        value={html} onChange={e => setHtml(e.target.value)} />
                                    <p className={styles.dica}>Mexer nos campos ao lado gera a assinatura de novo e substitui o que você escreveu aqui.</p>
                                </>
                            )}
                        </div>
                    </div>
                )}

                {aba === 'css' && (
                    <>
                        <p className={styles.dica} style={{ marginTop: 0, marginBottom: 10 }}>
                            Este CSS vale para todos os e-mails que você enviar. No envio ele é convertido em estilo direto nos elementos,
                            para funcionar no Gmail e no Outlook. Em cada e-mail você ainda pode somar um CSS só dele.
                        </p>
                        <div className={styles.exemplos}>
                            {CSS_EXEMPLOS.map(x => (
                                <button key={x.nome} type="button" onClick={() => setCss(c => (c.trim() ? c.trimEnd() + '\n\n' : '') + x.css)}>+ {x.nome}</button>
                            ))}
                        </div>
                        <textarea className={styles.cssEditor} spellCheck={false} value={css} onChange={e => setCss(e.target.value)}
                            placeholder={'p { line-height: 1.7; }\na { color: #1f4fd8; }'} />
                    </>
                )}
            </div>

            <div className={styles.rodape}>
                <span />
                <div className="d-flex gap-2">
                    <button type="button" className={styles.btnFantasma} onClick={onClose} disabled={salvando}>Cancelar</button>
                    <button type="button" className={styles.btnEnviar} onClick={salvar} disabled={salvando}>
                        {salvando && <Spinner size="sm" animation="border" />}Salvar
                    </button>
                </div>
            </div>
        </Modal>
    )
}
