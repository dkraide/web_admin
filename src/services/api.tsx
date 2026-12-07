import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { parseCookies, setCookie } from 'nookies';
import { AuthTokenError } from './errors/AuthTokenError';
import { signOut } from '../contexts/AuthContext';

export const API_BASE_URL =
    process.env.NODE_ENV === "development"
        ? "http://localhost:7020/api"
        : "https://pdv.krdsys.tech/api";

export const TOKEN_COOKIE = '@web_admin.token';
export const REFRESH_TOKEN_COOKIE = '@web_admin.refreshToken';

const COOKIE_MAX_AGE = 60 * 60 * 24 * 30;
// Renova antes de vencer quando faltar menos que isso (o JWT dura 48h).
const RENOVAR_ANTES_MS = 5 * 60 * 1000;

const isBrowser = () => typeof window !== 'undefined';

type RetryConfig = InternalAxiosRequestConfig & { _retry?: boolean };

/** Grava o access token e, quando vier, o refresh token (login e /User/Refresh). */
export function salvarTokens(token: string, refreshToken?: string | null, refreshTokenExpiration?: string | null) {
    setCookie(undefined, TOKEN_COOKIE, token, { maxAge: COOKIE_MAX_AGE, path: "/" });
    if (refreshToken) {
        const expira = refreshTokenExpiration ? new Date(refreshTokenExpiration).getTime() : NaN;
        const maxAge = Number.isFinite(expira)
            ? Math.max(60, Math.floor((expira - Date.now()) / 1000))
            : COOKIE_MAX_AGE;
        setCookie(undefined, REFRESH_TOKEN_COOKIE, refreshToken, { maxAge, path: "/" });
    }
}

/** Momento (ms) em que o JWT expira, lido do claim exp; null se não der pra ler. */
function expiracaoDoToken(token?: string): number | null {
    if (!token) return null;
    try {
        const payload = token.split('.')[1];
        const json = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')));
        return typeof json.exp === 'number' ? json.exp * 1000 : null;
    } catch {
        return null;
    }
}

// Uma renovação por vez: requisições simultâneas que tomam 401 (ou que renovam de forma
// proativa) esperam a mesma promise em vez de cada uma gastar o refresh token.
let renovacaoEmAndamento: Promise<string> | null = null;

export function renovarToken(): Promise<string> {
    if (!renovacaoEmAndamento) {
        renovacaoEmAndamento = executarRenovacao().finally(() => {
            renovacaoEmAndamento = null;
        });
    }
    return renovacaoEmAndamento;
}

async function executarRenovacao(): Promise<string> {
    const refreshToken = parseCookies(undefined)[REFRESH_TOKEN_COOKIE];
    if (!refreshToken) throw new AuthTokenError();

    try {
        // axios "cru": não passa pelos interceptors deste arquivo (evita laço de 401).
        const { data } = await axios.post(`${API_BASE_URL}/User/Refresh`, { refreshToken });
        salvarTokens(data.token, data.refreshToken, data.refreshTokenExpiration);
        return data.token as string;
    } catch (err) {
        // Outra aba pode ter renovado com o mesmo refresh token um instante antes: o
        // backend recusa o token antigo, mas o cookie já tem o par novo.
        const cookies = parseCookies(undefined);
        if (cookies[REFRESH_TOKEN_COOKIE] && cookies[REFRESH_TOKEN_COOKIE] !== refreshToken && cookies[TOKEN_COOKIE]) {
            return cookies[TOKEN_COOKIE];
        }
        throw err;
    }
}

export function setupAPIClient(ctx = undefined) {
    let cookies = parseCookies(ctx);

    const api = axios.create({
        baseURL: API_BASE_URL,
        headers: {
            Authorization: `Bearer ${cookies[TOKEN_COOKIE]}`,
        }
    });

    // No navegador o token é lido do cookie a cada requisição: depois de uma renovação
    // todas as instâncias (api, apiFormData...) passam a usar o novo sem precisar recriar.
    api.interceptors.request.use(async (config) => {
        if (!isBrowser()) return config;

        const atual = parseCookies(undefined);
        let token = atual[TOKEN_COOKIE];
        if (!token) return config;

        const expira = expiracaoDoToken(token);
        if (atual[REFRESH_TOKEN_COOKIE] && expira !== null && expira - Date.now() < RENOVAR_ANTES_MS) {
            try {
                token = await renovarToken();
            } catch {
                // Segue com o token atual; se der 401 o interceptor de resposta decide.
            }
        }

        config.headers.Authorization = `Bearer ${token}`;
        return config;
    });

    api.interceptors.response.use(response => {
        return response;
    }, async (error: AxiosError) => {
        if (error.response?.status === 401) {
            if (!isBrowser()) {
                return Promise.reject(new AuthTokenError());
            }

            const original = error.config as RetryConfig | undefined;
            const temRefresh = !!parseCookies(undefined)[REFRESH_TOKEN_COOKIE];

            // Renova uma única vez por requisição e repete a original com o token novo.
            if (original && !original._retry && temRefresh) {
                original._retry = true;
                try {
                    const token = await renovarToken();
                    original.headers.Authorization = `Bearer ${token}`;
                    return api(original);
                } catch {
                    signOut();
                    return Promise.reject(error);
                }
            }

            //sem refresh token (ou a repetição também deu 401): desloga
            signOut();
        }

        return Promise.reject(error);
    })

    return api;

}
