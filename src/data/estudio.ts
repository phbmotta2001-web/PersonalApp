"use server";

// P-Bell Estúdio (decisão 54): estúdio, equipe, turmas, alunos do estúdio e chamada.
// Roda só no servidor. Gravar passa pelas funções do banco, que conferem o papel de quem
// está logado (coordenação ou professor). Nada aqui toca na agenda particular do personal.

import { redirect } from "next/navigation";
import { instante, somarDias } from "@/lib/expediente";
import { criarClienteSupabase, origemDoSite, usuarioAtual } from "@/lib/supabase/servidor";
import { funcionamentoParaBanco, problemasDoFuncionamento, type Funcionamento } from "@/lib/funcionamento";
import type { Resposta } from "./conta";

export type PapelNoEstudio = "coordenacao" | "professor";

export interface MeuEstudio {
  id: string;
  nome: string;
  papel: PapelNoEstudio;
}

/** Estúdios em que o personal logado trabalha. */
export async function meusEstudios(): Promise<MeuEstudio[]> {
  const { supabase, id } = await usuarioAtual();
  if (!id) return [];
  const { data } = await supabase.from("estudio_membros").select("papel, estudios(id, nome)").eq("personal_id", id);
  return (data ?? [])
    .map((m) => {
      const e = m.estudios as unknown as { id: string; nome: string } | null;
      return e ? { id: e.id, nome: e.nome, papel: m.papel as PapelNoEstudio } : null;
    })
    .filter((m): m is MeuEstudio => m !== null)
    .sort((a, b) => a.nome.localeCompare(b.nome));
}

export interface AulaDeTurma {
  id: string;
  inicio: string;
  fim: string;
  estudioId: string;
  estudioNome: string;
  turmaId: string;
  modalidade: string;
  vagas: number;
  alunos: number;
  chamadaEm: string | null;
  cancelada: boolean;
  /** Turno de trabalho (sem alunos nem chamada). */
  turno: boolean;
}

/** Aulas de turma que o personal logado dá entre dois instantes (ISO). */
export async function aulasDeTurmaParaMim(de: string, ate: string): Promise<AulaDeTurma[]> {
  const { supabase, id } = await usuarioAtual();
  if (!id) return [];
  const { data } = await supabase
    .from("aulas_turma")
    .select("id, inicio, fim, estudio_id, turma_id, chamada_em, situacao, turmas(modalidade, vagas, tipo), estudios(nome)")
    .eq("professor_id", id)
    .lt("inicio", ate)
    .gt("fim", de)
    .order("inicio");
  const aulas = data ?? [];
  const turmas = [...new Set(aulas.map((a) => a.turma_id))];
  const { data: matriculas } = turmas.length
    ? await supabase.from("turma_alunos").select("turma_id").in("turma_id", turmas)
    : { data: [] };
  const porTurma = new Map<string, number>();
  for (const m of matriculas ?? []) porTurma.set(m.turma_id, (porTurma.get(m.turma_id) ?? 0) + 1);
  return aulas.map((a) => {
    const t = a.turmas as unknown as { modalidade: string; vagas: number | null; tipo: string };
    const e = a.estudios as unknown as { nome: string };
    return {
      id: a.id,
      inicio: a.inicio,
      fim: a.fim,
      estudioId: a.estudio_id,
      estudioNome: e?.nome ?? "Estúdio",
      turmaId: a.turma_id,
      modalidade: t?.modalidade ?? "Turma",
      vagas: t?.vagas ?? 0,
      alunos: porTurma.get(a.turma_id) ?? 0,
      chamadaEm: a.chamada_em,
      cancelada: a.situacao === "cancelada",
      turno: t?.tipo === "turno",
    };
  });
}

export interface ValoresDePagamento {
  valorHora: number | null;
  valorAula: number | null;
  valorPorAluno: number | null;
  percentual: number | null;
}

export interface MembroDaEquipe {
  personalId: string;
  nome: string;
  papel: PapelNoEstudio;
  /** Valor próprio do professor (vazio: usa o padrão do estúdio). */
  valores: ValoresDePagamento;
  /** Cor na agenda escolhida pela coordenação (0 a 11; vazio: automática). Decisão 112. */
  cor: number | null;
}

export type TipoDeEstudio = "estudio" | "academia";
export type ModeloDePagamento = "hora" | "aula_comissao" | "percentual";

export interface ConfigDoEstudio {
  tipo: TipoDeEstudio;
  pagamentoModelo: ModeloDePagamento;
  valores: ValoresDePagamento;
  maxAlunosTurma: number;
  pix: { tipo: string; chave: string; nome: string; cidade: string } | null;
  /** Mensalidade por vezes na semana (1 a 7), em centavos. */
  precos: Partial<Record<number, number>>;
  /** Decisão 90: planos de 3, 6 e 12 meses oferecidos, pagos mês a mês ou de uma vez. */
  planos: PlanoDoEstudio[];
  /** Valor POR MÊS de cada plano (meses → vezes → centavos). */
  precosPlano: Partial<Record<number, Partial<Record<number, number>>>>;
  /** Taxa de matrícula (vazio: não cobra). */
  taxaMatricula: number | null;
  /** Decisão 96: o aluno muda de turma sem confirmação (desligado: vira pedido). */
  transitoLivre: boolean;
  /** Dias e horários de funcionamento (vazio: ainda não definido). */
  funcionamento: Funcionamento;
}

export type TipoDeHorario = "turma" | "turno";

export interface PlanoDoEstudio {
  meses: 3 | 6 | 12;
  pagamento: "mensal" | "unico";
}

export interface TurmaDoEstudio {
  id: string;
  tipo: TipoDeHorario;
  modalidade: string;
  diaSemana: number;
  inicioMin: number;
  duracaoMin: number;
  vagas: number;
  professorId: string | null;
  alunos: string[];
}

export interface AlunoDoEstudio {
  id: string;
  nome: string;
  whatsapp: string | null;
  comApp: boolean;
  /** Decisão 123: ainda não entrou pelo link, mas o WhatsApp é de quem já tem conta no P-Bell. */
  jaUsaOApp: boolean;
  turmas: string[];
  /** Exceção à tabela, em centavos. */
  valorMensal: number | null;
  /** Decisão 151: com valor diferente, o percentual do professor é sobre o valor da tabela. */
  comissaoCheia: boolean;
  diaVencimento: number | null;
  /** Plano do aluno: 1 (mensal), 3, 6 ou 12 meses, e o mês em que começou ("AAAA-MM-01"). */
  planoMeses: number;
  planoInicio: string | null;
  /** A taxa de matrícula sai junto com a próxima mensalidade. */
  taxaPendente: boolean;
}

export interface EstudioCompleto {
  id: string;
  nome: string;
  papel: PapelNoEstudio;
  antecedenciaFaltaH: number;
  validadeReposicaoDias: number;
  config: ConfigDoEstudio;
  equipe: MembroDaEquipe[];
  turmas: TurmaDoEstudio[];
  /** Aulas extras de hoje em diante (uma data só). */
  extras: ExtraDoEstudio[];
  alunos: AlunoDoEstudio[];
  /** Decisão 92: quem está em aula experimental (ainda sem "Cadastrar aluno" ou "Desistência"). */
  experimentais: ExperimentalDoEstudio[];
  /** Todas as experimentais já agendadas, para a taxa de conversão. */
  historicoExperimentais: { data: string; professorId: string | null; resultado: "matriculou" | "desistiu" | null }[];
}

export interface ExperimentalDoEstudio {
  id: string;
  nome: string;
  whatsapp: string | null;
  comApp: boolean;
  /** Dia da aula experimental ("AAAA-MM-DD") e o instante (ISO), se a aula ainda existe. */
  data: string;
  inicio: string | null;
  professorId: string | null;
}

export interface ExtraDoEstudio {
  id: string;
  tipo: TipoDeHorario;
  modalidade: string;
  data: string;
  inicioMin: number;
  duracaoMin: number;
  professorId: string | null;
}

/** O estúdio com equipe, turmas ativas e alunos ativos (só para quem é do estúdio). */
export async function lerEstudio(estudioId: string): Promise<EstudioCompleto | null> {
  const { supabase, id } = await usuarioAtual();
  if (!id) return null;
  const [{ data: e }, { data: papel }, { data: equipe }, { data: turmas }, { data: alunos }, { data: matriculas }, { data: membros }, { data: precos }, { data: funcionamento }, { data: extras }, { data: planos }, { data: experimentais }, { data: usamOApp }] = await Promise.all([
    supabase
      .from("estudios")
      .select(
        "id, nome, antecedencia_falta_h, validade_reposicao_dias, reposicao_fim_do_mes, tipo, pagamento_modelo, valor_hora_centavos, valor_aula_centavos, valor_por_aluno_centavos, percentual, max_alunos_turma, pix_tipo, pix_chave, pix_nome, pix_cidade, taxa_matricula_centavos, transito_livre",
      )
      .eq("id", estudioId)
      .maybeSingle(),
    supabase.rpc("papel_no_estudio", { p_estudio: estudioId }),
    supabase.rpc("equipe_do_estudio", { p_estudio: estudioId }),
    supabase
      .from("turmas")
      .select("id, tipo, modalidade, dia_semana, inicio_min, duracao_min, vagas, professor_id")
      .eq("estudio_id", estudioId)
      .eq("ativa", true)
      .is("avulsa", null)
      .order("dia_semana")
      .order("inicio_min"),
    supabase
      .from("estudio_alunos")
      .select("id, nome, whatsapp, aluno_id, valor_mensal_centavos, comissao_sobre_cheio, dia_vencimento, plano_meses, plano_inicio, taxa_pendente")
      .eq("estudio_id", estudioId)
      .eq("situacao", "ativo")
      .order("nome"),
    supabase.from("turma_alunos").select("turma_id, estudio_aluno_id"),
    supabase
      .from("estudio_membros")
      .select("personal_id, valor_hora_centavos, valor_aula_centavos, valor_por_aluno_centavos, percentual, cor")
      .eq("estudio_id", estudioId),
    supabase.from("estudio_precos").select("vezes, meses, valor_centavos").eq("estudio_id", estudioId),
    supabase.from("estudio_funcionamento").select("dia_semana, inicio_min, fim_min").eq("estudio_id", estudioId),
    supabase
      .from("turmas")
      .select("id, tipo, modalidade, avulsa, inicio_min, duracao_min, professor_id")
      .eq("estudio_id", estudioId)
      .eq("ativa", true)
      .gte("avulsa", new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10))
      .order("avulsa")
      .order("inicio_min"),
    supabase.from("estudio_planos").select("meses, pagamento").eq("estudio_id", estudioId).order("meses"),
    supabase
      .from("estudio_experimentais")
      .select("data, professor_id, resultado, estudio_aluno_id, aulas_turma(inicio, professor_id), estudio_alunos(nome, whatsapp, aluno_id, situacao)")
      .eq("estudio_id", estudioId)
      .order("data"),
    supabase.rpc("alunos_do_estudio_que_usam_o_app", { p_estudio: estudioId }),
  ]);
  const jaUsam = new Set(((usamOApp ?? []) as unknown as string[]).map(String));
  const valoresDe = (v: { valor_hora_centavos: number | null; valor_aula_centavos: number | null; valor_por_aluno_centavos: number | null; percentual: number | string | null } | undefined): ValoresDePagamento => ({
    valorHora: v?.valor_hora_centavos ?? null,
    valorAula: v?.valor_aula_centavos ?? null,
    valorPorAluno: v?.valor_por_aluno_centavos ?? null,
    percentual: v?.percentual == null ? null : Number(v.percentual),
  });
  if (!e || !papel) return null;
  const doAluno = (alunoId: string) => (matriculas ?? []).filter((m) => m.estudio_aluno_id === alunoId).map((m) => m.turma_id);
  const daTurma = (turmaId: string) => (matriculas ?? []).filter((m) => m.turma_id === turmaId).map((m) => m.estudio_aluno_id);
  return {
    id: e.id,
    nome: e.nome,
    papel: papel as PapelNoEstudio,
    antecedenciaFaltaH: e.antecedencia_falta_h,
    validadeReposicaoDias: e.reposicao_fim_do_mes === false ? e.validade_reposicao_dias : 0,
    config: {
      tipo: e.tipo as TipoDeEstudio,
      transitoLivre: e.transito_livre !== false,
      pagamentoModelo: e.pagamento_modelo as ModeloDePagamento,
      valores: valoresDe(e),
      maxAlunosTurma: e.max_alunos_turma,
      pix: e.pix_tipo && e.pix_chave ? { tipo: e.pix_tipo, chave: e.pix_chave, nome: e.pix_nome ?? "", cidade: e.pix_cidade ?? "" } : null,
      precos: Object.fromEntries((precos ?? []).filter((p) => (p.meses ?? 1) === 1).map((p) => [p.vezes, p.valor_centavos])),
      planos: (planos ?? []).map((p) => ({ meses: p.meses as 3 | 6 | 12, pagamento: p.pagamento as "mensal" | "unico" })),
      precosPlano: (precos ?? [])
        .filter((p) => (p.meses ?? 1) > 1)
        .reduce<Partial<Record<number, Partial<Record<number, number>>>>>((acc, p) => {
          acc[p.meses] = { ...acc[p.meses], [p.vezes]: p.valor_centavos };
          return acc;
        }, {}),
      taxaMatricula: e.taxa_matricula_centavos ?? null,
      funcionamento: Object.fromEntries((funcionamento ?? []).map((f) => [f.dia_semana, { inicio: f.inicio_min, fim: f.fim_min }])),
    },
    equipe: ((equipe ?? []) as { personal_id: string; nome: string; papel: string }[]).map((m) => ({
      personalId: m.personal_id,
      nome: m.nome,
      papel: m.papel as PapelNoEstudio,
      valores: valoresDe((membros ?? []).find((x) => x.personal_id === m.personal_id)),
      cor: (membros ?? []).find((x) => x.personal_id === m.personal_id)?.cor ?? null,
    })),
    turmas: (turmas ?? []).map((t) => ({
      id: t.id,
      tipo: t.tipo as TipoDeHorario,
      modalidade: t.modalidade,
      diaSemana: t.dia_semana,
      inicioMin: t.inicio_min,
      duracaoMin: t.duracao_min,
      vagas: t.vagas ?? 0,
      professorId: t.professor_id,
      alunos: daTurma(t.id),
    })),
    extras: (extras ?? []).map((t) => ({
      id: t.id,
      tipo: t.tipo as TipoDeHorario,
      modalidade: t.modalidade,
      data: t.avulsa as string,
      inicioMin: t.inicio_min,
      duracaoMin: t.duracao_min,
      professorId: t.professor_id,
    })),
    alunos: (alunos ?? []).map((a) => ({
      id: a.id,
      nome: a.nome,
      whatsapp: a.whatsapp,
      comApp: a.aluno_id != null,
      jaUsaOApp: jaUsam.has(a.id),
      turmas: doAluno(a.id),
      valorMensal: a.valor_mensal_centavos,
      comissaoCheia: a.comissao_sobre_cheio === true,
      diaVencimento: a.dia_vencimento,
      planoMeses: a.plano_meses ?? 1,
      planoInicio: a.plano_inicio ?? null,
      taxaPendente: a.taxa_pendente === true,
    })),
    experimentais: (experimentais ?? []).flatMap((x) => {
      const al = x.estudio_alunos as unknown as { nome: string; whatsapp: string | null; aluno_id: string | null; situacao: string } | null;
      const aula = x.aulas_turma as unknown as { inicio: string; professor_id: string | null } | null;
      if (!al || al.situacao !== "experimental") return [];
      return [
        {
          id: x.estudio_aluno_id,
          nome: al.nome,
          whatsapp: al.whatsapp,
          comApp: !!al.aluno_id,
          data: x.data,
          inicio: aula?.inicio ?? null,
          professorId: aula?.professor_id ?? x.professor_id,
        },
      ];
    }),
    historicoExperimentais: (experimentais ?? []).map((x) => ({
      data: x.data,
      professorId: (x.aulas_turma as unknown as { professor_id: string | null } | null)?.professor_id ?? x.professor_id,
      resultado: (x.resultado as "matriculou" | "desistiu" | null) ?? null,
    })),
  };
}

export interface AlunoNaChamada {
  id: string;
  nome: string;
  situacao: "presente" | "falta" | "falta_avisada" | null;
  /** Veio repor (não é da turma). */
  reposicao?: boolean;
  /** Aula experimental (decisão 92). */
  experimental?: boolean;
  /** Veio de outro horário só neste dia (decisão 100). */
  troca?: boolean;
  /** Trocou esta aula por outro horário só neste dia (decisão 100). */
  trocou?: boolean;
  /** O treino do aluno neste dia da semana, escrito na ficha (decisão 106). */
  treino?: string;
  /** Decisão 156: ganhou reposição por faltar a esta aula. */
  ganhouReposicao?: boolean;
  /** Decisão 167: início da aula em que vem repor (ou para a qual trocou neste dia). */
  repoeEm?: string;
}

export interface AulaParaChamada {
  id: string;
  inicio: string;
  fim: string;
  estudioId: string;
  estudioNome: string;
  modalidade: string;
  vagas: number;
  chamadaEm: string | null;
  cancelada: boolean;
  souProfessor: boolean;
  professorId: string | null;
  diaSemana: number;
  turno: boolean;
  alunos: AlunoNaChamada[];
}

/** Uma aula de turma com a lista de alunos e a chamada já feita. */
export async function lerAulaParaChamada(aulaId: string): Promise<AulaParaChamada | null> {
  const { supabase, id } = await usuarioAtual();
  if (!id) return null;
  const { data: a } = await supabase
    .from("aulas_turma")
    .select("id, inicio, fim, estudio_id, turma_id, professor_id, chamada_em, situacao, turmas(modalidade, vagas, tipo, dia_semana, inicio_min), estudios(nome)")
    .eq("id", aulaId)
    .maybeSingle();
  if (!a) return null;
  const [{ data: matriculas }, { data: presencas }, { data: treinos }, { data: ganharam }, { data: destinos }] = await Promise.all([
    supabase.from("turma_alunos").select("estudio_alunos(id, nome, situacao, whatsapp, aluno_id)").eq("turma_id", a.turma_id),
    supabase.from("presencas").select("estudio_aluno_id, situacao, origem, estudio_alunos(id, nome)").eq("aula_turma_id", a.id),
    // Decisão 106: o treino do dia de cada aluno. Sem a migração 68, fica sem treino.
    supabase.rpc("treinos_da_aula_estudio", { p_aula: a.id }),
    // Decisão 156: quem ganhou reposição por faltar a esta aula. Sem a migração 100, ninguém.
    supabase.rpc("reposicoes_da_aula", { p_aula: a.id }),
    // Decisão 167: em que aula vem repor quem avisou a falta. Sem a migração 101, ninguém.
    supabase.rpc("destino_das_faltas", { p_aula: a.id }),
  ]);
  const repoeEm = new Map(((destinos ?? []) as { estudio_aluno_id: string; inicio: string }[]).map((x) => [x.estudio_aluno_id, x.inicio]));
  const comReposicao = new Set(((ganharam ?? []) as unknown[]).map((x) => (typeof x === "string" ? x : String(Object.values(x as object)[0]))));
  const treinoDe = new Map(((treinos ?? []) as { estudio_aluno_id: string; texto: string }[]).map((x) => [x.estudio_aluno_id, x.texto]));
  // Quem trocou esta aula por outro horário (decisão 100). Sem a migração 62, a lista fica vazia.
  const { data: trocas } = await supabase.from("presencas").select("estudio_aluno_id").eq("troca_de", a.id);
  const trocaram = new Set((trocas ?? []).map((x) => x.estudio_aluno_id as string));
  const marcas = new Map((presencas ?? []).map((p) => [p.estudio_aluno_id, p.situacao as AlunoNaChamada["situacao"]]));
  const alunos = new Map<string, AlunoNaChamada>();
  for (const m of matriculas ?? []) {
    const x = m.estudio_alunos as unknown as { id: string; nome: string; situacao: string; whatsapp: string | null; aluno_id: string | null } | null;
    if (x && x.situacao === "ativo") alunos.set(x.id, { id: x.id, nome: x.nome, situacao: marcas.get(x.id) ?? null, trocou: trocaram.has(x.id) });
  }
  // Quem já tem marca na aula (ex.: reposição) entra na lista mesmo sem estar na turma.
  for (const p of presencas ?? []) {
    const x = p.estudio_alunos as unknown as { id: string; nome: string } | null;
    if (x && !alunos.has(x.id)) alunos.set(x.id, { id: x.id, nome: x.nome, situacao: marcas.get(x.id) ?? null, reposicao: p.origem === "reposicao", experimental: p.origem === "experimental", troca: p.origem === "troca" });
  }
  const t = a.turmas as unknown as { modalidade: string; vagas: number | null; tipo: string; dia_semana: number; inicio_min: number };
  const e = a.estudios as unknown as { nome: string };
  return {
    turno: t?.tipo === "turno",
    id: a.id,
    inicio: a.inicio,
    fim: a.fim,
    estudioId: a.estudio_id,
    estudioNome: e?.nome ?? "Estúdio",
    modalidade: t?.modalidade ?? "Turma",
    vagas: t?.vagas ?? 0,
    chamadaEm: a.chamada_em,
    cancelada: a.situacao === "cancelada",
    souProfessor: a.professor_id === id,
    professorId: a.professor_id,
    diaSemana: t?.dia_semana ?? 0,
    alunos: [...alunos.values()]
      .map((x) => ({ ...x, ...(treinoDe.has(x.id) ? { treino: treinoDe.get(x.id) } : {}), ganhouReposicao: comReposicao.has(x.id), ...(repoeEm.has(x.id) ? { repoeEm: repoeEm.get(x.id) } : {}) }))
      .sort((x, y) => x.nome.localeCompare(y.nome)),
  };
}

/** Alunos das turmas que o personal logado dá, por estúdio (para a aba Alunos). */
type AlunoDaMinhaTurma = { id: string; nome: string; turmas: string[]; whatsapp: string | null; comApp: boolean; jaUsaOApp: boolean };

export async function alunosDasMinhasTurmas(): Promise<{ estudio: string; alunos: AlunoDaMinhaTurma[] }[]> {
  const { supabase, id } = await usuarioAtual();
  if (!id) return [];
  const { data: turmas } = await supabase
    .from("turmas")
    .select("id, estudio_id, modalidade, dia_semana, inicio_min, estudios(nome)")
    .eq("professor_id", id)
    .eq("ativa", true);
  if (!turmas?.length) return [];
  const { data: matriculas } = await supabase
    .from("turma_alunos")
    .select("turma_id, estudio_alunos(id, nome, situacao)")
    .in(
      "turma_id",
      turmas.map((t) => t.id),
    );
  // Decisão 123: quem ainda não entrou pelo link, mas já usa o P-Bell.
  const jaUsam = new Set(
    (
      await Promise.all(
        [...new Set(turmas.map((t) => t.estudio_id as string))].map((e) => supabase.rpc("alunos_do_estudio_que_usam_o_app", { p_estudio: e })),
      )
    ).flatMap((r) => ((r.data ?? []) as unknown as string[]).map(String)),
  );
  const DIAS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
  const rotulo = new Map(
    turmas.map((t) => [
      t.id,
      `${DIAS[t.dia_semana]} ${String(Math.floor(t.inicio_min / 60)).padStart(2, "0")}:${String(t.inicio_min % 60).padStart(2, "0")}`,
    ]),
  );
  const estudioDa = new Map(turmas.map((t) => [t.id, (t.estudios as unknown as { nome: string })?.nome ?? "Estúdio"]));
  const grupos = new Map<string, Map<string, AlunoDaMinhaTurma>>();
  for (const m of matriculas ?? []) {
    const x = m.estudio_alunos as unknown as { id: string; nome: string; situacao: string; whatsapp: string | null; aluno_id: string | null } | null;
    if (!x || x.situacao !== "ativo") continue;
    const estudio = estudioDa.get(m.turma_id)!;
    const g = grupos.get(estudio) ?? new Map();
    const atual = g.get(x.id) ?? { id: x.id, nome: x.nome, turmas: [], whatsapp: x.whatsapp, comApp: x.aluno_id != null, jaUsaOApp: jaUsam.has(x.id) };
    atual.turmas.push(rotulo.get(m.turma_id)!);
    g.set(x.id, atual);
    grupos.set(estudio, g);
  }
  return [...grupos.entries()].map(([estudio, g]) => ({
    estudio,
    alunos: [...g.values()].sort((a, b) => a.nome.localeCompare(b.nome)),
  }));
}

// ─── Gravações ──────────────────────────────────────────────────────────────

const TECNICO = /could not|function|schema|column|relation|permission|violates|syntax|null value|uuid/i;
const doBanco = (mensagem: string | undefined, padrao: string) => (mensagem && !TECNICO.test(mensagem) ? mensagem : padrao);

export async function criarEstudio(
  nome: string,
  tipo: TipoDeEstudio = "estudio",
  funcionamento?: Funcionamento,
  /** Aulas lançadas em todo o funcionamento (decisão 63); null: não lançar. */
  grade?: { duracao: number; modalidade: string; vagas: number } | null,
  transitoLivre = true,
): Promise<{ ok: true; id: string } | { ok: false; erro: string }> {
  const supabase = await criarClienteSupabase();
  const { data, error } = await supabase.rpc("criar_estudio", { p_nome: typeof nome === "string" ? nome : "" });
  if (error || !data) return { ok: false, erro: doBanco(error?.message, "Não foi possível criar o estúdio.") };
  // O máximo de alunos por aula entra já no cadastro: a grade lançada usa ele.
  const max = grade && Number.isInteger(grade.vagas) && grade.vagas >= 1 && grade.vagas <= 100 ? grade.vagas : null;
  if (tipo === "academia" || max) {
    await supabase.rpc("salvar_config_estudio", { p_estudio: data, p: { tipo, pagamento_modelo: "hora", ...(max ? { max_alunos_turma: max } : {}) } });
  }
  if (!transitoLivre) await supabase.rpc("salvar_transito_livre", { p_estudio: data, p_ligado: false });
  if (funcionamento && problemasDoFuncionamento(funcionamento).length === 0) {
    const { error: erroFuncionamento } = await supabase.rpc("salvar_funcionamento_estudio", { p_estudio: data, p: funcionamentoParaBanco(funcionamento) });
    if (!erroFuncionamento && grade) await gerarGrade(data as string, grade.duracao, grade.modalidade, max);
  }
  return { ok: true, id: data as string };
}

/** Lança aulas de X minutos em todo o funcionamento, sem professor, só nos horários vazios. */
export async function gerarGrade(estudioId: string, duracao: number, modalidade: string, vagas: number | null = null): Promise<{ ok: true; criadas: number } | { ok: false; erro: string }> {
  if (!Number.isInteger(duracao) || duracao < 15 || duracao > 240) return { ok: false, erro: "Escolha a duração das aulas." };
  const supabase = await criarClienteSupabase();
  const { data, error } = await supabase.rpc("gerar_grade_estudio", { p_estudio: estudioId, p_duracao: duracao, p_modalidade: (modalidade ?? "").trim(), p_vagas: vagas });
  return error ? { ok: false, erro: doBanco(error.message, "Não foi possível lançar as aulas (falta atualizar o banco: migração 39).") } : { ok: true, criadas: data as number };
}

export type AlcanceDaAula = "dia" | "semana" | "horario";

/**
 * Altera ou remove uma aula da grade: só nesta data (exceção), toda semana neste dia e
 * horário, ou todos os dias neste horário (vira o padrão do estúdio).
 */
export async function alterarAula(
  aulaId: string,
  alcance: AlcanceDaAula,
  acao: "alterar" | "remover" | "reativar",
  mudancas: { modalidade?: string | null; vagas?: number | null; professor?: { id: string | null } } = {},
): Promise<{ ok: true; n: number } | { ok: false; erro: string }> {
  if (mudancas.vagas != null && (!Number.isInteger(mudancas.vagas) || mudancas.vagas < 1 || mudancas.vagas > 100)) return { ok: false, erro: "Vagas de 1 a 100." };
  const supabase = await criarClienteSupabase();
  const { data, error } = await supabase.rpc("alterar_aula_estudio", {
    p_aula: aulaId,
    p_alcance: alcance,
    p_acao: acao,
    p_modalidade: mudancas.modalidade?.trim() || null,
    p_vagas: mudancas.vagas ?? null,
    p_troca_professor: mudancas.professor !== undefined,
    p_professor: mudancas.professor?.id ?? null,
  });
  return error ? { ok: false, erro: doBanco(error.message, "Não foi possível alterar a aula (falta atualizar o banco: migração 39).") } : { ok: true, n: data as number };
}

/** Link de convite para um professor entrar na equipe. */
export async function convidarProfessor(estudioId: string): Promise<{ ok: true; link: string } | { ok: false; erro: string }> {
  const supabase = await criarClienteSupabase();
  const { data, error } = await supabase.rpc("convidar_para_estudio", { p_estudio: estudioId, p_papel: "professor" });
  if (error || !data) return { ok: false, erro: doBanco(error?.message, "Não foi possível criar o convite.") };
  return { ok: true, link: `${await origemDoSite()}/estudio/convite/${data}` };
}

export async function verConviteEstudio(codigo: string): Promise<{ estudio: string; situacao: string }> {
  const supabase = await criarClienteSupabase();
  const { data } = await supabase.rpc("ver_convite_estudio", { p_codigo: codigo });
  const c = (data ?? {}) as { estudio?: string; situacao?: string };
  return { estudio: c.estudio ?? "", situacao: c.situacao ?? "inexistente" };
}

export async function aceitarConviteEstudio(codigo: string): Promise<{ ok: true; id: string } | { ok: false; erro: string }> {
  const supabase = await criarClienteSupabase();
  const { data, error } = await supabase.rpc("aceitar_convite_estudio", { p_codigo: codigo });
  return error || !data ? { ok: false, erro: doBanco(error?.message, "Não foi possível entrar no estúdio.") } : { ok: true, id: data as string };
}

/** Decisão 146: aceitar o convite sem o JavaScript do app (o formulário vai direto ao servidor). */
export async function aceitarConviteEstudioPeloFormulario(_antes: string | null, form: FormData): Promise<string | null> {
  const codigo = form.get("codigo");
  const r = await aceitarConviteEstudio(typeof codigo === "string" ? codigo : "");
  if (!r.ok) return r.erro;
  redirect(`/agenda/estudio/${r.id}`);
}

export async function removerDaEquipe(estudioId: string, personalId: string): Promise<Resposta> {
  const supabase = await criarClienteSupabase();
  const { error } = await supabase.rpc("remover_do_estudio", { p_estudio: estudioId, p_personal: personalId });
  return error ? { ok: false, erro: doBanco(error.message, "Não foi possível remover.") } : { ok: true };
}

export interface DadosTurma {
  id: string | null;
  tipo: TipoDeHorario;
  modalidade: string;
  diaSemana: number;
  inicioMin: number;
  duracaoMin: number;
  vagas: number;
  professorId: string | null;
}

export async function salvarTurma(estudioId: string, t: DadosTurma): Promise<Resposta> {
  const turno = t.tipo === "turno";
  if (!t.modalidade?.trim()) return { ok: false, erro: turno ? "Informe a função (ex.: Musculação)." : "Informe a modalidade (ex.: Funcional)." };
  if (!turno && (!Number.isInteger(t.vagas) || t.vagas < 1 || t.vagas > 100)) return { ok: false, erro: "Vagas de 1 a 100." };
  const supabase = await criarClienteSupabase();
  const { data: est } = await supabase.from("estudios").select("max_alunos_turma").eq("id", estudioId).maybeSingle();
  if (!turno && est && t.vagas > est.max_alunos_turma) return { ok: false, erro: `O máximo do estúdio é ${est.max_alunos_turma} alunos por turma.` };
  const { error } = await supabase.rpc("salvar_horario", {
    p_estudio: estudioId,
    p_turma: t.id,
    p_tipo: turno ? "turno" : "turma",
    p_modalidade: t.modalidade.trim(),
    p_dia: t.diaSemana,
    p_inicio_min: t.inicioMin,
    p_duracao: t.duracaoMin,
    p_vagas: turno ? null : t.vagas,
    p_professor: t.professorId,
  });
  return error ? { ok: false, erro: doBanco(error.message, "Não foi possível salvar a turma.") } : { ok: true };
}

export interface NovosHorariosDoEstudio {
  tipo: TipoDeHorario;
  modalidade: string;
  professorId: string | null;
  vagas: number | null;
  /** Duração de cada aula da turma (o turno ocupa o intervalo inteiro). */
  duracao: number | null;
  /** Padrão: os dias da semana. */
  dias: number[] | null;
  /** Aula extra: a data ("AAAA-MM-DD"). */
  data: string | null;
  intervalos: { de: number; ate: number }[];
}

/**
 * Cria de uma vez (decisão 66): um ou mais intervalos "das … às …", em vários dias toda semana
 * ou numa data só (aula extra). Na turma, o intervalo vira aulas seguidas da duração escolhida.
 */
export async function criarHorarios(estudioId: string, h: NovosHorariosDoEstudio): Promise<Resposta> {
  const turno = h.tipo === "turno";
  if (!h.modalidade?.trim()) return { ok: false, erro: turno ? "Informe a função (ex.: Musculação)." : "Informe a modalidade (ex.: Pilates)." };
  if (!Array.isArray(h.intervalos) || h.intervalos.length === 0) return { ok: false, erro: "Informe pelo menos um horário." };
  if (h.data != null && !/^\d{4}-\d{2}-\d{2}$/.test(h.data)) return { ok: false, erro: "Escolha a data da aula extra." };
  if (h.data == null && !h.dias?.length) return { ok: false, erro: "Escolha pelo menos um dia." };
  const supabase = await criarClienteSupabase();
  if (!turno) {
    const { data: est } = await supabase.from("estudios").select("max_alunos_turma").eq("id", estudioId).maybeSingle();
    if (est && (h.vagas ?? 0) > est.max_alunos_turma) return { ok: false, erro: `O máximo do estúdio é ${est.max_alunos_turma} alunos por turma.` };
  }
  const { error } = await supabase.rpc("criar_horarios_estudio", {
    p_estudio: estudioId,
    p_tipo: h.tipo,
    p_modalidade: h.modalidade.trim(),
    p_professor: h.professorId,
    p_vagas: turno ? null : h.vagas,
    p_duracao: turno ? null : h.duracao,
    p_dias: h.data != null ? null : h.dias,
    p_data: h.data,
    p_intervalos: h.intervalos.map((i) => ({ de: i.de, ate: i.ate })),
  });
  return error ? { ok: false, erro: doBanco(error.message, "Não foi possível salvar (falta atualizar o banco: migração 40).") } : { ok: true };
}

/**
 * O mesmo horário em vários dias de uma vez (ex.: João, seg, qua e sex das 6h às 10h): cria
 * uma turma ou um turno por dia. Diz em quais dias não deu certo.
 */
export async function salvarTurmaNosDias(estudioId: string, t: DadosTurma, dias: number[]): Promise<Resposta> {
  const lista = [...new Set(Array.isArray(dias) ? dias : [])].filter((d) => Number.isInteger(d) && d >= 0 && d <= 6).sort((a, b) => a - b);
  if (lista.length === 0) return { ok: false, erro: "Escolha pelo menos um dia." };
  const falhas: string[] = [];
  for (const d of lista) {
    const r = await salvarTurma(estudioId, { ...t, id: null, diaSemana: d });
    if (!r.ok) falhas.push(`${NOMES_DIAS[d]}: ${r.erro}`);
  }
  if (falhas.length === lista.length) return { ok: false, erro: falhas.length === 1 ? falhas[0].split(": ").slice(1).join(": ") : falhas.join(" ") };
  if (falhas.length) return { ok: false, erro: `Salvo nos outros dias. Não deu em ${falhas.join(" ")}` };
  return { ok: true };
}

const NOMES_DIAS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];

/** Função ainda não criada no banco (migração 41 não rodou). */
const semFuncao = (e: { code?: string; message: string }) => e.code === "PGRST202" || /could not find the function/i.test(e.message);

/** Roda em paralelo, 8 por vez; para no primeiro erro. */
async function emParalelo<T>(itens: T[], fazer: (x: T) => Promise<string | null>): Promise<string | null> {
  let erro: string | null = null;
  for (let k = 0; k < itens.length && !erro; k += 8) {
    const r = await Promise.all(itens.slice(k, k + 8).map(fazer));
    erro = r.find((x) => x) ?? null;
  }
  return erro;
}

/** Passa vários horários do padrão para um professor (ou deixa sem), de uma vez (decisões 68 e 69). */
export async function atribuirProfessor(estudioId: string, turmaIds: string[], professorId: string | null): Promise<Resposta> {
  if (!Array.isArray(turmaIds) || turmaIds.length === 0) return { ok: false, erro: "Nenhum horário escolhido." };
  if (turmaIds.length > 1000) return { ok: false, erro: "No máximo 1000 horários de uma vez." };
  const supabase = await criarClienteSupabase();
  const { error } = await supabase.rpc("atribuir_professor_turmas", { p_estudio: estudioId, p_turmas: turmaIds, p_professor: professorId });
  if (!error) return { ok: true };
  if (!semFuncao(error)) return { ok: false, erro: doBanco(error.message, "Não foi possível salvar.") };
  // Sem a migração 41: um por vez, em paralelo.
  const { data: turmas } = await supabase
    .from("turmas")
    .select("id, tipo, modalidade, dia_semana, inicio_min, duracao_min, vagas")
    .eq("estudio_id", estudioId)
    .eq("ativa", true)
    .is("avulsa", null)
    .in("id", turmaIds);
  const erro = await emParalelo(turmas ?? [], async (t) => {
    const { error: e } = await supabase.rpc("salvar_horario", {
      p_estudio: estudioId,
      p_turma: t.id,
      p_tipo: t.tipo,
      p_modalidade: t.modalidade,
      p_dia: t.dia_semana,
      p_inicio_min: t.inicio_min,
      p_duracao: t.duracao_min,
      p_vagas: t.vagas,
      p_professor: professorId,
    });
    return e ? doBanco(e.message, "Não foi possível salvar.") : null;
  });
  return erro ? { ok: false, erro } : { ok: true };
}

/** Remove de uma vez vários horários (decisões 67 e 69). */
export async function encerrarTurmas(turmaIds: string[]): Promise<Resposta> {
  if (!Array.isArray(turmaIds) || turmaIds.length === 0) return { ok: false, erro: "Nada para remover." };
  if (turmaIds.length > 1000) return { ok: false, erro: "Remova no máximo 1000 horários de uma vez." };
  const supabase = await criarClienteSupabase();
  const { error } = await supabase.rpc("encerrar_turmas", { p_turmas: turmaIds });
  if (!error) return { ok: true };
  if (!semFuncao(error)) return { ok: false, erro: doBanco(error.message, "Não foi possível remover.") };
  const erro = await emParalelo(turmaIds, async (id) => {
    const { error: e } = await supabase.rpc("encerrar_turma", { p_turma: id });
    return e ? doBanco(e.message, "Não foi possível remover.") : null;
  });
  return erro ? { ok: false, erro } : { ok: true };
}

export async function encerrarTurma(turmaId: string): Promise<Resposta> {
  const supabase = await criarClienteSupabase();
  const { error } = await supabase.rpc("encerrar_turma", { p_turma: turmaId });
  return error ? { ok: false, erro: doBanco(error.message, "Não foi possível encerrar a turma.") } : { ok: true };
}

/**
 * Lista colada de uma planilha: um aluno por linha, nome e (opcional) WhatsApp separados por
 * vírgula, ponto e vírgula ou tabulação. Devolve quantos entraram.
 */
export async function importarAlunos(estudioId: string, texto: string): Promise<{ ok: true; criados: number; linhas: number } | { ok: false; erro: string }> {
  const linhas = (typeof texto === "string" ? texto : "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (linhas.length === 0) return { ok: false, erro: "Cole pelo menos um nome." };
  const lista = linhas.map((l) => {
    const [nome, ...resto] = l.split(/\t|;|,/).map((p) => p.trim());
    return { nome, whatsapp: resto.join(" ") };
  });
  const supabase = await criarClienteSupabase();
  const { data, error } = await supabase.rpc("importar_alunos_estudio", { p_estudio: estudioId, p_lista: lista });
  return error ? { ok: false, erro: doBanco(error.message, "Não foi possível cadastrar a lista.") } : { ok: true, criados: data as number, linhas: linhas.length };
}

/** Decisão 127: pausa do aluno do estúdio (viagem…): as aulas do período viram falta avisada com reposição. */
export async function criarPausaDoAluno(estudioAlunoId: string, de: string, ate: string): Promise<Resposta> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(de ?? "") || !/^\d{4}-\d{2}-\d{2}$/.test(ate ?? "")) return { ok: false, erro: "Escolha as duas datas." };
  if (ate < de) return { ok: false, erro: "A volta precisa ser depois do início." };
  const supabase = await criarClienteSupabase();
  const { error } = await supabase.rpc("criar_pausa_estudio", { p_aluno: estudioAlunoId, p_de: de, p_ate: ate });
  return error ? { ok: false, erro: doBanco(error.message, "Não foi possível salvar a pausa.") } : { ok: true };
}

export async function encerrarPausaDoAluno(pausaId: string): Promise<Resposta> {
  const supabase = await criarClienteSupabase();
  const { error } = await supabase.rpc("encerrar_pausa_estudio", { p_pausa: pausaId });
  return error ? { ok: false, erro: doBanco(error.message, "Não foi possível encerrar a pausa.") } : { ok: true };
}

/** Decisão 127: alunos com reposição da modalidade desta aula (a equipe escolhe quem repõe aqui). */
export type AlunoParaReposicao = { id: string; nome: string; reposicoes: number; meu: boolean };

export async function alunosParaReposicao(aulaId: string): Promise<AlunoParaReposicao[]> {
  const supabase = await criarClienteSupabase();
  const { data } = await supabase.rpc("alunos_para_reposicao", { p_aula: aulaId });
  return ((data ?? []) as AlunoParaReposicao[]).map((a) => ({ id: a.id, nome: a.nome, reposicoes: Number(a.reposicoes), meu: !!a.meu }));
}

/** Decisão 156: dar ou tirar a reposição de uma falta (professor da aula ou coordenação). */
export async function darReposicaoDaFalta(aulaId: string, alunoId: string, dar: boolean): Promise<Resposta> {
  const supabase = await criarClienteSupabase();
  const { error } = await supabase.rpc("dar_reposicao_estudio", { p_aula: aulaId, p_aluno: alunoId, p_dar: dar });
  return error ? { ok: false, erro: doBanco(error.message, "Não foi possível mudar (falta atualizar o banco: migração 100).") } : { ok: true };
}

export async function marcarReposicaoPelaEquipe(aulaId: string, alunoId: string): Promise<Resposta> {
  const supabase = await criarClienteSupabase();
  const { error } = await supabase.rpc("marcar_reposicao_pela_equipe", { p_aula: aulaId, p_aluno: alunoId });
  return error ? { ok: false, erro: doBanco(error.message, "Não foi possível marcar a reposição.") } : { ok: true };
}

export async function salvarTurmasDoAluno(alunoId: string, turmas: string[]): Promise<Resposta> {
  const supabase = await criarClienteSupabase();
  const { error } = await supabase.rpc("salvar_turmas_do_aluno", { p_aluno: alunoId, p_turmas: turmas });
  return error ? { ok: false, erro: doBanco(error.message, "Não foi possível salvar as turmas.") } : { ok: true };
}

/**
 * Decisão 115: remove o aluno do estúdio. Sem conta no app, ele é apagado; com o app, sai das
 * turmas e perde a aba do estúdio, mas o histórico fica.
 */
export async function removerAlunoEstudio(alunoId: string): Promise<{ ok: true; como: "excluido" | "encerrado" } | { ok: false; erro: string }> {
  const supabase = await criarClienteSupabase();
  const { data, error } = await supabase.rpc("remover_aluno_estudio", { p_aluno: alunoId });
  if (error) return { ok: false, erro: doBanco(error.message, "Não foi possível remover o aluno.") };
  return { ok: true, como: data === "excluido" ? "excluido" : "encerrado" };
}

export async function fazerChamada(aulaId: string, marcas: { aluno: string; situacao: "presente" | "falta" }[]): Promise<Resposta> {
  const supabase = await criarClienteSupabase();
  const { error } = await supabase.rpc("fazer_chamada", { p_aula: aulaId, p_marcas: marcas });
  return error ? { ok: false, erro: doBanco(error.message, "Não foi possível salvar a chamada.") } : { ok: true };
}

/** Decisão 87: presença ou falta de um aluno, sem fechar a chamada (caixa "Aula em andamento"). */
export async function marcarPresenca(aulaId: string, alunoId: string, situacao: "presente" | "falta"): Promise<Resposta> {
  const supabase = await criarClienteSupabase();
  const { error } = await supabase.rpc("marcar_presenca", { p_aula: aulaId, p_aluno: alunoId, p_situacao: situacao });
  return error ? { ok: false, erro: doBanco(error.message, "Não foi possível marcar.") } : { ok: true };
}

/** Decisão 89: a regra de feriados do estúdio (abre ou fecha, com exceções). */
export async function lerFeriadosDoEstudio(estudioId: string): Promise<{ trabalha: boolean; excecoes: string[] }> {
  const supabase = await criarClienteSupabase();
  const [{ data: e }, { data: x }] = await Promise.all([
    supabase.from("estudios").select("trabalha_em_feriados").eq("id", estudioId).maybeSingle(),
    supabase.from("estudio_feriados_excecoes").select("data").eq("estudio_id", estudioId),
  ]);
  return { trabalha: e?.trabalha_em_feriados ?? true, excecoes: (x ?? []).map((d) => d.data as string) };
}

export async function salvarFeriadosDoEstudio(
  estudioId: string,
  regra: { trabalha: boolean; excecoes: string[] },
): Promise<{ ok: true } | { ok: false; erro: string }> {
  if (typeof regra?.trabalha !== "boolean" || !Array.isArray(regra.excecoes)) return { ok: false, erro: "Escolha se o estúdio abre em feriados." };
  const supabase = await criarClienteSupabase();
  const { error } = await supabase.rpc("salvar_feriados_estudio", {
    p_estudio: estudioId,
    p_trabalha: regra.trabalha,
    p_excecoes: regra.excecoes.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)),
  });
  return error ? { ok: false, erro: doBanco(error.message, "Não foi possível salvar os feriados.") } : { ok: true };
}

/** Decisão 92: agenda a aula experimental numa aula de turma. Devolve o link de cadastro do aluno. */
export async function agendarAulaExperimental(
  aulaId: string,
  nome: string,
  whatsapp: string,
  formularios = true,
): Promise<{ ok: true; alunoId: string; link: string } | { ok: false; erro: string }> {
  if (nome.trim().length < 2) return { ok: false, erro: "Escreva o nome do aluno." };
  const supabase = await criarClienteSupabase();
  const { data, error } = await supabase.rpc("agendar_aula_experimental", {
    p_aula: aulaId,
    p_nome: nome.trim(),
    p_whatsapp: whatsapp.trim() || null,
    p_formularios: formularios,
  });
  if (error || !data) return { ok: false, erro: doBanco(error?.message, "Não foi possível agendar a aula experimental.") };
  const r = data as { aluno: string; codigo: string };
  return { ok: true, alunoId: r.aluno, link: `${await origemDoSite()}/estudio/aluno/${r.codigo}` };
}

export interface ExperimentalConcluida {
  alunoId: string;
  estudioId: string;
  estudio: string;
  nome: string;
  whatsapp: string | null;
  inicio: string;
  faltou: boolean;
}

/** Decisão 93: experimentais que já aconteceram e esperam a coordenação (só de quem coordena). */
export async function experimentaisConcluidas(): Promise<ExperimentalConcluida[]> {
  const { supabase, id } = await usuarioAtual();
  if (!id) return [];
  const coordeno = (await meusEstudios()).filter((e) => e.papel === "coordenacao");
  if (!coordeno.length) return [];
  const { data } = await supabase
    .from("estudio_experimentais")
    .select("estudio_id, estudio_aluno_id, aula_turma_id, aulas_turma(inicio, fim, situacao), estudio_alunos(nome, whatsapp, situacao)")
    .in(
      "estudio_id",
      coordeno.map((e) => e.id),
    )
    .is("resultado", null);
  const agora = Date.now();
  const lista = (data ?? []).flatMap((x) => {
    const a = x.aulas_turma as unknown as { inicio: string; fim: string; situacao: string } | null;
    const al = x.estudio_alunos as unknown as { nome: string; whatsapp: string | null; situacao: string } | null;
    if (!a || !al || al.situacao !== "experimental" || a.situacao === "cancelada" || Date.parse(a.fim) > agora) return [];
    return [{ x, a, al }];
  });
  if (!lista.length) return [];
  const { data: presencas } = await supabase
    .from("presencas")
    .select("aula_turma_id, estudio_aluno_id, situacao")
    .in(
      "estudio_aluno_id",
      lista.map((l) => l.x.estudio_aluno_id),
    );
  return lista
    .map(({ x, a, al }) => ({
      alunoId: x.estudio_aluno_id,
      estudioId: x.estudio_id,
      estudio: coordeno.find((e) => e.id === x.estudio_id)?.nome ?? "Estúdio",
      nome: al.nome,
      whatsapp: al.whatsapp,
      inicio: a.inicio,
      faltou: (presencas ?? []).some((p) => p.aula_turma_id === x.aula_turma_id && p.estudio_aluno_id === x.estudio_aluno_id && p.situacao === "falta"),
    }))
    .sort((p, q) => p.inicio.localeCompare(q.inicio));
}

/** "Cadastrar aluno": o experimental vira aluno nas turmas escolhidas. */
export async function matricularExperimental(alunoId: string, turmas: string[]): Promise<Resposta> {
  if (!turmas.length) return { ok: false, erro: "Escolha pelo menos uma turma." };
  const supabase = await criarClienteSupabase();
  const { error } = await supabase.rpc("matricular_experimental", { p_aluno: alunoId, p_turmas: turmas });
  return error ? { ok: false, erro: doBanco(error.message, "Não foi possível cadastrar o aluno.") } : { ok: true };
}

/** "Desistência": o aluno da experimental não entrou. */
export async function desistenciaExperimental(alunoId: string): Promise<Resposta> {
  const supabase = await criarClienteSupabase();
  const { error } = await supabase.rpc("desistencia_experimental", { p_aluno: alunoId });
  return error ? { ok: false, erro: doBanco(error.message, "Não foi possível marcar a desistência.") } : { ok: true };
}

export interface DiaFechado {
  data: string;
  motivo: string | null;
}

/** Decisão 91: dias em que a coordenação fechou o estúdio, de hoje em diante. */
export async function lerDiasFechados(estudioId: string, hoje: string): Promise<DiaFechado[]> {
  const supabase = await criarClienteSupabase();
  const { data } = await supabase
    .from("estudio_dias_fechados")
    .select("data, motivo")
    .eq("estudio_id", estudioId)
    .gte("data", hoje)
    .order("data");
  return (data ?? []).map((d) => ({ data: d.data as string, motivo: d.motivo ?? null }));
}

/** Fecha o estúdio num dia: cancela todas as aulas e avisa alunos e professores. Devolve quantos foram avisados. */
export async function fecharDiaEstudio(
  estudioId: string,
  data: string,
  motivo: string,
): Promise<{ ok: true; avisados: number } | { ok: false; erro: string }> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) return { ok: false, erro: "Escolha o dia." };
  const texto = motivo.trim().slice(0, 80);
  const supabase = await criarClienteSupabase();
  const { data: n, error } = await supabase.rpc("fechar_dia_estudio", { p_estudio: estudioId, p_data: data, p_motivo: texto || null });
  return error ? { ok: false, erro: doBanco(error.message, "Não foi possível fechar o dia.") } : { ok: true, avisados: (n as number) ?? 0 };
}

export async function reabrirDiaEstudio(estudioId: string, data: string): Promise<{ ok: true } | { ok: false; erro: string }> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) return { ok: false, erro: "Escolha o dia." };
  const supabase = await criarClienteSupabase();
  const { error } = await supabase.rpc("reabrir_dia_estudio", { p_estudio: estudioId, p_data: data });
  return error ? { ok: false, erro: doBanco(error.message, "Não foi possível reabrir o dia.") } : { ok: true };
}

export interface AulaNaAgendaDoEstudio {
  id: string;
  inicio: string;
  fim: string;
  turmaId: string;
  modalidade: string;
  vagas: number;
  alunos: number;
  /** Quem vai, só o primeiro nome (os da turma menos quem avisou falta, mais quem vem repor). */
  nomes: string[];
  /**
   * Decisão 143: os nomes para a grade, com o tipo de cada um. "reposicao": veio repor;
   * "pausa": da turma, mas com a matrícula pausada (férias, trancada) neste dia; não conta nas vagas.
   */
  quem: { nome: string; tipo: "turma" | "reposicao" | "pausa" }[];
  professorId: string | null;
  chamadaEm: string | null;
  cancelada: boolean;
  tipo: TipoDeHorario;
  /** Aula extra (uma data só, não repete). */
  extra?: boolean;
  /** Decisão 94: quem espera vaga nesta turma, em ordem (primeiro nome). */
  fila: string[];
}

/** Aulas de todas as turmas do estúdio entre dois instantes (ISO), para a agenda da coordenação. */
export async function aulasDoEstudio(estudioId: string, de: string, ate: string): Promise<AulaNaAgendaDoEstudio[]> {
  const { supabase, id } = await usuarioAtual();
  if (!id) return [];
  const [{ data: aulas }, { data: matriculas }, { data: alunosDoEstudio }] = await Promise.all([
    supabase
      .from("aulas_turma")
      .select("id, inicio, fim, turma_id, professor_id, chamada_em, situacao, turmas(modalidade, vagas, tipo, avulsa)")
      .eq("estudio_id", estudioId)
      .gte("inicio", de)
      .lt("inicio", ate)
      .order("inicio"),
    supabase.from("turma_alunos").select("turma_id, estudio_aluno_id, turmas!inner(estudio_id)").eq("turmas.estudio_id", estudioId),
    supabase.from("estudio_alunos").select("id, nome").eq("estudio_id", estudioId),
  ]);
  const { data: filas } = await supabase
    .from("estudio_fila")
    .select("turma_id, estudio_aluno_id")
    .eq("estudio_id", estudioId)
    .in("situacao", ["esperando", "oferecida"])
    .order("criado_em");
  // Só o primeiro nome: "Ana Souza" → "Ana".
  const curto = (nome: string) => nome.trim().split(/\s+/)[0];
  const nomeDe = new Map((alunosDoEstudio ?? []).map((a) => [a.id, curto(a.nome)]));
  const daTurma = new Map<string, string[]>();
  for (const m of matriculas ?? []) daTurma.set(m.turma_id, [...(daTurma.get(m.turma_id) ?? []), m.estudio_aluno_id]);
  // Quem vai de fato: os da turma, menos quem avisou falta, mais quem vem repor.
  const faltam = new Map<string, Set<string>>();
  const repoem = new Map<string, string[]>();
  const pausados = new Map<string, string[]>();
  const reposicao = new Set<string>();
  const ids = (aulas ?? []).map((a) => a.id);
  for (let k = 0; k < ids.length; k += 100) {
    const { data: presencas } = await supabase
      .from("presencas")
      .select("aula_turma_id, estudio_aluno_id, situacao, origem, pausa_id")
      .in("aula_turma_id", ids.slice(k, k + 100));
    for (const p of presencas ?? []) {
      if (p.situacao === "falta_avisada") {
        if (p.origem === "fixa") faltam.set(p.aula_turma_id, (faltam.get(p.aula_turma_id) ?? new Set()).add(p.estudio_aluno_id));
        if (p.origem === "fixa" && p.pausa_id) pausados.set(p.aula_turma_id, [...(pausados.get(p.aula_turma_id) ?? []), p.estudio_aluno_id]);
      } else if (p.origem !== "fixa") {
        repoem.set(p.aula_turma_id, [...(repoem.get(p.aula_turma_id) ?? []), p.estudio_aluno_id]);
        if (p.origem === "reposicao") reposicao.add(p.aula_turma_id + ":" + p.estudio_aluno_id);
      }
    }
  }
  return (aulas ?? []).map((a) => {
    const t = a.turmas as unknown as { modalidade: string; vagas: number | null; tipo: string; avulsa: string | null } | null;
    const vao = [...(daTurma.get(a.turma_id) ?? []).filter((x) => !faltam.get(a.id)?.has(x)), ...(repoem.get(a.id) ?? [])];
    const nomes = vao.map((x) => nomeDe.get(x) ?? "Aluno");
    const quem = [
      ...vao.map((x) => ({ nome: nomeDe.get(x) ?? "Aluno", tipo: (reposicao.has(a.id + ":" + x) ? "reposicao" : "turma") as "turma" | "reposicao" })),
      ...(pausados.get(a.id) ?? []).map((x) => ({ nome: nomeDe.get(x) ?? "Aluno", tipo: "pausa" as const })),
    ];
    return {
      nomes,
      quem,
      fila: (filas ?? []).filter((f) => f.turma_id === a.turma_id).map((f) => nomeDe.get(f.estudio_aluno_id) ?? "Aluno"),
      extra: t?.avulsa != null,
      tipo: (t?.tipo === "turno" ? "turno" : "turma") as TipoDeHorario,
      id: a.id,
      inicio: a.inicio,
      fim: a.fim,
      turmaId: a.turma_id,
      modalidade: t?.modalidade ?? "Turma",
      vagas: t?.vagas ?? 0,
      alunos: nomes.length,
      professorId: a.professor_id,
      chamadaEm: a.chamada_em,
      cancelada: a.situacao === "cancelada",
    };
  });
}

/**
 * Decisão 174: a agenda permanente. Os horários fixos viram aulas de uma semana qualquer (a que
 * começa em `domingo`), para usar a mesma grade; sem faltas, reposições nem aulas extras.
 */
export async function agendaPermanenteDoEstudio(estudio: EstudioCompleto, domingo: string): Promise<AulaNaAgendaDoEstudio[]> {
  const supabase = await criarClienteSupabase();
  const { data: filas } = await supabase
    .from("estudio_fila")
    .select("turma_id, estudio_aluno_id")
    .eq("estudio_id", estudio.id)
    .in("situacao", ["esperando", "oferecida"])
    .order("criado_em");
  const nomeDe = new Map(estudio.alunos.map((a) => [a.id, a.nome.trim()]));
  return estudio.turmas.map((t) => {
    const nomes = t.alunos
      .flatMap((id) => nomeDe.get(id) ?? [])
      .sort((a, b) => a.localeCompare(b, "pt-BR"));
    const dia = somarDias(domingo, t.diaSemana);
    return {
      id: t.id,
      turmaId: t.id,
      tipo: t.tipo,
      modalidade: t.modalidade,
      inicio: instante(dia, t.inicioMin).toISOString(),
      fim: instante(dia, t.inicioMin + t.duracaoMin).toISOString(),
      vagas: t.vagas,
      alunos: nomes.length,
      nomes,
      quem: nomes.map((n) => ({ nome: n.split(/\s+/)[0], tipo: "turma" as const })),
      fila: (filas ?? []).filter((f) => f.turma_id === t.id).map((f) => nomeDe.get(f.estudio_aluno_id) ?? "Aluno"),
      extra: false,
      professorId: t.professorId,
      chamadaEm: null,
      cancelada: false,
    };
  });
}

/** Dias e horários de funcionamento do estúdio (só a coordenação). */
/** Decisão 96: liga ou desliga o trânsito livre dos alunos entre horários. */
export async function salvarTransitoLivre(estudioId: string, ligado: boolean): Promise<Resposta> {
  const supabase = await criarClienteSupabase();
  const { error } = await supabase.rpc("salvar_transito_livre", { p_estudio: estudioId, p_ligado: ligado });
  return error ? { ok: false, erro: doBanco(error.message, "Não foi possível salvar (falta atualizar o banco: migração 57).") } : { ok: true };
}

export async function salvarFuncionamento(estudioId: string, f: Funcionamento): Promise<Resposta> {
  const problemas = problemasDoFuncionamento(f);
  if (problemas.length) return { ok: false, erro: problemas[0][0].toUpperCase() + problemas[0].slice(1) + "." };
  const supabase = await criarClienteSupabase();
  const { error } = await supabase.rpc("salvar_funcionamento_estudio", { p_estudio: estudioId, p: funcionamentoParaBanco(f) });
  return error ? { ok: false, erro: doBanco(error.message, "Não foi possível salvar o horário.") } : { ok: true };
}

// ─── Ficha do aluno (decisão 73, migração 42) ─────────────────────────────

export interface FichaDoAlunoEstudio {
  /** Entrou pelo link do estúdio (tem conta no app). */
  comApp: boolean;
  objetivo: string | null;
  nivel: "iniciante" | "intermediario" | "avancado" | null;
  restricoes: string | null;
  /** Declarou que não tem limitações. */
  semRestricoes: boolean;
  /** Escritas pela equipe do estúdio (não mudam o perfil do aluno), decisão 74. */
  limitacoesEstudio: string;
  objetivosEstudio: string;
  /** Dias da semana em que tem turma. */
  dias: number[];
  /** Dia da semana → o que treina. */
  treino: Record<number, string>;
  /** Reposições para usar (decisão 100), da que vence primeiro. */
  /** null: quem está vendo não dá aula para o aluno (o banco não mostra as reposições). */
  reposicoes: { id: string; modalidade: string; validoAte: string; podeRemover: boolean }[] | null;
  /** Decisão 127: turmas do aluno, as turmas do estúdio (para trocar) e as pausas de agora em diante. */
  minhasTurmas: string[];
  turmasDoEstudio: { id: string; dia: number; inicioMin: number; duracaoMin: number; modalidade: string; livres: number }[];
  pausas: { id: string; de: string; ate: string }[];
}

/** Limitações, objetivo e treino de cada dia (coordenação e professores do estúdio). */
export async function fichaDoAlunoEstudio(estudioAlunoId: string): Promise<{ ok: true; ficha: FichaDoAlunoEstudio } | { ok: false; erro: string }> {
  const supabase = await criarClienteSupabase();
  const [{ data, error }, { data: reps, error: erroReps }, { data: al }, { data: pausas }] = await Promise.all([
    supabase.rpc("ficha_aluno_estudio", { p_estudio_aluno: estudioAlunoId }),
    supabase.rpc("reposicoes_do_aluno_estudio", { p_estudio_aluno: estudioAlunoId }),
    supabase.from("estudio_alunos").select("estudio_id").eq("id", estudioAlunoId).maybeSingle(),
    supabase
      .from("estudio_pausas")
      .select("id, de, ate")
      .eq("estudio_aluno_id", estudioAlunoId)
      .gte("ate", new Date(new Date().getTime() - 3 * 3600_000).toISOString().slice(0, 10))
      .order("de"),
  ]);
  // Decisão 127: as turmas do estúdio e as vagas, para trocar os horários do aluno na ficha.
  const [{ data: turmas }, { data: matriculas }] = al?.estudio_id
    ? await Promise.all([
        supabase
          .from("turmas")
          .select("id, modalidade, dia_semana, inicio_min, duracao_min, vagas")
          .eq("estudio_id", al.estudio_id)
          .eq("tipo", "turma")
          .eq("ativa", true)
          .is("avulsa", null)
          .order("dia_semana")
          .order("inicio_min"),
        supabase.from("turma_alunos").select("turma_id, estudio_aluno_id, estudio_alunos!inner(situacao)").eq("estudio_alunos.situacao", "ativo"),
      ])
    : [{ data: [] }, { data: [] }];
  const ocupadas = new Map<string, number>();
  for (const m of (matriculas ?? []) as { turma_id: string }[]) ocupadas.set(m.turma_id, (ocupadas.get(m.turma_id) ?? 0) + 1);
  const minhasTurmas = ((matriculas ?? []) as { turma_id: string; estudio_aluno_id: string }[])
    .filter((m) => m.estudio_aluno_id === estudioAlunoId)
    .map((m) => m.turma_id);
  if (error || !data) return { ok: false, erro: doBanco(error?.message, "Não foi possível abrir a ficha (falta atualizar o banco: migração 42).") };
  const f = data as {
    com_app: boolean;
    objetivo: string | null;
    nivel: FichaDoAlunoEstudio["nivel"];
    restricoes: string | null;
    sem_restricoes: boolean;
    limitacoes_estudio?: string;
    objetivos_estudio?: string;
    dias: number[];
    treino: { dia: number; texto: string }[];
  };
  return {
    ok: true,
    ficha: {
      comApp: f.com_app,
      objetivo: f.objetivo,
      nivel: f.nivel,
      restricoes: f.restricoes,
      semRestricoes: f.sem_restricoes === true,
      limitacoesEstudio: f.limitacoes_estudio ?? "",
      objetivosEstudio: f.objetivos_estudio ?? "",
      dias: (f.dias ?? []).map(Number),
      treino: Object.fromEntries((f.treino ?? []).map((t) => [t.dia, t.texto])),
      reposicoes: erroReps ? null : ((reps ?? []) as { id: string; modalidade: string; valido_ate: string; pode_remover: boolean }[]).map((r) => ({ id: r.id, modalidade: r.modalidade, validoAte: r.valido_ate, podeRemover: !!r.pode_remover })),
      minhasTurmas,
      turmasDoEstudio: ((turmas ?? []) as { id: string; modalidade: string; dia_semana: number; inicio_min: number; duracao_min: number; vagas: number }[]).map((t) => ({
        id: t.id,
        dia: t.dia_semana,
        inicioMin: t.inicio_min,
        duracaoMin: t.duracao_min,
        modalidade: t.modalidade,
        livres: t.vagas - (ocupadas.get(t.id) ?? 0),
      })),
      pausas: ((pausas ?? []) as { id: string; de: string; ate: string }[]).map((p) => ({ id: p.id, de: p.de, ate: p.ate })),
    },
  };
}

/** Anotações do estúdio na ficha (decisão 74): só no estúdio, o perfil do aluno não muda. */
export async function salvarAnotacoesDoAluno(estudioAlunoId: string, campo: "limitacoes" | "objetivos", texto: string): Promise<Resposta> {
  if ((texto ?? "").length > 500) return { ok: false, erro: "Até 500 letras." };
  const supabase = await criarClienteSupabase();
  const { error } = await supabase.rpc("salvar_anotacoes_aluno_estudio", {
    p_estudio_aluno: estudioAlunoId,
    p_limitacoes: campo === "limitacoes" ? (texto ?? "") : null,
    p_objetivos: campo === "objetivos" ? (texto ?? "") : null,
  });
  return error ? { ok: false, erro: doBanco(error.message, "Não foi possível salvar (falta atualizar o banco: migração 43).") } : { ok: true };
}

/** Decisão 141: a coordenação remove uma reposição ainda não usada. */
export async function removerReposicaoDoEstudio(reposicaoId: string): Promise<Resposta> {
  const supabase = await criarClienteSupabase();
  const { error } = await supabase.rpc("remover_reposicao_estudio", { p_reposicao: reposicaoId });
  return error ? { ok: false, erro: doBanco(error.message, "Não foi possível remover (falta atualizar o banco: migração 90).") } : { ok: true };
}

/** O que o aluno treina num dia da semana (texto vazio apaga). */
export async function salvarTreinoDoAluno(estudioAlunoId: string, dia: number, texto: string): Promise<Resposta> {
  if (!Number.isInteger(dia) || dia < 0 || dia > 6) return { ok: false, erro: "Escolha o dia." };
  if ((texto ?? "").length > 300) return { ok: false, erro: "Até 300 letras por dia." };
  const supabase = await criarClienteSupabase();
  const { error } = await supabase.rpc("salvar_treino_aluno_estudio", { p_estudio_aluno: estudioAlunoId, p_dia: dia, p_texto: texto ?? "" });
  return error ? { ok: false, erro: doBanco(error.message, "Não foi possível salvar o treino.") } : { ok: true };
}
