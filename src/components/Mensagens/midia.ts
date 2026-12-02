/** Utilitários de gravação de áudio/vídeo no navegador (MediaRecorder). */

/** Primeiro tipo suportado pelo navegador, na ordem de preferência (o WhatsApp lida melhor com ogg/mp4 que com webm). */
export function escolherMime(candidatos: string[]): string | undefined {
    if (typeof MediaRecorder === 'undefined') return undefined;
    return candidatos.find(c => MediaRecorder.isTypeSupported(c));
}

export const MIMES_AUDIO = ['audio/ogg;codecs=opus', 'audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'];
export const MIMES_VIDEO = ['video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];

function extensao(mime: string) {
    if (mime.includes('ogg')) return 'ogg';
    if (mime.includes('mp4')) return mime.startsWith('audio') ? 'm4a' : 'mp4';
    return 'webm';
}

/** Monta o File a partir dos pedaços gravados, sem o sufixo ";codecs=" no tipo. */
export function montarArquivo(chunks: Blob[], mime: string, prefixo: 'audio' | 'video'): File {
    const tipo = mime.split(';')[0];
    return new File(chunks, `${prefixo}-${Date.now()}.${extensao(mime)}`, { type: tipo });
}

export function pararStream(stream: MediaStream | null | undefined) {
    stream?.getTracks().forEach(t => t.stop());
}

export function fmtDuracao(segundos: number) {
    const m = Math.floor(segundos / 60);
    const s = segundos % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
}

export function mensagemErroMidia(e: unknown, o: 'microfone' | 'câmera') {
    const nome = (e as DOMException)?.name;
    if (nome === 'NotAllowedError' || nome === 'SecurityError')
        return `Permissão negada para usar o ${o}. Libere o acesso no navegador (ícone de cadeado na barra de endereço).`;
    if (nome === 'NotFoundError' || nome === 'OverconstrainedError')
        return `Nenhum ${o} encontrado neste computador.`;
    if (nome === 'NotReadableError')
        return `O ${o} está em uso por outro programa.`;
    return `Não foi possível acessar o ${o}.`;
}
