// Aproveita um texto compartilhado ou colado do site: acha a cifra e descarta menus e rodapé.
import { lerCifra } from './cifra.js';

const maiuscula = (s) => s.replace(/(^|\s)\p{L}/gu, (l) => l.toUpperCase());

function nomes(titulo, endereco) {
  const partes = titulo.replace(/\(\s*cifra[^)]*\)/i, '').replace(/[|–—]/g, ' - ').split(' - ').map((p) => p.trim())
    .filter((p) => p && !/^(?:cifra ?club|cifras?|como tocar.*)$/i.test(p));
  if (partes.length >= 2) return { titulo: partes.slice(0, -1).join(' - '), artista: partes.at(-1) };
  const m = endereco.match(/cifraclub\.com\.br\/([^/?#]+)\/([^/?#]+)/i);
  if (!m) return { titulo: partes[0] ?? '', artista: '' };
  const [artista, musica] = m.slice(1).map((s) => {
    try { return maiuscula(decodeURIComponent(s).replace(/-/g, ' ')); } catch { return ''; }
  });
  return { titulo: partes[0] ?? musica, artista };
}

const RODAPE = /^(?:(?:\d[\d.]*\s+)?coment[áa]rios?(?:\s*\(?\d[\d.]*\)?)?|(?:[\d.]+\s+)?exibi[çc][õo]es(?:\s+[\d.]+)?|acordes(?: da m[úu]sica)?:?|termos de uso.*|composi[çc][ãa]o de.*|colabora[çc][ãa]o e revis[ãa]o:?.*|enviar coment[áa]rio|mais acessadas.*)$/i;

// Só corta onde há um marcador claro ("Tom:" no começo, rodapé do site no fim).
// Na dúvida mantém tudo: sobrar menu é melhor do que perder verso.
export function extrairCifra(texto) {
  let { linhas } = lerCifra(texto);
  const ehVazia = (l) => l?.tipo === 'vazia';
  // Alguns navegadores copiam uma linha em branco extra depois de cada linha.
  const acordes = linhas.map((l, i) => (l.tipo === 'acordes' ? i : -1)).filter((i) => i >= 0);
  const separados = acordes.filter((i) => ehVazia(linhas[i + 1]) && linhas[i + 2]?.tipo === 'letra').length;
  if (separados >= 2 && separados * 2 >= acordes.length)
    linhas = linhas.filter((l, i) => !(ehVazia(l) && i > 0 && !ehVazia(linhas[i - 1])));
  // A letra que vem junto de um cabeçalho já está dentro do texto dele.
  linhas = linhas.filter((l, i) => !(i > 0 && linhas[i - 1].letra !== undefined && l.tipo === 'letra' && l.texto === linhas[i - 1].letra));
  const musical = (l) => l.tipo === 'acordes' || l.tipo === 'tablatura' || (l.tipo === 'secao' && !/^tom/i.test(l.nome));
  if (!linhas.some(musical)) return { texto: texto.trim(), retiradas: 0 };
  // Há música de verdade no trecho? Acordes soltos podem ser só diagramas ou a letra "A" de um menu.
  const temMusica = (ls) => {
    const pares = ls.filter((l, i) => l.tipo === 'acordes' && ls[i + 1]?.tipo === 'letra' && !RODAPE.test(ls[i + 1].texto.trim()));
    return pares.length >= 3 || pares.some((l) => /^\s/.test(l.texto) || l.texto.trim().split(/\s+/).length > 1);
  };
  let ini = Math.max(0, linhas.findIndex((l) => l.tipo === 'secao' && /^tom:/i.test(l.nome)));
  if (temMusica(linhas.slice(0, ini))) ini = 0;
  const primeira = linhas.findIndex((l, i) => i >= ini && musical(l));
  let fim = primeira < 0 ? -1 : linhas.findIndex((l, i) => i > primeira && RODAPE.test(l.texto.trim()) && !temMusica(linhas.slice(i + 1)));
  if (fim < 0) fim = linhas.length;
  const cheias = (ls) => ls.filter((l) => l.texto.trim()).length;
  return {
    texto: linhas.slice(ini, fim).map((l) => l.texto).join('\n').replace(/^\n+/, '').trimEnd(),
    retiradas: cheias(linhas.slice(0, ini)) + cheias(linhas.slice(fim)),
  };
}

export function importar({ titulo = '', texto = '', endereco = '' }) {
  // O Chrome envia o trecho selecionado entre aspas, seguido do endereço da página.
  let corpo = texto.trim();
  let url = endereco;
  const ultimo = corpo.slice(Math.max(corpo.lastIndexOf('\n'), corpo.lastIndexOf(' ')) + 1);
  if (/^https?:\/\/\S+$/.test(ultimo)) {
    url ||= ultimo;
    corpo = corpo.slice(0, corpo.length - ultimo.length).trim();
  }
  if (/^["“]/.test(corpo) && /["”]$/.test(corpo)) corpo = corpo.slice(1, -1);
  return { ...nomes(titulo, url), ...extrairCifra(corpo), completo: corpo };
}
