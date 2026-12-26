import test from 'node:test';
import assert from 'node:assert/strict';
import { lerCifra, linhaDeAcordes } from '../src/cifra.js';
import { Seguidor } from '../src/seguidor.js';

// Letra inventada para os testes.
const CIFRA = `[Intro] G  D/F#  Em7  C9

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
Esperando a manhã clarear`;
const { linhas, palavras } = lerCifra(CIFRA);
const verso = (s) => palavras[s.posicao] && linhas[palavras[s.posicao].linha].texto;

test('separa acordes de letra', () => {
  for (const a of ['G  D/F#  Em7  C9', 'Bm7(b5)  E7', 'F#m7  A7M  Bº']) assert.ok(linhaDeAcordes(a), a);
  for (const l of ['E o vento trouxe', 'A casa caiu', 'Dorme sereno']) assert.ok(!linhaDeAcordes(l), l);
  assert.equal(linhas[0].tipo, 'secao');
  assert.equal(linhas.filter((l) => l.tipo === 'letra').length, 8);
});
test('acompanha a música inteira', () => {
  const s = new Seguidor(palavras);
  palavras.forEach((p, i) => assert.equal(s.ouvir(p.norma), i));
});
test('tolera palavras erradas e perdidas', () => {
  const s = new Seguidor(palavras);
  s.ouvir('acendi lampiao na varanda eu vento trouxe cheio de cafe minha vila conversa com lua');
  assert.equal(verso(s), 'Minha viola conversa com a lua');
});
test('fica parado com conversa e ruído', () => {
  const s = new Seguidor(palavras);
  s.ouvir('acendi o lampiao na varanda');
  const antes = s.posicao;
  s.ouvir('gente espera um pouco vou afinar isso aqui primeiro');
  assert.equal(s.posicao, antes);
});
test('volta ao refrão e pula versos', () => {
  const s = new Seguidor(palavras);
  s.ouvir('dorme sereno o velho moinho');
  assert.equal(verso(s), 'Dorme sereno o velho moinho');
  s.ouvir('toca devagar coracao que a estrada');
  assert.equal(verso(s), 'Que a estrada ainda vai longe');
});
test('parciais revistos e correção manual', async () => {
  const { Acompanhante } = await import('../src/seguidor.js');
  const a = new Acompanhante(palavras);
  a.parcial('acendi'); a.parcial('acendi o lampião');
  assert.equal(a.final('acendi o lampião na varanda'), 4);
  a.parcial('e o vento');
  a.irPara(24);
  assert.equal(a.parcial('e o vento'), 24);
});
test('transpõe acordes', async () => {
  const { transpor } = await import('../src/tom.js');
  assert.equal(transpor('D/F#', 2), 'E/G#');
  assert.equal(transpor('Bb7', -1), 'A7');
  assert.equal(transpor('Bm7(b5)', 1), 'Cm7(b5)');
});
test('cabeçalhos não viram letra e hífen separa palavras', () => {
  const r = lerCifra(`Tom: G
Capotraste na 2ª casa
Intro: G D Em C
Refrão:
Parte 1 de 2
(2x)
G  D  (3 vezes)
Dedilhado 1
[Intro] Toque suave
N.C.  Cmin7
E|--0--2--|
Final feliz pra nós dois
Quero vê-la outra vez`);
  assert.deepEqual(r.linhas.map((l) => l.tipo), ['secao', 'secao', 'secao', 'secao', 'secao', 'secao', 'acordes', 'secao', 'secao', 'acordes', 'tablatura', 'letra', 'letra']);
  assert.ok(r.linhas[2].acordes);
  assert.deepEqual(r.palavras.slice(-5).map((p) => p.norma), ['quero', 've', 'la', 'outra', 'vez']);
});
test('pausar e recomeçar mantém a posição', async () => {
  const { Acompanhante } = await import('../src/seguidor.js');
  const a = new Acompanhante(palavras);
  a.parcial('acendi o lampião na varanda e o vento');
  a.encerrar();
  const p = a.posicao;
  assert.equal(a.parcial(''), p);
  a.irPara(palavras.findIndex((x) => x.norma === 'dorme') - 1);
  a.parcial('dorme sereno');
  assert.equal(palavras[a.posicao].norma, 'sereno');
});
test('parcial longo em letra grande é rápido', async () => {
  const { Acompanhante } = await import('../src/seguidor.js');
  const letra = Array.from({ length: 400 }, (_, i) => ({ norma: `palavra${(i * 7919) % 211}x` }));
  const a = new Acompanhante(letra), t = performance.now();
  for (let i = 1; i <= 63; i++) a.parcial(letra.slice(0, i).map((l) => l.norma).join(' '));
  assert.equal(a.posicao, 62);
  assert.ok((performance.now() - t) / 63 < 10);
});
test('tom inválido e notas raras', async () => {
  const { transpor, tomValido } = await import('../src/tom.js');
  assert.deepEqual([0.5, -1000, Infinity, 'x', null].map(tomValido), [0, -4, 0, 0, 0]);
  assert.equal(transpor('Cb', 1), 'C');
  assert.equal(transpor('E#', 1), 'F#');
});
test('repetições e dois-pontos no meio do verso', () => {
  const r = lerCifra(`Refrão (2x)
Refrão 2x
[Refrão] (2x)
Refrão: (2x)
Solo sagrado: aqui eu nasci
Final de tarde: o sol se vai
Parte do céu: azul`);
  assert.deepEqual(r.linhas.map((l) => l.tipo), ['secao', 'secao', 'secao', 'secao', 'letra', 'letra', 'letra']);
  assert.equal(r.palavras[0].norma, 'solo');
});
