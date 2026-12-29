"use server";

// O dia a dia das aulas (Fase 1, etapa 5). Roda só no servidor.
// Gravar passa pelas funções do banco (marcar_aula, remarcar_aula, criar_aula,
// salvar_regras), que conferem quem está logado e impedem choque de horário.

import { SITUACOES_QUE_OCUPAM, type OrigemAula, type SituacaoAula } from "@/lib/aula";
import { agoraEmBrasilia, emBrasilia, horariosLivres, instante, somarDias, type Duracao } from "@/lib/expediente";
import { criarClienteSupabase, usuarioAtual } from "@/lib/supabase/servidor";
import type { Resposta } from "./conta";
import { listarMeusAlunos } from "./convites";
import { aulasDeTurmaParaMim } from "./estudio";
import { lerExpediente, listarBloqueios } from "./expediente";

const TECNICO = /could not|function|schema|column|relation|permission|violates|syntax|null value/i;

/** Mensagens que o próprio banco escreve em português e podem ir direto para a tela. */
function erroDoBanco(mensagem: string | undefined, padrao: string): string {
  const m = mensagem ?? "";
  // Erro técnico do banco (em inglês) nunca vai para a tela.
  if (TECNICO.test(m)) return padrao;
  return /aula|horário|reposição|aluno|cancelou|duração|antecedência|nome|local|situação|pedido|sugest/i.test(m) ? m : padrao;
}

export interface DetalheDaAula {
  id: string;
  inicio: string;
  fim: string;
  local: string | null;
  situacao: SituacaoAula;
  origem: OrigemAula;
  canceladaPor: "aluno" | "personal" | null;
  /** Pedido pendente: quem propôs o horário atual. */
  propostaPor: "aluno" | "personal" | null;
  resposta: string | null;
  vinculoId: string | null;
  nome: string;
  /** Aula que foi remarcada para esta, e para qual aula esta foi remarcada. */
  remarcadaDe: { id: string; inicio: string } | null;
  remarcadaPara: { id: string; inicio: string; situacao: string; propostaPor: "aluno" | "personal" | null } | null;
  /** O aluno tem conta no app (dá para pedir a remarcação a ele). */
  alunoComApp: boolean;
  /** Cancelada sozinha: feriado em que o personal não trabalha. */
  porFeriado: boolean;
  /** O aluno recusou (ou deixou expirar) o pedido para remarcar: falta decidir entre cancelar e manter. */
  recusaRemarcacao: boolean;
  /** Decisão 166: valor de uma aula para descontar na próxima mensalidade (nulo: sem mensalidade). */
  valorDesconto: number | null;
  /** Já descontada: o valor guardado para a próxima mensalidade (nulo: não). */
  descontada: number | null;
}

const CAMPOS_AULA =
  "id, inicio, fim, local, situacao, origem, cancelada_por, vinculo_id, nome_avulso, aula_original_id, proposta_por, resposta, aluno_id, por_feriado, recusa_remarcacao_em";

interface LinhaAula {
  id: string;
  inicio: string;
  fim: string;
  local: string | null;
  situacao: string;
  origem: string;
  cancelada_por: string | null;
  proposta_por: string | null;
  resposta: string | null;
  vinculo_id: string | null;
  nome_avulso: string | null;
  aula_original_id: string | null;
  aluno_id: string | null;
  por_feriado: boolean;
  recusa_remarcacao_em: string | null;
}

/** Uma aula do personal logado, com o nome do aluno e as remarcações ligadas a ela. */
export async function lerAula(aulaId: string): Promise<DetalheDaAula | null> {
  const { supabase, id } = await usuarioAtual();
  if (!id) return null;
  const { data } = await supabase.from("aulas").select(CAMPOS_AULA).eq("id", aulaId).eq("personal_id", id).maybeSingle();
  if (!data) return null;
  const a = data as LinhaAula;
  const [alunos, original, nova, valor, desconto] = await Promise.all([
    listarMeusAlunos(),
    a.aula_original_id
      ? supabase.from("aulas").select("id, inicio").eq("id", a.aula_original_id).maybeSingle()
      : Promise.resolve({ data: null }),
    supabase
      .from("aulas")
      .select("id, inicio, situacao, proposta_por")
      .eq("aula_original_id", a.id)
      .neq("situacao", "recusada")
      .order("criada_em", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase.rpc("valor_da_aula_para_desconto", { p_aula: a.id }),
    supabase.from("descontos_de_aula").select("desconto_centavos").eq("aula_id", a.id).maybeSingle(),
  ]);
  const v = Array.isArray(valor.data) ? (valor.data[0] as { valor_centavos?: number } | undefined) : undefined;
  return {
    id: a.id,
    inicio: a.inicio,
    fim: a.fim,
    local: a.local,
    situacao: a.situacao as SituacaoAula,
    origem: a.origem as OrigemAula,
    canceladaPor: a.cancelada_por as DetalheDaAula["canceladaPor"],
    propostaPor: a.proposta_por as DetalheDaAula["propostaPor"],
    resposta: a.resposta,
    vinculoId: a.vinculo_id,
    nome: (a.vinculo_id && alunos.find((x) => x.vinculoId === a.vinculo_id)?.nome) || a.nome_avulso || "Aluno",
    remarcadaDe: original.data ?? null,
    remarcadaPara: nova.data
      ? { id: nova.data.id, inicio: nova.data.inicio, situacao: nova.data.situacao, propostaPor: nova.data.proposta_por }
      : null,
    alunoComApp: a.aluno_id != null,
    porFeriado: a.por_feriado,
    recusaRemarcacao: a.recusa_remarcacao_em != null,
    valorDesconto: valor.error ? null : (v?.valor_centavos ?? null),
    descontada: desconto.error ? null : (desconto.data?.desconto_centavos ?? null),
  };
}

/** Decisão 166: liga ou desliga o desconto de uma aula cancelada na próxima mensalidade. */
export async function descontarAula(aulaId: string, descontar: boolean): Promise<Resposta> {
  const supabase = await criarClienteSupabase();
  const { error } = await supabase.rpc("descontar_aula", { p_aula: aulaId, p_descontar: descontar });
  return error ? { ok: false, erro: erroDoBanco(error.message, "Não foi possível salvar o desconto (falta atualizar o banco: migração 101).") } : { ok: true };
}

export async function marcarAula(
  aulaId: string,
  situacao: "agendada" | "realizada" | "falta" | "cancelada_com_aviso" | "cancelada_em_cima",
  canceladaPor?: "aluno" | "personal",
): Promise<Resposta> {
  const supabase = await criarClienteSupabase();
  const { error } = await supabase.rpc("marcar_aula", {
    p_aula: aulaId,
    p_situacao: situacao,
    p_cancelada_por: canceladaPor ?? null,
  });
  return error ? { ok: false, erro: erroDoBanco(error.message, "Não foi possível salvar. Tente de novo.") } : { ok: true };
}

/** Pedido do aluno (reposição ou remarcação): aceitar, ou recusar com um motivo opcional. */
export async function responderPedido(aulaId: string, aceitar: boolean, resposta?: string): Promise<Resposta> {
  const supabase = await criarClienteSupabase();
  const { error } = await supabase.rpc("responder_pedido", {
    p_aula: aulaId,
    p_aceitar: aceitar,
    p_resposta: resposta?.trim() || null,
  });
  return error ? { ok: false, erro: erroDoBanco(error.message, "Não foi possível responder. Tente de novo.") } : { ok: true };
}

/** Pedir ao aluno para remarcar (ele aceita ou recusa; até lá, a aula fica onde está). */
export async function pedirRemarcacao(aulaId: string, data: string, inicioMin: number): Promise<Resposta> {
  const supabase = await criarClienteSupabase();
  const { error } = await supabase.rpc("pedir_remarcacao", { p_aula: aulaId, p_data: data, p_inicio_min: inicioMin });
  return error ? { ok: false, erro: erroDoBanco(error.message, "Não foi possível enviar o pedido. Tente de novo.") } : { ok: true };
}

/** Desistir do pedido de remarcação ainda sem resposta (aulaId: o pedido). */
export async function desistirRemarcacao(aulaId: string): Promise<Resposta> {
  const supabase = await criarClienteSupabase();
  const { error } = await supabase.rpc("desistir_remarcacao", { p_aula: aulaId });
  return error ? { ok: false, erro: erroDoBanco(error.message, "Não foi possível desistir agora. Tente de novo.") } : { ok: true };
}

/** O aluno recusou a remarcação e o personal decidiu manter a aula como está. */
export async function manterAula(aulaId: string): Promise<Resposta> {
  const supabase = await criarClienteSupabase();
  const { error } = await supabase.rpc("manter_aula", { p_aula: aulaId });
  return error ? { ok: false, erro: "Não foi possível salvar. Tente de novo." } : { ok: true };
}

/** Aulas em que o aluno recusou (ou não respondeu) o pedido para remarcar: o personal decide. */
export async function aulasParaDecidir(): Promise<{ id: string; inicio: string; nome: string }[]> {
  const { supabase, id } = await usuarioAtual();
  if (!id) return [];
  const [{ data }, alunos] = await Promise.all([
    supabase
      .from("aulas")
      .select("id, inicio, vinculo_id")
      .eq("personal_id", id)
      .in("situacao", ["agendada", "confirmada"])
      .not("recusa_remarcacao_em", "is", null)
      .gt("inicio", new Date().toISOString())
      .order("inicio"),
    listarMeusAlunos(),
  ]);
  const nomes = new Map(alunos.map((a) => [a.vinculoId, a.nome]));
  return (data ?? []).map((a) => ({ id: a.id, inicio: a.inicio, nome: (a.vinculo_id && nomes.get(a.vinculo_id)) || "Aluno" }));
}

/** Em vez de aceitar o horário pedido, sugerir outro; o aluno aceita ou recusa. */
export async function sugerirHorario(aulaId: string, data: string, inicioMin: number): Promise<Resposta> {
  const supabase = await criarClienteSupabase();
  const { error } = await supabase.rpc("sugerir_horario", { p_aula: aulaId, p_data: data, p_inicio_min: inicioMin });
  return error ? { ok: false, erro: erroDoBanco(error.message, "Não foi possível sugerir. Tente de novo.") } : { ok: true };
}

export async function remarcarAula(
  aulaId: string,
  data: string,
  inicioMin: number,
): Promise<{ ok: true; id: string } | { ok: false; erro: string }> {
  const supabase = await criarClienteSupabase();
  const { data: nova, error } = await supabase.rpc("remarcar_aula", { p_aula: aulaId, p_data: data, p_inicio_min: inicioMin });
  return error || !nova
    ? { ok: false, erro: erroDoBanco(error?.message, "Não foi possível remarcar. Tente de novo.") }
    : { ok: true, id: nova as string };
}

export interface NovaAula {
  /** Aluno (vínculo); vazio só na experimental de quem não é aluno. */
  vinculoId: string | null;
  nome: string;
  origem: "avulsa" | "reposicao" | "experimental";
  data: string;
  inicioMin: number;
  duracao: Duracao;
  local: string;
}

export async function criarAula(nova: NovaAula): Promise<Resposta> {
  const supabase = await criarClienteSupabase();
  const { error } = await supabase.rpc("criar_aula", {
    p_vinculo: nova.vinculoId,
    p_nome: nova.nome.trim(),
    p_origem: nova.origem,
    p_data: nova.data,
    p_inicio_min: nova.inicioMin,
    p_duracao: nova.duracao,
    p_local: nova.local.trim(),
  });
  return error ? { ok: false, erro: erroDoBanco(error.message, "Não foi possível marcar a aula. Tente de novo.") } : { ok: true };
}

/** Decisão 183: a turma do estúdio que cai em cima deste horário ("HIIT, Studio X, às 18:00"), se houver. */
export async function turmaNoHorario(data: string, inicioMin: number, duracao: number): Promise<string | null> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || inicioMin < 0) return null;
  const de = instante(data, inicioMin);
  const turmas = await aulasDeTurmaParaMim(de.toISOString(), new Date(de.getTime() + duracao * 60_000).toISOString());
  const t = turmas.find((x) => !x.cancelada);
  return t ? `${t.modalidade}, ${t.estudioNome}, às ${emBrasilia(t.inicio).hora}` : null;
}

/**
 * Horários livres do personal logado num dia, cortados no tamanho `duracao`
 * (descontando aulas e bloqueios). `ignorar` = aula que está sendo remarcada.
 */
export async function livresNoDia(data: string, duracao: number, ignorar?: string): Promise<number[]> {
  const { supabase, id } = await usuarioAtual();
  if (!id || !/^\d{4}-\d{2}-\d{2}$/.test(data)) return [];
  const [de, ate] = [instante(data, 0).toISOString(), instante(somarDias(data, 1), 0).toISOString()];
  const [expediente, bloqueios, turmas, { data: aulas }] = await Promise.all([
    lerExpediente(),
    listarBloqueios(),
    // Decisão 183: as turmas do estúdio também ocupam o horário do professor.
    aulasDeTurmaParaMim(de, ate),
    supabase
      .from("aulas")
      .select("id, inicio, fim, situacao")
      .eq("personal_id", id)
      .lt("inicio", ate)
      .gt("fim", de),
  ]);
  const ocupando = [
    ...(aulas ?? []).filter((a) => a.id !== ignorar && SITUACOES_QUE_OCUPAM.includes(a.situacao as SituacaoAula)),
    ...turmas.filter((t) => !t.cancelada),
  ];
  return horariosLivres(expediente?.faixas ?? [], bloqueios, duracao, 1, new Date(), ocupando, data)[0]?.livres ?? [];
}

// ─── Reposições ────────────────────────────────────────────────────────────

export interface Reposicao {
  id: string;
  validoAte: string;
  /** Início (ISO) da aula perdida que gerou a reposição (só em reposicoesPorAluno). */
  aulaPerdida?: string;
}

/**
 * Reposições ainda não usadas e dentro da validade (do vínculo, para o personal ou o aluno).
 * Decisão 148: só podem ser usadas depois do horário da aula perdida. Decisão 173: até lá, vêm em
 * `guardadas`, com a hora em que liberam.
 */
export async function reposicoesDoVinculo(vinculoId: string): Promise<{ disponiveis: Reposicao[]; guardadas: { id: string; liberaEm: string }[] }> {
  const supabase = await criarClienteSupabase();
  const hoje = agoraEmBrasilia().data;
  const { data } = await supabase
    .from("creditos_reposicao")
    .select("id, valido_ate, aula_origem_id")
    .eq("vinculo_id", vinculoId)
    .is("usado_em_aula_id", null)
    .gte("valido_ate", hoje)
    .order("valido_ate");
  const creditos = data ?? [];
  if (creditos.length === 0) return { disponiveis: [], guardadas: [] };
  const { data: perdidas } = await supabase.from("aulas").select("id, inicio").in("id", creditos.map((c) => c.aula_origem_id));
  const inicioDe = new Map((perdidas ?? []).map((a) => [a.id, a.inicio as string]));
  const agora = Date.now();
  const disponiveis: Reposicao[] = [];
  const guardadas: { id: string; liberaEm: string }[] = [];
  for (const c of creditos) {
    const inicio = inicioDe.get(c.aula_origem_id);
    if (inicio && Date.parse(inicio) > agora) guardadas.push({ id: c.id, liberaEm: inicio });
    else disponiveis.push({ id: c.id, validoAte: c.valido_ate });
  }
  guardadas.sort((a, b) => Date.parse(a.liberaEm) - Date.parse(b.liberaEm));
  return { disponiveis, guardadas };
}

/** Reposições disponíveis de todos os alunos do personal, por vínculo. */
export async function reposicoesPorAluno(): Promise<Record<string, Reposicao[]>> {
  const { supabase, id } = await usuarioAtual();
  if (!id) return {};
  const hoje = agoraEmBrasilia().data;
  const { data } = await supabase
    .from("creditos_reposicao")
    .select("id, valido_ate, vinculo_id, aula_origem_id")
    .eq("personal_id", id)
    .is("usado_em_aula_id", null)
    .gte("valido_ate", hoje)
    .order("valido_ate");
  const todos = data ?? [];
  const { data: perdidas } = todos.length
    ? await supabase
        .from("aulas")
        .select("id, inicio")
        .in("id", todos.map((c) => c.aula_origem_id))
    : { data: [] };
  const inicioDe = new Map((perdidas ?? []).map((a) => [a.id, a.inicio as string]));
  // Decisão 148: só conta a reposição depois que a aula perdida passou.
  const agora = Date.now();
  const creditos = todos.filter((c) => {
    const ini = inicioDe.get(c.aula_origem_id);
    return !ini || new Date(ini).getTime() <= agora;
  });
  const r: Record<string, Reposicao[]> = {};
  for (const c of creditos)
    (r[c.vinculo_id] ??= []).push({ id: c.id, validoAte: c.valido_ate, aulaPerdida: inicioDe.get(c.aula_origem_id) });
  return r;
}

/** Aulas do aluno no mês corrente (para o resumo da ficha). */
export async function aulasDoMes(vinculoId: string): Promise<{ situacao: string; fim: string; origem: string }[]> {
  const supabase = await criarClienteSupabase();
  const hoje = agoraEmBrasilia().data;
  const inicioMes = `${hoje.slice(0, 8)}01`;
  const [a, m] = hoje.split("-").map(Number);
  const proximoMes = m === 12 ? `${a + 1}-01-01` : `${a}-${String(m + 1).padStart(2, "0")}-01`;
  const { data } = await supabase
    .from("aulas")
    .select("situacao, fim, origem")
    .eq("vinculo_id", vinculoId)
    .gte("inicio", instante(inicioMes, 0).toISOString())
    .lt("inicio", instante(proximoMes, 0).toISOString());
  return data ?? [];
}

// ─── Regras ────────────────────────────────────────────────────────────────

export interface Regras {
  /** Horas antes da aula para o aluno cancelar e ganhar reposição. */
  cancelamentoH: number;
  /** Horas de antecedência para o aluno marcar reposição ou remarcar pelo app. */
  reposicaoH: number;
  /** Máximo de dias de pausa COM desconto por aluno, por ano. */
  pausaDias: number;
}

export async function lerRegras(): Promise<Regras> {
  const { supabase, id } = await usuarioAtual();
  if (!id) return { cancelamentoH: 12, reposicaoH: 8, pausaDias: 14 };
  const { data } = await supabase
    .from("personais")
    .select("antecedencia_cancelamento_h, antecedencia_reposicao_h, pausa_dias_ano")
    .eq("id", id)
    .maybeSingle();
  return {
    cancelamentoH: data?.antecedencia_cancelamento_h ?? 12,
    reposicaoH: data?.antecedencia_reposicao_h ?? 8,
    pausaDias: data?.pausa_dias_ano ?? 14,
  };
}

/** Só a antecedência de cancelamento (tela da aula). */
export async function lerAntecedencia(): Promise<number> {
  return (await lerRegras()).cancelamentoH;
}

export async function salvarRegras(regras: Regras): Promise<Resposta> {
  const ok = (h: number) => Number.isInteger(h) && h >= 0 && h <= 168;
  if (!ok(regras.cancelamentoH) || !ok(regras.reposicaoH)) return { ok: false, erro: "Escolha de 0 a 168 horas." };
  if (!Number.isInteger(regras.pausaDias) || regras.pausaDias < 0 || regras.pausaDias > 90)
    return { ok: false, erro: "O limite de pausa vai de 0 a 90 dias por ano." };
  const supabase = await criarClienteSupabase();
  const [{ error }, { error: erroPausa }] = await Promise.all([
    supabase.rpc("salvar_regras", {
      p_antecedencia_h: regras.cancelamentoH,
      p_antecedencia_reposicao_h: regras.reposicaoH,
    }),
    supabase.rpc("salvar_limite_pausa", { p_dias: regras.pausaDias }),
  ]);
  return error || erroPausa ? { ok: false, erro: "Não foi possível salvar. Tente de novo." } : { ok: true };
}

export interface PedidoPendente {
  id: string;
  inicio: string;
  nome: string;
  remarcacao: boolean;
}

/** Pedidos de alunos esperando a resposta do personal logado (os mais próximos primeiro). */
export async function pedidosPendentes(): Promise<PedidoPendente[]> {
  const { supabase, id } = await usuarioAtual();
  if (!id) return [];
  const [{ data }, alunos] = await Promise.all([
    supabase
      .from("aulas")
      .select("id, inicio, vinculo_id, aula_original_id")
      .eq("personal_id", id)
      .eq("situacao", "pendente")
      .eq("proposta_por", "aluno")
      .gt("inicio", new Date().toISOString())
      .order("inicio"),
    listarMeusAlunos(),
  ]);
  const nomes = new Map(alunos.map((a) => [a.vinculoId, a.nome]));
  return (data ?? []).map((a) => ({
    id: a.id,
    inicio: a.inicio,
    nome: (a.vinculo_id && nomes.get(a.vinculo_id)) || "Aluno",
    remarcacao: a.aula_original_id != null,
  }));
}

/** Decisão 145: o personal tira uma reposição do aluno (combinou outra coisa com ele). */
export async function removerReposicaoDoAluno(creditoId: string): Promise<Resposta> {
  const supabase = await criarClienteSupabase();
  const { error } = await supabase.rpc("remover_credito_reposicao", { p_credito: creditoId });
  return error ? { ok: false, erro: erroDoBanco(error.message, "Não foi possível remover (falta atualizar o banco: migração 93).") } : { ok: true };
}
