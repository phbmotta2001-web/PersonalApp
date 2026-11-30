"use server";

// Painel da beta, só para quem está na tabela "equipe" (função public.painel_beta).
// Traz contagens e datas por personal; nada de dados de saúde ou de alunos.
// Também traz os cadastros para aprovar ou recusar (decisão 128).

import { revalidatePath } from "next/cache";
import { usuarioAtual } from "@/lib/supabase/servidor";

export interface PersonalNoPainel {
  nome: string;
  email: string;
  whatsapp: string;
  criadoEm: string;
  configurado: boolean;
  ultimoAcesso: string | null;
  alunosAtivos: number;
  alunosComApp: number;
  convitesPendentes: number;
  aulas7Dias: number;
  aulasProximos7Dias: number;
  cobrancasPagas30Dias: number;
}

export interface PainelBeta {
  totais: {
    personais: number;
    personaisConfigurados: number;
    alunosComConta: number;
    alunosAtivos: number;
    alunosSemApp: number;
    convitesPendentes: number;
    aulas7Dias: number;
    cobrancasPagas30Dias: number;
    entraram7Dias: number;
  };
  personais: PersonalNoPainel[];
}

/** Quem está logado é da equipe do P-Bell (conta de administração)? */
export async function souDaEquipe(): Promise<boolean> {
  const { supabase, id } = await usuarioAtual();
  if (!id) return false;
  const { data } = await supabase.rpc("sou_da_equipe");
  return data === true;
}

/** A conta da equipe já tem o perfil de aluno de teste? */
export async function equipeTemPerfilDeAluno(): Promise<boolean> {
  const { supabase, id } = await usuarioAtual();
  if (!id) return false;
  const { data } = await supabase.from("alunos").select("id").eq("id", id).maybeSingle();
  return data != null;
}

/** Dá à conta da equipe um perfil de aluno (mesmo login), para testar a área do aluno. */
export async function ativarAlunoDaEquipe(): Promise<{ ok: true } | { ok: false; erro: string }> {
  const { supabase } = await usuarioAtual();
  const { error } = await supabase.rpc("ativar_aluno_da_equipe");
  return error ? { ok: false, erro: "Não foi possível criar o perfil de aluno." } : { ok: true };
}

/** null: ninguém logado ou quem está logado não é da equipe. */
export async function lerPainelBeta(): Promise<PainelBeta | null> {
  const { supabase, id } = await usuarioAtual();
  if (!id) return null;
  const { data, error } = await supabase.rpc("painel_beta");
  if (error || !data) return null;
  const t = data.totais;
  return {
    totais: {
      personais: t.personais,
      personaisConfigurados: t.personais_configurados,
      alunosComConta: t.alunos_com_conta,
      alunosAtivos: t.alunos_ativos,
      alunosSemApp: t.alunos_sem_app,
      convitesPendentes: t.convites_pendentes,
      aulas7Dias: t.aulas_7_dias,
      cobrancasPagas30Dias: t.cobrancas_pagas_30_dias,
      entraram7Dias: t.entraram_7_dias,
    },
    personais: (data.personais as Record<string, never>[]).map((p) => ({
      nome: p.nome,
      email: p.email,
      whatsapp: p.whatsapp,
      criadoEm: p.criado_em,
      configurado: p.configurado,
      ultimoAcesso: p.ultimo_acesso,
      alunosAtivos: p.alunos_ativos,
      alunosComApp: p.alunos_com_app,
      convitesPendentes: p.convites_pendentes,
      aulas7Dias: p.aulas_7_dias,
      aulasProximos7Dias: p.aulas_proximos_7_dias,
      cobrancasPagas30Dias: p.cobrancas_pagas_30_dias,
    })),
  };
}

export interface CadastroNoPainel {
  id: string;
  tipo: "personal" | "empresa" | "professor";
  situacao: "pendente" | "recusado";
  nome: string;
  /** Nome informado no cadastro da empresa. */
  estudio: string | null;
  email: string;
  whatsapp: string;
  cref: string | null;
  /** "30/11, 14:05" */
  criadoEm: string;
  emailConfirmado: boolean;
}

/** Cadastros esperando a aprovação e os recusados. null: não deu para ler. */
export async function lerCadastrosParaAprovar(): Promise<CadastroNoPainel[] | null> {
  const { supabase, id } = await usuarioAtual();
  if (!id) return null;
  const { data, error } = await supabase.rpc("cadastros_para_aprovar");
  if (error || !data) return null;
  const quando = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
  return (data as Record<string, never>[]).map((c) => ({
    id: c.id,
    tipo: c.tipo,
    situacao: c.situacao,
    nome: c.nome,
    estudio: c.estudio,
    email: c.email,
    whatsapp: c.whatsapp,
    cref: c.cref,
    criadoEm: quando.format(new Date(c.criado_em)),
    emailConfirmado: c.email_confirmado === true,
  }));
}

/** Aprova ou recusa um cadastro. O banco confere se quem pede é da equipe. */
export async function decidirCadastro(cadastro: string, aprovar: boolean): Promise<{ ok: true } | { ok: false; erro: string }> {
  if (typeof cadastro !== "string" || typeof aprovar !== "boolean") return { ok: false, erro: "Cadastro inválido." };
  const { supabase } = await usuarioAtual();
  const { error } = await supabase.rpc("decidir_cadastro", { p_id: cadastro, p_aprovar: aprovar });
  if (error) return { ok: false, erro: error.message.startsWith("Este cadastro") ? error.message : "Não foi possível salvar. Tente de novo." };
  revalidatePath("/equipe");
  return { ok: true };
}
