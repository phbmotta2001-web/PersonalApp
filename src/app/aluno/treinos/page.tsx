import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { IniciarTreinoSozinho, SolicitarAlteracao } from "@/components/aluno/BotoesDoTreino";
import { Carregando } from "@/components/Formulario";
import { listarMeusPersonais } from "@/data/convites";
import { exigirAluno } from "@/data/exigir-aluno";
import { treinoCompleto, treinosFeitosSozinho } from "@/data/treino";
import { diasDoTreinoEmTexto } from "@/lib/treino";

export const metadata: Metadata = {
  title: "Meus treinos",
};

export default function PaginaTreinosDoAluno() {
  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col">
      <Suspense fallback={<Carregando />}>
        <Conteudo />
      </Suspense>
    </div>
  );
}

// Decisão 136: aba "Treinos" do aluno. Decisão 150: cada treino num cartão grande, todos do mesmo
// tamanho, com "Iniciar treino" (o aluno treina sozinho), "Ver treino" e "Solicitar alteração".
async function Conteudo() {
  await exigirAluno("/aluno/treinos");
  const personais = await listarMeusPersonais();
  const blocos = await Promise.all(
    personais.map(async (p) => ({ p, treino: await treinoCompleto(p.vinculoId), feitos: await treinosFeitosSozinho(p.vinculoId) })),
  );
  const comTreino = blocos.filter((b) => b.treino.treinos.length > 0);
  const variosPersonais = comTreino.length > 1;

  return (
    <div className="flex flex-col gap-4 px-[18px] pt-5 pb-28">
      <h1 className="text-[24px] font-extrabold">Meus treinos</h1>
      {comTreino.length === 0 && (
        <p className="rounded-[24px] border border-dashed border-line p-4 text-[15px] text-ink-3">
          {personais.length === 0
            ? "Você ainda não treina com nenhum personal pelo P-Bell. Peça o link de convite ao seu personal."
            : "Seu personal ainda não montou seus treinos. Quando montar, eles aparecem aqui."}
        </p>
      )}
      {comTreino.flatMap(({ p, treino, feitos }) =>
        [...treino.treinos]
          .sort((a, b) => a.n - b.n)
          .map((t) => {
            const n = treino.exercicios[t.n]?.length ?? 0;
            const aberto = feitos.find((f) => f.aberto && f.treino === t.n);
            const detalhe = [t.nome, t.dias.length > 0 ? diasDoTreinoEmTexto(t.dias) : null, `${n} ${n === 1 ? "exercício" : "exercícios"}`]
              .filter(Boolean)
              .join(" · ");
            return (
              <section key={`${p.vinculoId}:${t.n}`} className="flex flex-col gap-3 rounded-[24px] bg-deep p-5 text-on-deep" aria-label={t.nome}>
                <div>
                  <p className="truncate text-[15px] text-on-deep-2">
                    {detalhe}
                    {variosPersonais && ` · com ${p.nome.split(" ")[0]}`}
                  </p>
                  <p className="line-clamp-2 min-h-[2.5em] font-display text-[28px] leading-tight font-extrabold">{t.foco || t.nome}</p>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <IniciarTreinoSozinho vinculoId={p.vinculoId} treino={t.n} continuar={!!aberto} vazio={n === 0} />
                  <Link
                    href={`/aluno/personal/${p.vinculoId}/treino/${t.n}`}
                    className="flex min-h-12 items-center justify-center rounded-full border border-on-deep/30 text-[15px] font-bold"
                  >
                    Ver treino
                  </Link>
                  <SolicitarAlteracao vinculoId={p.vinculoId} treino={t.n} nome={t.nome} />
                </div>
              </section>
            );
          }),
      )}
    </div>
  );
}
