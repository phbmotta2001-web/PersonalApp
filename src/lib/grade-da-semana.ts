import { emBrasilia } from "./expediente";

// A grade da semana do estúdio (decisão 64, e a do aluno na decisão 132): dias lado a lado,
// horários de cima para baixo e cada aula na altura do horário dela.

export const PX_POR_MIN = 1.6;

/** Minutos desde a meia-noite, no horário de Brasília. */
export const minutoDe = (iso: string) => {
  const [h, m] = emBrasilia(iso).hora.split(":").map(Number);
  return h * 60 + m;
};

/** Fim em minutos; meia-noite conta como o fim do dia. */
export const fimEmMinutos = (a: { fim: string }) => minutoDe(a.fim) || 1440;

/** Itens que se cruzam ficam lado a lado (faixa e quantas faixas tem o grupo). */
export function emFaixas<T extends { id: string; inicio: string; fim: string }>(itens: T[], fim: (x: T) => number) {
  const lugar = new Map<string, { faixa: number; total: number }>();
  let grupo: T[] = [];
  let fins: number[] = [];
  let fimDoGrupo = -Infinity;
  const fecha = () => {
    for (const a of grupo) lugar.set(a.id, { faixa: lugar.get(a.id)!.faixa, total: fins.length });
    grupo = [];
    fins = [];
    fimDoGrupo = -Infinity;
  };
  for (const a of [...itens].sort((x, y) => minutoDe(x.inicio) - minutoDe(y.inicio))) {
    const ini = minutoDe(a.inicio);
    if (ini >= fimDoGrupo) fecha();
    let f = fins.findIndex((x) => x <= ini);
    if (f === -1) f = fins.length;
    fins[f] = fim(a);
    fimDoGrupo = Math.max(fimDoGrupo, fim(a));
    lugar.set(a.id, { faixa: f, total: 1 });
    grupo.push(a);
  }
  fecha();
  return lugar;
}

/** As horas da grade: do primeiro horário de abertura ao último de fechamento (e o que tiver de aula fora). */
export function faixaDeHorarios(abertos: ({ inicio: number; fim: number } | undefined)[], aulas: { inicio: string; fim: string }[]) {
  let de = Math.min(...abertos.map((d) => d?.inicio ?? 1440), 1440);
  let ate = Math.max(...abertos.map((d) => d?.fim ?? 0), 0);
  if (de >= ate) {
    de = 360;
    ate = 1320;
  }
  for (const a of aulas) {
    de = Math.min(de, Math.floor(minutoDe(a.inicio) / 60) * 60);
    ate = Math.max(ate, Math.ceil(fimEmMinutos(a) / 60) * 60);
  }
  const horas = Array.from({ length: Math.ceil((ate - de) / 60) }, (_, i) => Math.ceil(de / 60) * 60 + i * 60).filter((h) => h < ate);
  return { de, ate, altura: (ate - de) * PX_POR_MIN, horas };
}

/** Altura da tira que fica no lugar das horas sem aula. */
const TIRA = 30;

/**
 * Decisão 185: a escala da grade. Com `encolher`, cada sequência de horas sem nenhuma aula na
 * semana vira uma tira fina; as horas com aula ficam do tamanho normal.
 */
export function escalaDaGrade(de: number, ate: number, aulas: { inicio: string; fim: string }[], encolher: boolean) {
  const vazios: { de: number; ate: number }[] = [];
  if (encolher) {
    // De hora cheia em hora cheia, mesmo que o estúdio abra às 6h30.
    for (let h = de, fim = 0; h < ate; h = fim) {
      fim = Math.min(Math.floor(h / 60) * 60 + 60, ate);
      if (aulas.some((a) => minutoDe(a.inicio) < fim && Math.max(minutoDe(a.inicio) + 30, fimEmMinutos(a)) > h)) continue;
      const ultimo = vazios[vazios.length - 1];
      if (ultimo && ultimo.ate === h) ultimo.ate = fim;
      else vazios.push({ de: h, ate: fim });
    }
  }
  /** Distância do alto da grade até o minuto. */
  const y = (min: number) =>
    vazios.reduce((soma, v) => {
      if (min <= v.de) return soma;
      const dentro = Math.min(min, v.ate) - v.de;
      return soma - dentro * PX_POR_MIN + (dentro / (v.ate - v.de)) * TIRA;
    }, (min - de) * PX_POR_MIN);
  const escondida = (h: number) => vazios.some((v) => h > v.de && h < v.ate);
  return { y, escondida, vazios };
}
