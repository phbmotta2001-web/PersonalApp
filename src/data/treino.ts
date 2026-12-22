"use server";

// Treino do aluno do personal, só por texto (decisão 81, migração 45).

import { criarClienteSupabase } from "@/lib/supabase/servidor";
import { linkDoYoutube } from "@/lib/treino";
import type { Exercicio, MedidaDaSerie, PontoDeTreino, SerieFeita, TreinoCompleto, TreinoDaAula, Unidade } from "@/lib/treino";
import type { Resposta } from "./conta";

/** O que se trabalha em cada dia da semana (0 = domingo), pelo treino ligado ao dia (decisão 136). */
export async function treinoDoVinculo(vinculoId: string): Promise<Record<number, string>> {
  const supabase = await criarClienteSupabase();
  const { data, error } = await supabase.rpc("treino_do_vinculo", { p_vinculo: vinculoId });
  if (error || !Array.isArray(data)) return {};
  return Object.fromEntries((data as { dia: number; texto: string }[]).map((t) => [t.dia, t.texto]));
}


// ─── Treino com exercícios (decisões 114 e 117, migrações 71 e 74) ───────────────────────────

const unidade = (u: unknown): Unidade => (u === "lb" || u === "placas" ? u : "kg");
const medida = (m: unknown): MedidaDaSerie => (m === "segundos" ? "segundos" : "reps");
const lerSeries = (x: unknown): SerieFeita[] =>
  Array.isArray(x)
    ? x.map((s: { c?: number | string | null; r?: number | string | null }) => ({
        carga: s?.c == null ? null : Number(s.c),
        reps: s?.r == null ? null : Number(s.r),
      }))
    : [];
const erroDoBanco = (msg: string, padrao: string) => (/function|column|schema|relation|uuid|syntax/i.test(msg) ? padrao : msg);

/** Treinos (decisão 136), foco de cada um e exercícios. Vazio se não houver ou se a migração 71 ainda não rodou. */
export async function treinoCompleto(vinculoId: string): Promise<TreinoCompleto> {
  const supabase = await criarClienteSupabase();
  const { data, error } = await supabase.rpc("treino_completo", { p_vinculo: vinculoId });
  const vazio: TreinoCompleto = { treinos: [], focos: {}, exercicios: {} };
  if (error || !data) return vazio;
  const d = data as {
    dias: { dia: number; foco: string | null; nome?: string | null; semana?: number[] | null }[];
    exercicios: {
      id: string;
      dia: number;
      nome: string;
      series: number | null;
      repeticoes: string | null;
      carga: number | string | null;
      descanso: number | null;
      unidade?: string;
      medida?: string;
      obs?: string | null;
      video?: string | null;
      proximas?: unknown;
    }[];
  };
  const t = vazio;
  for (const x of d.dias ?? []) {
    t.focos[x.dia] = x.foco;
    t.treinos.push({ n: x.dia, nome: x.nome || `Treino ${String.fromCharCode(65 + Math.min(x.dia, 25))}`, dias: x.semana ?? [], foco: x.foco });
  }
  for (const e of d.exercicios ?? []) {
    (t.exercicios[e.dia] ??= []).push({
      id: e.id,
      nome: e.nome,
      series: e.series,
      repeticoes: e.repeticoes,
      cargaKg: e.carga == null ? null : Number(e.carga),
      descansoSeg: e.descanso,
      unidade: unidade(e.unidade),
      medida: medida(e.medida),
      obs: e.obs ?? null,
      video: e.video ?? null,
      proximas: lerSeries(e.proximas),
    });
  }
  return t;
}

/** Nomes de exercícios que o personal já usa nas fichas, para sugerir (decisão 130). Vazio se não der para ler. */
export async function meusNomesDeExercicios(): Promise<string[]> {
  const supabase = await criarClienteSupabase();
  const { data, error } = await supabase.rpc("meus_nomes_de_exercicios");
  return error || !Array.isArray(data) ? [] : (data as string[]);
}

/** O exercício e o que a tela mostrava ao abrir (o banco só troca o campo que a pessoa mudou). */
export type ExercicioParaSalvar = Exercicio & {
  antes?: { carga: number | null; repeticoes: string | null };
  /** Usar a carga e as repetições da ficha em todas as séries. */
  limpar?: boolean;
};

const diasValidos = (dias: number[]) => Array.isArray(dias) && dias.length <= 7 && dias.every((d) => Number.isInteger(d) && d >= 0 && d <= 6);

/** Decisão 136: novo treino (nome e dias da semana). Devolve o número dele. */
export async function criarTreino(vinculoId: string, nome: string, dias: number[]): Promise<Resposta & { treino?: number }> {
  if (nome.trim().length > 40) return { ok: false, erro: "O nome do treino pode ter até 40 letras." };
  if (!diasValidos(dias)) return { ok: false, erro: "Confira os dias da semana." };
  const supabase = await criarClienteSupabase();
  const { data, error } = await supabase.rpc("criar_treino", { p_vinculo: vinculoId, p_nome: nome.trim(), p_dias: dias });
  if (error || typeof data !== "number") return { ok: false, erro: erroDoBanco(error?.message ?? "", "Não foi possível criar o treino.") };
  return { ok: true, treino: data };
}

/** Decisão 136: nome do treino e os dias da semana em que ele é o da aula. */
export async function salvarDadosDoTreino(vinculoId: string, treino: number, nome: string, dias: number[]): Promise<Resposta> {
  if (!nome.trim() || nome.trim().length > 40) return { ok: false, erro: "Dê um nome ao treino (até 40 letras)." };
  if (!diasValidos(dias)) return { ok: false, erro: "Confira os dias da semana." };
  const supabase = await criarClienteSupabase();
  const { error } = await supabase.rpc("salvar_dados_do_treino", { p_vinculo: vinculoId, p_treino: treino, p_nome: nome.trim(), p_dias: dias });
  return error ? { ok: false, erro: erroDoBanco(error.message, "Não foi possível salvar o treino.") } : { ok: true };
}

/** Decisão 136: remove o treino. O que já foi registrado nas aulas continua no gráfico. */
export async function removerTreino(vinculoId: string, treino: number): Promise<Resposta> {
  const supabase = await criarClienteSupabase();
  const { error } = await supabase.rpc("remover_treino", { p_vinculo: vinculoId, p_treino: treino });
  return error ? { ok: false, erro: erroDoBanco(error.message, "Não foi possível remover o treino.") } : { ok: true };
}

/** Foco e exercícios de um treino (dia = número do treino, decisão 136). */
export async function salvarTreinoDoDia(vinculoId: string, dia: number, foco: string, exercicios: ExercicioParaSalvar[]): Promise<Resposta> {
  if (!Number.isInteger(dia) || dia < 0 || dia > 19) return { ok: false, erro: "Escolha o treino." };
  if (foco.trim().length > 120) return { ok: false, erro: "O que será trabalhado pode ter até 120 letras." };
  if (exercicios.length > 40) return { ok: false, erro: "Use no máximo 40 exercícios por treino." };
  if (exercicios.some((e) => !e.nome.trim())) return { ok: false, erro: "Escreva o nome de cada exercício." };
  if (exercicios.some((e) => e.cargaKg != null && (Number.isNaN(e.cargaKg) || e.cargaKg < 0 || e.cargaKg > 2000)))
    return { ok: false, erro: "Confira as cargas." };
  if (exercicios.some((e) => (e.obs ?? "").trim().length > 200)) return { ok: false, erro: "A observação de cada exercício pode ter até 200 letras." };
  if (exercicios.some((e) => e.video && linkDoYoutube(e.video) === false)) return { ok: false, erro: "Confira os vídeos: use links do YouTube." };
  const supabase = await criarClienteSupabase();
  const { error } = await supabase.rpc("salvar_treino_do_dia", {
    p_vinculo: vinculoId,
    p_dia: dia,
    p_foco: foco,
    p_exercicios: exercicios.map((e) => ({
      id: e.id ?? null,
      nome: e.nome.trim().slice(0, 80),
      series: e.series,
      repeticoes: e.repeticoes?.trim().slice(0, 20) || null,
      carga: e.cargaKg,
      descanso: e.descansoSeg,
      unidade: e.unidade,
      medida: e.medida,
      obs: e.obs?.trim() || null,
      video: e.video ? linkDoYoutube(e.video) || null : null,
      ...(e.id && e.antes ? { carga_antes: e.antes.carga, repeticoes_antes: e.antes.repeticoes } : {}),
      limpar: e.limpar === true,
    })),
  });
  if (!error) return { ok: true };
  return { ok: false, erro: erroDoBanco(error.message, "Não foi possível salvar o treino.") };
}

/** O treino da aula: dia escolhido, início, fim e o que já foi marcado (vazio se não for aula do usuário). */
export async function treinoDaAula(aulaId: string): Promise<TreinoDaAula> {
  const supabase = await criarClienteSupabase();
  const { data, error } = await supabase.rpc("treino_da_aula", { p_aula: aulaId });
  const vazio: TreinoDaAula = { dia: null, iniciado: null, encerrado: null, registros: [] };
  if (error || !data) return vazio;
  const d = data as { dia: number | null; iniciado: string | null; encerrado: string | null; registros: { exercicio: string; feito: boolean; series: unknown; base?: unknown }[] };
  return {
    dia: d.dia ?? null,
    iniciado: d.iniciado ?? null,
    encerrado: d.encerrado ?? null,
    registros: (d.registros ?? []).filter((r) => r.exercicio).map((r) => ({ exercicioId: r.exercicio, feito: r.feito, series: lerSeries(r.series), base: lerSeries(r.base) })),
  };
}

export async function registrarSeries(aulaId: string, exercicioId: string, feito: boolean, series: SerieFeita[]): Promise<Resposta> {
  if (series.length > 20) return { ok: false, erro: "Use no máximo 20 séries." };
  if (series.some((s) => s.carga != null && (Number.isNaN(s.carga) || s.carga < 0 || s.carga > 2000))) return { ok: false, erro: "Confira a carga." };
  if (series.some((s) => s.reps != null && (!Number.isInteger(s.reps) || s.reps < 0 || s.reps > 3600))) return { ok: false, erro: "Confira as repetições." };
  const supabase = await criarClienteSupabase();
  const { error } = await supabase.rpc("registrar_series", {
    p_aula: aulaId,
    p_exercicio: exercicioId,
    p_feito: feito,
    p_series: series.map((s) => ({ c: s.carga, r: s.reps })),
  });
  if (!error) return { ok: true };
  return { ok: false, erro: erroDoBanco(error.message, "Não foi possível registrar.") };
}

/** Troca o treino da aula pelo de outro dia (null: volta ao do dia da semana). */
export async function escolherTreinoDaAula(aulaId: string, dia: number | null): Promise<Resposta> {
  const supabase = await criarClienteSupabase();
  const { error } = await supabase.rpc("escolher_treino_da_aula", { p_aula: aulaId, p_dia: dia });
  return error ? { ok: false, erro: erroDoBanco(error.message, "Não foi possível trocar o treino.") } : { ok: true };
}

export async function iniciarTreino(aulaId: string): Promise<Resposta> {
  const supabase = await criarClienteSupabase();
  const { error } = await supabase.rpc("iniciar_treino", { p_aula: aulaId });
  return error ? { ok: false, erro: erroDoBanco(error.message, "Não foi possível começar o treino.") } : { ok: true };
}

/**
 * Decisão 143: começa a aula agora com este treino. Usa a aula do aluno que começa em até 2 horas;
 * se não tem, cria uma aula avulsa a partir de agora.
 */
export async function iniciarAulaAgora(vinculoId: string, treino: number): Promise<Resposta> {
  const supabase = await criarClienteSupabase();
  const { error } = await supabase.rpc("iniciar_aula_agora", { p_vinculo: vinculoId, p_treino: treino });
  return error ? { ok: false, erro: erroDoBanco(error.message, "Não foi possível começar a aula (falta atualizar o banco: migração 92).") } : { ok: true };
}

export async function encerrarTreino(aulaId: string): Promise<Resposta> {
  const supabase = await criarClienteSupabase();
  const { error } = await supabase.rpc("encerrar_treino", { p_aula: aulaId });
  return error ? { ok: false, erro: erroDoBanco(error.message, "Não foi possível encerrar o treino.") } : { ok: true };
}

/** Exercícios feitos nas aulas, do mais antigo ao mais novo. */
export async function evolucaoDoTreino(vinculoId: string): Promise<PontoDeTreino[]> {
  const supabase = await criarClienteSupabase();
  const { data, error } = await supabase.rpc("evolucao_do_treino", { p_vinculo: vinculoId });
  if (error || !Array.isArray(data)) return [];
  return (
    data as {
      exercicio: string | null;
      nome: string;
      aula?: string | null;
      data: string;
      carga: number | string | null;
      repeticoes: number | null;
      series?: unknown;
      unidade?: string;
      medida?: string;
      desde?: string | null;
    }[]
  ).map((p) => {
    const series = lerSeries(p.series);
    const cargaKg = p.carga == null ? null : Number(p.carga);
    return {
      exercicioId: p.exercicio,
      nome: p.nome,
      aulaId: p.aula ?? null,
      data: p.data,
      cargaKg,
      repeticoes: p.repeticoes,
      // Registros antigos (antes da migração 74) têm só uma carga e repetições.
      series: series.length > 0 ? series : cargaKg != null || p.repeticoes != null ? [{ carga: cargaKg, reps: p.repeticoes }] : [],
      unidade: unidade(p.unidade),
      medida: medida(p.medida),
      desde: p.desde ?? null,
    };
  });
}

// ─── Relatório do mês (decisão 117) ───────────────────────────────────────────────────────────

/**
 * Personal: alunos ativos com o número de aulas com treino registrado no mês, se já enviou e
 * se escolheu não enviar (decisão 133). mes: "AAAA-MM".
 */
export async function relatoriosDoMes(mes: string): Promise<{ vinculoId: string; aulas: number; enviadoEm: string | null; naoEnviar: boolean }[]> {
  if (!/^\d{4}-\d{2}$/.test(mes)) return [];
  const supabase = await criarClienteSupabase();
  const [{ data, error }, { data: nao }] = await Promise.all([
    supabase.rpc("relatorios_do_mes", { p_mes: `${mes}-01` }),
    supabase.from("relatorios_nao_enviados").select("vinculo_id").eq("mes", `${mes}-01`),
  ]);
  if (error || !Array.isArray(data)) return [];
  const naoEnviar = new Set((nao ?? []).map((n) => n.vinculo_id as string));
  return (data as { vinculo_id: string; aulas: number; enviado_em: string | null }[]).map((r) => ({
    vinculoId: r.vinculo_id,
    aulas: r.aulas,
    enviadoEm: r.enviado_em,
    naoEnviar: naoEnviar.has(r.vinculo_id),
  }));
}

export async function enviarRelatorioDoMes(vinculoId: string, mes: string): Promise<Resposta> {
  if (!/^\d{4}-\d{2}$/.test(mes)) return { ok: false, erro: "Escolha o mês." };
  const supabase = await criarClienteSupabase();
  const { error } = await supabase.rpc("enviar_relatorio_mes", { p_vinculo: vinculoId, p_mes: `${mes}-01` });
  return error ? { ok: false, erro: erroDoBanco(error.message, "Não foi possível enviar o relatório.") } : { ok: true };
}

/** Decisão 133: o personal escolheu não enviar o relatório deste aluno (sai do "Precisa de você"). */
export async function naoEnviarRelatorio(vinculoId: string, mes: string): Promise<Resposta> {
  if (!/^\d{4}-\d{2}$/.test(mes)) return { ok: false, erro: "Escolha o mês." };
  const supabase = await criarClienteSupabase();
  const { error } = await supabase.rpc("nao_enviar_relatorio", { p_vinculo: vinculoId, p_mes: `${mes}-01` });
  return error ? { ok: false, erro: erroDoBanco(error.message, "Não foi possível tirar o aviso.") } : { ok: true };
}

/** Aluno: relatórios recebidos, do mais novo ao mais antigo. mes: "AAAA-MM". */
export async function meusRelatorios(): Promise<{ vinculoId: string; mes: string; enviadoEm: string; vistoEm: string | null }[]> {
  const supabase = await criarClienteSupabase();
  const { data, error } = await supabase.rpc("meus_relatorios");
  if (error || !Array.isArray(data)) return [];
  return (data as { vinculo_id: string; mes: string; enviado_em: string; visto_em: string | null }[]).map((r) => ({
    vinculoId: r.vinculo_id,
    mes: r.mes.slice(0, 7),
    enviadoEm: r.enviado_em,
    vistoEm: r.visto_em,
  }));
}

export async function marcarRelatorioVisto(vinculoId: string, mes: string): Promise<void> {
  if (!/^\d{4}-\d{2}$/.test(mes)) return;
  const supabase = await criarClienteSupabase();
  await supabase.rpc("marcar_relatorio_visto", { p_vinculo: vinculoId, p_mes: `${mes}-01` });
}

// ─── Decisão 150: treino feito sozinho pelo aluno e pedido de alteração ────────────

export interface TreinoFeitoSozinho {
  id: string;
  treino: number;
  nome: string;
  iniciado: string;
  encerrado: string | null;
  feitos: number;
  aberto: boolean;
}

/** O treino feito sozinho: mesmo formato do treino da aula. */
export async function treinoSozinho(sessaoId: string): Promise<TreinoDaAula> {
  const supabase = await criarClienteSupabase();
  const { data, error } = await supabase.rpc("treino_sozinho", { p_sessao: sessaoId });
  const vazio: TreinoDaAula = { dia: null, iniciado: null, encerrado: null, registros: [] };
  if (error || !data) return vazio;
  const d = data as { dia: number | null; iniciado: string | null; encerrado: string | null; registros: { exercicio: string; feito: boolean; series: unknown; base?: unknown }[] };
  return {
    dia: d.dia ?? null,
    iniciado: d.iniciado ?? null,
    encerrado: d.encerrado ?? null,
    registros: (d.registros ?? []).filter((r) => r.exercicio).map((r) => ({ exercicioId: r.exercicio, feito: r.feito, series: lerSeries(r.series), base: lerSeries(r.base) })),
  };
}

export async function iniciarTreinoSozinho(vinculoId: string, treino: number): Promise<Resposta & { sessao?: string }> {
  const supabase = await criarClienteSupabase();
  const { data, error } = await supabase.rpc("iniciar_treino_sozinho", { p_vinculo: vinculoId, p_treino: treino });
  if (error || !data) return { ok: false, erro: error?.message?.includes("Treino não encontrado") ? "Treino não encontrado." : "Não foi possível começar o treino (falta atualizar o banco: migração 96)." };
  return { ok: true, sessao: data as string };
}

export async function encerrarTreinoSozinho(sessaoId: string): Promise<Resposta> {
  const supabase = await criarClienteSupabase();
  const { error } = await supabase.rpc("encerrar_treino_sozinho", { p_sessao: sessaoId });
  return error ? { ok: false, erro: "Não foi possível finalizar o treino." } : { ok: true };
}

export async function registrarSeriesSozinho(sessaoId: string, exercicioId: string, feito: boolean, series: SerieFeita[]): Promise<Resposta> {
  if (series.length > 20) return { ok: false, erro: "Use no máximo 20 séries." };
  if (series.some((s) => s.carga != null && (Number.isNaN(s.carga) || s.carga < 0 || s.carga > 2000))) return { ok: false, erro: "Confira a carga." };
  if (series.some((s) => s.reps != null && (!Number.isInteger(s.reps) || s.reps < 0 || s.reps > 3600))) return { ok: false, erro: "Confira as repetições." };
  const supabase = await criarClienteSupabase();
  const { error } = await supabase.rpc("registrar_series_sozinho", {
    p_sessao: sessaoId,
    p_exercicio: exercicioId,
    p_feito: feito,
    p_series: series.map((s) => ({ c: s.carga, r: s.reps })),
  });
  if (!error) return { ok: true };
  const m = error.message ?? "";
  return { ok: false, erro: /finalizado|Confira|séries|Exercício/.test(m) ? m : "Não foi possível registrar." };
}

/** Os últimos treinos que o aluno fez sozinho (para a ficha, e para o aluno continuar o aberto). */
export async function treinosFeitosSozinho(vinculoId: string): Promise<TreinoFeitoSozinho[]> {
  const supabase = await criarClienteSupabase();
  const { data, error } = await supabase.rpc("treinos_sozinho_do_vinculo", { p_vinculo: vinculoId });
  if (error || !data) return [];
  return (data as { id: string; treino_dia: number; nome: string | null; iniciado_em: string; encerrado_em: string | null; feitos: number; aberto: boolean }[]).map((t) => ({
    id: t.id,
    treino: t.treino_dia,
    nome: t.nome ?? "Treino",
    iniciado: t.iniciado_em,
    encerrado: t.encerrado_em,
    feitos: t.feitos,
    aberto: t.aberto,
  }));
}

export async function pedirAlteracaoTreino(vinculoId: string, treino: number, texto: string): Promise<Resposta> {
  if (texto.trim().length > 300) return { ok: false, erro: "Use até 300 caracteres no pedido." };
  const supabase = await criarClienteSupabase();
  const { error } = await supabase.rpc("pedir_alteracao_treino", { p_vinculo: vinculoId, p_treino: treino, p_texto: texto.trim() || null });
  return error ? { ok: false, erro: "Não foi possível enviar o pedido (falta atualizar o banco: migração 96)." } : { ok: true };
}

export async function resolverAlteracaoTreino(vinculoId: string, treino: number): Promise<Resposta> {
  const supabase = await criarClienteSupabase();
  const { error } = await supabase.rpc("resolver_alteracao_treino", { p_vinculo: vinculoId, p_treino: treino });
  return error ? { ok: false, erro: "Não foi possível marcar como resolvido." } : { ok: true };
}

export interface PedidoDeAlteracao {
  vinculoId: string;
  treino: number;
  nome: string;
  texto: string | null;
  pedidoEm: string;
  aluno: string;
}

/** Pedidos de alteração abertos (para o "Precisa de você" do personal). */
export async function pedidosDeAlteracaoTreino(): Promise<PedidoDeAlteracao[]> {
  const supabase = await criarClienteSupabase();
  const { data, error } = await supabase.rpc("pedidos_de_alteracao_treino");
  if (error || !data) return [];
  return (data as { vinculo_id: string; treino_dia: number; nome: string | null; texto: string | null; pedido_em: string; aluno: string | null }[]).map((p) => ({
    vinculoId: p.vinculo_id,
    treino: p.treino_dia,
    nome: p.nome ?? "Treino",
    texto: p.texto,
    pedidoEm: p.pedido_em,
    aluno: p.aluno ?? "Aluno",
  }));
}

/** Decisão 150: de quem é e qual é o treino feito sozinho (para a tela do treino). */
export async function lerTreinoFeitoSozinho(sessaoId: string): Promise<{ vinculoId: string; treino: number; nome: string; iniciado: string; encerrado: string | null } | null> {
  const supabase = await criarClienteSupabase();
  const { data } = await supabase.from("treinos_sozinho").select("vinculo_id, treino_dia, nome, iniciado_em, encerrado_em").eq("id", sessaoId).maybeSingle();
  if (!data) return null;
  return { vinculoId: data.vinculo_id, treino: data.treino_dia, nome: data.nome ?? "Treino", iniciado: data.iniciado_em, encerrado: data.encerrado_em };
}

// ─── Decisão 155: evolução, treinos feitos e "Como foi o treino?" ──────────────────

export type Sensacao = "leve" | "ok" | "pesado";

export interface TreinoFeito {
  tipo: "aula" | "sozinho";
  id: string;
  quando: string;
  minutos: number;
  feitos: number;
  total: number;
  nome: string | null;
  foco: string | null;
  sensacao: Sensacao | null;
  dor: string | null;
}

export interface TreinosFeitos {
  lista: TreinoFeito[];
  /** Treinos neste mês, no mês passado e minutos treinados neste mês. */
  mes: number;
  anterior: number;
  minutos: number;
}

/** Aulas e treinos feitos sozinho (os 30 mais recentes) e o resumo do mês. */
export async function treinosFeitos(vinculoId: string): Promise<TreinosFeitos> {
  const supabase = await criarClienteSupabase();
  const { data, error } = await supabase.rpc("treinos_feitos", { p_vinculo: vinculoId });
  const vazio: TreinosFeitos = { lista: [], mes: 0, anterior: 0, minutos: 0 };
  if (error || !data) return vazio;
  const d = data as { lista: TreinoFeito[] | null; mes: number; anterior: number; minutos: number };
  return { lista: d.lista ?? [], mes: Number(d.mes) || 0, anterior: Number(d.anterior) || 0, minutos: Number(d.minutos) || 0 };
}

export async function responderComoFoi(alvo: { aula?: string; sessao?: string }, sensacao: Sensacao, dor: string): Promise<Resposta> {
  if (dor.trim().length > 300) return { ok: false, erro: "Use até 300 caracteres." };
  const supabase = await criarClienteSupabase();
  const { error } = await supabase.rpc("responder_como_foi", {
    p_aula: alvo.aula ?? null,
    p_sessao: alvo.sessao ?? null,
    p_sensacao: sensacao,
    p_dor: dor.trim() || null,
  });
  return error ? { ok: false, erro: "Não foi possível enviar (falta atualizar o banco: migração 99)." } : { ok: true };
}

/** A resposta já dada a um treino feito sozinho (para não perguntar de novo). */
export async function respostaDoTreinoSozinho(sessaoId: string): Promise<{ sensacao: Sensacao; dor: string | null } | null> {
  const supabase = await criarClienteSupabase();
  const { data } = await supabase.from("treino_respostas").select("sensacao, dor").eq("sessao_id", sessaoId).maybeSingle();
  return data ? { sensacao: data.sensacao as Sensacao, dor: data.dor } : null;
}

/** Aulas de hoje que o aluno ainda não respondeu (o cartão do Início). */
export async function aulasParaResponder(): Promise<{ aulaId: string; vinculoId: string; inicio: string; personal: string }[]> {
  const supabase = await criarClienteSupabase();
  const { data, error } = await supabase.rpc("aulas_para_responder");
  if (error || !data) return [];
  return (data as { aula_id: string; vinculo_id: string; inicio: string; personal: string | null }[]).map((a) => ({
    aulaId: a.aula_id,
    vinculoId: a.vinculo_id,
    inicio: a.inicio,
    personal: a.personal ?? "seu personal",
  }));
}

/** Dores que o personal ainda não viu (o "Precisa de você"). */
export async function doresParaVer(): Promise<{ id: string; vinculoId: string; aluno: string; dor: string; quando: string }[]> {
  const supabase = await criarClienteSupabase();
  const { data, error } = await supabase.rpc("dores_para_ver");
  if (error || !data) return [];
  return (data as { id: string; vinculo_id: string; aluno: string | null; dor: string; respondido_em: string }[]).map((d) => ({
    id: d.id,
    vinculoId: d.vinculo_id,
    aluno: d.aluno ?? "Aluno",
    dor: d.dor,
    quando: d.respondido_em,
  }));
}

export async function jaViDor(respostaId: string): Promise<Resposta> {
  const supabase = await criarClienteSupabase();
  const { error } = await supabase.rpc("ja_vi_dor", { p_resposta: respostaId });
  return error ? { ok: false, erro: "Não foi possível marcar." } : { ok: true };
}

// ─── Decisão 168: calendário de treinos do aluno ─────────────────────────────

export type DiaDoCalendario = "treinou" | "faltou" | "marcada";

/** Por dia do mês ("AAAA-MM"): treinou, faltou ou aula marcada. Vazio sem a migração 101. */
export async function calendarioDeTreinos(vinculoId: string, mes: string): Promise<Record<string, DiaDoCalendario>> {
  if (!/^\d{4}-\d{2}$/.test(mes)) return {};
  const supabase = await criarClienteSupabase();
  const { data, error } = await supabase.rpc("calendario_de_treinos", { p_vinculo: vinculoId, p_mes: `${mes}-01` });
  if (error || !Array.isArray(data)) return {};
  return Object.fromEntries((data as { dia: string; tipo: DiaDoCalendario }[]).map((d) => [d.dia, d.tipo]));
}
