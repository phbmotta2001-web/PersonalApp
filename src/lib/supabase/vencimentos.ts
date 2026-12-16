import type { criarClienteSupabase } from "./servidor";

type Cliente = Awaited<ReturnType<typeof criarClienteSupabase>>;

/**
 * Decisão 153: a mensalidade mais recente de cada matrícula do personal, para prever as próximas.
 * Lê em páginas: o banco devolve no máximo 1.000 linhas por vez, e com o tempo de uso as
 * cobranças passam disso (antes o resto era cortado e a previsão podia somar mensalidade de novo).
 */
export async function ultimasMensalidades(supabase: Cliente, personalId: string): Promise<{ data: { matricula_id: string | null; vencimento: string }[] }> {
  const PAGINA = 1000;
  const ultimo = new Map<string, string>();
  for (let de = 0; de < 100_000; de += PAGINA) {
    const { data, error } = await supabase
      .from("cobrancas")
      .select("matricula_id, vencimento")
      .eq("personal_id", personalId)
      .eq("tipo", "mensalidade")
      .not("matricula_id", "is", null)
      .order("vencimento", { ascending: false })
      .order("id")
      .range(de, de + PAGINA - 1);
    if (error || !data) break;
    for (const c of data) if (c.matricula_id && !ultimo.has(c.matricula_id)) ultimo.set(c.matricula_id, c.vencimento);
    if (data.length < PAGINA) break;
  }
  return { data: [...ultimo].map(([matricula_id, vencimento]) => ({ matricula_id, vencimento })) };
}
