// Ajuda a descobrir por que uma música não foi acompanhada. Fica só no aparelho até a pessoa copiar.
const INGLES = new Set('the you and i my your me to it is that of love in on be we all when with for this know baby but so what'.split(' '));
const PORTUGUES = new Set('que o e de eu a não um uma meu minha você me te do da no na se pra com os as é por mais quando'.split(' '));

export function idioma(palavras) {
  const ditas = palavras.map((p) => p.falada);
  const conta = (s) => ditas.filter((p) => s.has(p)).length;
  const en = conta(INGLES), pt = conta(PORTUGUES);
  return en >= 8 && en > pt * 2 ? 'ingles' : 'portugues';
}

export class Diagnostico {
  constructor(musica, linhas, palavras) {
    this.musica = musica;
    this.linhas = linhas;
    this.palavras = palavras;
    this.ouvido = [];
    this.pico = 0;
    this.inicio = Date.now();
  }
  volume(v) { this.pico = Math.max(this.pico, v); }
  frase(texto, posicao) {
    if (!texto.trim()) return;
    this.ouvido.push(`${Math.round((Date.now() - this.inicio) / 1000)}s [${posicao}] ${texto}`);
    this.ouvido = this.ouvido.slice(-40);
  }
  texto(extra) {
    const tipos = {};
    for (const l of this.linhas) tipos[l.tipo] = (tipos[l.tipo] ?? 0) + 1;
    return [
      `Música: ${this.musica.titulo}`,
      `Linhas: ${JSON.stringify(tipos)}; palavras: ${this.palavras.length}; idioma: ${idioma(this.palavras)}`,
      `Começo lido: ${this.palavras.slice(0, 25).map((p) => p.falada).join(' ')}`,
      `Volume máximo: ${this.pico.toFixed(2)}; ${extra}`,
      'Ouvido (tempo, posição, texto):',
      ...(this.ouvido.length ? this.ouvido : ['nada reconhecido']),
    ].join('\n');
  }
}
