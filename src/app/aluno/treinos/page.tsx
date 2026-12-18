import type { Metadata } from "next";
import { Odometro } from "@/components/Odometro";
import Link from "next/link";
import { Suspense } from "react";
import { IniciarTreinoSozinho, SolicitarAlteracao } from "@/components/aluno/BotoesDoTreino";
import { Carregando } from "@/components/Formulario";
import { listarMeusPersonais } from "@/data/convites";
import { exigirAluno } from "@/data/exigir-aluno";
import { EvolucaoDasCargas } from "@/components/agenda/EvolucaoDasCargas";
import { duracaoCurta, TreinosFeitosLista } from "@/components/TreinosFeitosLista";
import { evolucaoDoTreino, treinoCompleto, treinosFeitos, treinosFeitosSozinho } from "@/data/treino";
import { agoraEmBrasilia } from "@/lib/expediente";
import { diasDoTreinoEmTexto } from "@/lib/treino";

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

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
    personais.map(async (p) => {
      const [treino, feitos, historico, pontos] = await Promise.all([
        treinoCompleto(p.vinculoId),
        treinosFeitosSozinho(p.vinculoId),
        treinosFeitos(p.vinculoId),
        evolucaoDoTreino(p.vinculoId),
      ]);
      return { p, treino, feitos, historico, pontos };
    }),
  );
  // Decisão 155: a evolução e os treinos feitos de todos os personais, juntos.
  const hoje = agoraEmBrasilia().data;
  const mesAtual = MESES[Number(hoje.slice(5, 7)) - 1];
  const mesPassado = MESES[(Number(hoje.slice(5, 7)) + 10) % 12];
  const noMes = blocos.reduce((s, b) => s + b.historico.mes, 0);
  const noAnterior = blocos.reduce((s, b) => s + b.historico.anterior, 0);
  const minutos = blocos.reduce((s, b) => s + b.historico.minutos, 0);
  const historico = blocos
    .flatMap((b) => b.historico.lista.map((t) => ({ ...t, personal: b.p.nome.split(" ")[0] })))
    .sort((a, b) => b.quando.localeCompare(a.quando));
  const pontos = blocos.flatMap((b) => b.pontos).sort((a, b) => a.data.localeCompare(b.data));
  const comparacao = noMes - noAnterior;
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

      {historico.length > 0 && (
        <>
          <h2 className="pt-3 text-[20px] font-extrabold">Minha evolução</h2>
          <div className="grid grid-cols-2 gap-2">
            <div className="flex flex-col gap-0.5 rounded-[24px] border border-line bg-surface p-3.5">
              <span className="text-[13px] text-ink-3">Treinos em {mesAtual}</span>
              <span className="font-display text-[26px] leading-tight font-extrabold">{noMes}</span>
              <span className={`text-[13px] font-semibold ${comparacao > 0 ? "text-ok" : "text-ink-3"}`}>
                {comparacao > 0 ? `+${comparacao} que em ${mesPassado}` : comparacao < 0 ? `${noAnterior} em ${mesPassado}` : `igual a ${mesPassado}`}
              </span>
            </div>
            <div className="flex flex-col gap-0.5 rounded-[24px] border border-line bg-surface p-3.5">
              <span className="text-[13px] text-ink-3">Tempo treinando</span>
              <span className="font-display text-[26px] leading-tight font-extrabold tabular-nums">
                <Odometro texto={minutos > 0 ? duracaoCurta(minutos) : "0 min"} chave="tempo-treinando" />
              </span>
              <span className="text-[13px] font-semibold text-ink-3">em {mesAtual}</span>
            </div>
          </div>
          <EvolucaoDasCargas pontos={pontos} destaque />

          <h2 className="pt-3 text-[20px] font-extrabold">Treinos feitos</h2>
          <TreinosFeitosLista itens={historico} hoje={hoje} quem="aluno" />
        </>
      )}
    </div>
  );
}
