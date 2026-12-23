// Replace the old offline navigation fallback. Never cache the authenticated
// shell, and never delete IndexedDB, OPFS, or user-created budgets.
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
