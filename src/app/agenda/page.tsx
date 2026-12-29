import type { Metadata } from "next";
import { Odometro } from "@/components/Odometro";
import Link from "next/link";
import { Suspense } from "react";
import { AtivarNotificacoes } from "@/components/AtivarNotificacoes";
import { Carregando } from "@/components/Formulario";
import { Avatar, corPorId } from "@/components/Avatar";
import { MinhaFoto } from "@/components/perfil/MinhaFoto";
import { Icone, type NomeIcone } from "@/components/Icone";
import { AulaEmAndamento } from "@/components/estudio/AulaEmAndamento";
import { EstudioNoInicio } from "@/components/estudio/EstudioNoInicio";
import { InicioDoSoEstudio } from "@/components/estudio/InicioDoSoEstudio";
import { TopoDaArea } from "@/components/TopoDaArea";
import { InstalarApp } from "@/components/InstalarApp";
import { PainelDaAula, type DadosDoPainel } from "@/components/PainelDaAula";
import { AtualizarNaHora } from "@/components/AtualizarNaHora";
import { avaliacoesDoVinculo } from "@/data/avaliacoes";
import { lerFichaDoAluno } from "@/data/convites";
import { doresParaVer, pedidosDeAlteracaoTreino, relatoriosDoMes, treinoCompleto, treinoDaAula, treinoDoVinculo } from "@/data/treino";
import { mesAnterior, nomeDoMes as nomeDoMesDoRelatorio } from "@/lib/relatorio";
import { IniciarTreino, JaViDor, NaoEnviarRelatorio, ResolverAlteracao } from "@/components/ControlesDoTreino";
import { treinoDoDiaDaSemana } from "@/lib/treino";
import { rotuloNivel } from "@/lib/aluno";
import { aulasParaDecidir, pedidosPendentes, reposicoesPorAluno } from "@/data/aulas";
import { contarAvisosNaoLidos } from "@/data/avisos";
import { financeiroDoMes, listarCobrancas } from "@/data/cobrancas";
import { aniversariantesDoMes, listarMeusAlunos } from "@/data/convites";
import { aulasDeTurmaParaMim, experimentaisConcluidas, lerAulaParaChamada, meusEstudios, type AulaDeTurma } from "@/data/estudio";
import { ExperimentaisConcluidas } from "@/components/estudio/ExperimentaisConcluidas";
import { PedidosDeFrequencia } from "@/components/estudio/PedidosDeFrequencia";
import { ReposicoesAbertas } from "@/components/estudio/ReposicoesAbertas";
import { reposicoesParaMim } from "@/data/reposicao";
import { pedidosDeFrequencia } from "@/data/aluno-estudio";
import { DiasDaSemana } from "@/components/agenda/DiasDaSemana";
import { exigirPersonal } from "@/data/exigir-personal";
import { lerExpediente, listarBloqueios } from "@/data/expediente";
import { ROTULO_ORIGEM, SITUACOES_QUE_OCUPAM, type OrigemAula, type SituacaoAula } from "@/lib/aula";
import { feriadoDoDia } from "@/lib/feriados";
import { soNoEstudio } from "@/data/so-estudio";
import { listarAulas, matriculasAtivasPorAluno, matriculasSuspensas } from "@/data/matriculas";
import { linkWhatsapp } from "@/lib/convite";
import { situacaoDaCobranca } from "@/lib/cobranca";
import { agoraEmBrasilia, curtoDoDia, dataCurta, diaDaSemana, emBrasilia, horariosLivres, instante, nomeDoDia, somarDias } from "@/lib/expediente";
import { centavosParaReais, textoDaAula } from "@/lib/matricula";

export const metadata: Metadata = {
  title: "Início",
};

export default function PaginaInicio() {
  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col lg:max-w-[1200px]">
      <Suspense fallback={<Carregando />}>
        <Conteudo />
      </Suspense>
    </div>
  );
}

// Aba "Início" do personal (redesign "Foco no hoje", 22/10/2026): primeiro a próxima
// aula, depois o resto do dia, o que precisa de você e o dinheiro do mês.
async function Conteudo() {
  const personal = await exigirPersonal("/agenda");
  const hoje = agoraEmBrasilia().data;
  const agora = new Date();
  if (await soNoEstudio()) {
    const estudiosDoProfissional = await meusEstudios();
    const [turmasDeHoje, concluidas, pedidosDeTurma, substituicoes] = await Promise.all([
      aulasDeTurmaParaMim(instante(hoje, 0).toISOString(), instante(somarDias(hoje, 1), 0).toISOString()),
      experimentaisConcluidas(),
      pedidosDeFrequencia(),
      reposicoesParaMim(estudiosDoProfissional.map((e) => e.id)),
    ]);
    const paraDecidir = pedidosDeTurma.filter((p) => !p.meu);
    const emAndamento = await aulaEmAndamento(turmasDeHoje, agora);
    return (
      <InicioDoSoEstudio
        nome={personal.nomeCompleto}
        estudios={estudiosDoProfissional}
        aulasHoje={turmasDeHoje}
        agora={agora}
        emAndamento={emAndamento && <AulaEmAndamento key={emAndamento.id} aula={emAndamento} aulasDoDia={turmasDoDia(turmasDeHoje, emAndamento.estudioId)} />}
        experimentais={
          <>
            <ReposicoesAbertas reposicoes={substituicoes} />
            {paraDecidir.length > 0 && <PedidosDeFrequencia lista={paraDecidir} coordenacao />}
            {concluidas.length > 0 && <ExperimentaisConcluidas lista={concluidas} />}
          </>
        }
        semana={
          <Suspense fallback={null}>
            <EstaSemana hoje={hoje} soAulas />
          </Suspense>
        }
      />
    );
  }
  const [naoLidos, pedidos, aulas, financeiro, cobrancas, aniversarios, suspensas, alunos, decidir, reposicoes, estudios, turmasHoje, matriculas] = await Promise.all([
    contarAvisosNaoLidos(),
    pedidosPendentes(),
    listarAulas(new Date(agora.getTime() - FOLGA_DA_AULA).toISOString(), new Date(agora.getTime() + 7 * 86_400_000).toISOString()),
    financeiroDoMes(hoje),
    listarCobrancas(),
    aniversariantesDoMes(hoje),
    matriculasSuspensas(),
    listarMeusAlunos(),
    aulasParaDecidir(),
    reposicoesPorAluno(),
    meusEstudios(),
    aulasDeTurmaParaMim(instante(hoje, 0).toISOString(), instante(somarDias(hoje, 1), 0).toISOString()),
    matriculasAtivasPorAluno(),
  ]);
  // Decisão 117: nos 7 primeiros dias do mês, os relatórios do mês que acabou ainda não enviados.
  const mesDoRelatorio = mesAnterior(hoje.slice(0, 7));
  const inicioDoMes = Number(hoje.slice(8, 10)) <= 7;
  const [concluidas, pedidosDeTurma, relatorios, alteracoes, dores, substituicoes] = await Promise.all([
    experimentaisConcluidas(),
    pedidosDeFrequencia(),
    inicioDoMes ? relatoriosDoMes(mesDoRelatorio) : Promise.resolve([]),
    pedidosDeAlteracaoTreino(),
    doresParaVer(),
    reposicoesParaMim(estudios.map((e) => e.id)),
  ]);
  // Decisão 133: um aviso por aluno, cada um com "Não enviar" (o relatório continua na tela dos relatórios).
  const relatoriosParaEnviar = relatorios.filter((r) => r.aulas > 0 && !r.enviadoEm && !r.naoEnviar);
  const relatoriosPorEnviar = relatoriosParaEnviar.length;
  const paraDecidir = pedidosDeTurma.filter((p) => !p.meu);
  // Decisão 88: aluno que aceitou o convite nos últimos 30 dias e ainda não está na agenda.
  const recemChegados = alunos.filter(
    (a) => a.situacao === "ativo" && a.aceitoEm && agora.getTime() - Date.parse(a.aceitoEm) < 30 * 86_400_000 && !matriculas[a.vinculoId],
  );
  const emAndamento = await aulaEmAndamento(turmasHoje, agora);
  // Decisão 131: a aula fica aberta até meia hora depois do fim (ou até o personal finalizar).
  const vindouras = aulas.filter(
    (a) => (a.situacao === "agendada" || a.situacao === "confirmada") && Date.parse(a.fim) + FOLGA_DA_AULA > agora.getTime() && !a.treinoEncerrado,
  );
  // Decisão 113: a aula particular que está acontecendo agora vira um painel grande no alto,
  // com o perfil do aluno e o treino do dia; o cartão "próxima aula" passa para a seguinte.
  // Decisão 117: o personal pode começar o treino antes da hora.
  // Decisão 131: quando a aula seguinte começa, ela entra no lugar da que passou do horário.
  const comecadas = vindouras.filter((a) => Date.parse(a.inicio) <= agora.getTime() || a.treinoIniciado);
  const aoVivo = comecadas.find((a) => Date.parse(a.fim) > agora.getTime()) ?? comecadas.at(-1);
  const painel = aoVivo ? await painelDaAula(aoVivo) : null;
  const seguintes = vindouras.filter((a) => !comecadas.includes(a));
  // Decisão 118: o cartão grande mostra só a próxima aula de hoje; sem mais aulas hoje, "bom descanso".
  // Decisão 183: as turmas do estúdio entram na conta do dia; a que vem antes ocupa o cartão grande.
  const turmasDepois = turmasHoje.filter((t) => !t.cancelada && Date.parse(t.inicio) > agora.getTime());
  const particular = seguintes[0] && emBrasilia(seguintes[0].inicio).data === hoje ? seguintes[0] : undefined;
  const turma = turmasDepois[0] && (!particular || Date.parse(turmasDepois[0].inicio) < Date.parse(particular.inicio)) ? turmasDepois[0] : undefined;
  const proxima = turma ? undefined : particular;
  const resto = proxima ? seguintes.slice(1) : seguintes;
  // Decisão 114: o que será trabalhado na próxima aula ("próximo treino").
  const focoDaProxima = proxima?.vinculoId
    ? ((await treinoDoVinculo(proxima.vinculoId))[diaDaSemana(emBrasilia(proxima.inicio).data)] ?? null)
    : null;
  // Decisão 117: aula particular com aluno que começa em até 2 horas pode começar antes.
  const podeIniciar = !!proxima?.vinculoId && Date.parse(proxima.inicio) - agora.getTime() < 2 * 3_600_000;
  const deHoje = resto.filter((a) => emBrasilia(a.inicio).data === hoje);
  const aulasHoje =
    vindouras.filter((a) => emBrasilia(a.inicio).data === hoje).length + turmasHoje.filter((t) => !t.cancelada && Date.parse(t.fim) > agora.getTime()).length;
  // Embaixo: só o resto de hoje (decisão 154; antes também as dos dias seguintes).
  const depois = [
    ...deHoje.map((a) => ({ id: a.id, inicio: a.inicio, href: `/agenda/aula/${a.id}`, nome: a.nome, detalhe: a.local, cor: corPorId(a.vinculoId ?? a.id), estudio: false })),
    ...turmasDepois
      .filter((t) => t.id !== turma?.id)
      .map((t) => ({ id: t.id, inicio: t.inicio, href: `/agenda/turma/${t.id}`, nome: t.modalidade, detalhe: t.turno ? `${t.estudioNome} · turno` : `${t.estudioNome} · ${t.alunos} de ${t.vagas} alunos`, cor: "av6" as const, estudio: true })),
  ].sort((x, y) => Date.parse(x.inicio) - Date.parse(y.inicio));
  const avisaram = cobrancas.filter((c) => c.situacao === "aberta" && c.alunoAvisouEm);
  const atrasadas = cobrancas.filter((c) => c.situacao === "aberta" && !c.alunoAvisouEm && situacaoDaCobranca(c, hoje) === "atrasada");
  const nomeDoMes = new Date(`${hoje}T12:00:00Z`).toLocaleDateString("pt-BR", { month: "short", timeZone: "UTC" }).replace(".", "");
  const whatsappDe = (vinculo: string | null) => alunos.find((a) => a.vinculoId === vinculo)?.whatsapp ?? null;
  // Reposições que o aluno ainda não marcou (decisão de 28/10/2026): o personal lembra o aluno antes
  // que vençam, senão vira pedido de desconto ou é esquecida. A que vence primeiro vem em cima.
  const pendentes = Object.entries(reposicoes)
    .map(([vinculoId, lista]) => ({
      vinculoId,
      quantas: lista.length,
      venceEm: lista.map((c) => c.validoAte).sort()[0],
      // Os dias das aulas perdidas que geraram as reposições, do mais antigo ao mais novo.
      perdidas: lista.flatMap((c) => c.aulaPerdida ?? []).sort().map(diaCurto),
      aluno: alunos.find((a) => a.vinculoId === vinculoId),
    }))
    .filter((p) => p.quantas > 0 && p.aluno && p.aluno.situacao === "ativo")
    .sort((x, y) => x.venceEm.localeCompare(y.venceEm));
  const aniversariosProximos = aniversarios.filter((a) => a.dia >= Number(hoje.slice(8, 10)));

  // "Agora", "em 25 min", "hoje às 18:00", "amanhã às 07:00", "qui, 23/10 às 07:00"
  const quando = (inicio: string, fim: string) => {
    const ms = Date.parse(inicio) - agora.getTime();
    if (ms <= 0 && Date.parse(fim) > agora.getTime()) return "Acontecendo agora";
    if (ms < 2 * 3_600_000) return `Começa em ${Math.max(1, Math.round(ms / 60_000))} min`;
    const d = emBrasilia(inicio);
    if (d.data === hoje) return `Hoje às ${d.hora}`;
    if (d.data === somarDias(hoje, 1)) return `Amanhã às ${d.hora}`;
    return textoDaAula(inicio, null);
  };

  const temPendencia = dores.length + alteracoes.length + pedidos.length + decidir.length + avisaram.length + atrasadas.length + recemChegados.length + relatoriosPorEnviar > 0;
  const precisaDeVoce = (
      <section className={`${temPendencia ? "bg-gold-soft" : "order-1 border border-line bg-surface lg:order-none"} flex flex-col gap-1 rounded-[24px] p-4`} aria-label="Precisa de você">
        <h2 className={`flex items-center gap-2 pb-2 text-[17px] font-bold ${temPendencia ? "text-gold" : ""}`}>
          {temPendencia && <Icone nome="sino" className="size-[18px]" />}
          Precisa de você
        </h2>
        {!temPendencia ? (
          <p className="flex items-center gap-2 pb-1 text-[15px] text-ok">
            <Icone nome="certo" className="size-4" /> Tudo em dia por aqui.
          </p>
        ) : (
          <ul className="flex flex-col gap-1.5 lg:grid lg:grid-cols-2">
            {recemChegados.map((a) => (
              <Pendencia key={a.vinculoId} href={`/agenda/alunos/${a.vinculoId}/matricula`} icone="calendario" tom="text-brand">
                {a.semConta ? (
                  <>
                    Inclua <strong>{a.nome.split(" ")[0]}</strong> na sua agenda
                  </>
                ) : (
                  <>
                    <strong>{a.nome.split(" ")[0]}</strong> completou o cadastro: inclua na sua agenda
                  </>
                )}
              </Pendencia>
            ))}
            {/* Decisão 155: o aluno sentiu dor no treino; sai quando o personal marca "Já vi". */}
            {dores.map((d) => (
              <Pendencia key={d.id} href={`/agenda/alunos/${d.vinculoId}?aba=treinos`} icone="escudo" tom="text-bad" extra={<JaViDor respostaId={d.id} />}>
                <strong>{d.aluno}</strong> sentiu dor no treino: “{d.dor}”
              </Pendencia>
            ))}
            {/* Decisão 150: o aluno pediu alteração no treino; sai quando o personal marca "Já resolvi". */}
            {alteracoes.map((p) => (
              <Pendencia
                key={`${p.vinculoId}:${p.treino}`}
                href={`/agenda/alunos/${p.vinculoId}/treino/${p.treino}`}
                icone="estrela"
                tom="text-brand"
                extra={<ResolverAlteracao vinculoId={p.vinculoId} treino={p.treino} />}
              >
                <strong>{p.aluno}</strong> pediu alteração no {p.nome}
                {p.texto ? `: “${p.texto}”` : ""}
              </Pendencia>
            ))}
            {pedidos.map((p) => (
              <Pendencia key={p.id} href={`/agenda/aula/${p.id}`} icone="calendario" tom="text-gold">
                <strong>{p.nome.split(" ")[0]}</strong> {p.remarcacao ? "quer remarcar para" : "pediu reposição em"}{" "}
                {textoDaAula(p.inicio, null)}
              </Pendencia>
            ))}
            {decidir.map((a) => (
              <Pendencia key={a.id} href={`/agenda/aula/${a.id}`} icone="calendario" tom="text-bad">
                <strong>{a.nome.split(" ")[0]}</strong> não aceitou remarcar a aula de {textoDaAula(a.inicio, null)}: cancelar ou manter?
              </Pendencia>
            ))}
            {avisaram.map((c) => (
              <Pendencia key={c.id} href="/agenda/financeiro" icone="certo" tom="text-ok">
                <strong>{c.nome.split(" ")[0]}</strong> avisou que pagou {centavosParaReais(c.valorCentavos)}: confirme o recebimento em Financeiro
              </Pendencia>
            ))}
            {relatoriosParaEnviar.slice(0, 3).map((r) => (
              <Pendencia
                key={r.vinculoId}
                href={`/agenda/alunos/${r.vinculoId}/relatorio?mes=${mesDoRelatorio}`}
                icone="estrela"
                tom="text-brand"
                extra={<NaoEnviarRelatorio vinculoId={r.vinculoId} mes={mesDoRelatorio} />}
              >
                Relatório de {nomeDoMesDoRelatorio(mesDoRelatorio, true)} de{" "}
                <strong>{(alunos.find((a) => a.vinculoId === r.vinculoId)?.nome ?? "aluno").split(" ")[0]}</strong>: ver e enviar
              </Pendencia>
            ))}
            {relatoriosPorEnviar > 3 && (
              <Pendencia href={`/agenda/relatorios?mes=${mesDoRelatorio}`} icone="estrela" tom="text-brand">
                e mais {relatoriosPorEnviar - 3} {relatoriosPorEnviar - 3 === 1 ? "relatório" : "relatórios"} para ver
              </Pendencia>
            )}
            {atrasadas.slice(0, 3).map((c) => (
              <Pendencia key={c.id} href={`/agenda/cobrancas/${c.id}`} icone="dinheiro" tom="text-bad">
                <strong>{c.nome.split(" ")[0]}</strong> · {centavosParaReais(c.valorCentavos)} em atraso
              </Pendencia>
            ))}
            {atrasadas.length > 3 && (
              <Pendencia href="/agenda/financeiro" icone="dinheiro" tom="text-bad">
                e mais {atrasadas.length - 3} em atraso
              </Pendencia>
            )}
          </ul>
        )}
      </section>
  );

  // Decisão 188, no computador: à esquerda o dia (próxima aula e as outras); à direita o dinheiro do
  // mês, reposições e aniversários; embaixo, a semana inteira com as aulas de cada dia. No celular, uma coluna só (a ordem vem do "order").
  return (
    <>
    <TopoDaArea
      antes={
        <Link href="/agenda/perfil" aria-label="Seu perfil" className="shrink-0 rounded-full">
          <Suspense fallback={<span className="block size-14 rounded-full bg-surface-2" />}>
            <MinhaFoto nome={personal.nomeCompleto} />
          </Suspense>
        </Link>
      }
      titulo={`Olá, ${personal.nomeCompleto.split(" ")[0]}`}
      sub={`${nomeDoDia(diaDaSemana(hoje))}, ${dataCurta(hoje)}${aulasHoje > 0 ? ` · ${aulasHoje} aula${aulasHoje > 1 ? "s" : ""} hoje` : ""}`}
      aoLado={
        <Link
          href="/agenda/avisos"
          aria-label={naoLidos > 0 ? `Avisos: ${naoLidos} novo${naoLidos > 1 ? "s" : ""}` : "Avisos"}
          className={`relative grid size-11 shrink-0 place-items-center rounded-full bg-white/12 ${naoLidos > 0 ? "sino-tocando" : ""}`}
        >
          <Icone nome="sino" className="size-6" />
          {naoLidos > 0 && (
            <span className="absolute -top-1 -right-1 grid min-w-5 place-items-center rounded-full bg-lime px-1 text-[13px] font-bold text-lime-ink tabular-nums">
              {naoLidos > 9 ? "9+" : naoLidos}
            </span>
          )}
        </Link>
      }
    />
    <div className="flex flex-col gap-4 px-[18px] pt-4 pb-28 lg:grid lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:items-start lg:gap-x-6 lg:px-8 lg:pt-6 lg:pb-12">
      <div className="flex flex-col gap-4 lg:col-span-2 lg:empty:hidden">

      {/* Decisão 108: tudo o que precisa do professor fica em cima, antes de qualquer outra coisa. */}
      {/* Atualiza sozinho quando a aula particular (ou a turma do estúdio) começa ou termina. */}
      <AtualizarNaHora momentos={[aoVivo?.fim, aoVivo && new Date(Date.parse(aoVivo.fim) + FOLGA_DA_AULA).toISOString(), seguintes[0]?.inicio, ...turmasHoje.flatMap((t) => [t.inicio, t.fim])]} />
      {painel && <PainelDaAula d={painel} />}
      {emAndamento && <AulaEmAndamento key={emAndamento.id} aula={emAndamento} aulasDoDia={turmasDoDia(turmasHoje, emAndamento.estudioId)} />}
      {temPendencia && precisaDeVoce}
      {/* Decisão 183: colega que precisa de substituição. */}
      <ReposicoesAbertas reposicoes={substituicoes} />
      {paraDecidir.length > 0 && <PedidosDeFrequencia lista={paraDecidir} coordenacao />}
      {concluidas.length > 0 && <ExperimentaisConcluidas lista={concluidas} />}

      {/* Fase 1: as contas nascem liberadas (sem conferência do CREF); só a suspensão avisa. */}
      {personal.situacao === "suspenso" && (
        <section className="rounded-[24px] bg-gold-soft p-4 text-[15px] text-gold">
          <p className="font-bold">Conta suspensa</p>
          <p className="mt-1">Fale com a equipe do P-Bell.</p>
        </section>
      )}

      </div>

      <div className="contents lg:flex lg:flex-col lg:gap-4">
      {/* Próxima aula em destaque. */}
      <section className="flex flex-col gap-3 rounded-[24px] bg-deep p-5 text-on-deep" aria-label="Próxima aula">
        {turma ? (
          <>
            <div>
              <p className="text-[15px] font-semibold text-lime">{quando(turma.inicio, turma.fim)}</p>
              <div className="mt-1 flex items-center gap-4">
                <p className="letra shrink-0 text-[72px] leading-[0.9] tracking-[0.07em]" aria-label={`às ${emBrasilia(turma.inicio).hora}`}>
                  {horaCurta(emBrasilia(turma.inicio).hora)}
                </p>
                <div className="min-w-0 flex-1">
                  <p className="letra text-[28px] leading-[1.02] break-words">{turma.modalidade}</p>
                  <p className="mt-1 text-[15px] text-on-deep-2">
                    {turma.estudioNome}
                    {turma.turno ? ` · turno até ${emBrasilia(turma.fim).hora}` : ` · ${turma.alunos} de ${turma.vagas} alunos`}
                  </p>
                </div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Link href={`/agenda/turma/${turma.id}`} className="flex min-h-12 items-center justify-center rounded-full bg-lime text-[15px] font-bold text-lime-ink">
                {turma.turno ? "Ver turno" : Date.parse(turma.inicio) - agora.getTime() <= 30 * 60_000 ? "Fazer chamada" : "Ver turma"}
              </Link>
              <Link href={`/agenda/estudio/${turma.estudioId}`} className="flex min-h-12 items-center justify-center rounded-full border border-on-deep/30 text-[15px] font-bold">
                Estúdio
              </Link>
            </div>
          </>
        ) : proxima ? (
          <>
            <div>
              <p className="text-[15px] font-semibold text-lime">{quando(proxima.inicio, proxima.fim)}</p>
              <div className="mt-1 flex items-center gap-4">
                <p className="letra shrink-0 text-[72px] leading-[0.9] tracking-[0.07em]" aria-label={`às ${emBrasilia(proxima.inicio).hora}`}>
                  {horaCurta(emBrasilia(proxima.inicio).hora)}
                </p>
                <div className="min-w-0 flex-1">
                  <p className="letra text-[28px] leading-[1.02] break-words">{proxima.nome.split(" ").slice(0, 2).join(" ")}</p>
                  <p className="mt-1 text-[15px] text-on-deep-2">
                    {[proxima.local, focoDaProxima && `Treino: ${focoDaProxima}`, proxima.vinculoId && suspensas[proxima.vinculoId] ? "matrícula suspensa" : null]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {podeIniciar && <IniciarTreino aulaId={proxima.id} />}
              <Link
                href={`/agenda/aula/${proxima.id}`}
                className={`flex min-h-12 items-center justify-center rounded-full text-[15px] font-bold ${podeIniciar ? "border border-on-deep/30" : "bg-lime text-lime-ink"}`}
              >
                Ver aula
              </Link>
              {whatsappDe(proxima.vinculoId) ? (
                <a
                  href={linkWhatsapp(whatsappDe(proxima.vinculoId), `Oi, ${proxima.nome.split(" ")[0]}!`)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-h-12 items-center justify-center gap-1.5 rounded-full border border-on-deep/30 text-[15px] font-bold"
                >
                  <Icone nome="conversa" className="size-4" /> WhatsApp
                </a>
              ) : (
                <Link
                  href="/agenda/calendario"
                  className="flex min-h-12 items-center justify-center rounded-full border border-on-deep/30 text-[15px] font-bold"
                >
                  Ver agenda
                </Link>
              )}
            </div>
          </>
        ) : (
          <>
            <div>
              <p className="letra text-[34px] leading-none">Sem mais aulas hoje</p>
              <p className="mt-1 text-[15px] text-on-deep-2">Bom descanso, {personal.nomeCompleto.split(" ")[0]}!</p>
            </div>
            <Link
              href="/agenda/calendario"
              className="flex min-h-12 items-center justify-center rounded-full border border-on-deep/30 text-[15px] font-bold"
            >
              Ver agenda
            </Link>
          </>
        )}
      </section>

      <EstudioNoInicio estudios={estudios} aulasHoje={turmasHoje.filter((t) => t.turno && Date.parse(t.inicio) <= agora.getTime())} agora={agora} />

      {depois.length > 0 && (
        <section className="flex flex-col gap-1 rounded-[24px] border border-line bg-surface px-4 py-3" aria-label="Próximas aulas">
          <div className="flex items-center gap-2 pb-1">
            <h2 className="flex-1 text-[17px] font-semibold">
              Ainda hoje
              {aulasHoje > 0 && (
                <span className="ml-2 rounded-full bg-surface-2 px-2 py-0.5 text-[13px] font-bold text-ink-2">
                  {aulasHoje} aula{aulasHoje > 1 ? "s" : ""} hoje
                </span>
              )}
            </h2>
            <Link href="/agenda/calendario" className="text-[15px] font-semibold text-brand">
              Agenda ›
            </Link>
          </div>
          <ul className="flex flex-col divide-y divide-line">
            {depois.map((a) => (
              <li key={a.id}>
                <Link href={a.href} className="flex items-center gap-3 py-2.5">
                  {a.estudio ? (
                    <span className="grid size-9 shrink-0 place-items-center rounded-full bg-estudio text-white dark:bg-estudio-fundo">
                      <Icone nome="pessoas" className="size-4" />
                    </span>
                  ) : (
                    <Avatar nome={a.nome} cor={a.cor} tamanho="pequeno" />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-semibold">{a.nome}</span>
                    {a.detalhe && <span className="block truncate text-[13px] text-ink-3">{a.detalhe}</span>}
                  </span>
                  <span className="letra shrink-0 text-[24px] tracking-[0.05em]">{horaCurta(emBrasilia(a.inicio).hora)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      </div>

      {/* Decisão 175: os dias desta semana, para marcar reposição com um toque. Carrega à parte, sem atrasar o Início. */}
      <Suspense fallback={<div className="h-[70px] rounded-[24px] border border-line bg-surface lg:order-last lg:col-span-2 lg:h-[300px]" />}>
        <EstaSemana hoje={hoje} />
      </Suspense>

      <div className="contents lg:flex lg:flex-col lg:gap-4">
      <div className="contents lg:order-1 lg:flex lg:flex-col lg:gap-4 lg:empty:hidden">
      <InstalarApp />
      <AtivarNotificacoes texto="Receba na hora os pedidos e avisos dos alunos, os pagamentos e as mensalidades que vencem hoje." />
      </div>

      <Link href="/agenda/financeiro" className="order-2 grid grid-cols-2 gap-2 lg:-order-1" aria-label="Financeiro do mês">
        <span className="flex flex-col gap-0.5 rounded-[24px] border border-line bg-surface p-3.5">
          <span className="text-[13px] text-ink-3">Recebido em {nomeDoMes}</span>
          <span className="font-display text-[28px] leading-tight font-extrabold whitespace-nowrap text-ok tabular-nums">
            <Odometro texto={centavosParaReais(financeiro.recebido)} />
          </span>
        </span>
        <span className="flex flex-col gap-0.5 rounded-[24px] border border-line bg-surface p-3.5">
          <span className="text-[13px] text-ink-3">A receber</span>
          <span className="font-display text-[28px] leading-tight font-extrabold whitespace-nowrap tabular-nums">{centavosParaReais(financeiro.aReceber)}</span>
        </span>
      </Link>

      {!temPendencia && precisaDeVoce}

      {pendentes.length > 0 && (
        <section className="order-1 flex flex-col gap-1 rounded-[24px] border border-line bg-surface px-4 py-3 lg:order-none" aria-label="Reposições pendentes">
          <h2 className="pb-1 text-[17px] font-semibold">
            Reposições pendentes
            <span className="ml-2 rounded-full bg-surface-2 px-2 py-0.5 text-[13px] font-bold text-ink-2">
              {pendentes.reduce((n, p) => n + p.quantas, 0)}
            </span>
          </h2>
          <p className="pb-1 text-[13px] text-ink-3">Lembre o aluno de marcar antes de vencer.</p>
          <ul className="flex flex-col divide-y divide-line">
            {pendentes.map((p) => {
              const nome = p.aluno!.nome;
              const primeiro = nome.split(" ")[0];
              const logo = p.venceEm <= somarDias(hoje, 7);
              const texto = `${p.quantas} reposiç${p.quantas > 1 ? "ões" : "ão"} · ${p.quantas > 1 ? "a primeira vence" : "vence"} ${p.venceEm === hoje ? "hoje" : `em ${dataCurta(p.venceEm)}`}`;
              const mensagem = `Oi, ${primeiro}! Você tem ${p.quantas === 1 ? "uma reposição" : `${p.quantas} reposições`} para marcar até ${dataCurta(p.venceEm)}. Vamos combinar um horário?`;
              return (
                <li key={p.vinculoId} className="flex items-center gap-2.5 py-2">
                  <Link href={`/agenda/alunos/${p.vinculoId}`} className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-semibold">{nome}</span>
                    <span className={`block text-[13px] ${logo ? "font-semibold text-gold" : "text-ink-3"}`}>{texto}</span>
                    {p.perdidas.length > 0 && (
                      <span className="block text-[13px] text-ink-3">
                        Aula{p.perdidas.length > 1 ? "s" : ""} de {p.perdidas.join(", ")}
                      </span>
                    )}
                  </Link>
                  {p.aluno!.whatsapp ? (
                    <a
                      href={linkWhatsapp(p.aluno!.whatsapp, mensagem)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border border-line px-3 text-[15px] font-bold"
                    >
                      <Icone nome="conversa" className="size-4" /> Lembrar
                    </a>
                  ) : (
                    <Link
                      href={`/agenda/alunos/${p.vinculoId}`}
                      className="flex min-h-10 shrink-0 items-center rounded-full border border-line px-3 text-[15px] font-bold"
                    >
                      Ver
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {aniversariosProximos.length > 0 && (
        <section className="order-3 flex flex-col gap-1 rounded-[24px] border border-line bg-surface px-4 py-3 lg:order-none" aria-label="Aniversários do mês">
          <h2 className="flex items-center gap-2 pb-1 text-[17px] font-semibold">
            <Icone nome="estrela" className="size-[18px] text-gold" /> Aniversários
          </h2>
          <ul className="flex flex-col">
            {aniversariosProximos.map((a) => {
              const ehHoje = a.dia === Number(hoje.slice(8, 10));
              return (
                <li key={a.vinculoId}>
                  <Link href={`/agenda/alunos/${a.vinculoId}`} className="flex items-center gap-3 py-1.5 text-[15px]">
                    <span className="w-14 shrink-0 font-bold tabular-nums">dia {a.dia}</span>
                    <span className="min-w-0 flex-1 truncate">{a.nome}</span>
                    {ehHoje ? (
                      <span className="shrink-0 rounded-full bg-gold-soft px-2 py-0.5 text-[13px] font-bold text-gold">hoje · {a.fazAnos}</span>
                    ) : (
                      <span className="shrink-0 text-[13px] text-ink-3">faz {a.fazAnos}</span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      </div>
    </div>
    </>
  );
}

/** Decisão 175: de domingo a sábado desta semana, com as aulas e os horários livres de cada dia. */
async function EstaSemana({ hoje, soAulas }: { hoje: string; soAulas?: boolean }) {
  const domingo = somarDias(hoje, -diaDaSemana(hoje));
  const [de, ate] = [instante(domingo, 0).toISOString(), instante(somarDias(domingo, 7), 0).toISOString()];
  const [expediente, bloqueios, aulas, turmas] = await Promise.all([lerExpediente(), listarBloqueios(), listarAulas(de, ate), aulasDeTurmaParaMim(de, ate)]);
  const particulares = aulas.filter((a) => SITUACOES_QUE_OCUPAM.includes(a.situacao as SituacaoAula));
  const doEstudio = turmas.filter((t) => !t.cancelada);
  const livres = horariosLivres(expediente?.faixas ?? [], bloqueios, expediente?.duracao ?? 60, 7, new Date(), [...particulares, ...doEstudio], domingo);
  const dias = livres.map((d) => ({
    data: d.data,
    livres: d.livres,
    trabalha: d.trabalha,
    feriado: feriadoDoDia(d.data)?.nome ?? null,
    aulas: [
      ...particulares.map((a) => ({
        id: a.id,
        inicio: a.inicio,
        href: `/agenda/aula/${a.id}`,
        nome: a.nome,
        detalhe: a.situacao === "pendente" ? "pendente" : a.origem !== "fixa" ? ROTULO_ORIGEM[a.origem as OrigemAula] : null,
        estudio: false,
      })),
      ...doEstudio.map((t) => ({
        id: t.id,
        inicio: t.inicio,
        href: `/agenda/turma/${t.id}`,
        nome: `${t.modalidade} · ${t.estudioNome}`,
        detalhe: t.turno ? "turno" : null,
        estudio: true,
      })),
    ]
      .filter((a) => emBrasilia(a.inicio).data === d.data)
      .sort((x, y) => Date.parse(x.inicio) - Date.parse(y.inicio))
      .map(({ inicio, ...a }) => ({ ...a, hora: emBrasilia(inicio).hora })),
  }));
  return <DiasDaSemana dias={dias} hoje={hoje} soAulas={soAulas} />;
}

/** "qui 23/10" */
/** Decisão 87: a aula de turma que o professor está dando agora (com a lista de alunos), se houver. */
async function aulaEmAndamento(aulas: AulaDeTurma[], agora: Date) {
  const t = agora.getTime();
  const a = aulas.find((x) => !x.turno && !x.cancelada && Date.parse(x.inicio) <= t && Date.parse(x.fim) > t);
  return a ? lerAulaParaChamada(a.id) : null;
}

/** Decisão 132: as aulas de turma do dia no mesmo estúdio, para as setas da aula em andamento. */
const turmasDoDia = (aulas: AulaDeTurma[], estudioId: string) =>
  aulas.filter((a) => !a.turno && !a.cancelada && a.estudioId === estudioId).map((a) => ({ id: a.id, inicio: a.inicio }));

function diaCurto(inicio: string): string {
  const { data } = emBrasilia(inicio);
  return `${curtoDoDia(diaDaSemana(data)).toLowerCase()} ${dataCurta(data)}`;
}

/** "7h", "18h30": a hora como no Início do aluno. */
const horaCurta = (h: string) => `${Number(h.slice(0, 2))}h${h.slice(3) === "00" ? "" : h.slice(3)}`;

/** Decisão 131: a aula particular fecha sozinha meia hora depois do fim. */
const FOLGA_DA_AULA = 30 * 60_000;

function Pendencia({ href, icone, tom, children, extra }: { href: string; icone: NomeIcone; tom: string; children: React.ReactNode; extra?: React.ReactNode }) {
  return (
    <li className="rounded-[16px] bg-surface px-3">
      <Link href={href} className="flex items-center gap-2.5 py-2.5 text-[15px]">
        <Icone nome={icone} className={`size-[18px] shrink-0 ${tom}`} />
        <span className="min-w-0 flex-1">{children}</span>
        <span className="font-bold text-brand" aria-hidden="true">›</span>
      </Link>
      {extra && <div className="-mt-1 pb-2.5 pl-[28px]">{extra}</div>}
    </li>
  );
}

// Decisão 113: o que aparece no painel da aula em andamento (aluno avulso, sem ficha: só o nome).
async function painelDaAula(a: { id: string; inicio: string; fim: string; local: string | null; vinculoId: string | null; nome: string }): Promise<DadosDoPainel> {
  const base: DadosDoPainel = { quem: "personal", nome: a.nome, inicio: a.inicio, fim: a.fim, local: a.local, aulaId: a.id, foco: null, exercicios: [], registros: [] };
  if (!a.vinculoId) return base;
  const [ficha, treino, avaliacoes, daAula] = await Promise.all([
    lerFichaDoAluno(a.vinculoId),
    treinoCompleto(a.vinculoId),
    avaliacoesDoVinculo(a.vinculoId),
    treinoDaAula(a.id),
  ]);
  // Decisões 117 e 136: o treino ligado ao dia da semana da aula, a não ser que o personal tenha trocado.
  const diaPadrao = treinoDoDiaDaSemana(treino, diaDaSemana(emBrasilia(a.inicio).data));
  const dia = daAula.dia ?? diaPadrao;
  return {
    ...base,
    nome: ficha?.nomeCompleto ?? a.nome,
    idade: ficha?.idade ?? null,
    objetivo: ficha?.objetivo || null,
    nivel: ficha?.nivel ? rotuloNivel(ficha.nivel) : null,
    restricoes: ficha?.restricoes ?? null,
    ultimaAvaliacao: avaliacoes.at(-1) ?? null,
    foco: dia == null ? null : (treino.focos[dia] ?? null),
    exercicios: dia == null ? [] : (treino.exercicios[dia] ?? []),
    registros: daAula.registros,
    iniciadoEm: daAula.iniciado,
    dia,
    nomeDoTreino: dia == null ? null : (treino.treinos.find((t) => t.n === dia)?.nome ?? null),
    diaPadrao,
    diaGuardado: daAula.dia,
    diasComTreino: [...treino.treinos].sort((x, y) => x.n - y.n).map((t) => ({ dia: t.n, nome: t.nome, foco: t.foco })),
    link: `/agenda/alunos/${a.vinculoId}`,
  };
}
