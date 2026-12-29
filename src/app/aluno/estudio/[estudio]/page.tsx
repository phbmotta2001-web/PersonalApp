import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AgendaDoAlunoNoEstudio } from "@/components/aluno/AgendaDoAlunoNoEstudio";
import { TopoDoAluno } from "@/components/aluno/TopoDoAluno";
import { Carregando } from "@/components/Formulario";
import { agendaDoAlunoNoEstudio, horariosFixosDoAluno, meusEstudiosComoAluno, meuTreinoNoEstudio, meusAvisosDeVaga, minhaFilaDeEspera, minhasReposicoesNoEstudio, pedidosDeFrequencia } from "@/data/aluno-estudio";
import { SeletorDaAgenda } from "@/components/estudio/SeletorDaAgenda";
import { PedidosDeFrequencia } from "@/components/estudio/PedidosDeFrequencia";
import { FormulariosPendentes } from "@/components/aluno/FormulariosPendentes";
import { meusFormulariosPendentes } from "@/data/formularios-estudio";
import { exigirAluno } from "@/data/exigir-aluno";
import { MensalidadesNoEstudio } from "@/components/aluno/MensalidadesNoEstudio";
import { meuPlanoNoEstudio, minhasMensalidadesNoEstudio } from "@/data/mensalidade-estudio";
import { fimDoPlano } from "@/lib/plano";
import { agoraEmBrasilia, dataCurta, DIAS, diaDaSemana, somarDias } from "@/lib/expediente";

export const metadata: Metadata = {
  title: "Estúdio",
};

// Agenda do estúdio para o aluno (decisão 61): a semana com as vagas de cada turma.
export default function PaginaEstudioDoAluno({ params, searchParams }: PageProps<"/aluno/estudio/[estudio]">) {
  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col lg:max-w-4xl">
      <TopoDoAluno titulo="Estúdio" voltar="/aluno" />
      <Suspense fallback={<Carregando />}>
        <Conteudo params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const SEMANAS = 7;

async function Conteudo({
  params,
  searchParams,
}: {
  params: PageProps<"/aluno/estudio/[estudio]">["params"];
  searchParams: PageProps<"/aluno/estudio/[estudio]">["searchParams"];
}) {
  const { estudio: id } = await params;
  const { semana, ver, aula } = await searchParams;
  const permanente = ver === "fixa";
  await exigirAluno(`/aluno/estudio/${id}`);
  const estudio = (await meusEstudiosComoAluno()).find((e) => e.id === id);
  if (!estudio) notFound();
  const hoje = agoraEmBrasilia().data;
  const n = typeof semana === "string" && /^\d$/.test(semana) ? Math.min(Number(semana), SEMANAS) : 0;
  // Decisão 174: a agenda permanente é mostrada de domingo a sábado (na semana que vem, para nada "já ter passado").
  const inicio = permanente ? somarDias(hoje, 7 - diaDaSemana(hoje)) : somarDias(hoje, n * 7);
  const fim = somarDias(inicio, 6);
  const [aulas, reposicoes, treino, fila, avisos, pedidos, formularios, mensalidades, plano] = await Promise.all([
    permanente ? horariosFixosDoAluno(id, inicio) : agendaDoAlunoNoEstudio(id, inicio, fim),
    minhasReposicoesNoEstudio(id),
    meuTreinoNoEstudio(id),
    minhaFilaDeEspera(),
    meusAvisosDeVaga(),
    pedidosDeFrequencia(),
    meusFormulariosPendentes(),
    minhasMensalidadesNoEstudio(id),
    meuPlanoNoEstudio(id),
  ]);
  const fimPlano = plano ? fimDoPlano(plano.meses, plano.inicio, hoje) : null;
  const meusPedidos = pedidos.filter((p) => p.meu && p.estudioId === id);
  const formulariosDaqui = formularios.filter((f) => f.estudioId === id);
  const temAberta = mensalidades.some((c) => c.situacao === "aberta");
  const mensalidade = (
    <MensalidadesNoEstudio lista={mensalidades} estudio={estudio.nome} hoje={hoje} plano={plano && fimPlano ? { meses: plano.meses, fim: fimPlano } : null} />
  );
  const link = (x: number) => `/aluno/estudio/${id}${x ? `?semana=${x}` : ""}`;

  return (
    <div className="flex flex-col gap-4 px-[18px] pt-5 pb-28 lg:px-8">
      <section className="flex flex-col gap-1">
        <span className="letra text-[34px] leading-none">{estudio.nome}</span>
        <span className="text-[17px] text-ink-2">
          {reposicoes.length === 0
            ? `Nenhuma reposição livre agora. Avise a falta com ${estudio.faltaH} h de antecedência para ganhar uma; ela libera depois do dia da aula perdida.`
            : `Você tem ${reposicoes.length} ${reposicoes.length === 1 ? "reposição" : "reposições"}: ${reposicoes
                .map((r) => `${r.modalidade} (até ${dataCurta(r.validoAte)})`)
                .join(", ")}. Toque numa turma para repor, mudar seus dias ou entrar na lista de espera.`}
        </span>
      </section>

      {formulariosDaqui.length > 0 && <FormulariosPendentes lista={formulariosDaqui} />}
      {meusPedidos.length > 0 && <PedidosDeFrequencia lista={meusPedidos} coordenacao={false} />}
      {/* Decisão 183: só o que falta pagar vem antes da agenda; o histórico fica no fim. */}
      {temAberta && mensalidade}

      {/* Decisão 73: o que treina em cada dia, escrito pelo professor. */}
      {treino.length > 0 && (
        <section className="flex flex-col gap-2 rounded-[24px] border border-line bg-surface p-4" aria-label="Seu treino">
          <h2 className="text-[17px] font-bold">Seu treino</h2>
          <ul className="flex flex-col gap-1.5">
            {[...treino]
              .sort((a, b) => a.dia - b.dia)
              .map((t) => (
                <li key={t.dia} className="flex gap-3 text-[15px]">
                  <span className="w-20 shrink-0 font-bold">{DIAS.find((d) => d.valor === t.dia)?.nome}</span>
                  <span className="whitespace-pre-line text-ink-2">{t.texto}</span>
                </li>
              ))}
          </ul>
        </section>
      )}

      <SeletorDaAgenda permanente={permanente} semana={link(n)} fixa={`/aluno/estudio/${id}?ver=fixa${n ? `&semana=${n}` : ""}`} />

      {!permanente && (
      <nav className="flex items-center gap-2" aria-label="Semana">
        {n > 0 ? (
          <Link href={link(n - 1)} scroll={false} className="grid size-10 place-items-center rounded-full border border-line bg-surface font-bold" aria-label="Semana anterior">
            ‹
          </Link>
        ) : (
          <span className="size-10" />
        )}
        <h2 className="flex-1 text-center text-[17px] font-bold">
          {dataCurta(inicio)} a {dataCurta(fim)}
        </h2>
        {n < SEMANAS ? (
          <Link href={link(n + 1)} scroll={false} className="grid size-10 place-items-center rounded-full border border-line bg-surface font-bold" aria-label="Próxima semana">
            ›
          </Link>
        ) : (
          <span className="size-10" />
        )}
      </nav>
      )}

      <AgendaDoAlunoNoEstudio
        key={permanente ? "fixa" : "semana"}
        permanente={permanente}
        estudio={estudio}
        aulas={aulas}
        reposicoes={reposicoes}
        fila={fila.filter((f) => f.estudioId === id)}
        avisos={avisos.map((x) => x.aulaId)}
        inicio={inicio}
        hoje={hoje}
        agora={new Date().getTime()}
        abrir={typeof aula === "string" ? aula : undefined}
      />

      {!permanente && (
      <p className="text-[13px] text-ink-3">
        Reposição: só na mesma modalidade, com pelo menos {estudio.marcarH} h de antecedência, e vale {estudio.validadeDias === 0 ? "até o fim do mês" : `${estudio.validadeDias} dias`}. O professor é
        avisado na hora.
      </p>
      )}
      {!temAberta && mensalidade}
    </div>
  );
}
