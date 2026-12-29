import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Carregando, ESTILO_BOTAO_PRINCIPAL } from "@/components/Formulario";
import { Icone } from "@/components/Icone";
import { PaginaDePerfil } from "@/components/perfil/PaginaDePerfil";
import { exigirPersonal } from "@/data/exigir-personal";
import { lerMeuPerfilDeProfessor } from "@/data/perfil-professor";
import { usuarioAtual } from "@/lib/supabase/servidor";

export const metadata: Metadata = {
  title: "Perfil",
};

// Decisão 178: aba "Perfil" do professor. É a página que o aluno vê, com os botões de editar;
// as configurações da conta ficam no botão de cima.
export default function PaginaMeuPerfil() {
  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col lg:max-w-3xl lg:pt-6">
      <Suspense fallback={<Carregando />}>
        <Conteudo />
      </Suspense>
    </div>
  );
}

async function Conteudo() {
  await exigirPersonal("/agenda/perfil");
  const [perfil, { id }] = await Promise.all([lerMeuPerfilDeProfessor(), usuarioAtual()]);
  const configuracoes = (
    <Link href="/agenda/conta" className="ml-auto flex min-h-11 items-center gap-2 rounded-full bg-black/40 px-4 text-[15px] font-bold text-white backdrop-blur">
      <Icone nome="filtros" className="size-5" /> Configurações
    </Link>
  );
  if (!perfil || !id)
    return (
      <div className="flex flex-col gap-3 bg-deep p-3 text-on-deep">
        {configuracoes}
        <p className="px-1.5 pb-3 text-[15px]">Não foi possível abrir o seu perfil agora. Tente de novo.</p>
      </div>
    );
  return (
    <PaginaDePerfil perfil={perfil} id={id} dono noAlto={configuracoes}>
      <Link href="/agenda/perfil/editar" className={ESTILO_BOTAO_PRINCIPAL}>
        Editar perfil
      </Link>
    </PaginaDePerfil>
  );
}
