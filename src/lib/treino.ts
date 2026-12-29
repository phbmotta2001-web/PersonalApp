// Treino com exercícios (decisões 114 e 117): o foco de cada dia e a lista de exercícios.

export type Unidade = "kg" | "lb" | "placas";
export type MedidaDaSerie = "reps" | "segundos";

export const UNIDADES: { valor: Unidade; rotulo: string }[] = [
  { valor: "kg", rotulo: "kg" },
  { valor: "lb", rotulo: "lb" },
  { valor: "placas", rotulo: "placas" },
];

export interface Exercicio {
  /** Vazio enquanto não foi salvo. */
  id?: string;
  nome: string;
  series: number | null;
  /** "10", "8-12"… (repetições ou segundos, conforme a medida). */
  repeticoes: string | null;
  /** Carga na unidade do exercício (kg, lb ou placas). */
  cargaKg: number | null;
  descansoSeg: number | null;
  unidade: Unidade;
  medida: MedidaDaSerie;
  obs: string | null;
  /** Decisão 131: link do YouTube com o vídeo de execução (opcional). */
  video?: string | null;
  /** Decisão 129: as séries com que a próxima aula começa (últimos valores usados). */
  proximas?: SerieFeita[];
}

/** Decisão 136: um treino do aluno (Treino A, B…), ligado a nenhum, um ou vários dias da semana. */
export interface TreinoDoAluno {
  /** Número do treino (0 a 19). */
  n: number;
  nome: string;
  /** Dias da semana (0 = domingo) em que é o treino da aula. */
  dias: number[];
  foco: string | null;
}

export interface TreinoCompleto {
  /** Os treinos, na ordem em que foram criados. */
  treinos: TreinoDoAluno[];
  /** Número do treino → o que se trabalha nele. */
  focos: Record<number, string | null>;
  /** Número do treino → exercícios na ordem. */
  exercicios: Record<number, Exercicio[]>;
}

/** O treino ligado a um dia da semana (0 = domingo), se houver. */
export const treinoDoDiaDaSemana = (t: TreinoCompleto, diaDaSemana: number): number | null =>
  t.treinos.find((x) => x.dias.includes(diaDaSemana))?.n ?? null;

/** Nome do treino pelo número. */
export const nomeDoTreino = (t: TreinoCompleto, n: number | null): string =>
  (n == null ? null : t.treinos.find((x) => x.n === n)?.nome) ?? "Treino";

const CURTOS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
/** "Seg e Qui", "Seg, Qua e Sex" ou "Sem dia fixo". */
export function diasDoTreinoEmTexto(dias: number[]): string {
  const xs = [...dias].sort((a, b) => a - b).map((d) => CURTOS[d]);
  if (xs.length === 0) return "Sem dia fixo";
  return xs.length === 1 ? xs[0] : `${xs.slice(0, -1).join(", ")} e ${xs.at(-1)}`;
}

/** Uma série feita: carga (na unidade do exercício) e repetições ou segundos. */
export interface SerieFeita {
  carga: number | null;
  reps: number | null;
}

/** Registro de um exercício na aula. */
export interface RegistroDoExercicio {
  exercicioId: string;
  feito: boolean;
  series: SerieFeita[];
  /** Como as séries estavam antes da primeira mudança na aula (para destacar o que mudou). */
  base?: SerieFeita[];
}

/** Treino da aula: o dia escolhido (vazio = o do dia da semana), início, fim e registros. */
export interface TreinoDaAula {
  dia: number | null;
  iniciado: string | null;
  encerrado: string | null;
  registros: RegistroDoExercicio[];
}

/** Um exercício feito numa aula, para a evolução e o relatório do mês. */
export interface PontoDeTreino {
  exercicioId: string | null;
  nome: string;
  aulaId: string | null;
  /** "AAAA-MM-DD" */
  data: string;
  /** Maior carga do dia (na unidade). */
  cargaKg: number | null;
  repeticoes: number | null;
  series: SerieFeita[];
  unidade: Unidade;
  medida: MedidaDaSerie;
  /** Decisão 156: "AAAA-MM-DD" em que o treino mudou (o gráfico recomeça daí). */
  desde?: string | null;
}

export const DESCANSOS = [
  { valor: 30, rotulo: "30 s" },
  { valor: 45, rotulo: "45 s" },
  { valor: 60, rotulo: "1 min" },
  { valor: 90, rotulo: "1 min 30" },
  { valor: 120, rotulo: "2 min" },
  { valor: 180, rotulo: "3 min" },
  { valor: 300, rotulo: "5 min" },
];

export const rotuloDescanso = (s: number | null) =>
  s == null ? "" : (DESCANSOS.find((d) => d.valor === s)?.rotulo ?? (s % 60 === 0 ? `${s / 60} min` : `${s} s`));

const numero = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 2 });

/** 40 → "40 kg"; 8 placas → "8 placas" */
export const textoDaCarga = (n: number | null, u: Unidade = "kg") =>
  n == null ? "" : u === "placas" ? `${numero(n)} ${n === 1 ? "placa" : "placas"}` : `${numero(n)} ${u}`;

/** Compatível com o nome antigo (carga em kg). */
export const kg = (n: number | null) => textoDaCarga(n, "kg");

/** "reps" → "repetições"; "segundos" → "segundos" */
export const rotuloDaMedida = (m: MedidaDaSerie, curto = false) => (m === "segundos" ? (curto ? "s" : "segundos") : curto ? "rep." : "repetições");

/** "4 × 10 · 40 kg · descanso 1 min 30"; isometria: "3 × 30 s" */
export const resumoDoExercicio = (e: Exercicio) => {
  const r = e.repeticoes ? (e.medida === "segundos" ? `${e.repeticoes} s` : e.repeticoes) : null;
  return [
    e.series && r ? `${e.series} × ${r}` : e.series ? `${e.series} séries` : r,
    textoDaCarga(e.cargaKg, e.unidade),
    e.descansoSeg != null ? `descanso ${rotuloDescanso(e.descansoSeg)}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
};

/**
 * Decisão 131: o link do vídeo como fica salvo. Vazio = sem vídeo (null); link que não é do
 * YouTube = false. Aceita sem o "https://" (como vem ao copiar de alguns lugares).
 */
export function linkDoYoutube(texto: string): string | null | false {
  const t = texto.trim();
  if (!t) return null;
  const link = /^https?:\/\//i.test(t) ? t.replace(/^http:/i, "https:") : `https://${t}`;
  return link.length <= 300 && /^https:\/\/((www|m|music)\.)?(youtube\.com|youtu\.be)\/\S+$/i.test(link) ? link : false;
}

/** O nome para comparar: sem acentos, espaços extras nem maiúsculas (igual à função nome_do_exercicio do banco). */
export const chaveDoNome = (nome: string) =>
  nome
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

/** Até 5 nomes já usados que combinam com o que foi digitado (2 letras ou mais); os que começam igual vêm antes. */
export function sugestoesDeNome(texto: string, nomes: string[]): string[] {
  const busca = chaveDoNome(texto);
  if (busca.length < 2) return [];
  const ordem = (nome: string) => {
    const chave = chaveDoNome(nome);
    if (chave.startsWith(busca)) return 0;
    if (chave.includes(` ${busca}`)) return 1;
    return chave.includes(busca) ? 2 : 3;
  };
  return nomes
    .filter((nome) => nome !== texto.trim())
    .map((nome) => ({ nome, ordem: ordem(nome) }))
    .filter((x) => x.ordem < 3)
    .sort((a, b) => a.ordem - b.ordem || a.nome.localeCompare(b.nome, "pt-BR"))
    .slice(0, 5)
    .map((x) => x.nome);
}

/** Primeiro número das repetições ("8-12" → 8). */
export const primeiraRepeticao = (r: string | null): number | null => {
  const n = (r ?? "").match(/\d+/)?.[0];
  return n ? Number(n) : null;
};

/** Séries com que a aula começa: as últimas usadas ou, sem elas, as da ficha. */
export const seriesDaProximaAula = (e: Exercicio): SerieFeita[] =>
  e.proximas && e.proximas.length > 0
    ? e.proximas
    : Array.from({ length: Math.max(1, e.series ?? 1) }, () => ({ carga: e.cargaKg, reps: primeiraRepeticao(e.repeticoes) }));

/** "45 kg × 12 · 50 kg × 10", só quando a próxima aula começa diferente da ficha; senão, vazio. */
export function textoDaProximaAula(e: Exercicio): string {
  const reps = primeiraRepeticao(e.repeticoes);
  const series = seriesDaProximaAula(e);
  if (series.every((s) => s.carga === e.cargaKg && s.reps === reps)) return "";
  return series
    .map((s) => [textoDaCarga(s.carga, e.unidade), s.reps == null ? "" : e.medida === "segundos" ? `${s.reps} s` : String(s.reps)].filter(Boolean).join(" × "))
    .filter(Boolean)
    .join(" · ");
}

/** Carga em kg (lb convertida); placas não têm peso conhecido. */
export const emKg = (carga: number | null, u: Unidade) => (carga == null ? null : u === "kg" ? carga : u === "lb" ? carga * 0.45359237 : null);

/** Total levantado num registro (kg × repetições de cada série). Isometria e placas não entram. */
export function volumeDoRegistro(p: Pick<PontoDeTreino, "series" | "unidade" | "medida">): number {
  if (p.medida !== "reps" || p.unidade === "placas") return 0;
  return p.series.reduce((t, s) => t + (s.carga != null && s.reps != null ? (emKg(s.carga, p.unidade) ?? 0) * s.reps : 0), 0);
}

/** "40,5" → 40.5; vazio → null; texto inválido → NaN. */
export function lerNumero(texto: string): number | null {
  const t = texto.trim().replace(",", ".");
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : NaN;
}

/** Decisão 150: tempo de treino. "0:00" → "12:34" → "1:02:03" */
const doisDigitos = (n: number) => String(n).padStart(2, "0");

export function tempoDeTreino(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h > 0 ? `${h}:${doisDigitos(m)}:${doisDigitos(s % 60)}` : `${m}:${doisDigitos(s % 60)}`;
}

/** Decisão 172: fica aqui (e não num componente do navegador) porque a tela do aluno usa no servidor. "58 min" / "1h 12" */
export function duracaoCurta(min: number): string {
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, "0")}`;
}

/** Decisão 179: o recorde de carga mais recente (só exercício em kg cuja carga já subiu). */
export function recordeDeCarga(pontos: PontoDeTreino[]): { nome: string; cargaKg: number } | null {
  const maiores = new Map<string, { nome: string; cargaKg: number; data: string; subiu: boolean }>();
  for (const p of [...pontos].sort((a, b) => a.data.localeCompare(b.data))) {
    if (p.unidade !== "kg" || !p.cargaKg) continue;
    const chave = p.exercicioId ?? p.nome;
    const antes = maiores.get(chave);
    if (!antes || p.cargaKg > antes.cargaKg) maiores.set(chave, { nome: p.nome, cargaKg: p.cargaKg, data: p.data, subiu: !!antes && antes.data < p.data });
  }
  return [...maiores.values()].filter((r) => r.subiu).sort((a, b) => b.data.localeCompare(a.data))[0] ?? null;
}
