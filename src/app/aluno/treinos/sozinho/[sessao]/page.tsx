import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FinalizarTreinoSozinho } from "@/components/aluno/BotoesDoTreino";
import { Cronometro } from "@/components/Cronometro";
import { Carregando } from "@/components/Formulario";
import { Icone } from "@/components/Icone";
import { TreinoAoVivo } from "@/components/TreinoAoVivo";
import { exigirAluno } from "@/data/exigir-aluno";
import { ComoFoiOTreino } from "@/components/aluno/ComoFoiOTreino";
import { lerTreinoFeitoSozinho, respostaDoTreinoSozinho, treinoCompleto, treinoSozinho } from "@/data/treino";

export const metadata: Metadata = {
  title: "Treino",
};

export default function PaginaTreinoSozinho({ params }: PageProps<"/aluno/treinos/sozinho/[sessao]">) {
  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col">
      <Suspense fallback={<Carregando />}>
        <Conteudo params={params} />
      </Suspense>
    </div>
  );
}

// Decisão 150: o aluno treina sozinho: marca cada exercício e série, com carga e repetições,
// e o cronômetro conta o tempo. Fica registrado e o personal vê na ficha.
async function Conteudo({ params }: { params: PageProps<"/aluno/treinos/sozinho/[sessao]">["params"] }) {
  const { sessao } = await params;
  await exigirAluno(`/aluno/treinos/sozinho/${sessao}`);
  const s = await lerTreinoFeitoSozinho(sessao);
  if (!s) notFound();
  const [treino, feito, resposta] = await Promise.all([treinoCompleto(s.vinculoId), treinoSozinho(sessao), respostaDoTreinoSozinho(sessao)]);
  const exercicios = treino.exercicios[s.treino] ?? [];
  const foco = treino.focos[s.treino] ?? null;
  const acabou = s.encerrado != null;

  return (
    <div className="flex flex-col gap-4 px-[18px] pt-5 pb-12">
      <Link href="/aluno/treinos" className="flex min-h-11 items-center gap-1 self-start text-[15px] font-bold text-brand">
        ‹ Meus treinos
      </Link>
      <section className="flex flex-col gap-4 rounded-[28px] bg-deep p-5 text-on-deep" aria-label="Treino">
        <div className="flex items-center gap-2">
          {!acabou && <span className="size-2.5 animate-pulse rounded-full bg-lime" aria-hidden="true" />}
          <span className="text-[15px] font-extrabold tracking-[0.06em] uppercase">{acabou ? "Treino finalizado" : "Treinando"}</span>
        </div>
        <div>
          <p className="text-[15px] text-on-deep-2">{s.nome}</p>
          <p className="font-display text-[30px] leading-tight font-extrabold">{foco || s.nome}</p>
        </div>
        <Cronometro desde={s.iniciado} ate={s.encerrado} />
        {/* Decisão 155: ao finalizar, "Como foi o treino?" (uma vez). */}
        {acabou && !resposta && <ComoFoiOTreino alvo={{ sessao }} />}
        <div className="flex flex-col gap-1.5 rounded-[24px] bg-surface p-4 text-ink">
          <p className="flex items-center gap-2 text-[15px] font-extrabold tracking-[0.04em] text-brand uppercase">
            <Icone nome="estrela" className="size-4" /> Exercícios
          </p>
          {exercicios.length === 0 ? (
            <p className="text-[15px] text-ink-3">Este treino ainda não tem exercícios.</p>
          ) : acabou ? (
            <ul className="flex flex-col divide-y divide-line">
              {exercicios.map((e) => {
                const r = feito.registros.find((x) => x.exercicioId === e.id);
                return (
                  <li key={e.id ?? e.nome} className="flex items-center gap-2 py-2 text-[15px]">
                    <span className={`grid size-6 shrink-0 place-items-center rounded-full ${r?.feito ? "bg-ok text-white" : "border border-line"}`}>
                      {r?.feito && <Icone nome="certo" className="size-3.5" />}
                    </span>
                    <span className={r?.feito ? "font-semibold" : "text-ink-3"}>{e.nome}</span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <TreinoAoVivo
              key={`${sessao}:${exercicios.map((e) => e.id).join()}`}
              aulaId={sessao}
              sozinho
              exercicios={exercicios}
              registros={feito.registros}
              dia={s.treino}
            />
          )}
        </div>
        {acabou ? (
          <Link href="/aluno/treinos" className="flex min-h-12 items-center justify-center rounded-full bg-on-deep text-[15px] font-bold text-deep">
            Voltar aos treinos
          </Link>
        ) : (
          <FinalizarTreinoSozinho sessaoId={sessao} />
        )}
      </section>
    </div>
  );
}
