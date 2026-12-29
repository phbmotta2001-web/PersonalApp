import Link from "next/link";
import { Alunos, type DetalheDoAluno, type FiltroAluno } from "@/components/agenda/Alunos";
import { TopoDaArea } from "@/components/TopoDaArea";
import { Icone } from "@/components/Icone";
import { listarMeusAlunos } from "@/data/convites";
import { alunosComAtraso } from "@/data/cobrancas";
import { alunosDasMinhasTurmas } from "@/data/estudio";
import { exigirPersonal } from "@/data/exigir-personal";
import { matriculasAtivasPorAluno, matriculasSuspensas } from "@/data/matriculas";
import { alunosEmPausa } from "@/data/pausas";
import { agoraEmBrasilia } from "@/lib/expediente";
import { resumoDaModalidade, resumoDosHorarios } from "@/lib/matricula";
import { origemDoSite } from "@/lib/supabase/servidor";

const dataBr = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

/** Lista de alunos (busca, filtros, etiquetas): coluna da esquerda no computador. */
export async function ListaDeAlunos() {
  await exigirPersonal("/agenda/alunos");
  const hoje = agoraEmBrasilia().data;
  const [todos, origem, comAtraso, suspensas, matriculas, pausas, doEstudio] = await Promise.all([
    listarMeusAlunos(),
    origemDoSite(),
    alunosComAtraso(hoje),
    matriculasSuspensas(),
    matriculasAtivasPorAluno(),
    alunosEmPausa(hoje),
    alunosDasMinhasTurmas(),
  ]);

  // Decisão 183: em ordem alfabética (antes, do mais novo para o mais antigo).
  const alunos = [...todos].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  // Uma etiqueta por aluno, na ordem do que mais pede atenção.
  const detalhes: Record<string, DetalheDoAluno> = {};
  let online = 0;
  for (const a of alunos.filter((x) => x.situacao === "ativo")) {
    const m = matriculas[a.vinculoId];
    const atrasado = comAtraso.includes(a.vinculoId);
    const pausa = pausas[a.vinculoId];
    const ehOnline = m?.modalidade === "online" || m?.modalidade === "hibrido";
    if (ehOnline) online++;
    const filtros: FiltroAluno[] = [];
    if (atrasado) filtros.push("atrasados");
    if (ehOnline) filtros.push("online");
    if (a.semConta) filtros.push("sem_app");
    if (pausa) filtros.push("pausa");
    if (!m) filtros.push("sem_aulas");

    const subtitulo = pausa
      ? `Em pausa até ${dataBr(pausa)}`
      : !m
        ? "Sem matrícula · toque para criar"
        : m.modalidade === "online"
          ? resumoDaModalidade(m)
          : `${resumoDosHorarios(m.horarios, m.intervaloSemanas)}${m.modalidade === "hibrido" ? " · híbrido" : ""}`;
    const etiqueta: DetalheDoAluno["etiqueta"] = suspensas[a.vinculoId]
      ? { texto: "suspensa", tom: "bad" }
      : atrasado
        ? { texto: "atrasado", tom: "bad" }
        : pausa
          ? { texto: "pausa", tom: "info" }
          : a.semConta
            ? { texto: a.menor ? "menor · sem app" : "sem app", tom: "neu" }
            : ehOnline
              ? { texto: m?.modalidade === "hibrido" ? "híbrido" : "online", tom: "info" }
              : !m
                ? { texto: "sem matrícula", tom: "gold" }
                : { texto: "em dia", tom: "ok" };
    detalhes[a.vinculoId] = {
      subtitulo: a.semConta && a.menor && a.responsavelNome ? `${subtitulo} · resp. ${a.responsavelNome.split(" ")[0]}` : subtitulo,
      etiqueta,
      filtros,
      atrasado,
    };
  }

  return (
    <>
      <TopoDaArea titulo="Alunos">
      {online > 0 && (
        <Link href="/agenda/online" className="flex min-h-11 items-center gap-2 self-start rounded-full bg-surface px-3.5 text-[15px] font-bold lg:hidden">
          <Icone nome="conversa" className="size-4" /> Acompanhamento online e check-ins ›
        </Link>
      )}
      </TopoDaArea>
      {/* Alunos das turmas dele em cada estúdio: uma opção com o nome do estúdio nos filtros (decisão 121). */}
      <Alunos alunos={alunos} origem={origem} detalhes={detalhes} estudios={doEstudio} />
    </>
  );
}
