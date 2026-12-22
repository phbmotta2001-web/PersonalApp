import type { Instrumentation } from "next";

// Decisão 165: toda falha de tela no servidor fica guardada no banco (erros_do_app), com a tela,
// a mensagem e o código que aparece em "Algo não deu certo". Os registros do Vercel somem em ~1 h.
export const onRequestError: Instrumentation.onRequestError = async (erro, pedido, contexto) => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const chave = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!url || !chave) return;
  const e = erro instanceof Error ? erro : null;
  const codigo = typeof erro === "object" && erro !== null && "digest" in erro ? String((erro as { digest: unknown }).digest) : null;
  try {
    await fetch(`${url}/rest/v1/rpc/registrar_erro`, {
      method: "POST",
      headers: { apikey: chave, Authorization: `Bearer ${chave}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        p_caminho: pedido.path,
        p_rota: contexto.routePath,
        p_tipo: contexto.routeType,
        p_codigo: codigo,
        p_mensagem: e ? `${e.name}: ${e.message}` : String(erro),
        p_pilha: e?.stack ?? null,
      }),
      signal: AbortSignal.timeout(3000),
    });
  } catch {
    // Sem banco agora: não atrapalha a tela de erro.
  }
};
