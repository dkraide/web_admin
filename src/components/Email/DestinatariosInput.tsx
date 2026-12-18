import { useMemo, useRef, useState } from 'react'
import styles from './email.module.scss'

const EMAIL_RE = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/

export const emailValido = (s: string) => EMAIL_RE.test(s)

/** Aceita "Nome <a@b.com>", "a@b.com" ou vários separados por vírgula, ponto e vírgula, espaço ou quebra de linha. */
export function extrairEnderecos(texto: string): string[] {
    return texto
        .split(/[,;\n\s]+/)
        .map(t => t.replace(/^.*</, '').replace(/>.*$/, '').replace(/^["']|["']$/g, '').trim())
        .filter(Boolean)
}

interface Props {
    valor: string[]
    onChange: (v: string[]) => void
    placeholder?: string
    sugestoes?: string[]
    autoFocus?: boolean
}

export default function DestinatariosInput({ valor, onChange, placeholder, sugestoes = [], autoFocus }: Props) {
    const [texto, setTexto] = useState('')
    const [foco, setFoco] = useState(false)
    const ref = useRef<HTMLInputElement>(null)

    const adicionar = (itens: string[]) => {
        const novos = itens.filter(i => !valor.some(v => v.toLowerCase() === i.toLowerCase()))
        if (novos.length) onChange([...valor, ...novos])
        setTexto('')
    }

    const confirmar = () => { const t = extrairEnderecos(texto); if (t.length) adicionar(t); else setTexto('') }

    const sugeridos = useMemo(() => {
        const q = texto.trim().toLowerCase()
        if (q.length < 2) return []
        return sugestoes.filter(s => s.toLowerCase().includes(q) && !valor.includes(s)).slice(0, 6)
    }, [texto, sugestoes, valor])

    return (
        <div className={`${styles.chips} ${foco ? styles.chipsFoco : ''}`} onClick={() => ref.current?.focus()}>
            {valor.map((v, i) => (
                <span key={v} className={`${styles.chip} ${emailValido(v) ? '' : styles.chipErro}`} title={emailValido(v) ? v : 'Endereço inválido'}>
                    {v}
                    <button type="button" aria-label={`Remover ${v}`} onClick={ev => { ev.stopPropagation(); onChange(valor.filter((_, j) => j !== i)) }}>×</button>
                </span>
            ))}
            <input
                ref={ref}
                autoFocus={autoFocus}
                value={texto}
                placeholder={valor.length === 0 ? placeholder : ''}
                onChange={ev => {
                    const v = ev.target.value
                    // vírgula, ponto e vírgula ou espaço fecham o chip
                    if (/[,;\s]$/.test(v) && v.trim().length > 1) { adicionar(extrairEnderecos(v)); return }
                    setTexto(v)
                }}
                onKeyDown={ev => {
                    if (ev.key === 'Enter' || ev.key === 'Tab') {
                        if (texto.trim()) { ev.preventDefault(); confirmar() }
                    } else if (ev.key === 'Backspace' && !texto && valor.length) {
                        onChange(valor.slice(0, -1))
                    }
                }}
                onPaste={ev => {
                    const t = ev.clipboardData.getData('text')
                    if (/[,;\n\s]/.test(t.trim())) { ev.preventDefault(); adicionar(extrairEnderecos(t)) }
                }}
                onFocus={() => setFoco(true)}
                onBlur={() => { setFoco(false); confirmar() }}
            />
            {foco && sugeridos.length > 0 && (
                <div className={styles.sugestoes}>
                    {sugeridos.map(s => (
                        <button key={s} type="button" onMouseDown={ev => { ev.preventDefault(); adicionar([s]) }}>{s}</button>
                    ))}
                </div>
            )}
        </div>
    )
}
