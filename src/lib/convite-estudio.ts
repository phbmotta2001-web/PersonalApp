/** O convite do estúdio no endereço ("/estudio/aluno/…" ou o link geral "/estudio/entrar/…"). */
export function conviteDoEstudio(voltar?: string | null): { codigo: string; geral: boolean } | null {
  const m = /^\/estudio\/(aluno|entrar)\/([^/?#]+)$/.exec(voltar ?? "");
  return m ? { codigo: m[2], geral: m[1] === "entrar" } : null;
}
