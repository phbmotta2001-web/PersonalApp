import type { Metadata } from "next";
import { Suspense } from "react";
import { BotaoVoltar } from "@/components/BotaoVoltar";
import { Cabecalho, Carregando } from "@/components/Formulario";
import { FormPerfilDoProfessor } from "@/components/perfil/FormPerfilDoProfessor";
import { exigirPersonal } from "@/data/exigir-personal";
import { lerMeuPerfilDeProfessor } from "@/data/perfil-professor";
import { usuarioAtual } from "@/lib/supabase/servidor";

export const metadata: Metadata = {
  title: "Meu perfil",
};

export default function PaginaMeuPerfil() {
  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col">
      <Cabecalho titulo="Meu perfil">
        <BotaoVoltar reserva="/agenda/conta" className="hover:bg-surface-2" />
      </Cabecalho>
      <Suspense fallback={<Carregando />}>
        <Conteudo />
      </Suspense>
    </div>
  );
}

async function Conteudo() {
  await exigirPersonal("/agenda/perfil");
  const [perfil, { id }] = await Promise.all([lerMeuPerfilDeProfessor(), usuarioAtual()]);
  if (!perfil || !id) return <p className="px-[18px] text-[15px] text-ink-2">Não foi possível abrir o seu perfil agora. Tente de novo.</p>;
  return <FormPerfilDoProfessor perfil={perfil} id={id} />;
}
