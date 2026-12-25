// Reconhecimento de voz no próprio aparelho. O áudio não é gravado nem enviado.
const URL_MODELO = 'modelo/pt.tar.gz';
export const CACHE_MODELO = 'cifra-viva-modelo-1';
let modelo;

async function baixar(aoProgredir) {
  const cache = await caches.open(CACHE_MODELO);
  if (await cache.match(URL_MODELO)) return;
  const r = await fetch(URL_MODELO);
  if (!r.ok) throw new Error('Não foi possível baixar o modelo de voz.');
  const total = Number(r.headers.get('content-length')) || 32e6;
  const partes = [];
  let lido = 0;
  for (const leitor = r.body.getReader(); ;) {
    const { done, value } = await leitor.read();
    if (done) break;
    partes.push(value);
    aoProgredir(Math.min(99, Math.round(((lido += value.length) / total) * 100)));
  }
  await cache.put(URL_MODELO, new Response(new Blob(partes), { headers: { 'content-type': 'application/gzip' } }));
}

function carregar(aoProgredir) {
  modelo ??= (async () => {
    await baixar(aoProgredir);
    aoProgredir(null);
    return Vosk.createModel(URL_MODELO);
  })().catch((e) => { modelo = undefined; throw e; });
  return modelo;
}

export async function escutar({ vocabulario, aoProgredir, aoOuvir, aoVolume }) {
  // Contexto e microfone são pedidos logo no toque, como o iPhone exige.
  const contexto = new AudioContext();
  let fluxo, rec, no;
  const parar = () => {
    fluxo?.getTracks().forEach((t) => t.stop());
    no?.disconnect();
    rec?.remove();
    if (contexto.state !== 'closed') contexto.close();
  };
  try {
    contexto.resume();
    fluxo = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: false, noiseSuppression: true, autoGainControl: true },
    });
    const m = await carregar(aoProgredir);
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
    return parar;
  } catch (e) {
    parar();
    throw e;
  }
}
