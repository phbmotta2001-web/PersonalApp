import type { Metadata } from "next";
import { Suspense } from "react";
import { BotaoVoltar } from "@/components/BotaoVoltar";
import { Cabecalho, Carregando } from "@/components/Formulario";
import { PerfilDoProfessorVisto } from "@/components/perfil/PerfilDoProfessorVisto";
import { exigirPersonal } from "@/data/exigir-personal";
import { lerMeuPerfilDeProfessor } from "@/data/perfil-professor";
import { usuarioAtual } from "@/lib/supabase/servidor";

export const metadata: Metadata = {
  title: "Como o aluno vê",
};

export default function PaginaVerMeuPerfil() {
  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col">
      <Cabecalho titulo="Como o aluno vê">
        <BotaoVoltar reserva="/agenda/perfil" className="hover:bg-surface-2" />
      </Cabecalho>
      <Suspense fallback={<Carregando />}>
        <Conteudo />
      </Suspense>
    </div>
  );
}

async function Conteudo() {
  await exigirPersonal("/agenda/perfil/ver");
  const [perfil, { id }] = await Promise.all([lerMeuPerfilDeProfessor(), usuarioAtual()]);
  return (
    <div className="px-[18px] pt-2 pb-28">
      {perfil && id ? <PerfilDoProfessorVisto perfil={perfil} id={id} /> : <p className="text-[15px] text-ink-2">Não foi possível abrir o seu perfil agora. Tente de novo.</p>}
    </div>
  );
}
