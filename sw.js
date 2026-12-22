/* Faz o app abrir sem internet e, onde o sistema deixa, avisar com ele fechado.
   Não precisa mudar versão a cada ajuste: a cada abertura ele confere os arquivos e troca os que mudaram. */
importScripts('js/calculo.js', 'js/dados.js', 'js/agenda.js');

const CACHE = 'carteira-2';
const ARQUIVOS = [
  './', 'estilo.css', 'manifest.webmanifest', 'js/calculo.js', 'js/dados.js', 'js/agenda.js', 'js/app.js',
  'icones/icone-180.png', 'icones/icone-192.png', 'icones/icone-512.png', 'icones/icone-mascara-512.png'
];
const url = a => new URL(a, self.registration.scope).href;
const DO_APP = new Set(ARQUIVOS.map(url));
const TAXAS = url('taxas.json');

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await c.addAll(ARQUIVOS.map(a => new Request(url(a), { cache: 'reload' })));
    try { await c.add(new Request(TAXAS, { cache: 'reload' })); } catch (err) { /* sem as taxas o app abre igual */ }
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin !== self.location.origin) return;             // Banco Central: direto, sem guardar
  const limpo = u.origin + u.pathname;
  if (limpo === TAXAS) return e.respondWith(redePrimeiro(r));
  if (r.mode === 'navigate' && (limpo === url('./') || limpo === url('index.html'))) {
    e.respondWith(guardado(url('./'), r));
    e.waitUntil(renovar());
    return;
  }
  if (DO_APP.has(limpo)) e.respondWith(guardado(limpo, r));   // o resto (ex.: meus-dados) passa direto, sem guardar
});

async function guardado(chave, pedido) {
  const c = await caches.open(CACHE);
  return (await c.match(chave)) || fetch(pedido);
}
async function redePrimeiro(pedido) {
  const c = await caches.open(CACHE);
  try {
    const r = await fetch(pedido);
    if (r.ok) await c.put(TAXAS, r.clone());
    return r;
  } catch (err) {
    const velho = await c.match(TAXAS);
    if (velho) return velho;
    throw err;
  }
}

/* troca os arquivos do app quando há versão nova; se um falhar, não troca nenhum */
let renovando = null;
function renovar() {
  if (!renovando) renovando = trocarArquivos().catch(() => {}).finally(() => { renovando = null; });
  return renovando;
}
async function trocarArquivos() {
  const c = await caches.open(CACHE);
  const novos = [];
  for (const a of ARQUIVOS) {
    const r = await fetch(new Request(url(a), { cache: 'no-cache' }));
    if (!r.ok) return;
    const velho = await c.match(url(a));
    if (!velho || !iguais(await velho.arrayBuffer(), await r.clone().arrayBuffer())) novos.push([a, r]);
  }
  if (!novos.length) return;
  for (const [a, r] of novos) await c.put(url(a), r);
  for (const cli of await self.clients.matchAll({ type: 'window' })) cli.postMessage('versao-nova');
}
function iguais(a, b) {
  if (a.byteLength !== b.byteLength) return false;
  const x = new Uint8Array(a), y = new Uint8Array(b);
  for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return false;
  return true;
}

/* ---------- avisos com o app fechado (Chrome no Android, app instalado) ---------- */
self.addEventListener('periodicsync', e => { if (e.tag === 'vencimentos') e.waitUntil(avisar()); });
async function avisar() {
  if (!(await Dados.tudo()).cfg.avisar) return;
  try { await Dados.atualizarTaxas(); } catch (err) { /* sem rede: avisa com o que já tem */ }   // pega a mudança da Selic
  const est = await Dados.tudo();
  const hj = Calc.hoje(), av = Object.assign({}, est.cfg.avisados);
  const lista = Agenda.notificacoes(est, hj);
  for (const n of lista.slice(0, 5)) {
    await self.registration.showNotification(n.titulo, { body: n.corpo, tag: n.tag, icon: 'icones/icone-192.png', lang: 'pt-BR' });
    av[n.chave] = hj;
  }
  if (lista.length) await Dados.guardar('cfg', Object.assign(est.cfg, { avisados: av }));
}
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil((async () => {
    const abertas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (abertas.length) return abertas[0].focus();
    return self.clients.openWindow(url('./#agenda'));
  })());
});
