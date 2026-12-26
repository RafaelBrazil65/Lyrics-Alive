// Lê uma cifra colada e separa acordes, seções e letra.
const ACORDE = /^\(?(?:[A-G][#b]?(?:min|maj|m|M|dim|aug|sus|add|º|°|\+|-|\d|[#b]\d|\(|\)|\/\d|,)*(?:\/[A-G][#b]?)?|N\.?C\.?)\)?$/;
const VEZES = /\(?\s{0,3}\b\d+\s{0,3}(?:x|vez(?:es)?)(?![\p{L}])\s*\)?/giu;
const NOMES = 'intro(?:dução)?|solo|refrão|refrao|pré-refrão|pre-refrao|final|ponte|verso|estrofe|parte|dedilhado|interlúdio|interludio|riff|base|passagem|tab|coro';
const SO_CABECALHO = new RegExp(`^(?:${NOMES}|(?:primeira|segunda|terceira) parte)(?:\\s+(?:\\d+|[a-d]|final|de \\d+))*\\s*:?$`, 'iu');
const COM_NOME = new RegExp(`^((?:${NOMES})(?:\\s+(?:\\d+|[a-d]))?)\\s*(:|\\s)\\s*(.+)$`, 'iu');
const INSTRUMENTAL = /^(?:intro|solo|dedilhado|interl|riff|base|passagem|tab)/i;

export const normalizar = (s) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');

export function linhaDeAcordes(linha) {
  const itens = linha.replace(VEZES, ' ').trim().split(/\s+/).filter((t) => t && !/^[|%().\-x\d]+$/.test(t));
  return itens.length > 0 && itens.every((t) => ACORDE.test(t));
}

// Devolve { nome, resto, acordes } quando a linha é um cabeçalho, ou null.
function lerSecao(linha) {
  const t = linha.trim();
  const semVezes = t.replace(VEZES, '').trim();
  if (!semVezes) return { nome: t, resto: '', acordes: false };
  const info = t.match(/^(tom|afina[çc][ãa]o)\s*:\s*(.*)$/i);
  if (info) return { nome: `${info[1]}:`, resto: info[2], acordes: /^tom/i.test(info[1]) && linhaDeAcordes(info[2]) };
  if (/^(?:capotraste|capo\s*:)/i.test(t) || SO_CABECALHO.test(semVezes)) return { nome: t, resto: '', acordes: false };
  const colchete = t.match(/^\[([^\]]+)\]\s*(.*)$/);
  const m = colchete ?? t.match(COM_NOME);
  if (!m) return null;
  const nome = m[1], resto = colchete ? m[2] : m[3];
  if (!resto.replace(VEZES, '').trim()) return { nome, resto, acordes: false };
  const acordes = linhaDeAcordes(resto);
  const marcado = colchete || m[2] === ':';
  if (acordes || (marcado && INSTRUMENTAL.test(nome))) return { nome, resto, acordes };
  return marcado ? { nome, resto: '', acordes: false, letra: resto } : null;
}

export function lerCifra(texto) {
  const linhas = [];
  const palavras = [];
  const limpo = texto.normalize('NFC').replace(/\r\n?/g, '\n').replace(/[\u200b-\u200f\u2060\ufeff]/g, '')
    .replace(/♭/g, 'b').replace(/♯/g, '#').replace(/\t/g, '    ').replace(/\u00a0/g, ' ');
  const letra = (bruta) => {
    const linha = linhas.push({ tipo: 'letra', texto: bruta }) - 1;
    for (const m of bruta.matchAll(/\S+/g))
      for (const parte of m[0].split(/[^\p{L}\p{N}]+/u)) {
        const norma = normalizar(parte);
        if (norma) palavras.push({ norma, falada: parte.toLowerCase(), linha, inicio: m.index });
      }
  };
  for (const linha of limpo.split('\n')) {
    const bruta = linha.trimEnd();
    if (!bruta) { linhas.push({ tipo: 'vazia', texto: '' }); continue; }
    if (/^\s*[A-Ga-g][#b]?\s*\|.*-/.test(bruta)) { linhas.push({ tipo: 'tablatura', texto: bruta }); continue; }
    if (linhaDeAcordes(bruta)) { linhas.push({ tipo: 'acordes', texto: bruta }); continue; }
    const s = lerSecao(bruta);
    if (!s) { letra(bruta); continue; }
    linhas.push({ tipo: 'secao', texto: bruta, ...s });
    if (s.letra) letra(s.letra);
  }
  return { linhas, palavras };
}
