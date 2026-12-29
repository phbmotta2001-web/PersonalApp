// Decisão 177: perfil do professor.

export interface ProfessorDoAluno {
  id: string;
  nome: string;
  /** Vínculo com o personal particular (null: só dá aula no estúdio). */
  vinculoId: string | null;
  /** Estúdios em que ele dá aula nas turmas fixas do aluno. */
  estudios: string[];
  fotoId: string | null;
}

export interface DadosDoPerfil {
  descricao: string;
  especializacoes: string[];
  /** Uma por linha. */
  formacao: string;
  /** Um por linha. */
  cursos: string;
  /** "AAAA-MM-DD" ou vazio. */
  nascimento: string;
}

export interface PerfilDoProfessor extends Omit<DadosDoPerfil, "nascimento"> {
  nome: string;
  cref: string | null;
  idade: number | null;
  /** Só para o próprio professor. */
  nascimento: string | null;
  principal: string | null;
  fotos: string[];
}

/** Decisão 178: o que o aluno já fez com o professor. */
export interface HistoriaComProfessor {
  aulas: number;
  /** "AAAA-MM-DD" */
  desde: string | null;
}

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
/** "2026-10-20" → "out 2026" */
export const mesDoAno = (data: string) => `${MESES[Number(data.slice(5, 7)) - 1]} ${data.slice(0, 4)}`;

export const MAXIMO_DE_FOTOS = 6;
export const MAXIMO_DE_ESPECIALIZACOES = 12;

export const ESPECIALIZACOES = [
  "Musculação",
  "Emagrecimento",
  "Hipertrofia",
  "Funcional",
  "Pilates",
  "Corrida",
  "Mobilidade",
  "Reabilitação",
  "Idosos",
  "Gestantes",
];

export const enderecoDaFoto = (id: string) => `/api/foto/${id}`;
export const linhas = (texto: string) => texto.split("\n").map((l) => l.trim()).filter(Boolean);
