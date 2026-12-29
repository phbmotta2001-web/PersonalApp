"use server";

// Decisão 177: perfil do professor, que os alunos dele veem. O banco confere quem edita e quem vê.

import { usuarioAtual } from "@/lib/supabase/servidor";
import type { DadosDoPerfil, HistoriaComProfessor, PerfilDoProfessor, ProfessorDoAluno } from "@/lib/perfil-professor";
import type { Resposta } from "./conta";

const MEU_ERRO = /^(Só o professor|Cada texto|Escolha até|Confira a data|A foto|Não deu para ler|O perfil aceita)/;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const responder = (erro: { message: string } | null, padrao: string): Resposta =>
  erro ? { ok: false, erro: MEU_ERRO.test(erro.message) ? erro.message : padrao } : { ok: true };

/** Os professores do aluno logado: o personal dele e os das turmas fixas no estúdio. */
export async function professoresDoAluno(): Promise<ProfessorDoAluno[]> {
  const { supabase, id } = await usuarioAtual();
  if (!id) return [];
  const { data } = await supabase.rpc("professores_do_aluno");
  return ((data ?? []) as Record<string, unknown>[]).map((p) => ({
    id: p.personal_id as string,
    nome: p.nome as string,
    vinculoId: (p.vinculo_id as string | null) ?? null,
    estudios: (p.estudios as string[] | null) ?? [],
    fotoId: (p.foto_id as string | null) ?? null,
  }));
}

/** null: não existe ou quem pergunta não é aluno dele. */
export async function lerPerfilDoProfessor(professorId: string): Promise<PerfilDoProfessor | null> {
  if (!UUID.test(professorId)) return null;
  const { supabase, id } = await usuarioAtual();
  if (!id) return null;
  const { data } = await supabase.rpc("perfil_do_professor", { p_personal: professorId });
  return (data as PerfilDoProfessor | null) ?? null;
}

/** Quantas aulas o aluno logado já fez com o professor, e desde quando. */
export async function historiaComProfessor(professorId: string): Promise<HistoriaComProfessor | null> {
  if (!UUID.test(professorId)) return null;
  const { supabase } = await usuarioAtual();
  const { data } = await supabase.rpc("historia_com_professor", { p_personal: professorId });
  const h = (data as HistoriaComProfessor[] | null)?.[0];
  return h ? { aulas: Number(h.aulas), desde: h.desde } : null;
}

export async function lerMeuPerfilDeProfessor(): Promise<PerfilDoProfessor | null> {
  const { id } = await usuarioAtual();
  return id ? lerPerfilDoProfessor(id) : null;
}

export async function salvarPerfilDeProfessor(d: DadosDoPerfil): Promise<Resposta> {
  const { supabase } = await usuarioAtual();
  const { error } = await supabase.rpc("salvar_perfil_do_professor", {
    p_descricao: d.descricao,
    p_especializacoes: d.especializacoes,
    p_formacao: d.formacao,
    p_cursos: d.cursos,
    p_nascimento: d.nascimento || null,
  });
  return responder(error, "Não foi possível salvar o perfil.");
}

/** `imagem`: JPEG em base64, já reduzido no aparelho. */
export async function guardarFotoDeProfessor(imagem: string, principal: boolean): Promise<Resposta> {
  const { supabase } = await usuarioAtual();
  const { error } = await supabase.rpc("guardar_foto_do_professor", { p_imagem: imagem, p_principal: principal });
  return responder(error, "Não foi possível guardar a foto.");
}

export async function apagarFotoDeProfessor(fotoId: string): Promise<Resposta> {
  const { supabase } = await usuarioAtual();
  const { error } = await supabase.rpc("apagar_foto_do_professor", { p_id: fotoId });
  return responder(error, "Não foi possível apagar a foto.");
}
