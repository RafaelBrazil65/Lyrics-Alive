const SUS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const BEM = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const BASE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export const tomValido = (n) => (Number.isFinite(Number(n)) ? Math.trunc(Number(n)) % 12 : 0) || 0;
export function transpor(acorde, n) {
  if (!n) return acorde;
  return acorde.replace(/(^\(?|\/)([A-G])([#b]?)/g, (_, antes, nota, acidente) => {
    const i = BASE[nota] + (acidente === '#' ? 1 : acidente === 'b' ? -1 : 0);
    return antes + (acidente === 'b' ? BEM : SUS)[(i + n + 24) % 12];
  });
}
