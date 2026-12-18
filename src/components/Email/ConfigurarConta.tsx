import { useEffect, useState } from 'react'
import { Button, Form, Modal, Spinner } from 'react-bootstrap'
import { toast } from 'react-toastify'
import { emailApi, erroEmail, EmailConta } from '@/services/emailApi'

interface Props {
    show: boolean
    /** Sem conta ainda: o modal não pode ser dispensado (a tela não funciona sem a caixa). */
    obrigatorio?: boolean
    conta: EmailConta | null
    onClose: () => void
    onSalvo: (c: EmailConta) => void
    onRemovido: () => void
}

/**
 * Cadastro da caixa de e-mail do usuário. A senha só vai ao servidor (criptografada lá) e nunca volta:
 * em edição, deixar em branco mantém a senha atual.
 */
export default function ConfigurarConta({ show, obrigatorio, conta, onClose, onSalvo, onRemovido }: Props) {
    const [endereco, setEndereco] = useState('')
    const [senha, setSenha] = useState('')
    const [nome, setNome] = useState('')
    const [salvando, setSalvando] = useState(false)

    useEffect(() => {
        if (!show) return
        setEndereco(conta?.endereco ?? '')
        setNome(conta?.nomeExibicao ?? '')
        setSenha('')
    }, [show, conta])

    const salvar = async () => {
        setSalvando(true)
        try {
            const c = await emailApi.salvarConta({ endereco: endereco.trim(), senha, nomeExibicao: nome.trim() || undefined })
            toast.success('Caixa de e-mail conectada.')
            onSalvo(c)
        } catch (e) {
            toast.error(erroEmail(e, 'Não foi possível salvar a caixa.'))
        } finally {
            setSalvando(false)
        }
    }

    const remover = async () => {
        if (!window.confirm('Remover a caixa de e-mail deste usuário? Os e-mails continuam no servidor.')) return
        setSalvando(true)
        try {
            await emailApi.removerConta()
            toast.success('Caixa removida.')
            onRemovido()
        } catch (e) {
            toast.error(erroEmail(e, 'Não foi possível remover.'))
        } finally {
            setSalvando(false)
        }
    }

    const emEdicao = !!conta?.configurada

    return (
        <Modal show={show} onHide={obrigatorio ? undefined : onClose} backdrop={obrigatorio ? 'static' : true} keyboard={!obrigatorio} centered>
            <Modal.Header closeButton={!obrigatorio}>
                <Modal.Title>{emEdicao ? 'Minha caixa de e-mail' : 'Conectar minha caixa de e-mail'}</Modal.Title>
            </Modal.Header>
            <Modal.Body>
                {!emEdicao && (
                    <p className="text-muted">
                        Informe o e-mail e a senha da sua caixa. Testamos o acesso antes de salvar. A senha fica criptografada
                        no servidor e não aparece mais depois de salva.
                    </p>
                )}
                <Form.Group className="mb-3">
                    <Form.Label>E-mail</Form.Label>
                    <Form.Control type="email" value={endereco} onChange={e => setEndereco(e.target.value)}
                        placeholder="seunome@empresa.com" autoComplete="off" />
                </Form.Group>
                <Form.Group className="mb-3">
                    <Form.Label>Senha da caixa</Form.Label>
                    <Form.Control type="password" value={senha} onChange={e => setSenha(e.target.value)}
                        placeholder={emEdicao ? 'Deixe em branco para manter a atual' : ''} autoComplete="new-password" />
                </Form.Group>
                <Form.Group>
                    <Form.Label>Nome que aparece nos e-mails enviados <span className="text-muted">(opcional)</span></Form.Label>
                    <Form.Control value={nome} onChange={e => setNome(e.target.value)} placeholder="Fulano da KRD" />
                </Form.Group>
            </Modal.Body>
            <Modal.Footer className="justify-content-between">
                <div>
                    {emEdicao && (
                        <Button variant="outline-danger" onClick={remover} disabled={salvando}>Remover caixa</Button>
                    )}
                </div>
                <div className="d-flex gap-2">
                    {!obrigatorio && <Button variant="secondary" onClick={onClose} disabled={salvando}>Cancelar</Button>}
                    <Button onClick={salvar} disabled={salvando || !endereco.trim() || (!emEdicao && !senha)}>
                        {salvando ? <Spinner size="sm" animation="border" /> : 'Testar e salvar'}
                    </Button>
                </div>
            </Modal.Footer>
        </Modal>
    )
}
