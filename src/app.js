import { lerCifra } from './cifra.js';
import { extrairCifra, importar } from './importar.js';
import { Diagnostico, idioma } from './diagnostico.js';
import { Acompanhante } from './seguidor.js';
import { tomValido, transpor } from './tom.js';
import { baixarVoz, escutar, vozGuardada } from './voz.js';

const $ = (id) => document.getElementById(id);
const CHAVE = 'cifra-viva-musicas';
const EXEMPLO = { id: 'exemplo', titulo: 'Lampião na varanda', artista: 'Exemplo para testar', tom: 0, texto:
`[Intro] G  D/F#  Em7  C9

[Verso]
G              D/F#
Acendi o lampião na varanda
Em7            C9
E o vento trouxe cheiro de café
G            D
Minha viola conversa com a lua
C             G
Enquanto a chuva molha o meu chapéu

[Refrão]
C          D
Toca devagar, coração
Bm7(b5)      E7
Que a estrada ainda vai longe

[Final]
Dorme sereno o velho moinho
Esperando a manhã clarear` };

const musicaValida = (m) => m && typeof m.id === 'string' && typeof m.titulo === 'string' && typeof m.texto === 'string';
const limpar = (m) => ({ id: m.id, titulo: m.titulo, artista: String(m.artista ?? ''), texto: m.texto, tom: tomValido(m.tom) });
let danificada = null;
function carregarMusicas() {
  let boas = [];
  const bruto = localStorage.getItem(CHAVE);
  if (bruto === null) return [EXEMPLO];
  try {
    const lista = JSON.parse(bruto);
    if (Array.isArray(lista)) boas = lista.filter(musicaValida).map(limpar);
    if (boas.length === lista.length) return boas;
  } catch { /* tratado abaixo */ }
  danificada = bruto;
  try { localStorage.setItem(`${CHAVE}-danificada`, bruto); } catch { /* sem espaço */ }
  return boas.length ? boas : [EXEMPLO];
}
let musicas = carregarMusicas();
let diag = null, linhasLidas = [];
let atual, palavras, elementos, acomp, parar, trava, tentativa = 0, seguindo = true;
let marcada = -1, recuos = 0;
let toque = null; // posição do seguidor logo após um toque; silêncio não pode mover a marca
let tamanho = Number(localStorage.getItem('cifra-viva-tamanho')) || 22;
// Só troca a lista em memória depois de conseguir gravar.
function gravar(lista) {
  try {
    localStorage.setItem(CHAVE, JSON.stringify(lista));
    musicas = lista;
    return true;
  } catch { return false; }
}
const trocar = (nova) => musicas.map((m) => (m.id === nova.id ? nova : m));
const criar = (tag, classe, texto) => {
  const e = document.createElement(tag);
  if (classe) e.className = classe;
  if (texto != null) e.textContent = texto;
  return e;
};
const mostrar = (id) => { for (const t of ['lista', 'editor', 'palco']) $(t).hidden = t !== id; scrollTo(0, 0); };

function listar() {
  mostrar('lista');
  oferecerRascunhos();
  const q = $('busca').value.toLowerCase();
  const itens = musicas.filter((m) => `${m.titulo} ${m.artista}`.toLowerCase().includes(q))
    .sort((a, b) => a.titulo.localeCompare(b.titulo, 'pt-BR'));
  $('musicas').replaceChildren(...itens.map((m) => {
    const li = criar('li'), b = criar('button');
    b.append(criar('b', '', m.titulo), criar('span', '', m.artista));
    b.onclick = () => abrir(m);
    li.append(b);
    return li;
  }));
  if (!itens.length) $('musicas').append(criar('li', 'vazio', q ? 'Nenhuma música encontrada.' : 'Toque em Nova música para colar sua primeira cifra.'));
}

let edicao = '';
function editar(m, chave = m?.id ?? `nova-${Date.now()}`) {
  atual = m;
  edicao = chave;
  $('titulo').value = m?.titulo ?? '';
  $('artista').value = m?.artista ?? '';
  $('texto').value = m?.texto ?? '';
  $('excluir').hidden = !m;
  $('excluir').textContent = 'Excluir música';
  $('erro').textContent = '';
  $('recado').textContent = '';
  $('colar').textContent = 'Colar cifra';
  $('cancelar').textContent = 'Cancelar';
  const pendente = m && lerRascunhos()[chave];
  if (pendente) { preencher(pendente); $('recado').textContent = 'Recuperei sua edição não salva.'; }
  mostrar('editor');
}

function desenhar() {
  const { linhas, palavras: ps } = lerCifra(atual.texto);
  palavras = ps;
  linhasLidas = linhas;
  elementos = [];
  const folha = $('folha');
  folha.replaceChildren();
  const acordes = (t) => [...t.matchAll(/\S+/g)].map((a) => ({ t: transpor(a[0], atual.tom), c: a.index }));
  let pendentes = null;
  linhas.forEach((l, n) => {
    if (l.tipo === 'acordes' && linhas[n + 1]?.tipo === 'letra') { pendentes = acordes(l.texto); return; }
    const div = criar('div', `linha ${l.tipo}`);
    if (l.tipo === 'letra') {
      const toks = [...l.texto.matchAll(/\S+/g)];
      toks.forEach((tok, i) => {
        const fim = toks[i + 1]?.index ?? Infinity;
        const pal = criar('span', 'pal');
        if (pendentes) {
          const meus = pendentes.filter((a) => a.c < fim && (i === 0 || a.c >= tok.index));
          const ac = criar('span', 'ac', meus.map((a) => a.t).join(' '));
          if (meus[0]?.c > tok.index) ac.style.paddingLeft = `${Math.min(meus[0].c - tok.index, tok[0].length) * 0.5}em`;
          pal.append(ac);
        }
        pal.append(criar('span', 'tx', tok[0]));
        palavras.forEach((p, k) => { if (p.linha === n && p.inicio === tok.index) elementos[k] = pal; });
        div.append(pal);
      });
      pendentes = null;
      const primeira = palavras.findIndex((p) => p.linha === n);
      if (primeira >= 0) div.onclick = () => { if (getSelection()?.toString()) return; acomp.irPara(primeira - 1); seguir(true); marcar(primeira); toque = primeira - 1; };
    } else if (l.tipo === 'acordes') {
      div.classList.add('solto');
      div.append(...acordes(l.texto).map((a) => criar('span', 'ac', a.t)));
    } else if (l.tipo === 'secao') {
      div.classList.add('solto');
      div.append(`${l.nome}  `, ...(l.acordes ? acordes(l.resto).map((a) => criar('span', 'ac', a.t)) : [l.resto]));
    } else div.textContent = l.texto;
    folha.append(div);
  });
  $('tom').textContent = atual.tom > 0 ? `+${atual.tom}` : atual.tom;
}

function marcar(p) {
  marcada = p;
  recuos = 0;
  document.querySelectorAll('.aqui,.agora').forEach((e) => e.classList.remove('aqui', 'agora'));
  const e = elementos[p];
  elementos.forEach((x, i) => { if (x !== e) x.classList.toggle('dita', i < p); });
  e?.classList.remove('dita');
  if (!e) return;
  e.classList.add('aqui');
  e.parentElement.classList.add('agora');
  if (seguindo) rolar();
}
let alvo = null;
function rolar() {
  const l = document.querySelector('.agora');
  if (!l) return;
  const y = Math.max(0, l.getBoundingClientRect().top + scrollY - innerHeight * 0.3);
  if (alvo !== null && Math.abs(alvo - y) < 4) return;
  alvo = y;
  scrollTo({ top: y, behavior: 'smooth' });
}
function seguir(sim) { seguindo = sim; alvo = null; $('retomar').hidden = sim; }

function abrir(m) {
  atual = m;
  $('nome').textContent = m.titulo;
  mostrar('palco');
  desenhar();
  marcada = -1;
  recuos = 0;
  toque = null;
  travar();
  acomp = new Acompanhante(palavras);
  seguir(true);
  diag = null;
  $('ouvido').textContent = '';
  $('diagnostico').hidden = true;
  $('aviso').textContent = idioma(palavras) === 'ingles'
    ? 'Esta letra parece estar em inglês. Por enquanto, a voz só entende português.'
    : 'Toque em um verso para começar dele.';
}

// A tela fica acesa enquanto a música está aberta, com ou sem a voz ligada.
async function travar() {
  try {
    if (trava && !trava.released) return;
    const t = await navigator.wakeLock?.request('screen');
    if ($('palco').hidden || (trava && !trava.released)) t?.release();
    else trava = t;
  } catch { /* sem suporte */ }
}
const destravar = () => { trava?.release(); trava = undefined; };
function silenciar() {
  tentativa++;
  parar?.();
  parar = undefined;
  acomp?.encerrar();
  $('ouvido').textContent = '';
  $('diagnostico').hidden = !diag;
  $('ouvir').textContent = 'Cantar';
  $('ouvir').style.setProperty('--vol', 0);
}
async function cantar() {
  if ($('ouvir').textContent !== 'Cantar') { silenciar(); $('aviso').textContent = 'Pausado.'; return; }
  const minha = ++tentativa, controle = new AbortController();
  parar = () => controle.abort();
  $('ouvir').textContent = 'Parar';
  $('aviso').textContent = 'Preparando a voz…';
  $('diagnostico').hidden = true;
  $('diagnostico').textContent = 'Copiar diagnóstico';
  diag = new Diagnostico(atual, linhasLidas, palavras);
  try {
    await escutar({
      sinal: controle.signal,
      vocabulario: [...new Set(palavras.map((p) => p.falada).filter((p) => /^\p{L}+$/u.test(p)))],
      aoProgredir: (p) => { if (minha === tentativa) $('aviso').textContent = p === null ? 'Carregando a voz…' : `Baixando a voz, só na primeira vez: ${p}%`; },
      aoOuvir: (t, fim) => {
        if (minha !== tentativa) return;
        const p = fim ? acomp.final(t) : acomp.parcial(t);
        const limpo = t.replaceAll('[unk]', '…').trim();
        if (limpo) $('ouvido').textContent = `\u200e${limpo.split(/\s+/).slice(-8).join(' ')}\u200e`;
        if (fim) diag.frase(limpo, p);
        if (p === toque) return;
        toque = null;
        // Um recuo só vale depois de se manter: o parcial costuma se corrigir sozinho.
        if (p > marcada || (p < marcada && p >= 0 && (fim || ++recuos >= 8))) marcar(p);
        else if (p === marcada) recuos = 0;
      },
      aoInterromper: () => {
        if (minha !== tentativa) return;
        silenciar();
        $('aviso').textContent = 'O microfone foi interrompido. Toque em Cantar para continuar.';
      },
      aoVolume: (v) => { if (minha === tentativa) { diag.volume(v); $('ouvir').style.setProperty('--vol', v); } },
    });
    if (minha !== tentativa) return;
    $('aviso').textContent = 'Ouvindo. Pode cantar.';
  } catch (e) {
    if (minha !== tentativa) return;
    console.error(e);
    silenciar();
    $('aviso').textContent = e.name === 'NotAllowedError'
      ? 'O microfone está bloqueado. Libere o acesso nas configurações do navegador.'
      : 'Não foi possível iniciar a voz. Verifique a internet no primeiro uso e tente de novo.';
  }
}

const endereco = () => {
  const q = $('busca').value.trim();
  $('site').href = `https://www.cifraclub.com.br/${q ? `?q=${encodeURIComponent(q)}` : ''}`;
};
$('busca').oninput = () => { listar(); endereco(); };
function preencherCifra({ texto, retiradas }, completo, recado) {
  $('texto').value = texto;
  $('recado').textContent = recado;
  if (!retiradas) return;
  const b = criar('button', '', 'Usar texto completo');
  b.type = 'button';
  b.onclick = () => { $('texto').value = completo; $('recado').textContent = 'Texto completo restaurado.'; guardarRascunho(); };
  $('recado').append(` Retirei ${retiradas} linha(s) do site. `, b);
}
$('colar').onclick = async (ev) => {
  const b = ev.currentTarget;
  if ($('texto').value.trim() && b.textContent === 'Colar cifra') { b.textContent = 'Substituir a cifra atual?'; return; }
  b.textContent = 'Colar cifra';
  try {
    const t = await navigator.clipboard.readText();
    if (!t.trim()) { $('recado').textContent = 'Não há texto copiado.'; return; }
    preencherCifra(extrairCifra(t), t, 'Cifra colada. Confira antes de salvar.');
    guardarRascunho();
  } catch { $('recado').textContent = 'Segure o dedo no campo Cifra e toque em Colar.'; }
};

// O que foi digitado e não salvo sobrevive a recarga, a fechamento e a novos compartilhamentos.
// Cada edição tem o próprio rascunho, para uma nunca apagar a outra.
const RASCUNHOS = 'cifra-viva-rascunhos';
function lerRascunhos() {
  try {
    const r = JSON.parse(localStorage.getItem(RASCUNHOS));
    return Object.fromEntries(Object.entries(r ?? {}).filter(([, v]) => v && ['titulo', 'artista', 'texto'].every((c) => typeof v[c] === 'string')));
  } catch { return {}; }
}
function gravarRascunhos(r) {
  try { localStorage.setItem(RASCUNHOS, JSON.stringify(r)); } catch { /* sem espaço */ }
}
const preencher = (r) => { for (const c of ['titulo', 'artista', 'texto']) $(c).value = r[c]; };
function guardarRascunho() {
  gravarRascunhos({ ...lerRascunhos(), [edicao]: { titulo: $('titulo').value, artista: $('artista').value, texto: $('texto').value } });
}
$('editor').addEventListener('input', guardarRascunho);
function encerrarEdicao() {
  const { [edicao]: _, ...resto } = lerRascunhos();
  gravarRascunhos(resto);
  if (edicao.startsWith('recebida-')) caches.open(RECEBIDO).then((c) => c.delete('recebido')).catch(() => {});
}
function oferecerRascunhos() {
  $('rascunho').replaceChildren(...Object.entries(lerRascunhos()).map(([chave, r]) => {
    const p = criar('span', 'pendente', `Edição não salva: ${r.titulo || 'sem nome'} `), b = criar('button', '', 'Recuperar');
    b.onclick = () => {
      const m = musicas.find((x) => x.id === chave);
      editar(m ?? null, chave);
      preencher(r);
    };
    p.append(b);
    return p;
  }));
}

// Abre no editor o que chegou pelo Compartilhar do Android. Só é apagado ao salvar ou descartar.
const RECEBIDO = 'cifra-viva-recebido';
async function receber() {
  try {
    const r = await (await caches.open(RECEBIDO)).match('recebido');
    if (!r) return;
    const dados = await r.json();
    const m = importar(dados);
    silenciar();
    destravar();
    editar(null, `recebida-${dados.chegada}`);
    const corrigida = lerRascunhos()[edicao];
    preencherCifra(m, m.completo, m.texto ? 'Cifra recebida. Confira e toque em Salvar.'
      : 'Só veio o endereço. No site, segure o dedo sobre a cifra, toque em Selecionar tudo e depois em Compartilhar.');
    preencher(corrigida ?? m);
    guardarRascunho();
  } catch (e) { console.error(e); }
}
$('nova').onclick = () => editar(null);
$('cancelar').onclick = (ev) => {
  const mudou = $('titulo').value !== (atual?.titulo ?? '') || $('artista').value !== (atual?.artista ?? '')
    || $('texto').value !== (atual?.texto ?? '').replace(/\r\n?/g, '\n');
  if (mudou && ev.target.textContent === 'Cancelar') { ev.target.textContent = 'Descartar alterações?'; return; }
  encerrarEdicao();
  if (atual) abrir(atual); else listar();
};
$('editor').onsubmit = (ev) => {
  ev.preventDefault();
  const titulo = $('titulo').value.trim();
  if (!titulo || !$('texto').value.trim()) { $('erro').textContent = 'Preencha o nome da música e a cifra.'; return; }
  const m = { id: atual?.id ?? crypto.randomUUID(), tom: atual?.tom ?? 0, titulo, artista: $('artista').value.trim(), texto: $('texto').value };
  if (!gravar(atual ? trocar(m) : [...musicas, m])) {
    $('erro').textContent = 'Não foi possível salvar: o armazenamento do aparelho está cheio ou bloqueado.';
    return;
  }
  navigator.storage?.persist?.();
  encerrarEdicao();
  abrir(m);
};
$('excluir').onclick = (ev) => {
  if (ev.target.textContent === 'Excluir música') { ev.target.textContent = 'Toque de novo para confirmar'; return; }
  if (gravar(musicas.filter((m) => m.id !== atual.id))) { encerrarEdicao(); listar(); }
  else $('erro').textContent = 'Não foi possível excluir agora.';
};
function salvarArquivo(texto, nome) {
  const a = criar('a');
  a.href = URL.createObjectURL(new Blob([texto], { type: 'application/json' }));
  a.download = nome;
  a.click();
}
$('exportar').onclick = () => salvarArquivo(JSON.stringify(musicas), 'cifra-viva.json');
$('importar').onclick = () => $('arquivo').click();
let aRestaurar = null;
function restaurar() {
  const ids = new Set(aRestaurar.map((m) => m.id));
  const ok = gravar([...musicas.filter((m) => !ids.has(m.id)), ...aRestaurar]);
  const n = aRestaurar.length;
  aRestaurar = null;
  listar();
  $('estado').textContent = ok ? `Cópia restaurada: ${n} música(s).` : 'Não foi possível restaurar: armazenamento cheio.';
}
$('arquivo').onchange = async (ev) => {
  try {
    const lidas = JSON.parse(await ev.target.files[0].text());
    if (!Array.isArray(lidas) || !lidas.length || !lidas.every(musicaValida)) throw new Error('formato');
    aRestaurar = [...new Map(lidas.map((m) => [m.id, limpar(m)])).values()];
    const iguais = aRestaurar.filter((n) => musicas.some((m) => m.id === n.id && JSON.stringify(limpar(m)) !== JSON.stringify(n))).length;
    if (!iguais) restaurar();
    else {
      const b = criar('button', 'forte', 'Substituir');
      b.onclick = restaurar;
      $('estado').replaceChildren(`A cópia vai substituir ${iguais} música(s) que você alterou. `, b);
    }
  } catch { $('estado').textContent = 'Este arquivo não é uma cópia válida.'; }
  ev.target.value = '';
};
$('voltar').onclick = () => { silenciar(); destravar(); atual = undefined; listar(); };
$('editar').onclick = () => { silenciar(); destravar(); editar(atual); };
$('ouvir').onclick = cantar;
$('diagnostico').onclick = async () => {
  try {
    await navigator.clipboard.writeText(diag.texto(`${parar ? 'ouvindo' : 'parado'}; ${navigator.userAgent}`));
    $('diagnostico').textContent = 'Copiado. Cole na conversa com o Claude.';
  } catch { $('diagnostico').textContent = 'Não foi possível copiar.'; }
};
$('retomar').onclick = () => { seguir(true); rolar(); };
const letra = (d) => {
  tamanho = Math.min(44, Math.max(14, tamanho + d));
  try { localStorage.setItem('cifra-viva-tamanho', tamanho); } catch { /* vale só agora */ }
  document.documentElement.style.setProperty('--t', `${tamanho}px`);
  if (seguindo) { alvo = null; rolar(); }
};
$('menor').onclick = () => letra(-2);
$('maior').onclick = () => letra(2);
const mudarTom = (d) => {
  const m = { ...atual, tom: (atual.tom + d) % 12 };
  if (!gravar(trocar(m))) $('aviso').textContent = 'O tom mudou só agora: não foi possível salvar.';
  atual = m;
  desenhar();
  marcar(marcada);
};
$('desce').onclick = () => mudarTom(-1);
$('sobe').onclick = () => mudarTom(1);
const manual = () => { if (!$('palco').hidden && document.querySelector('.agora')) seguir(false); };
$('folha').addEventListener('touchmove', manual, { passive: true });
$('folha').addEventListener('wheel', manual, { passive: true });
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && !$('palco').hidden) travar();
});

// Deixa a voz pronta para uso sem internet já na primeira abertura.
async function prepararVoz() {
  try {
    if (await vozGuardada()) return;
    await baixarVoz((p) => { $('download').textContent = `Baixando a voz para uso sem internet: ${p}%`; });
    $('download').textContent = 'Pronto para usar sem internet.';
  } catch {
    const b = criar('button', '', 'Tentar de novo');
    b.onclick = prepararVoz;
    $('download').replaceChildren('A voz ainda não foi baixada. ', b);
  }
}
if (!matchMedia('(display-mode: standalone)').matches && !navigator.standalone) {
  $('instalar').hidden = false;
  $('instalar').textContent = /iPhone|iPad/.test(navigator.userAgent)
    ? 'Instale antes de cadastrar músicas: no Safari, toque em Compartilhar e em Adicionar à Tela de Início.'
    : 'Para instalar: abra o menu do navegador e toque em Instalar aplicativo ou Adicionar à tela inicial.';
}

letra(0);
listar();
if (danificada) {
  const b = criar('button', '', 'Salvar os dados originais');
  b.onclick = () => salvarArquivo(danificada, 'cifra-viva-danificada.json');
  $('estado').replaceChildren('Parte das músicas salvas estava danificada e não pôde ser lida. ', b);
}
navigator.serviceWorker?.register('sw.js');
receber();
prepararVoz();
