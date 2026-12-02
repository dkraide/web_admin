/* Service Worker do Firebase Cloud Messaging (web_admin).
   Recebe o push com a aba em segundo plano ou fechada e exibe a notificação. O backend manda
   mensagens data-only: title, body, url (caminho aberto no clique) e tag (agrupa por conversa/chamado). */

importScripts('https://www.gstatic.com/firebasejs/10.12.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.12.0/firebase-messaging-compat.js');

firebase.initializeApp({
    apiKey: 'AIzaSyCMPZ4i388fsYe6K4oV5BRekZOgvx8Z1hA',
    authDomain: 'krdsystem-79b54.firebaseapp.com',
    projectId: 'krdsystem-79b54',
    storageBucket: 'krdsystem-79b54.firebasestorage.app',
    messagingSenderId: '336282554617',
    appId: '1:336282554617:web:6a62db46e79ab580c11228',
    measurementId: 'G-5609SESK0P',
});

const messaging = firebase.messaging();

// A versão nova do SW assume o controle na hora (evita SW antigo em cache).
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

messaging.onBackgroundMessage((payload) => {
    const data = payload.data || {};
    return self.registration.showNotification(data.title || 'KRD System', {
        body: data.body || '',
        icon: '/krd_logo_icon.png',
        badge: '/krd_logo_icon.png',
        // Mesma tag = a notificação da conversa é substituída (e avisa de novo), sem empilhar dezenas.
        tag: data.tag || 'krd-admin',
        renotify: true,
        data,
    });
});

// Clique: usa uma aba já aberta do sistema (navegando até o destino) ou abre uma nova.
self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    const data = event.notification.data || {};
    const alvo = new URL(data.url || '/', self.location.origin).href;

    event.waitUntil(
        clients.matchAll({ type: 'window', includeUncontrolled: true }).then((lista) => {
            for (const c of lista) {
                if (c.url.startsWith(self.location.origin) && 'focus' in c) {
                    return (c.navigate ? c.navigate(alvo) : Promise.resolve(c)).then((w) => (w || c).focus());
                }
            }
            if (clients.openWindow) return clients.openWindow(alvo);
        })
    );
});
