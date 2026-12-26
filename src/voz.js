// Reconhecimento de voz no próprio aparelho. O áudio não é gravado nem enviado.
// O nome do arquivo muda junto com o modelo, porque o navegador guarda a extração pelo endereço.
const URL_MODELO = new URL('modelo/pt-small-0.3.tar.gz', document.baseURI).href;
const CACHE_MODELO = 'cifra-viva-modelo-1';
let download, modelo, falhas = 0;
const ouvintes = new Set();
const avisar = (p) => ouvintes.forEach((f) => f(p));

export const vozGuardada = async () => !!(await (await caches.open(CACHE_MODELO)).match(URL_MODELO));

// Baixa o modelo para uso offline. Chamadas simultâneas dividem o mesmo download.
export async function baixarVoz(aoProgredir) {
  ouvintes.add(aoProgredir);
  download ??= (async () => {
    if (await vozGuardada()) return;
    const r = await fetch(URL_MODELO);
    if (!r.ok) throw new Error('Falha ao baixar o modelo de voz.');
    const total = Number(r.headers.get('content-length')) || 32455105;
    const partes = [];
    let lido = 0;
    for (const leitor = r.body.getReader(); ;) {
      const { done, value } = await leitor.read();
      if (done) break;
      partes.push(value);
      lido += value.length;
      avisar(Math.min(99, Math.round((lido / total) * 100)));
    }
    if (lido < total) throw new Error('O download do modelo de voz foi interrompido.');
    const cache = await caches.open(CACHE_MODELO);
    await cache.put(URL_MODELO, new Response(new Blob(partes), { headers: { 'content-type': 'application/gzip' } }));
  })();
  try { await download; } finally { download = undefined; ouvintes.delete(aoProgredir); }
}

function iniciarModelo() {
  const m = new Vosk.Model(URL_MODELO);
  return new Promise((certo, errado) => {
    m.on('load', (e) => (e.result ? (falhas = 0, certo(m)) : errado(new Error('O modelo de voz não carregou.'))));
    m.on('error', (e) => errado(new Error(e.error)));
    m.worker.onerror = () => errado(new Error('O motor de voz falhou.'));
  }).catch(async (e) => {
    m.worker.terminate();
    // Pode ser passageiro, como falta de memória. Na segunda falha, apaga tudo para baixar de novo.
    if (++falhas < 2) throw e;
    falhas = 0;
    await caches.delete(CACHE_MODELO);
    await new Promise((r) => {
      const d = indexedDB.deleteDatabase('/vosk');
      d.onsuccess = d.onerror = d.onblocked = r;
    });
    throw e;
  });
}

function carregar(aoProgredir) {
  modelo ??= (async () => {
    await baixarVoz(aoProgredir);
    aoProgredir(null);
    return iniciarModelo();
  })().catch((e) => { modelo = undefined; throw e; });
  return modelo;
}

export async function escutar({ vocabulario, aoProgredir, aoOuvir, aoVolume, aoInterromper, sinal }) {
  // Contexto e microfone são pedidos logo no toque, como o iPhone exige.
  const contexto = new AudioContext();
  let fluxo, rec, no, fechado = false;
  const parar = () => {
    if (fechado) return;
    fechado = true;
    fluxo?.getTracks().forEach((t) => t.stop());
    no?.disconnect();
    rec?.remove();
    if (contexto.state !== 'closed') contexto.close();
  };
  sinal.addEventListener('abort', parar);
  try {
    contexto.resume();
    fluxo = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: false, noiseSuppression: true, autoGainControl: true },
    });
    if (fechado) { fluxo.getTracks().forEach((t) => t.stop()); return; }
    const m = await carregar(aoProgredir);
    if (fechado) return;
    rec = new m.KaldiRecognizer(contexto.sampleRate, JSON.stringify([...vocabulario, '[unk]']));
    rec.on('partialresult', (e) => aoOuvir(e.result.partial, false));
    rec.on('result', (e) => aoOuvir(e.result.text, true));
    no = contexto.createScriptProcessor(4096, 1, 1);
    no.onaudioprocess = (e) => {
      const d = e.inputBuffer.getChannelData(0);
      let s = 0;
      for (const v of d) s += v * v;
      aoVolume(Math.min(1, Math.sqrt(s / d.length) * 6));
      rec.acceptWaveform(e.inputBuffer);
    };
    contexto.createMediaStreamSource(fluxo).connect(no);
    no.connect(contexto.destination);
    // Ligação, bloqueio de tela ou outro aplicativo podem tomar o microfone.
    const cair = () => { if (!fechado) aoInterromper(); };
    const trilha = fluxo.getAudioTracks()[0];
    trilha.onended = cair;
    await Promise.race([contexto.resume(), new Promise((r) => setTimeout(r, 1500))]);
    if (fechado) return;
    if (contexto.state !== 'running' || trilha.readyState !== 'live') throw new Error('O microfone foi interrompido.');
    contexto.onstatechange = () => { if (contexto.state !== 'running') cair(); };
  } catch (e) {
    parar();
    throw e;
  }
}
