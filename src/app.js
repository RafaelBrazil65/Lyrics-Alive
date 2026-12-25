import { lerCifra } from './cifra.js';
import { Acompanhante } from './seguidor.js';
import { transpor } from './tom.js';
import { escutar } from './voz.js';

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

let musicas = JSON.parse(localStorage.getItem(CHAVE) ?? 'null') ?? [EXEMPLO];
let atual, palavras, elementos, acomp, parar, trava, tentativa = 0, seguindo = true;
let tamanho = Number(localStorage.getItem('cifra-viva-tamanho')) || 22;
const gravar = () => localStorage.setItem(CHAVE, JSON.stringify(musicas));
const criar = (tag, classe, texto) => {
  const e = document.createElement(tag);
  if (classe) e.className = classe;
  if (texto != null) e.textContent = texto;
  return e;
};
const mostrar = (id) => { for (const t of ['lista', 'editor', 'palco']) $(t).hidden = t !== id; scrollTo(0, 0); };

function listar() {
  mostrar('lista');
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

function editar(m) {
  atual = m;
  $('titulo').value = m?.titulo ?? '';
  $('artista').value = m?.artista ?? '';
  $('texto').value = m?.texto ?? '';
  $('excluir').hidden = !m;
  $('excluir').textContent = 'Excluir música';
  mostrar('editor');
}

function desenhar() {
  const { linhas, palavras: ps } = lerCifra(atual.texto);
  palavras = ps;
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
        const k = palavras.findIndex((p) => p.linha === n && p.inicio === tok.index);
        if (k >= 0) elementos[k] = pal;
        div.append(pal);
      });
      pendentes = null;
      const primeira = palavras.findIndex((p) => p.linha === n);
      if (primeira >= 0) div.onclick = () => { acomp.irPara(primeira - 1); seguir(true); marcar(primeira); };
    } else if (l.tipo === 'acordes') {
      div.classList.add('solto');
      div.append(...acordes(l.texto).map((a) => criar('span', 'ac', a.t)));
    } else if (l.tipo === 'secao') {
      const [, nome, resto] = l.texto.match(/\[([^\]]+)\]\s*(.*)$/);
      div.classList.add('solto');
      div.append(`${nome}  `, ...acordes(resto).map((a) => criar('span', 'ac', a.t)));
    } else div.textContent = l.texto;
    folha.append(div);
  });
  $('tom').textContent = atual.tom > 0 ? `+${atual.tom}` : atual.tom;
}

function marcar(p) {
  document.querySelectorAll('.aqui,.agora').forEach((e) => e.classList.remove('aqui', 'agora'));
  elementos.forEach((e, i) => e.classList.toggle('dita', i < p));
  const e = elementos[p];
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
  acomp = new Acompanhante(palavras);
  seguir(true);
  $('aviso').textContent = 'Toque em um verso para começar dele.';
}

const travar = async () => { try { trava = await navigator.wakeLock?.request('screen'); } catch { /* sem suporte */ } };
function silenciar() {
  tentativa++;
  parar?.();
  parar = undefined;
  trava?.release();
  trava = undefined;
  $('ouvir').textContent = 'Cantar';
  $('ouvir').style.setProperty('--vol', 0);
}
async function cantar() {
  if ($('ouvir').textContent !== 'Cantar') { silenciar(); $('aviso').textContent = 'Pausado.'; return; }
  const minha = ++tentativa;
  $('ouvir').textContent = 'Parar';
  $('aviso').textContent = 'Preparando a voz…';
  travar();
  try {
    const fechar = await escutar({
      vocabulario: [...new Set(atual.texto.toLowerCase().match(/[\p{L}]+/gu) ?? [])],
      aoProgredir: (p) => { if (minha === tentativa) $('aviso').textContent = p === null ? 'Carregando a voz…' : `Baixando a voz, só na primeira vez: ${p}%`; },
      aoOuvir: (t, fim) => {
        if (minha !== tentativa) return;
        const antes = acomp.posicao;
        const p = fim ? acomp.final(t) : acomp.parcial(t);
        if (p !== antes) marcar(p);
      },
      aoVolume: (v) => { if (minha === tentativa) $('ouvir').style.setProperty('--vol', v); },
    });
    if (minha !== tentativa) return fechar();
    parar = fechar;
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

$('busca').oninput = listar;
$('nova').onclick = () => editar(null);
$('cancelar').onclick = () => (atual ? abrir(atual) : listar());
$('editor').onsubmit = (ev) => {
  ev.preventDefault();
  const m = atual ?? { id: crypto.randomUUID(), tom: 0 };
  Object.assign(m, { titulo: $('titulo').value.trim(), artista: $('artista').value.trim(), texto: $('texto').value });
  if (!atual) musicas.push(m);
  gravar();
  navigator.storage?.persist?.();
  abrir(m);
};
$('excluir').onclick = (ev) => {
  if (ev.target.textContent === 'Excluir música') { ev.target.textContent = 'Toque de novo para confirmar'; return; }
  musicas = musicas.filter((m) => m !== atual);
  gravar();
  listar();
};
$('exportar').onclick = () => {
  const a = criar('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(musicas)], { type: 'application/json' }));
  a.download = 'cifra-viva.json';
  a.click();
};
$('importar').onclick = () => $('arquivo').click();
$('arquivo').onchange = async (ev) => {
  try {
    const novas = JSON.parse(await ev.target.files[0].text());
    if (!Array.isArray(novas) || !novas.every((m) => m.id && typeof m.titulo === 'string' && typeof m.texto === 'string')) throw 0;
    const ids = new Set(novas.map((m) => m.id));
    musicas = [...musicas.filter((m) => !ids.has(m.id)), ...novas.map((m) => ({ ...m, artista: m.artista ?? '', tom: Number(m.tom) || 0 }))];
    gravar();
    listar();
  } catch { $('musicas').prepend(criar('li', 'vazio', 'Este arquivo não é uma cópia válida.')); }
  ev.target.value = '';
};
$('voltar').onclick = () => { silenciar(); listar(); };
$('editar').onclick = () => { silenciar(); editar(atual); };
$('ouvir').onclick = cantar;
$('retomar').onclick = () => { seguir(true); rolar(); };
const letra = (d) => {
  tamanho = Math.min(44, Math.max(14, tamanho + d));
  localStorage.setItem('cifra-viva-tamanho', tamanho);
  document.documentElement.style.setProperty('--t', `${tamanho}px`);
  if (seguindo) { alvo = null; rolar(); }
};
$('menor').onclick = () => letra(-2);
$('maior').onclick = () => letra(2);
const mudarTom = (d) => { atual.tom = (atual.tom + d) % 12; gravar(); const p = acomp.posicao; desenhar(); marcar(p); };
$('desce').onclick = () => mudarTom(-1);
$('sobe').onclick = () => mudarTom(1);
const manual = () => { if (!$('palco').hidden && document.querySelector('.agora')) seguir(false); };
$('folha').addEventListener('touchmove', manual, { passive: true });
$('folha').addEventListener('wheel', manual, { passive: true });
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && parar) travar();
});

letra(0);
listar();
navigator.serviceWorker?.register('sw.js');
