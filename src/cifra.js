// Lê uma cifra colada e separa acordes, seções e letra.
const ACORDE = /^\(?[A-G][#b]?(?:m|maj|M|dim|aug|sus|add|º|°|\+|-|\d|[#b]\d|\(|\)|\/\d|,)*(?:\/[A-G][#b]?)?\)?$/;

export const normalizar = (s) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');

export function linhaDeAcordes(linha) {
  const itens = linha.trim().split(/\s+/).filter((t) => !/^[|%().\-x\d]+$/.test(t));
  return itens.length > 0 && itens.every((t) => ACORDE.test(t));
}

export function lerCifra(texto) {
  const linhas = [];
  const palavras = [];
  for (const bruta of texto.replace(/\r/g, '').replace(/\t/g, '    ').split('\n')) {
    const secao = bruta.match(/^\s*\[([^\]]+)\]\s*(.*)$/);
    let tipo = 'letra';
    if (!bruta.trim()) tipo = 'vazia';
    else if (secao && (!secao[2] || linhaDeAcordes(secao[2]))) tipo = 'secao';
    else if (/^\s*[A-Ga-g][#b]?\s*\|/.test(bruta)) tipo = 'tablatura';
    else if (linhaDeAcordes(bruta)) tipo = 'acordes';
    const linha = linhas.push({ tipo, texto: bruta.trimEnd() }) - 1;
    if (tipo !== 'letra') continue;
    for (const m of bruta.matchAll(/\S+/g)) {
      const norma = normalizar(m[0]);
      if (norma) palavras.push({ norma, linha, inicio: m.index, fim: m.index + m[0].length });
    }
  }
  return { linhas, palavras };
}
