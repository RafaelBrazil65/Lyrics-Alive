// Descobre em que palavra da letra o cantor está, a partir das últimas palavras ouvidas.
import { normalizar } from './cifra.js';

export function semelhanca(a, b) {
  if (a === b) return 1;
  let ant = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const atual = [i];
    for (let j = 1; j <= b.length; j++)
      atual[j] = Math.min(ant[j] + 1, atual[j - 1] + 1, ant[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    ant = atual;
  }
  return 1 - ant[b.length] / Math.max(a.length, b.length);
}

const PERTO = 12; // alcance, em palavras, do avanço normal
const peso = (p) => (p.length <= 2 ? 0.4 : p.length === 3 ? 0.7 : 1);

export class Seguidor {
  constructor(palavras) {
    this.letra = palavras.map((p) => p.norma);
    this.unicas = [...new Set(this.letra)];
    this.memoria = new Map();
    this.irPara(-1);
  }

  irPara(posicao) {
    this.posicao = posicao;
    this.ouvidas = [];
  }

  // Semelhança de uma palavra ouvida com cada palavra da letra, calculada uma vez só.
  #notas(ouvida) {
    let notas = this.memoria.get(ouvida);
    if (!notas) {
      const porPalavra = new Map(this.unicas.map((u) => [u, semelhanca(ouvida, u)]));
      notas = this.letra.map((l) => porPalavra.get(l));
      this.memoria.set(ouvida, notas);
    }
    return notas;
  }

  // Alinha o trecho ouvido terminando em `fim`; devolve a fração reconhecida e os acertos.
  #pontuar(fim, trecho) {
    let i = fim, total = 0, soma = 0, acertos = 0;
    for (let k = trecho.length - 1; k >= 0; k--) {
      const w = peso(trecho[k]);
      const notas = this.#notas(trecho[k]);
      total += w;
      for (let salto = 0; salto <= 2 && i - salto >= 0; salto++) {
        const s = notas[i - salto];
        if (s >= 0.7) {
          soma += w * s - salto * 0.15;
          acertos++;
          i -= salto + 1;
          break;
        }
      }
    }
    return { nota: soma / total, acertos };
  }

  ouvir(texto) {
    for (const bruta of texto.split(/\s+/)) {
      const p = normalizar(bruta);
      if (!p) continue;
      this.ouvidas = [...this.ouvidas, p].slice(-6);
      this.#avancar();
    }
    return this.posicao;
  }

  #avancar() {
    const ultima = this.#notas(this.ouvidas.at(-1));
    let perto = null, longe = null;
    for (let i = 0; i < this.letra.length; i++) {
      if (ultima[i] < 0.7) continue;
      const d = i - this.posicao;
      if (d > 0 && d <= PERTO) {
        // Quanto mais longe, mais palavras seguidas são exigidas.
        const n = d <= 2 ? 1 : d <= 5 ? 2 : 3;
        const trecho = this.ouvidas.slice(-n);
        const r = this.#pontuar(i, trecho);
        const nota = r.nota - d * 0.02;
        if (trecho.length === n && r.acertos === n && nota >= 0.6 && (!perto || nota > perto.nota))
          perto = { i, nota };
      } else if (this.ouvidas.length >= 5) {
        const r = this.#pontuar(i, this.ouvidas);
        const nota = r.nota - Math.abs(d) * 0.0001;
        if (r.acertos >= 5 && r.nota >= 0.75 && (!longe || nota > longe.nota)) longe = { i, nota };
      }
    }
    const destino = perto ?? longe;
    if (destino) this.posicao = destino.i;
  }
}

// Liga o seguidor aos resultados parciais da voz, que são revistos enquanto a pessoa canta.
export class Acompanhante {
  constructor(palavras) {
    this.seguidor = new Seguidor(palavras);
    this.encerrar();
  }
  get posicao() { return this.seguidor.posicao; }
  #estado() { return { posicao: this.seguidor.posicao, ouvidas: this.seguidor.ouvidas }; }
  // Guarda o estado após cada palavra da frase, para refazer só o que o parcial mudou.
  #fixar(pular) {
    this.frase = [];
    this.estados = [this.#estado()];
    this.pular = pular;
  }
  parcial(texto) {
    const todas = texto.replaceAll('[unk]', ' ').split(/\s+/).filter(Boolean);
    this.lidas = todas.length;
    const nova = todas.slice(this.pular);
    let igual = 0;
    while (igual < nova.length && nova[igual] === this.frase[igual]) igual++;
    this.estados.length = igual + 1;
    Object.assign(this.seguidor, this.estados[igual]);
    for (const p of nova.slice(igual)) {
      this.seguidor.ouvir(p);
      this.estados.push(this.#estado());
    }
    this.frase = nova;
    return this.posicao;
  }
  final(texto) {
    this.parcial(texto);
    this.encerrar();
    return this.posicao;
  }
  // Fim da frase ou da escuta: a posição atual passa a ser o ponto de partida.
  encerrar() {
    this.lidas = 0;
    this.#fixar(0);
  }
  // Correção manual: o que já foi ouvido nesta frase deixa de valer.
  irPara(posicao) {
    this.seguidor.irPara(posicao);
    this.#fixar(this.lidas);
  }
}
