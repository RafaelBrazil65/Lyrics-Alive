const SUS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const BEM = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
export function transpor(acorde, n) {
  if (!n) return acorde;
  return acorde.replace(/(^\(?|\/)([A-G][#b]?)/g, (_, antes, nota) => {
    const i = Math.max(SUS.indexOf(nota), BEM.indexOf(nota));
    if (i < 0) return antes + nota;
    return antes + (nota.endsWith('b') ? BEM : SUS)[(i + n + 120) % 12];
  });
}
