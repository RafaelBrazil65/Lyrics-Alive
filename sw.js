// Guarda o aplicativo no aparelho para funcionar sem internet. Troque a versão a cada publicação.
const APP = 'cifra-viva-app-5', MODELO = 'cifra-viva-modelo-1', RECEBIDO = 'cifra-viva-recebido';
const ARQUIVOS = ['./', 'estilo.css', 'manifest.json', 'lib/vosk.js', 'icones/192.png', 'icones/512.png',
  'src/app.js', 'src/cifra.js', 'src/importar.js', 'src/diagnostico.js', 'src/seguidor.js', 'src/tom.js', 'src/voz.js'];
self.addEventListener('install', (e) => e.waitUntil(
  caches.open(APP).then((c) => c.addAll(ARQUIVOS.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('cifra-viva-') && k !== APP && k !== MODELO && k !== RECEBIDO) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', (e) => {
  const { request: r } = e;
  // Texto vindo do Compartilhar do Android: fica no aparelho até o aplicativo abrir.
  if (r.method === 'POST' && new URL(r.url).pathname.endsWith('/compartilhar')) {
    e.respondWith((async () => {
      const f = await r.formData();
      const dados = Object.fromEntries(['titulo', 'texto', 'endereco'].map((k) => [k, String(f.get(k) ?? '')]));
      await (await caches.open(RECEBIDO)).put('recebido', new Response(JSON.stringify({ ...dados, chegada: Date.now() })));
      return Response.redirect('./', 303);
    })());
    return;
  }
  if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  e.respondWith(caches.match(r.mode === 'navigate' ? './' : r, { ignoreSearch: true }).then((c) => c ?? fetch(r)));
});
