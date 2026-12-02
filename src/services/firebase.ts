// Firebase Cloud Messaging (FCM for Web) no web_admin. Mesmo projeto Firebase do web_menu:
// a config e a chave VAPID são públicas (vão no bundle e no service worker).
import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app';
import {
    getMessaging,
    getToken,
    onMessage,
    isSupported,
    type Messaging,
    type MessagePayload,
} from 'firebase/messaging';

export const firebaseConfig = {
    apiKey: 'AIzaSyCMPZ4i388fsYe6K4oV5BRekZOgvx8Z1hA',
    authDomain: 'krdsystem-79b54.firebaseapp.com',
    projectId: 'krdsystem-79b54',
    storageBucket: 'krdsystem-79b54.firebasestorage.app',
    messagingSenderId: '336282554617',
    appId: '1:336282554617:web:6a62db46e79ab580c11228',
    measurementId: 'G-5609SESK0P',
};

// Par VAPID (Certificados push da Web, no Firebase Console).
export const VAPID_KEY =
    'BHuq2qfyKd5bvrFbL7cjTpxhLpPNcsEI4Y6MTIOitGOEARdnY9R9xbcXug4Uyl-swhbzys14VmCp60kFBrJZYSM';

function firebaseApp(): FirebaseApp {
    return getApps().length ? getApp() : initializeApp(firebaseConfig);
}

let messagingPromise: Promise<Messaging | null> | null = null;

/** Retorna o Messaging se o navegador suportar FCM Web, senão null. */
export function getMessagingIfSupported(): Promise<Messaging | null> {
    if (typeof window === 'undefined') return Promise.resolve(null);
    if (!messagingPromise) {
        messagingPromise = isSupported()
            .then(ok => (ok ? getMessaging(firebaseApp()) : null))
            .catch(() => null);
    }
    return messagingPromise;
}

/**
 * Registra o service worker do FCM e obtém o token do device.
 * Requer a permissão de notificação já concedida. Retorna null se não suportado.
 */
export async function obterFcmToken(): Promise<string | null> {
    const messaging = await getMessagingIfSupported();
    if (!messaging) return null;
    try {
        const registration = await navigator.serviceWorker.register('/firebase-messaging-sw.js');
        // O SW precisa estar ativo antes do getToken (senão falha na 1ª chamada).
        await navigator.serviceWorker.ready;
        const token = await getToken(messaging, { vapidKey: VAPID_KEY, serviceWorkerRegistration: registration });
        return token || null;
    } catch (err) {
        console.error('[push] falha ao obter o token FCM:', err);
        return null;
    }
}

/** Mensagens com a aba aberta e em primeiro plano. Retorna a função que cancela a assinatura. */
export async function onForegroundMessage(cb: (payload: MessagePayload) => void): Promise<() => void> {
    const messaging = await getMessagingIfSupported();
    if (!messaging) return () => { };
    return onMessage(messaging, cb);
}
