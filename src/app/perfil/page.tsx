import Link from "next/link";
import type { Metadata } from "next";
import { Suspense } from "react";
import { FormPerfilAluno } from "@/components/aluno/FormPerfilAluno";
import { AreaDoAluno } from "@/components/aluno/AreaDoAluno";
import { TopoDoAluno } from "@/components/aluno/TopoDoAluno";
import { BarraDoAluno } from "@/components/aluno/BarraDoAluno";
import { Carregando } from "@/components/Formulario";
import { meuConvitePendente } from "@/data/convites";
import { souDaEquipe } from "@/data/equipe";
import { exigirAluno } from "@/data/exigir-aluno";
import { destinoSeguro } from "@/lib/destino";

export const metadata: Metadata = {
  title: "Meu perfil",
};

// Aba "Perfil" da área do aluno. `?voltar=/convite/…` quando o aluno veio de um
// convite: depois de completar o perfil, aparece "voltar ao convite".
export default function PaginaPerfilAluno({ searchParams }: PageProps<"/perfil">) {
  return (
    <AreaDoAluno>
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col lg:max-w-5xl">
      {/* O perfil depende de quem está logado, então é lido a cada visita. */}
      <TopoDoAluno titulo="Perfil" />
      <div className="flex flex-1 flex-col lg:max-w-2xl lg:px-[14px] lg:pt-4">
      <Suspense fallback={<Carregando />}>
        <Conteudo searchParams={searchParams} />
      </Suspense>
      </div>
      <div className="h-20 lg:h-12" aria-hidden="true" />
      <BarraDoAluno />
    </div>
    </AreaDoAluno>
  );
}

async function Conteudo({ searchParams }: { searchParams: PageProps<"/perfil">["searchParams"] }) {
  const conta = await exigirAluno("/perfil");
  const parametros = await searchParams;
  const [equipe, convite] = await Promise.all([souDaEquipe(), meuConvitePendente()]);
  // Decisão 171: quem abre o perfil pela aba também volta ao convite que ainda não aceitou.
  const voltar = typeof parametros.voltar === "string" ? destinoSeguro(parametros.voltar, "") : convite ? `/convite/${convite.codigo}` : "";
  return (
    <>
      {equipe && (
        <Link href="/equipe" className="mx-[18px] mt-2 rounded-full border border-line bg-surface px-4 py-3 text-[15px] font-bold text-brand">
          ← Voltar ao painel da equipe
        </Link>
      )}
      <FormPerfilAluno conta={conta} voltar={voltar.startsWith("/convite/") || voltar.startsWith("/estudio/aluno/") || voltar.startsWith("/estudio/entrar/") ? voltar : undefined} />
    </>
  );
}
