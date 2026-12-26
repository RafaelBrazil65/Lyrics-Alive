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
test('importa do site e descarta menus e rodapé', async () => {
  const { importar } = await import('../src/importar.js');
  const pagina = `Entrar\nMais acessadas\nLampião na varanda\nTrio Inventado\nExibições 1.234\n\nTom: G\n${CIFRA}\n\nComentários\nMuito boa essa música\n${'Outra linha do site\n'.repeat(20)}G\nD\nTermos de uso`;
  const m = importar({ titulo: 'Lampião na varanda - Trio Inventado - Cifra Club', texto: `"${pagina}"\n https://www.cifraclub.com.br/trio-inventado/lampiao-na-varanda/` });
  assert.equal(m.titulo, 'Lampião na varanda');
  assert.equal(m.artista, 'Trio Inventado');
  assert.equal(m.texto, `Tom: G\n${CIFRA}`);
  assert.ok(m.retiradas > 20 && m.completo.includes('Entrar'));
});
test('só o endereço preenche os nomes', async () => {
  const { importar } = await import('../src/importar.js');
  assert.deepEqual(importar({ texto: 'https://www.cifraclub.com.br/trio-inventado/lampiao-na-varanda/' }),
    { titulo: 'Lampiao Na Varanda', artista: 'Trio Inventado', texto: '', retiradas: 0, completo: '' });
});
test('importação nunca perde versos', async () => {
  const { extrairCifra } = await import('../src/importar.js');
  const v = (n, p) => Array.from({ length: n }, (_, i) => `Canto o verso ${p} numero ${i}`);
  const bloco = (p) => v(3, p).flatMap((l) => ['G     D', l]);
  const casos = {
    fimSemAcordes: [...bloco('a'), '', ...v(4, 'b'), '', ...v(4, 'c')],
    meioLongo: [...bloco('a'), '', ...v(16, 'b'), '', ...bloco('c')],
    inicioCantado: [...v(4, 'a'), ...bloco('b')],
    tablaturaAntes: ['E|--0--|', 'B|--1--|', 'G|--0--|', ...v(16, 'a'), ...bloco('b')],
    semAcordes: v(5, 'a'),
    comRefrao: ['[Refrão] Canto o verso z numero 1', ...bloco('a')],
  };
  for (const [nome, linhas] of Object.entries(casos)) {
    assert.equal(extrairCifra(linhas.join('\n')).texto, linhas.join('\n'), nome);
    const dobrado = extrairCifra(linhas.join('\n\n')).texto.split('\n').filter(Boolean);
    assert.deepEqual(dobrado, linhas.filter(Boolean), `${nome} com linhas em branco`);
  }
});
test('nomes compostos e texto enorme', async () => {
  const { importar } = await import('../src/importar.js');
  const m = importar({ titulo: 'Lua - Ao Vivo - Trio Inventado - Cifra Club' });
  assert.deepEqual([m.titulo, m.artista], ['Lua - Ao Vivo', 'Trio Inventado']);
  const t = performance.now();
  importar({ texto: `a${' '.repeat(100000)}b` });
  assert.ok(performance.now() - t < 500);
});
test('marcadores do site no meio da música não cortam versos', async () => {
  const { extrairCifra } = await import('../src/importar.js');
  const a = 'G     D\nCanto o primeiro verso\nG     D\nCanto o segundo verso', b = a.replaceAll('Canto', 'Toco');
  for (const meio of ['Tom: A', 'Composição de estrelas no céu', 'Comentários']) {
    const t = `${a}\n${meio}\n${b}`;
    assert.equal(extrairCifra(t).texto, t, meio);
  }
  assert.ok(extrairCifra(`Menu\nA\nAcordes\n${a}`).texto.endsWith(a));
  assert.equal(extrairCifra(`Tom: G\n${a}\nAcordes\nG\nD\nComentários\nE\nQue linda`).texto, `Tom: G\n${a}`);
});
test('avisa letra em inglês e gera diagnóstico', async () => {
  const { idioma, Diagnostico } = await import('../src/diagnostico.js');
  const en = lerCifra('I walk with you and the river\nWhen you call me I know my way\nAll the love that you gave to me');
  assert.equal(idioma(en.palavras), 'ingles');
  assert.equal(idioma(palavras), 'portugues');
  const d = new Diagnostico({ titulo: 'X' }, linhas, palavras);
  assert.match(d.texto(''), /nada reconhecido/);
  d.frase('acendi o lampião', 2);
  assert.match(d.texto(''), /\[2\] acendi o lampião/);
});
