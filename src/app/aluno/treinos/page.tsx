import type { Metadata } from "next";
import { Suspense } from "react";
import { BarraDoAluno } from "@/components/aluno/BarraDoAluno";
import { TreinoDaFicha } from "@/components/agenda/TreinoDaFicha";
import { Carregando } from "@/components/Formulario";
import { listarMeusPersonais } from "@/data/convites";
import { exigirAluno } from "@/data/exigir-aluno";
import { treinoCompleto } from "@/data/treino";

export const metadata: Metadata = {
  title: "Meus treinos",
};

export default function PaginaTreinosDoAluno() {
  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col">
      <Suspense fallback={<Carregando />}>
        <Conteudo />
      </Suspense>
      <BarraDoAluno />
    </div>
  );
}

// Decisão 136: aba "Treinos" do aluno: os treinos que cada personal montou, com os dias da semana.
async function Conteudo() {
  await exigirAluno("/aluno/treinos");
  const personais = await listarMeusPersonais();
  const blocos = await Promise.all(personais.map(async (p) => ({ p, treino: await treinoCompleto(p.vinculoId) })));
  const comTreino = blocos.filter((b) => b.treino.treinos.length > 0);

  return (
    <div className="flex flex-col gap-4 px-[18px] pt-5 pb-28">
      <h1 className="text-[24px] font-extrabold">Meus treinos</h1>
      {comTreino.length === 0 && (
        <p className="rounded-[20px] border border-dashed border-line p-4 text-[15px] text-ink-3">
          {personais.length === 0
            ? "Você ainda não treina com nenhum personal pelo P-Bell. Peça o link de convite ao seu personal."
            : "Seu personal ainda não montou seus treinos. Quando montar, eles aparecem aqui."}
        </p>
      )}
      {comTreino.map(({ p, treino }) => (
        <TreinoDaFicha
          key={p.vinculoId}
          treino={treino}
          base={`/aluno/personal/${p.vinculoId}/treino`}
          quem="aluno"
          titulo={comTreino.length > 1 ? `Com ${p.nome.split(" ")[0]}` : undefined}
        />
      ))}
    </div>
  );
}
