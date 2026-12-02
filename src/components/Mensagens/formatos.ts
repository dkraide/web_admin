export function fmtMoeda(valor: number) {
    return valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

/** Datas da API vêm como "2026-12-02T00:00:00" (sem fuso): formata sem passar por Date para não deslocar o dia. */
export function fmtData(iso: string | null | undefined) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
    return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
}

/** Vencida = não paga, não cancelada e vencimento antes de hoje. */
export function estaVencida(f: { dataVencimento: string; isPago: boolean; isCancelado: boolean }) {
    if (f.isPago || f.isCancelado) return false;
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(f.dataVencimento || '');
    if (!m) return false;
    const venc = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);
    return venc < hoje;
}
