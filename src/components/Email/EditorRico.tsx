import { useEffect, useState } from 'react'
import { useEditor, EditorContent, type Editor } from '@tiptap/react'
import { Extension } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import Underline from '@tiptap/extension-underline'
import TextStyle from '@tiptap/extension-text-style'
import Color from '@tiptap/extension-color'
import FontFamily from '@tiptap/extension-font-family'
import Highlight from '@tiptap/extension-highlight'
import TextAlign from '@tiptap/extension-text-align'
import Link from '@tiptap/extension-link'
import Image from '@tiptap/extension-image'
import Placeholder from '@tiptap/extension-placeholder'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
    faBold, faItalic, faUnderline, faStrikethrough, faListUl, faListOl, faQuoteRight,
    faAlignLeft, faAlignCenter, faAlignRight, faAlignJustify, faLink, faImage, faMinus,
    faEraser, faRotateLeft, faRotateRight, faHighlighter, faCode,
} from '@fortawesome/free-solid-svg-icons'
import { FONTES_EMAIL, TAMANHOS_EMAIL } from './modelos'
import styles from './email.module.scss'

/** Tamanho da letra como atributo do textStyle (o Tiptap v2 não traz isso pronto). */
const TamanhoFonte = Extension.create({
    name: 'tamanhoFonte',
    addGlobalAttributes() {
        return [{
            types: ['textStyle'],
            attributes: {
                fontSize: {
                    default: null,
                    parseHTML: el => (el as HTMLElement).style.fontSize || null,
                    renderHTML: attrs => (attrs.fontSize ? { style: `font-size: ${attrs.fontSize}` } : {}),
                },
            },
        }]
    },
})

interface Props {
    value: string
    onChange: (html: string) => void
    placeholder?: string
    minHeight?: number
}

type Painel = null | 'link' | 'imagem'

export default function EditorRico({ value, onChange, placeholder, minHeight = 260 }: Props) {
    const [painel, setPainel] = useState<Painel>(null)
    const [url, setUrl] = useState('')
    const [modoHtml, setModoHtml] = useState(false)
    const [, forcar] = useState(0)

    const editor = useEditor({
        immediatelyRender: false,
        extensions: [
            StarterKit.configure({ heading: { levels: [1, 2, 3] } }),
            Underline, TextStyle, TamanhoFonte, Color, FontFamily,
            Highlight.configure({ multicolor: true }),
            TextAlign.configure({ types: ['heading', 'paragraph'] }),
            Link.configure({ openOnClick: false, autolink: true }),
            Image.configure({ inline: true }),
            Placeholder.configure({ placeholder: placeholder ?? 'Escreva sua mensagem…' }),
        ],
        content: value,
        onUpdate: ({ editor }) => onChange(editor.getHTML()),
        onSelectionUpdate: () => forcar(n => n + 1),
        onTransaction: () => forcar(n => n + 1),
        editorProps: { attributes: { class: styles.editorArea, style: `min-height:${minHeight}px` } },
    })

    // Edição do HTML cru: o editor acompanha quando a pessoa volta para o modo visual.
    const [htmlCru, setHtmlCru] = useState(value)
    useEffect(() => { if (!modoHtml && editor) setHtmlCru(editor.getHTML()) }, [modoHtml, editor])

    if (!editor) return <div className={styles.editorCarregando}>Carregando editor…</div>

    const e: Editor = editor
    const ativo = (nome: string, attrs?: Record<string, unknown>) => e.isActive(nome, attrs)

    const Btn = ({ icone, titulo, on, acao, desligado }: { icone: any; titulo: string; on?: boolean; acao: () => void; desligado?: boolean }) => (
        <button type="button" title={titulo} disabled={desligado} onMouseDown={ev => ev.preventDefault()}
            className={`${styles.tbBtn} ${on ? styles.tbBtnOn : ''}`} onClick={acao}>
            <FontAwesomeIcon icon={icone} />
        </button>
    )

    const abrirPainel = (p: Painel) => {
        if (painel === p) { setPainel(null); return }
        setUrl(p === 'link' ? (e.getAttributes('link').href ?? '') : '')
        setPainel(p)
    }

    const aplicarPainel = () => {
        let alvo = url.trim()
        if (painel === 'link') {
            if (!alvo) e.chain().focus().extendMarkRange('link').unsetLink().run()
            else {
                if (!/^(https?:|mailto:|tel:)/i.test(alvo)) alvo = alvo.includes('@') && !alvo.includes('/') ? `mailto:${alvo}` : `https://${alvo}`
                e.chain().focus().extendMarkRange('link').setLink({ href: alvo, target: '_blank' }).run()
            }
        } else if (painel === 'imagem' && alvo) {
            if (!/^https?:\/\//i.test(alvo)) alvo = `https://${alvo}`
            e.chain().focus().setImage({ src: alvo }).run()
        }
        setPainel(null)
    }

    const textStyle = e.getAttributes('textStyle')
    const bloco = ativo('heading', { level: 1 }) ? 'h1' : ativo('heading', { level: 2 }) ? 'h2' : ativo('heading', { level: 3 }) ? 'h3' : 'p'

    return (
        <div className={styles.editorWrap}>
            <div className={styles.toolbar}>
                <select className={styles.tbSelect} value={bloco} title="Estilo do parágrafo"
                    onChange={ev => {
                        const v = ev.target.value
                        if (v === 'p') e.chain().focus().setParagraph().run()
                        else e.chain().focus().toggleHeading({ level: Number(v[1]) as 1 | 2 | 3 }).run()
                    }}>
                    <option value="p">Parágrafo</option>
                    <option value="h1">Título</option>
                    <option value="h2">Subtítulo</option>
                    <option value="h3">Seção</option>
                </select>
                <select className={styles.tbSelect} value={textStyle.fontFamily ?? ''} title="Fonte"
                    onChange={ev => ev.target.value ? e.chain().focus().setFontFamily(ev.target.value).run() : e.chain().focus().unsetFontFamily().run()}>
                    {FONTES_EMAIL.map(f => <option key={f.nome} value={f.valor}>{f.nome}</option>)}
                </select>
                <select className={styles.tbSelect} style={{ width: 72 }} value={textStyle.fontSize ?? ''} title="Tamanho da letra"
                    onChange={ev => {
                        const v = ev.target.value
                        const chain = e.chain().focus() as any
                        v ? chain.setMark('textStyle', { fontSize: v }).run() : chain.setMark('textStyle', { fontSize: null }).removeEmptyTextStyle().run()
                    }}>
                    <option value="">Tam.</option>
                    {TAMANHOS_EMAIL.map(t => <option key={t} value={t}>{t.replace('px', '')}</option>)}
                </select>
                <span className={styles.tbSep} />
                <Btn icone={faBold} titulo="Negrito (Ctrl+B)" on={ativo('bold')} acao={() => e.chain().focus().toggleBold().run()} />
                <Btn icone={faItalic} titulo="Itálico (Ctrl+I)" on={ativo('italic')} acao={() => e.chain().focus().toggleItalic().run()} />
                <Btn icone={faUnderline} titulo="Sublinhado (Ctrl+U)" on={ativo('underline')} acao={() => e.chain().focus().toggleUnderline().run()} />
                <Btn icone={faStrikethrough} titulo="Tachado" on={ativo('strike')} acao={() => e.chain().focus().toggleStrike().run()} />
                <label className={styles.tbCor} title="Cor da letra">
                    <span style={{ borderBottomColor: textStyle.color ?? '#111' }}>A</span>
                    <input type="color" value={textStyle.color ?? '#111111'} onChange={ev => e.chain().focus().setColor(ev.target.value).run()} />
                </label>
                <label className={styles.tbCor} title="Marca-texto">
                    <FontAwesomeIcon icon={faHighlighter} />
                    <input type="color" defaultValue="#fff59d" onChange={ev => e.chain().focus().setHighlight({ color: ev.target.value }).run()} />
                </label>
                <span className={styles.tbSep} />
                <Btn icone={faAlignLeft} titulo="Alinhar à esquerda" on={e.isActive({ textAlign: 'left' })} acao={() => e.chain().focus().setTextAlign('left').run()} />
                <Btn icone={faAlignCenter} titulo="Centralizar" on={e.isActive({ textAlign: 'center' })} acao={() => e.chain().focus().setTextAlign('center').run()} />
                <Btn icone={faAlignRight} titulo="Alinhar à direita" on={e.isActive({ textAlign: 'right' })} acao={() => e.chain().focus().setTextAlign('right').run()} />
                <Btn icone={faAlignJustify} titulo="Justificar" on={e.isActive({ textAlign: 'justify' })} acao={() => e.chain().focus().setTextAlign('justify').run()} />
                <span className={styles.tbSep} />
                <Btn icone={faListUl} titulo="Lista" on={ativo('bulletList')} acao={() => e.chain().focus().toggleBulletList().run()} />
                <Btn icone={faListOl} titulo="Lista numerada" on={ativo('orderedList')} acao={() => e.chain().focus().toggleOrderedList().run()} />
                <Btn icone={faQuoteRight} titulo="Citação" on={ativo('blockquote')} acao={() => e.chain().focus().toggleBlockquote().run()} />
                <Btn icone={faMinus} titulo="Linha divisória" acao={() => e.chain().focus().setHorizontalRule().run()} />
                <span className={styles.tbSep} />
                <Btn icone={faLink} titulo="Link" on={ativo('link') || painel === 'link'} acao={() => abrirPainel('link')} />
                <Btn icone={faImage} titulo="Imagem (por endereço)" on={painel === 'imagem'} acao={() => abrirPainel('imagem')} />
                <span className={styles.tbSep} />
                <Btn icone={faRotateLeft} titulo="Desfazer" desligado={!e.can().undo()} acao={() => e.chain().focus().undo().run()} />
                <Btn icone={faRotateRight} titulo="Refazer" desligado={!e.can().redo()} acao={() => e.chain().focus().redo().run()} />
                <Btn icone={faEraser} titulo="Limpar formatação" acao={() => e.chain().focus().unsetAllMarks().clearNodes().run()} />
                <span style={{ flex: 1 }} />
                <Btn icone={faCode} titulo="Editar o HTML" on={modoHtml} acao={() => {
                    if (modoHtml) e.commands.setContent(htmlCru, true)
                    else setHtmlCru(e.getHTML())
                    setModoHtml(m => !m)
                }} />
            </div>

            {painel && (
                <form className={styles.painelUrl} onSubmit={ev => { ev.preventDefault(); aplicarPainel() }}>
                    <span>{painel === 'link' ? 'Endereço do link' : 'Endereço da imagem (https://…)'}</span>
                    <input autoFocus value={url} onChange={ev => setUrl(ev.target.value)}
                        placeholder={painel === 'link' ? 'https://… ou nome@empresa.com (vazio remove o link)' : 'https://…/imagem.png'} />
                    <button type="submit" className={styles.btnPrimarioMini}>Aplicar</button>
                    <button type="button" className={styles.btnLinkMini} onClick={() => setPainel(null)}>Cancelar</button>
                </form>
            )}

            {modoHtml
                ? <textarea className={styles.htmlCru} spellCheck={false} value={htmlCru} style={{ minHeight }}
                    onChange={ev => { setHtmlCru(ev.target.value); onChange(ev.target.value) }} />
                : <EditorContent editor={editor} />}
        </div>
    )
}
