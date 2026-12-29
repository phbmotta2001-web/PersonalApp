"use server";

// Decisão 176: anotações do personal sobre o aluno. Só o personal vê: o banco confere quem está logado.

import { criarClienteSupabase } from "@/lib/supabase/servidor";
import type { Resposta } from "./conta";

export interface Anotacao {
  id: string;
  texto: string;
  criadaEm: string;
}

/** Da mais nova para a mais antiga. */
export async function listarAnotacoes(vinculoId: string): Promise<Anotacao[]> {
  const supabase = await criarClienteSupabase();
  const { data } = await supabase.from("vinculo_anotacoes").select("id, texto, criada_em").eq("vinculo_id", vinculoId).order("criada_em", { ascending: false });
  return (data ?? []).map((n) => ({ id: n.id, texto: n.texto, criadaEm: n.criada_em }));
}

export async function criarAnotacao(vinculoId: string, texto: string): Promise<Resposta> {
  const supabase = await criarClienteSupabase();
  const { error } = await supabase.rpc("criar_anotacao", { p_vinculo: vinculoId, p_texto: texto });
  if (!error) return { ok: true };
  return { ok: false, erro: /^(Só o personal|Escreva a anotação)/.test(error.message) ? error.message : "Não foi possível salvar a anotação." };
}

export async function apagarAnotacao(id: string): Promise<Resposta> {
  const supabase = await criarClienteSupabase();
  const { error } = await supabase.rpc("apagar_anotacao", { p_id: id });
  return error ? { ok: false, erro: "Não foi possível apagar a anotação." } : { ok: true };
}
