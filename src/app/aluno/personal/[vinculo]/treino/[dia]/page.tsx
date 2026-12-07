import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BotaoVoltar } from "@/components/BotaoVoltar";
import { Cabecalho, Carregando } from "@/components/Formulario";
import { TabelaDoTreino } from "@/components/TabelaDoTreino";
import { exigirAluno } from "@/data/exigir-aluno";
import { treinoCompleto } from "@/data/treino";
import { diasDoTreinoEmTexto } from "@/lib/treino";

export const metadata: Metadata = {
  title: "Treino",
};

// Decisões 114 e 136: o aluno vê um treino montado pelo personal.
export default function PaginaTreinoDoAluno({ params }: PageProps<"/aluno/personal/[vinculo]/treino/[dia]">) {
  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col">
      <Suspense fallback={<Carregando />}>
        <Conteudo params={params} />
      </Suspense>
    </div>
  );
}

async function Conteudo({ params }: { params: PageProps<"/aluno/personal/[vinculo]/treino/[dia]">["params"] }) {
  const { vinculo, dia: diaTexto } = await params;
  await exigirAluno(`/aluno/personal/${vinculo}/treino/${diaTexto}`);
  const dia = Number(diaTexto);
  const treino = await treinoCompleto(vinculo);
  const voltar = "/aluno/treinos";
  const este = treino.treinos.find((t) => t.n === dia);
  const foco = treino.focos[dia];
  const exercicios = treino.exercicios[dia] ?? [];

  return (
    <>
      <Cabecalho titulo={este?.nome ?? "Treino"}>
        <BotaoVoltar reserva={voltar} className="hover:bg-surface-2" />
      </Cabecalho>
      <div className="flex flex-col gap-4 px-[18px] pb-10">
        {este && <p className="-mt-2 text-[15px] font-semibold text-ink-3">{diasDoTreinoEmTexto(este.dias)}</p>}
        {!foco && exercicios.length === 0 ? (
          <p className="text-[15px] text-ink-2">
            {este ? "Seu personal ainda não montou este treino." : "Este treino não existe mais."}{" "}
            <Link href={voltar} className="font-semibold text-brand">
              Voltar
            </Link>
          </p>
        ) : (
          <>
            {foco && <p className="font-display text-[24px] leading-tight font-extrabold">{foco}</p>}
            {exercicios.length > 0 && <TabelaDoTreino exercicios={exercicios} />}
          </>
        )}
      </div>
    </>
  );
}
