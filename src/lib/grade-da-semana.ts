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
