import { FormulariosDoEstudio } from "@/components/estudio/FormulariosDoEstudio";
import { AtencaoAosAlunos } from "@/components/estudio/AtencaoAosAlunos";
import { ResumoDoMes } from "@/components/estudio/ResumoDoMes";
import { alunosEmAtencao, resumoDoMes } from "@/data/estudio-atencao";
import { ComunicadosDoEstudio } from "@/components/estudio/ComunicadosDoEstudio";
import { comunicadosDoEstudio } from "@/data/comunicados";
import { lerFormulariosDoEstudio } from "@/data/formularios-estudio";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AgendaDoEstudio } from "@/components/estudio/AgendaDoEstudio";
import { SemanaDoEstudio } from "@/components/estudio/SemanaDoEstudio";
import { MenuDaCoordenacao } from "@/components/estudio/MenuDaCoordenacao";
import { GestaoDoEstudio, type Aba } from "@/components/estudio/GestaoDoEstudio";
import { LETRAS } from "@/components/letras";
import { Carregando } from "@/components/Formulario";
import { souContaEmpresa } from "@/data/conta";
import { agendaPermanenteDoEstudio, aulasDoEstudio, lerDiasFechados, lerEstudio, lerFeriadosDoEstudio, salvarFeriadosDoEstudio } from "@/data/estudio";
import { DiasFechados } from "@/components/estudio/DiasFechados";
import { GrupoDeAjuste } from "@/components/estudio/GrupoDeAjuste";
import { FormFeriados } from "@/components/agenda/FormFeriados";
import { feriadosEntre } from "@/lib/feriados";
import { crescimentoDoEstudio, historicoDoEstudio, lerFinanceiroDoMes, pagamentosDosAlunos, previsaoDosProfessores, resumoDosProfessores } from "@/data/estudio-financeiro";
import { AusenciasDoEstudio } from "@/components/estudio/AusenciasDoEstudio";
import { ReposicoesAbertas } from "@/components/estudio/ReposicoesAbertas";
import { RegrasDosAlunos } from "@/components/estudio/RegrasDosAlunos";
import { ValorDaReposicao } from "@/components/estudio/ValorDaReposicao";
import { lerAntecedenciaParaMarcar } from "@/data/aluno-estudio";
import { ausenciasDoEstudio, lerConfigReposicao, reposicoesAbertas } from "@/data/reposicao";
import { exigirPersonal } from "@/data/exigir-personal";
import { diaDaSemana, emBrasilia, instante, somarDias } from "@/lib/expediente";

const ABAS: Aba[] = ["agenda", "turmas", "equipe", "alunos", "financeiro", "ajustes", "formularios"];

export const metadata: Metadata = {
  title: "Coordenação do estúdio",
};

export default function PaginaEstudio({ params, searchParams }: PageProps<"/estudio/[estudio]">) {
  return (
    <div className={`area-nova painel-estudio ${LETRAS} w-full lg:pl-60`}>
      <Suspense fallback={<Carregando />}>
        <Conteudo params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Conteudo({
  params,
  searchParams,
}: {
  params: PageProps<"/estudio/[estudio]">["params"];
  searchParams: PageProps<"/estudio/[estudio]">["searchParams"];
}) {
  const { estudio: id } = await params;
  const { aba, mes, dia, semana, cadastrar, ver } = await searchParams;
  await exigirPersonal(`/estudio/${id}`);
  const [estudio, empresa] = await Promise.all([lerEstudio(id), souContaEmpresa()]);
  if (!estudio || estudio.papel !== "coordenacao") notFound();
  const qual = ABAS.find((a) => a === aba && a !== "turmas") ?? "agenda";
  const hoje = emBrasilia(new Date().toISOString()).data;
  const mesEscolhido = typeof mes === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(mes) ? mes : hoje.slice(0, 7);
  const abertos = Object.keys(estudio.config.funcionamento).map(Number);
  const financeiro =
    qual === "financeiro"
      ? await Promise.all([
          lerFinanceiroDoMes(estudio.id, `${mesEscolhido}-01`),
          historicoDoEstudio(estudio.id, mesEscolhido),
          crescimentoDoEstudio(estudio.id, hoje.slice(0, 7)),
          previsaoDosProfessores(estudio.id, `${mesEscolhido}-01`),
        ]).then(([dados, historico, crescimento, previsao]) => ({ mes: mesEscolhido, hoje, dados, historico, crescimento, previsao }))
      : undefined;
  const pagamentos = qual === "alunos" && estudio.config.tipo === "estudio" ? await pagamentosDosAlunos(estudio.id, hoje) : undefined;
  const professores = qual === "equipe" ? await resumoDosProfessores(estudio.id, hoje, abertos.length ? abertos : null) : undefined;
  return (
    <>
      <MenuDaCoordenacao estudioId={estudio.id} nome={estudio.nome} aba={qual} empresa={empresa} />
      {/* A agenda usa a largura toda (uma coluna por profissional); as outras abas ficam centradas. */}
      <main className={`mx-auto flex w-full flex-col gap-4 px-[18px] pt-4 pb-28 lg:px-8 lg:pt-6 lg:pb-12 ${qual === "agenda" ? "" : "max-w-6xl"}`}>
        {qual === "formularios" ? (
          <FormulariosDoEstudio
            estudioId={estudio.id}
            estudio={estudio.nome}
            formularios={await lerFormulariosDoEstudio(estudio.id)}
            alunos={estudio.alunos.map((a) => ({ id: a.id, nome: a.nome })).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))}
          />
        ) : (
        <>
        <GestaoDoEstudio
          estudio={estudio}
          aba={qual}
          // Decisão 101: quem precisa de atenção (aba Alunos) e o resumo do mês (aba Financeiro).
          resumo={
            qual === "alunos" ? (
              <>
          <AtencaoAosAlunos estudio={estudio.nome} alunos={await alunosEmAtencao(estudio.id)} />
          <ComunicadosDoEstudio
            estudioId={estudio.id}
            estudio={estudio.nome}
            alunos={estudio.alunos.map((a) => ({ id: a.id, nome: a.nome })).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))}
            enviados={await comunicadosDoEstudio(estudio.id)}
          />
              </>
            ) : qual === "financeiro" ? (
              <ResumoDoMesDaAba estudioId={estudio.id} mes={mesEscolhido} />
            ) : undefined
          }
          financeiro={financeiro}
          pagamentos={pagamentos}
          professores={professores}
          hoje={hoje}
          cadastrar={typeof cadastrar === "string" ? cadastrar : undefined}
          agenda={qual === "agenda" ? await agendaDaAba(estudio, hoje, dia, semana, ver === "fixa") : undefined}
          complemento={await complementoDaAba(estudio, qual)}
          urgente={qual === "agenda" || qual === "equipe" ? <ReposicoesAbertas reposicoes={await reposicoesAbertas(estudio.id)} podeAssumir={false} /> : undefined}
        />
        </>
        )}
      </main>
    </>
  );
}

/** Dias fechados (Agenda); férias e faltas e reposições (Agenda e Equipe); feriados e valor da reposição (Ajustes). */
async function ResumoDoMesDaAba({ estudioId, mes }: { estudioId: string; mes: string }) {
  const resumo = await resumoDoMes(estudioId, mes);
  return resumo ? <ResumoDoMes mes={mes} resumo={resumo} /> : null;
}

async function complementoDaAba(estudio: NonNullable<Awaited<ReturnType<typeof lerEstudio>>>, aba: Aba) {
  if (aba === "ajustes") {
    const hoje = emBrasilia(new Date().toISOString()).data;
    const [config, marcarH, feriados] = await Promise.all([
      lerConfigReposicao(estudio.id),
      lerAntecedenciaParaMarcar(estudio.id),
      lerFeriadosDoEstudio(estudio.id),
    ]);
    return (
      <>
        <GrupoDeAjuste titulo="Feriados" resumo="Quais o estúdio trabalha">
        <section className="flex flex-col gap-3 rounded-[24px] border border-line bg-surface p-4" aria-label="Feriados">
          <h2 className="font-bold">Feriados</h2>
          <FormFeriados
            inicial={feriados}
            feriados={feriadosEntre(hoje, somarDias(hoje, 365))}
            salvar={salvarFeriadosDoEstudio.bind(null, estudio.id)}
            estudio
          />
        </section>
        </GrupoDeAjuste>
        <GrupoDeAjuste titulo="Faltas e reposições" resumo={`Avisar até ${estudio.antecedenciaFaltaH} h antes · reposição vale ${estudio.validadeReposicaoDias ? `${estudio.validadeReposicaoDias} dias` : "até o fim do mês"}`}>
        <RegrasDosAlunos estudioId={estudio.id} faltaH={estudio.antecedenciaFaltaH} marcarH={marcarH} validadeDias={estudio.validadeReposicaoDias} />
        </GrupoDeAjuste>
        <GrupoDeAjuste titulo="Aula de substituição" resumo="Quanto o professor recebe">
        <ValorDaReposicao estudioId={estudio.id} config={config} />
        </GrupoDeAjuste>
      </>
    );
  }
  if (aba !== "agenda" && aba !== "equipe") return null;
  const hoje = emBrasilia(new Date().toISOString()).data;
  // Fechar o estúdio num dia é coisa do dia a dia: fica na Agenda (Ajustes é para o padrão).
  const [ausencias, fechados] = await Promise.all([
    ausenciasDoEstudio(estudio.id),
    aba === "agenda" ? lerDiasFechados(estudio.id, hoje) : Promise.resolve(null),
  ]);
  return (
    <>
      {fechados && <DiasFechados estudioId={estudio.id} hoje={hoje} dias={fechados} />}
      <AusenciasDoEstudio
        estudioId={estudio.id}
        estudioNome={estudio.nome}
        equipe={estudio.equipe.map((m) => ({ personalId: m.personalId, nome: m.nome }))}
        ausencias={ausencias}
      />
    </>
  );
}

const dataValida = (d: string | string[] | undefined): d is string => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d));

/**
 * Agenda da coordenação (decisão 64): por padrão a semana inteira, com a cor de cada professor;
 * tocando num dia, a agenda do dia com uma coluna por profissional.
 */
async function agendaDaAba(
  estudio: NonNullable<Awaited<ReturnType<typeof lerEstudio>>>,
  hoje: string,
  dia: string | string[] | undefined,
  semana: string | string[] | undefined,
  permanente: boolean,
) {
  if (!dataValida(dia)) {
    const base = dataValida(semana) ? semana : hoje;
    const segunda = somarDias(base, -diaDaSemana(base)); // início da semana: domingo
    // Decisão 174: a agenda permanente, com os horários fixos de toda semana.
    if (permanente)
      return <SemanaDoEstudio key="fixa" estudio={estudio} aulas={await agendaPermanenteDoEstudio(estudio, segunda)} segunda={segunda} hoje={hoje} permanente />;
    const aulas = await aulasDoEstudio(estudio.id, instante(segunda, 0).toISOString(), instante(somarDias(segunda, 7), 0).toISOString());
    return <SemanaDoEstudio key={segunda} estudio={estudio} aulas={aulas} segunda={segunda} hoje={hoje} />;
  }
  const data = dia;
  const aulas = await aulasDoEstudio(estudio.id, instante(data, 0).toISOString(), instante(somarDias(data, 1), 0).toISOString());
  return <AgendaDoEstudio key={data} estudio={estudio} aulas={aulas} dia={data} hoje={hoje} />;
}
