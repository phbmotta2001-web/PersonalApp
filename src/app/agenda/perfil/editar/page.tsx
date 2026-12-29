import type { Metadata } from "next";
import { Suspense } from "react";
import { BotaoVoltar } from "@/components/BotaoVoltar";
import { Cabecalho, Carregando } from "@/components/Formulario";
import { FormPerfilDoProfessor } from "@/components/perfil/FormPerfilDoProfessor";
import { exigirPersonal } from "@/data/exigir-personal";
import { lerMeuPerfilDeProfessor } from "@/data/perfil-professor";

export const metadata: Metadata = {
  title: "Editar perfil",
};

export default function PaginaEditarPerfil() {
  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col lg:max-w-2xl">
      <Cabecalho titulo="Editar perfil">
        <BotaoVoltar reserva="/agenda/perfil" className="hover:bg-surface-2" />
      </Cabecalho>
      <Suspense fallback={<Carregando />}>
        <Conteudo />
      </Suspense>
    </div>
  );
}

async function Conteudo() {
  await exigirPersonal("/agenda/perfil/editar");
  const perfil = await lerMeuPerfilDeProfessor();
  if (!perfil) return <p className="px-[18px] text-[15px] text-ink-2">Não foi possível abrir o seu perfil agora. Tente de novo.</p>;
  return <FormPerfilDoProfessor perfil={perfil} />;
}
