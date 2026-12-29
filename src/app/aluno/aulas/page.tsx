import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AulasDoAluno } from "@/components/aluno/AulasDoAluno";
import { TopoDoAluno } from "@/components/aluno/TopoDoAluno";
import { Carregando } from "@/components/Formulario";
import { Icone } from "@/components/Icone";
import { regrasParaAluno } from "@/data/aluno-aulas";
import { ReposicoesGuardadas } from "@/components/ReposicoesGuardadas";
import { reposicoesDoVinculo } from "@/data/aulas";
import { listarMeusPersonais } from "@/data/convites";
import { agendaDoAlunoNoEstudio, meusEstudiosComoAluno } from "@/data/aluno-estudio";
import { agoraEmBrasilia, curtoDoDia, dataCurta, diaDaSemana, emBrasilia, somarDias } from "@/lib/expediente";
import { exigirAluno } from "@/data/exigir-aluno";
import { lerMatricula, matriculasSuspensas, pedidosRecusadosDoAluno, proximasAulasDoAluno } from "@/data/matriculas";
import { resumoDaModalidade, resumoDosHorarios } from "@/lib/matricula";

export const metadata: Metadata = {
  title: "Minhas aulas",
};

export default function PaginaAulasDoAluno() {
  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col lg:max-w-5xl">
      <TopoDoAluno titulo="Aulas" />
      <Suspense fallback={<Carregando />}>
        <Conteudo />
      </Suspense>
    </div>
  );
}

// Aba "Aulas" do aluno: as próximas aulas com cada personal, com cancelar, remarcar e reposição.
async function Conteudo() {
  await exigirAluno("/aluno/aulas");
  const hoje = agoraEmBrasilia().data;
  const [personais, suspensas, estudios] = await Promise.all([listarMeusPersonais(), matriculasSuspensas(), meusEstudiosComoAluno()]);
  // Decisão 183: as aulas do estúdio nos próximos 7 dias, junto das do personal.
  const noEstudio = await Promise.all(
    estudios.map(async (e) => ({
      e,
      aulas: (await agendaDoAlunoNoEstudio(e.id, hoje, somarDias(hoje, 6))).filter((a) => a.minha && !a.cancelada && Date.parse(a.inicio) > new Date().getTime()),
    })),
  );
  const blocos = await Promise.all(
    personais.map(async (p) => {
      const [matricula, aulas, { disponiveis: reposicoes, guardadas }, regras, recusados] = await Promise.all([
        lerMatricula(p.vinculoId),
        proximasAulasDoAluno(p.vinculoId),
        reposicoesDoVinculo(p.vinculoId),
        regrasParaAluno(p.vinculoId),
        pedidosRecusadosDoAluno(p.vinculoId),
      ]);
      return { p, matricula, aulas, reposicoes, guardadas, regras, recusados };
    }),
  );
  const agora = new Date().toISOString();

  return (
    <div className="flex flex-col gap-4 px-[18px] pt-5 pb-28 lg:grid lg:grid-cols-2 lg:items-start lg:gap-5 lg:px-8 lg:pt-8 lg:pb-12 lg:[&>:only-child]:col-span-2">
      {blocos.length === 0 && estudios.length === 0 && (
        <p className="rounded-[24px] border border-dashed border-line p-4 text-[15px] text-ink-3">
          Você ainda não treina com nenhum personal pelo P-Bell. Peça o link de convite ao seu personal.
        </p>
      )}
      {blocos.map(({ p, matricula, aulas, reposicoes, guardadas, regras, recusados }) => {
        const primeiro = p.nome.split(" ")[0];
        return (
          <section key={p.vinculoId} className="flex flex-col gap-3 rounded-[24px] border border-line bg-surface p-4" aria-label={`Aulas com ${primeiro}`}>
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <h2 className="letra text-[30px] leading-none">Com {primeiro}</h2>
                <p className="text-[15px] text-ink-3">
                  {matricula
                    ? matricula.modalidade === "online"
                      ? resumoDaModalidade(matricula)
                      : resumoDosHorarios(matricula.horarios, matricula.intervaloSemanas)
                    : "Sem horários fixos ainda"}
                </p>
              </div>
              <Link href={`/aluno/personal/${p.vinculoId}`} className="text-[15px] font-semibold text-brand">
                Detalhes ›
              </Link>
            </div>
            {!suspensas[p.vinculoId] && <ReposicoesGuardadas lista={guardadas} />}
            {suspensas[p.vinculoId] ? (
              <Link
                href="/aluno/pagamentos"
                className="flex items-center gap-2 rounded-[16px] border-2 border-bad bg-bad/5 p-3 text-[15px] text-bad"
              >
                <Icone nome="cadeado" className="size-5 shrink-0" />
                <span>
                  <strong>Matrícula suspensa.</strong> Pague a mensalidade para voltar a cancelar, remarcar e marcar aulas.
                </span>
              </Link>
            ) : aulas.length > 0 || reposicoes.length > 0 || recusados.length > 0 ? (
              <AulasDoAluno
                vinculoId={p.vinculoId}
                nomePersonal={p.nome}
                aulas={aulas.map((a) => ({
                  id: a.id,
                  inicio: a.inicio,
                  local: a.local,
                  origem: a.origem,
                  situacao: a.situacao,
                  propostaPor: a.propostaPor,
                  aulaOriginalId: a.aulaOriginalId,
                }))}
                recusados={recusados}
                reposicoes={reposicoes.map((r) => r.validoAte)}
                regras={regras}
                agora={agora}
              />
            ) : (
              <p className="text-[15px] text-ink-3">Nenhuma aula marcada. Quando {primeiro} marcar, elas aparecem aqui.</p>
            )}
          </section>
        );
      })}
      {noEstudio.map(({ e, aulas }) => (
        <section key={e.id} className="flex flex-col gap-2 rounded-[24px] border border-line bg-surface p-4" aria-label={`Aulas em ${e.nome}`}>
          <div className="flex items-start gap-2">
            <h2 className="letra min-w-0 flex-1 text-[30px] leading-none">{e.nome}</h2>
            <Link href={`/aluno/estudio/${e.id}`} className="flex min-h-11 items-center text-[15px] font-semibold text-brand">
              Ver agenda ›
            </Link>
          </div>
          {aulas.length === 0 ? (
            <p className="text-[15px] text-ink-3">Nenhuma aula sua nos próximos 7 dias.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-line">
              {aulas.map((a) => {
                const { data, hora } = emBrasilia(a.inicio);
                return (
                  <li key={a.id} className="flex items-center gap-2 py-2.5 text-[15px]">
                    <span className="flex-1">
                      <span className="text-ink-2">
                        {curtoDoDia(diaDaSemana(data))} {dataCurta(data)}
                      </span>{" "}
                      <b className="tabular-nums">{hora}</b> · {a.modalidade}
                      {a.minha === "reposicao" && <span className="text-ink-3"> · reposição</span>}
                    </span>
                    {a.aviseiFalta ? (
                      <span className="text-ink-3">Falta avisada</span>
                    ) : (
                      <Link href={`/aluno/estudio/${e.id}?aula=${a.id}`} className="flex min-h-11 items-center rounded-full border border-line px-3 font-bold">
                        Avisar falta
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}
