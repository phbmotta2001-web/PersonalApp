import { usuarioAtual } from "@/lib/supabase/servidor";

// Decisão 177: a foto do professor. O banco só entrega para ele mesmo e para os alunos dele.
export async function GET(_pedido: Request, { params }: RouteContext<"/api/foto/[id]">) {
  const { id } = await params;
  const { supabase, id: usuario } = await usuarioAtual();
  const nada = () => new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  if (!usuario || !/^[0-9a-f-]{36}$/i.test(id)) return nada();
  const { data } = await supabase.rpc("foto_do_professor", { p_id: id });
  if (typeof data !== "string") return nada();
  // Foto nova tem endereço novo: o aparelho pode guardar esta por um dia.
  return new Response(new Uint8Array(Buffer.from(data, "base64")), {
    headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=86400" },
  });
}
