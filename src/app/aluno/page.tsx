import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AtivarNotificacoes } from "@/components/AtivarNotificacoes";
import { Avatar, corPorId } from "@/components/Avatar";
import { InstalarApp } from "@/components/InstalarApp";
import { PainelDaAula, type DadosDoPainel } from "@/components/PainelDaAula";
import { AtualizarNaHora } from "@/components/AtualizarNaHora";
import { avaliacoesDoVinculo } from "@/data/avaliacoes";
import { aulasParaResponder, meusRelatorios, treinoCompleto, treinoDaAula, treinoDoVinculo } from "@/data/treino";
import { ComoFoiOTreino } from "@/components/aluno/ComoFoiOTreino";
import { treinoDoDiaDaSemana } from "@/lib/treino";
import { nomeDoMes } from "@/lib/relatorio";
import { regrasPendentes } from "@/data/aluno-aulas";
import { RegrasDoPersonal } from "@/components/aluno/RegrasDoPersonal";
import { rotuloNivel } from "@/lib/aluno";
import { Carregando } from "@/components/Formulario";
import { Icone } from "@/components/Icone";
import { agendaDoAlunoNoEstudio, meusAvisosDeVaga, meusEstudiosComoAluno, minhaFilaDeEspera, minhasReposicoesNoEstudio, pedidosDeFrequencia } from "@/data/aluno-estudio";
import { AvisosDeVaga } from "@/components/aluno/AvisosDeVaga";
import { FilaDeEspera } from "@/components/aluno/FilaDeEspera";
import { PedidosDeFrequencia } from "@/components/estudio/PedidosDeFrequencia";
import { FormulariosPendentes } from "@/components/aluno/FormulariosPendentes";
import { meusFormulariosPendentes } from "@/data/formularios-estudio";
import { ComunicadosDoAluno } from "@/components/aluno/ComunicadosDoAluno";
import { meusComunicados } from "@/data/comunicados";
import { minhasMensalidadesNoEstudio } from "@/data/mensalidade-estudio";
import { pedidoDeAvaliacao } from "@/data/avaliacoes";
import { PedidoDeAvaliacaoNoInicio } from "@/components/aluno/PedidoDeAvaliacao";
import { cobrancasDoAluno } from "@/data/cobrancas";
import { ConvitePendente } from "@/components/aluno/ConvitePendente";
import { listarMeusPersonais, meuConvitePendente } from "@/data/convites";
import { exigirAluno } from "@/data/exigir-aluno";
import { aulaAgoraDoAluno, matriculasSuspensas, proximasAulasDoAluno } from "@/data/matriculas";
import { checkinsPendentesDoAluno } from "@/data/questionarios";
import { faltaNoPerfil, perfilCompleto } from "@/lib/aluno";
import { situacaoDaCobranca, textoDoVencimento } from "@/lib/cobranca";
import { linkWhatsapp } from "@/lib/convite";
import { agoraEmBrasilia, dataCurta, diaDaSemana, emBrasilia, somarDias } from "@/lib/expediente";
import { juntarComE } from "@/lib/formato";
import { centavosParaReais, textoDaAula } from "@/lib/matricula";

export const metadata: Metadata = {
  title: "Minha área",
};

export default function PaginaAluno() {
  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col">
      <Suspense fallback={<Carregando />}>
        <Conteudo />
      </Suspense>
    </div>
  );
}

// Aba "Início" do aluno (redesign "Foco no hoje", 22/10/2026): a próxima aula, a
// matrícula a vencer, os questionários e o contato do personal.
async function Conteudo() {
  const conta = await exigirAluno("/aluno");
  const hoje = agoraEmBrasilia().data;
  const agora = new Date();
  const [personais, suspensas, estudiosDoAluno, fila, avisosDeVaga, pedidos, formularios, comunicados, aoVivo, relatorios, regrasNovas, paraResponder, convite] = await Promise.all([
    listarMeusPersonais(),
    matriculasSuspensas(),
    meusEstudiosComoAluno(),
    minhaFilaDeEspera(),
    meusAvisosDeVaga(),
    pedidosDeFrequencia(),
    meusFormulariosPendentes(),
    meusComunicados(),
    aulaAgoraDoAluno(),
    meusRelatorios(),
    regrasPendentes(),
    aulasParaResponder(),
    meuConvitePendente(),
  ]);
  // Decisão 155: aula de hoje que já terminou e o aluno ainda não disse como foi.
  const responder = paraResponder.find((a) => a.aulaId !== aoVivo?.id);
  // Decisão 117: relatório do mês que o personal enviou e o aluno ainda não abriu (sem notificação no celular).
  const relatoriosNovos = relatorios.filter((r) => !r.vistoEm);
  const meusPedidos = pedidos.filter((p) => p.meu);
  const estudios = await Promise.all(
    estudiosDoAluno.map(async (e) => {
      const [aulasDoEstudio, reposicoes, mensalidades] = await Promise.all([
        agendaDoAlunoNoEstudio(e.id, hoje, somarDias(hoje, 7)),
        minhasReposicoesNoEstudio(e.id),
        minhasMensalidadesNoEstudio(e.id),
      ]);
      // Decisão 102: a mensalidade em aberto que vence em até 7 dias (ou já venceu), se o aluno ainda não avisou.
      const mensalidade = mensalidades
        .filter((c) => c.situacao === "aberta" && !c.avisou && c.vencimento <= somarDias(hoje, 7))
        .sort((x, y) => x.vencimento.localeCompare(y.vencimento))[0];
      const proximaNoEstudio = aulasDoEstudio.find((a) => a.minha && !a.aviseiFalta && !a.cancelada && Date.parse(a.inicio) > agora.getTime());
      return { e, proxima: proximaNoEstudio, reposicoes, mensalidade };
    }),
  );
  const porPersonal = await Promise.all(
    personais.map(async (p) => {
      const [aulas, cobrancas, questionarios, avaliacao] = await Promise.all([
        proximasAulasDoAluno(p.vinculoId, 4),
        cobrancasDoAluno(p.vinculoId),
        checkinsPendentesDoAluno(p.vinculoId),
        pedidoDeAvaliacao(p.vinculoId),
      ]);
      return { p, aulas, cobrancas, questionarios, avaliacao };
    }),
  );
  // Decisão 113: durante a aula, um painel grande com o perfil do aluno e o treino do dia.
  let painel: DadosDoPainel | null = null;
  if (aoVivo) {
    const [treino, avaliacoes, daAula] = await Promise.all([
      treinoCompleto(aoVivo.vinculoId),
      avaliacoesDoVinculo(aoVivo.vinculoId),
      treinoDaAula(aoVivo.id),
    ]);
    // Decisões 117 e 136: o treino que o personal escolheu para a aula (o padrão é o ligado ao dia da semana).
    const dia = daAula.dia ?? treinoDoDiaDaSemana(treino, diaDaSemana(emBrasilia(aoVivo.inicio).data));
    painel = {
      quem: "aluno",
      nome: personais.find((p) => p.vinculoId === aoVivo.vinculoId)?.nome ?? "seu personal",
      inicio: aoVivo.inicio,
      fim: aoVivo.fim,
      local: aoVivo.local,
      objetivo: conta.perfil.objetivo || null,
      nivel: conta.perfil.nivel ? rotuloNivel(conta.perfil.nivel) : null,
      ultimaAvaliacao: avaliacoes.at(-1) ?? null,
      aulaId: aoVivo.id,
      foco: dia == null ? null : (treino.focos[dia] ?? null),
      exercicios: dia == null ? [] : (treino.exercicios[dia] ?? []),
      registros: daAula.registros,
      iniciadoEm: daAula.iniciado,
      dia,
      nomeDoTreino: dia == null ? null : (treino.treinos.find((t) => t.n === dia)?.nome ?? null),
      diaGuardado: daAula.dia,
      link: `/aluno/personal/${aoVivo.vinculoId}`,
    };
  }
  const nomeDe = (vinculo: string | null) => personais.find((p) => p.vinculoId === vinculo)?.nome.split(" ")[0] ?? "seu personal";

  const aulas = porPersonal.flatMap((x) => x.aulas).sort((a, b) => a.inicio.localeCompare(b.inicio));
  const proxima = aulas.find((a) => (a.situacao === "agendada" || a.situacao === "confirmada") && a.id !== aoVivo?.id);
  // Decisão 125: a próxima aula do estúdio também entra em "Próxima aula" quando vem antes da do personal.
  const noEstudio = estudios
    .filter((x) => x.proxima)
    .sort((x, y) => x.proxima!.inicio.localeCompare(y.proxima!.inicio))[0];
  const doEstudio = noEstudio && (!proxima || noEstudio.proxima!.inicio < proxima.inicio) ? { e: noEstudio.e, aula: noEstudio.proxima! } : null;
  // Decisão 114: o que será trabalhado na próxima aula ("próximo treino").
  const focoDaProxima = proxima?.vinculoId
    ? ((await treinoDoVinculo(proxima.vinculoId))[diaDaSemana(emBrasilia(proxima.inicio).data)] ?? null)
    : null;
  const sugestoes = aulas.filter((a) => a.situacao === "pendente" && a.propostaPor === "personal");
  // Mensalidades em aberto que vencem em até 7 dias (ou já venceram).
  const cobrancas = porPersonal
    .flatMap((x) => x.cobrancas.map((c) => ({ ...c, personal: x.p.nome.split(" ")[0] })))
    .filter((c) => c.situacao === "aberta" && c.vencimento <= somarDias(hoje, 7))
    .sort((a, b) => a.vencimento.localeCompare(b.vencimento));
  // Decisão 107: o personal pediu a avaliação física e o aluno ainda não registrou.
  const avaliacoesPedidas = porPersonal.filter((x) => x.avaliacao?.pedidaEm && !suspensas[x.p.vinculoId]).map((x) => ({ ...x.p, texto: x.avaliacao?.texto ?? null }));
  const questionarios = porPersonal.flatMap((x) => x.questionarios.map((q) => ({ ...q, personal: x.p.nome.split(" ")[0] })));

  // "Começa em 25 min", "Hoje às 18:00", "Amanhã às 07:00", "qui, 23/10 às 07:00"
  const quando = (inicio: string) => {
    const ms = Date.parse(inicio) - agora.getTime();
    if (ms < 2 * 3_600_000) return `Começa em ${Math.max(1, Math.round(ms / 60_000))} min`;
    const d = emBrasilia(inicio);
    if (d.data === hoje) return `Hoje às ${d.hora}`;
    if (d.data === somarDias(hoje, 1)) return `Amanhã às ${d.hora}`;
    return textoDaAula(inicio, null);
  };

  return (
    <div className="flex flex-col gap-4 px-[18px] pt-5 pb-28">
      <header>
        <p className="text-[15px] text-ink-3">Minha área</p>
        <h1 className="text-[24px] font-extrabold">Olá, {conta.perfil.nomeCompleto.split(" ")[0]}</h1>
      </header>

      {/* Decisão 171: criou a conta pelo link do personal e ainda não aceitou. */}
      {convite && <ConvitePendente codigo={convite.codigo} personal={convite.personal} falta={perfilCompleto(conta) ? null : juntarComE(faltaNoPerfil(conta))} />}

      {/* Decisão 113: a aula acontecendo agora vem antes de tudo (como no Início do professor). */}
      {/* Atualiza sozinho quando a aula começa ou termina. */}
      <AtualizarNaHora
        momentos={[aoVivo?.fim, aoVivo && new Date(Date.parse(aoVivo.fim) + 30 * 60_000).toISOString(), proxima?.inicio, doEstudio?.aula.inicio]}
        aCada={!aoVivo && proxima && Date.parse(proxima.inicio) - agora.getTime() < 2 * 3_600_000 ? 60_000 : undefined}
      />
      {painel && <PainelDaAula d={painel} />}
      {responder && <ComoFoiOTreino key={responder.aulaId} alvo={{ aula: responder.aulaId }} claro titulo={`Como foi a aula com ${responder.personal} hoje?`} />}

      {personais
        .filter((p) => suspensas[p.vinculoId])
        .map((p) => (
          <Link
            key={p.vinculoId}
            href="/aluno/pagamentos"
            role="alert"
            className="flex items-center gap-3 rounded-[24px] border-2 border-bad bg-bad/5 p-4"
          >
            <Icone nome="cadeado" className="size-6 shrink-0 text-bad" />
            <span className="min-w-0 flex-1">
              <span className="block text-[17px] font-extrabold text-bad">Matrícula suspensa</span>
              <span className="block text-[15px] text-ink-2">
                Sua matrícula com {p.nome.split(" ")[0]} venceu sem pagamento. Pague para liberar suas aulas.
              </span>
            </span>
            <span className="rounded-[16px] bg-bad px-3 py-2 text-[15px] font-bold text-white">Pagar</span>
          </Link>
        ))}

      {/* Decisão 108: tudo o que precisa do aluno fica em cima, antes de qualquer outra coisa. */}
      {/* Decisão 118: no primeiro acesso, as regras do personal. */}
      {regrasNovas.map((r) => (
        <RegrasDoPersonal key={r.vinculoId} regras={r} nome={personais.find((p) => p.vinculoId === r.vinculoId)?.nome ?? "seu personal"} />
      ))}
      {relatoriosNovos.map((r) => (
        <Link
          key={"rel" + r.vinculoId + r.mes}
          href={`/aluno/personal/${r.vinculoId}/relatorio/${r.mes}`}
          className="relatorio-brilho flex items-center gap-3 rounded-[24px] bg-gradient-to-br from-brand to-deep p-4 text-on-deep shadow-lg"
        >
          <span className="grid size-12 shrink-0 place-items-center rounded-full bg-lime text-lime-ink">
            <Icone nome="estrela" className="size-6" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-display text-[20px] leading-tight font-extrabold">Relatório do mês</span>
            <span className="block text-[15px] text-on-deep-2">
              {nomeDoMes(r.mes, true).replace(/^./, (c) => c.toUpperCase())} · enviado por {nomeDe(r.vinculoId)}
            </span>
          </span>
          <span className="rounded-[16px] bg-lime px-3 py-2 text-[15px] font-extrabold text-lime-ink">Ver</span>
        </Link>
      ))}
      {sugestoes.map((a) => (
        <Link
          key={a.id}
          href="/aluno/aulas"
          className="flex items-center gap-3 rounded-[24px] border-2 border-gold bg-gold-soft p-4"
        >
          <Icone nome="calendario" className="size-5 shrink-0 text-gold" />
          <span className="min-w-0 flex-1 text-[15px]">
            <strong className="text-gold">
              {nomeDe(a.vinculoId)} {a.aulaOriginalId ? "pediu para remarcar sua aula" : "sugeriu outro horário"}
            </strong>
            <span className="block text-ink-2">{textoDaAula(a.inicio, null)} · toque para responder</span>
          </span>
        </Link>
      ))}

      {/* Decisão 143: com o que o personal pediu; sai quando o aluno registra ou marca "Já enviei". */}
      {avaliacoesPedidas.map((p) => (
        <PedidoDeAvaliacaoNoInicio key={"av" + p.vinculoId} vinculoId={p.vinculoId} personal={p.nome.split(" ")[0]} texto={p.texto} />
      ))}
    {formularios.length > 0 && <FormulariosPendentes lista={formularios} />}
      {questionarios.map((q) => (
        <Link
          key={q.id}
          href={`/aluno/questionario/${q.id}`}
          className="flex items-center gap-3 rounded-[24px] border border-line bg-surface p-4"
        >
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-info-soft text-info">
            <Icone nome="conversa" className="size-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-bold">{q.titulo}</span>
            <span className="block text-[13px] text-ink-3">{q.personal} está esperando suas respostas. Leva uns 2 minutos.</span>
          </span>
          <span className="rounded-[16px] bg-brand px-3 py-2 text-[15px] font-bold text-brand-ink">Responder</span>
        </Link>
      ))}

      {cobrancas.map((c) => {
        const atrasada = situacaoDaCobranca(c, hoje) === "atrasada";
        return (
          <section
            key={c.id}
            className={`flex flex-col gap-2.5 rounded-[24px] border p-4 ${atrasada ? "border-bad bg-bad/5" : "border-line bg-surface"}`}
            aria-label="Matrícula"
          >
            <p className="flex items-start gap-2 text-[15px]">
              <Icone nome="dinheiro" className={`mt-0.5 size-5 shrink-0 ${atrasada ? "text-bad" : "text-gold"}`} />
              <span className="flex-1">
                <strong className={atrasada ? "text-bad" : ""}>
                  Sua matrícula {textoDoVencimento(c.vencimento, hoje).split(" (")[0]}
                </strong>
                <span className="block text-[15px] text-ink-2">
                  {centavosParaReais(c.valorCentavos)} · {c.personal}
                </span>
              </span>
            </p>
            {c.alunoAvisouEm ? (
              <p className="text-[15px] text-ink-3">Você avisou que pagou. {c.personal} confere e confirma.</p>
            ) : (
              <Link
                href="/aluno/pagamentos"
                className="botao-macio flex min-h-11 items-center justify-center rounded-full bg-brand text-[15px] font-bold text-brand-ink"
              >
                Pagar com Pix
              </Link>
            )}
          </section>
        );
      })}


      <InstalarApp />
      <AtivarNotificacoes texto="Receba o lembrete 1 hora antes da aula, as respostas do seu personal e o aviso de vencimento da matrícula." />

      {!convite && !perfilCompleto(conta) && (
        <section className="rounded-[24px] bg-gold-soft p-4 text-[15px] text-gold">
          <p className="font-bold">Complete seu perfil</p>
          <p className="mt-1">
            Falta {juntarComE(faltaNoPerfil(conta))}. Sem isso, você não consegue aceitar convites de personais.
          </p>
          <Link href="/perfil" className="mt-2 inline-block font-semibold underline">
            Completar agora
          </Link>
        </section>
      )}

      <ComunicadosDoAluno lista={comunicados} />
      {meusPedidos.length > 0 && <PedidosDeFrequencia lista={meusPedidos} coordenacao={false} />}
      {avisosDeVaga.length > 0 && <AvisosDeVaga lista={avisosDeVaga} />}
      {fila.length > 0 && <FilaDeEspera lista={fila} />}

      {estudios.map(({ e, proxima: p, reposicoes, mensalidade }) => (
        <Link key={e.id} href={`/aluno/estudio/${e.id}`} className="flex flex-col gap-1 rounded-[24px] bg-estudio dark:bg-estudio-fundo p-5 text-white">
          <span className="text-[15px] opacity-85">{e.nome}</span>
          <span className="font-display text-[24px] leading-tight font-extrabold">
            {p ? `${p.modalidade} · ${quando(p.inicio)}` : "Nenhuma aula sua nos próximos dias"}
          </span>
          {/* Decisão 101: faltando 10 dias ou menos, o aviso fica em destaque (sem notificação no celular). */}
          {reposicoes.length > 0 && reposicoes[0].validoAte <= somarDias(hoje, 10) ? (
            <span className="mt-1 self-start rounded-full bg-gold px-3 py-1 text-[15px] font-bold text-surface">
              {reposicoes.length === 1 ? "1 reposição vence" : `${reposicoes.length} reposições vencem`} até {dataCurta(reposicoes[0].validoAte)} · marque já
            </span>
          ) : (
            <span className="mt-1 self-start rounded-full bg-white/15 px-3 py-1 text-[15px] font-bold">
              {reposicoes.length === 0
                ? "Nenhuma reposição para usar"
                : `${reposicoes.length} ${reposicoes.length === 1 ? "reposição" : "reposições"} para usar · vale até ${dataCurta(reposicoes[0].validoAte)}`}
            </span>
          )}
          {mensalidade && (
            <span className="self-start rounded-full bg-gold px-3 py-1 text-[15px] font-bold text-surface">
              {mensalidade.tipo === "taxa" ? "Taxa de matrícula" : "Mensalidade"} {mensalidade.vencimento < hoje ? "venceu" : "vence"} {dataCurta(mensalidade.vencimento)} · pagar
            </span>
          )}
          <span className="text-[15px] opacity-90">Ver a agenda e as vagas ›</span>
        </Link>
      ))}

      {personais.length === 0 && (estudios.length > 0 || convite) ? null : personais.length === 0 ? (
        <section className="flex flex-col items-center gap-2 rounded-[24px] border border-dashed border-line p-6 text-center">
          <span className="grid size-11 place-items-center rounded-full bg-brand-soft text-brand">
            <Icone nome="calendario" />
          </span>
          <p className="font-bold">Você ainda não treina com nenhum personal pelo P-Bell</p>
          <p className="text-[15px] text-ink-3">Já recebeu um link de convite? Abra o link de novo e toque em &quot;Aceitar convite&quot;. Se não, peça ao seu personal.</p>
        </section>
      ) : (
        <>
          {doEstudio ? (
            <section className="flex flex-col gap-3 rounded-[24px] bg-estudio dark:bg-estudio-fundo p-5 text-white" aria-label="Próxima aula">
              <div>
                <p className="text-[15px] opacity-85">Sua próxima aula · {quando(doEstudio.aula.inicio)}</p>
                <p className="font-display text-[30px] leading-tight font-extrabold">
                  {textoDaAula(doEstudio.aula.inicio, null).replace(" às ", ", ")}
                </p>
                <p className="text-[15px] opacity-85">
                  {doEstudio.aula.modalidade} em {doEstudio.e.nome}
                  {doEstudio.aula.professor ? ` · com ${doEstudio.aula.professor.split(" ")[0]}` : ""}
                  {doEstudio.aula.minha === "reposicao" ? " · reposição" : ""}
                </p>
              </div>
              <Link
                href={`/aluno/estudio/${doEstudio.e.id}`}
                className="flex min-h-12 items-center justify-center rounded-full bg-surface text-[15px] font-bold text-estudio"
              >
                Ver no estúdio · avisar falta
              </Link>
            </section>
          ) : (
          <section className="flex flex-col gap-3 rounded-[24px] bg-deep p-5 text-on-deep" aria-label="Próxima aula">
            {proxima ? (
              <>
                <div>
                  <p className="text-[15px] text-on-deep-2">Sua próxima aula · {quando(proxima.inicio)}</p>
                  <p className="font-display text-[30px] leading-tight font-extrabold">
                    {textoDaAula(proxima.inicio, null).replace(" às ", ", ")}
                  </p>
                  <p className="text-[15px] text-on-deep-2">
                    com {nomeDe(proxima.vinculoId)}
                    {proxima.local ? ` · ${proxima.local}` : ""}
                  </p>
                  {focoDaProxima && (
                    <p className="mt-2 inline-flex max-w-full rounded-full bg-on-deep/12 px-3 py-1 text-[15px] font-semibold">
                      <span className="truncate">Treino: {focoDaProxima}</span>
                    </p>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Link
                    href="/aluno/aulas"
                    className="flex min-h-12 items-center justify-center rounded-full bg-on-deep text-[15px] font-bold text-deep"
                  >
                    Remarcar
                  </Link>
                  <Link
                    href="/aluno/aulas"
                    className="flex min-h-12 items-center justify-center rounded-full border border-on-deep/30 text-[15px] font-bold"
                  >
                    Cancelar
                  </Link>
                </div>
              </>
            ) : (
              <>
                <p className="font-display text-[20px] font-extrabold">Nenhuma aula marcada</p>
                <p className="text-[15px] text-on-deep-2">Quando seu personal marcar seus horários, a próxima aula aparece aqui.</p>
              </>
            )}
          </section>
          )}

          <section className="flex flex-col gap-2" aria-label={personais.length > 1 ? "Seus personais" : "Seu personal"}>
            <h2 className="text-[13px] font-extrabold tracking-[0.06em] text-ink-3 uppercase">
              {personais.length > 1 ? "Seus personais" : "Seu personal"}
            </h2>
            {personais.map((p) => (
              <div key={p.vinculoId} className="flex items-center gap-3 rounded-[24px] border border-line bg-surface p-3">
                <Avatar nome={p.nome} cor={corPorId(p.vinculoId)} tamanho="pequeno" />
                <Link href={`/aluno/personal/${p.vinculoId}`} className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-bold">{p.nome}</span>
                  <span className="block text-[13px] text-ink-3">{p.cref && `CREF ${p.cref} · `}ver detalhes ›</span>
                </Link>
                <a
                  href={linkWhatsapp(p.whatsapp, `Oi, ${p.nome.split(" ")[0]}!`)}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`WhatsApp de ${p.nome.split(" ")[0]}`}
                  className="grid size-10 place-items-center rounded-full border border-line bg-surface text-brand"
                >
                  <Icone nome="conversa" className="size-5" />
                </a>
              </div>
            ))}
          </section>
        </>
      )}
    </div>
  );
}
