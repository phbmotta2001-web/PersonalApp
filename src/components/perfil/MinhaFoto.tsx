import { Avatar, corPorId } from "@/components/Avatar";
import { lerMeuPerfilDeProfessor } from "@/data/perfil-professor";
import { usuarioAtual } from "@/lib/supabase/servidor";

/** A foto do professor logado (no topo do Início, leva ao perfil). */
export async function MinhaFoto({ nome }: { nome: string }) {
  const [perfil, { id }] = await Promise.all([lerMeuPerfilDeProfessor(), usuarioAtual()]);
  return <Avatar nome={nome} cor={corPorId(id ?? "")} foto={perfil?.principal} tamanho="medio" />;
}
