import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AtivarNotificacoes } from "@/components/AtivarNotificacoes";
import { DestaqueDaAula, DestaqueSemAula, FaixaDoTopo, NumerosDoAluno, SemanaDoAluno, type DiaDaSemanaDoAluno, type ProximaAula } from "@/components/aluno/InicioDestaque";
import { linkWhatsapp } from "@/lib/convite";
import { SeusProfessores } from "@/components/aluno/SeusProfessores";
import { historiaComProfessor, professoresDoAluno } from "@/data/perfil-professor";
import { InstalarApp } from "@/components/InstalarApp";
import { PainelDaAula, type DadosDoPainel } from "@/components/PainelDaAula";
import { AtualizarNaHora } from "@/components/AtualizarNaHora";
import { avaliacoesDoVinculo } from "@/data/avaliacoes";
import { calendarioDeTreinos, evolucaoDoTreino, meusRelatorios, treinoCompleto, treinoDaAula, treinoDoVinculo } from "@/data/treino";
import { recordeDeCarga, treinoDoDiaDaSemana } from "@/lib/treino";
import { nomeDoMes } from "@/lib/relatorio";
import { regrasPendentes } from "@/data/aluno-aulas";
import { RegrasDoPersonal } from "@/components/aluno/RegrasDoPersonal";
import { rotuloNivel } from "@/lib/aluno";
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
import { DIAS, agoraEmBrasilia, dataCurta, diaDaSemana, emBrasilia, somarDias } from "@/lib/expediente";
import { juntarComE } from "@/lib/formato";
import { centavosParaReais, textoDaAula } from "@/lib/matricula";

export const metadata: Metadata = {
  title: "Minha área",
};

export default function PaginaAluno() {
  return (
    <div className="flex flex-1 flex-col">
      <Suspense fallback={<div className="h-[420px] bg-lime" role="status" aria-label="Carregando" />}>
        <Conteudo />
      </Suspense>
    </div>
  );
}

// Decisão 179: visual novo (cores e letras em .area-aluno, no globals.css).
// Aba "Início" do aluno (redesign "Foco no hoje", 22/10/2026): a próxima aula, a
// matrícula a vencer, os questionários e o contato do personal.
async function Conteudo() {
  const conta = await exigirAluno("/aluno");
  const hoje = agoraEmBrasilia().data;
  const agora = new Date();
  const domingo = somarDias(hoje, -diaDaSemana(hoje));
  const [personais, suspensas, estudiosDoAluno, fila, avisosDeVaga, pedidos, formularios, comunicados, aoVivo, relatorios, regrasNovas, convite, professores] = await Promise.all([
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
    meuConvitePendente(),
    professoresDoAluno(),
  ]);
  // Decisão 117: relatório do mês que o personal enviou e o aluno ainda não abriu (sem notificação no celular).
  const relatoriosNovos = relatorios.filter((r) => !r.vistoEm);
  const meusPedidos = pedidos.filter((p) => p.meu);
  const estudios = await Promise.all(
    estudiosDoAluno.map(async (e) => {
      const [aulasDoEstudio, reposicoes, mensalidades] = await Promise.all([
        agendaDoAlunoNoEstudio(e.id, domingo, somarDias(hoje, 7)),
        minhasReposicoesNoEstudio(e.id),
        minhasMensalidadesNoEstudio(e.id),
      ]);
      // Decisão 102: a mensalidade em aberto que vence em até 7 dias (ou já venceu), se o aluno ainda não avisou.
      const mensalidade = mensalidades
        .filter((c) => c.situacao === "aberta" && !c.avisou && c.vencimento <= somarDias(hoje, 7))
        .sort((x, y) => x.vencimento.localeCompare(y.vencimento))[0];
      const proximaNoEstudio = aulasDoEstudio.find((a) => a.minha && !a.aviseiFalta && !a.cancelada && Date.parse(a.inicio) > agora.getTime());
      return { e, minhas: aulasDoEstudio.filter((a) => a.minha && !a.aviseiFalta && !a.cancelada), proxima: proximaNoEstudio, reposicoes, mensalidade };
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
  // Decisão 179: a semana do aluno (Dom a Sáb) e os números dele com o primeiro professor da lista.
  const meses = [...new Set([domingo.slice(0, 7), somarDias(domingo, 6).slice(0, 7)])];
  const [calendarios, historia, evolucao] = await Promise.all([
    Promise.all(personais.flatMap((p) => meses.map((m) => calendarioDeTreinos(p.vinculoId, m)))),
    professores[0] ? historiaComProfessor(professores[0].id) : null,
    personais[0] ? evolucaoDoTreino(personais[0].vinculoId) : [],
  ]);
  const semana = DIAS.map(({ valor }): DiaDaSemanaDoAluno => {
    const data = somarDias(domingo, valor);
    const tipos = calendarios.map((c) => c[data]);
    const noEstudio = estudios.flatMap((x) => x.minhas).filter((a) => emBrasilia(a.inicio).data === data);
    if (tipos.includes("marcada") || noEstudio.some((a) => Date.parse(a.fim) > agora.getTime())) return "marcada";
    return tipos.includes("treinou") || noEstudio.length > 0 ? "treinou" : null;
  });
  const recorde = recordeDeCarga(evolucao);
  const numeros = [
    ...(historia?.aulas ? [{ valor: String(historia.aulas), texto: `${historia.aulas === 1 ? "aula" : "aulas"} com ${professores[0].nome.split(" ")[0]}` }] : []),
    ...(recorde ? [{ valor: `${String(recorde.cargaKg).replace(".", ",")} kg`, texto: `recorde: ${recorde.nome}` }] : []),
  ];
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

  // Decisão 179: visual novo. Faixa limão com a próxima aula; o que precisa do aluno vem antes dela.
  const acaoDoDia = (inicio: string) => {
    const ms = Date.parse(inicio) - agora.getTime();
    if (ms < 2 * 3_600_000) return `Começa em ${Math.max(1, Math.round(ms / 60_000))} min`;
    const { data } = emBrasilia(inicio);
    if (data === hoje) return "Hoje";
    if (data === somarDias(hoje, 1)) return "Amanhã";
    const nome = DIAS[diaDaSemana(data)].nome;
    return data < somarDias(hoje, 7) ? nome : `${nome}, ${dataCurta(data)}`;
  };
  const destaque: ProximaAula | null = doEstudio
    ? {
        dia: acaoDoDia(doEstudio.aula.inicio),
        hora: emBrasilia(doEstudio.aula.inicio).hora,
        titulo: `${doEstudio.aula.modalidade}${doEstudio.aula.professor ? ` com ${doEstudio.aula.professor.split(" ")[0]}` : ""}`,
        local: `${doEstudio.e.nome}${doEstudio.aula.minha === "reposicao" ? " · reposição" : ""}`,
        acoes: [
          { rotulo: "Ver no estúdio", href: `/aluno/estudio/${doEstudio.e.id}` },
          { rotulo: "Avisar falta", href: `/aluno/estudio/${doEstudio.e.id}?aula=${doEstudio.aula.id}` },
        ],
      }
    : proxima
      ? {
          dia: acaoDoDia(proxima.inicio),
          hora: emBrasilia(proxima.inicio).hora,
          titulo: `${focoDaProxima ?? "Treino"} com ${nomeDe(proxima.vinculoId)}`,
          local: proxima.local,
          acoes: [
            { rotulo: "Ver treino", href: "/aluno/treinos" },
            { rotulo: "Remarcar ou cancelar", href: "/aluno/aulas" },
          ],
        }
      : null;
  const cobranca = (c: (typeof cobrancas)[number]) => {
    const atrasada = situacaoDaCobranca(c, hoje) === "atrasada";
    return (
      <Link key={c.id} href="/aluno/pagamentos" className={`flex items-center gap-3 rounded-[16px] bg-surface p-4 text-[17px] text-ink ${atrasada ? "border-2 border-bad" : ""}`}>
        <span className="min-w-0 flex-1">
          <strong className={`block ${atrasada ? "text-bad" : ""}`}>Mensalidade {textoDoVencimento(c.vencimento, hoje).split(" (")[0]}</strong>
          <span className="text-ink-2">{c.alunoAvisouEm ? `Você avisou que pagou. ${c.personal} vai confirmar.` : `Pagar ${c.personal} com Pix`}</span>
        </span>
        <strong className="letra shrink-0 text-[28px]">{centavosParaReais(c.valorCentavos).replace(/,00$/, "")}</strong>
      </Link>
    );
  };
  // Vaga para pegar agora vai para o topo; quem só espera fica embaixo.
  const vagasAbertas = avisosDeVaga.filter((a) => a.vaga);
  const esperandoVaga = avisosDeVaga.filter((a) => !a.vaga);
  const minhaVez = fila.filter((f) => f.situacao === "oferecida");
  const naFila = fila.filter((f) => f.situacao !== "oferecida");
  const urgente = (c: (typeof cobrancas)[number]) => situacaoDaCobranca(c, hoje) === "atrasada" && !c.alunoAvisouEm;

  return (
    <div className="flex flex-1 flex-col pb-28 lg:pb-12">
      <FaixaDoTopo nome={conta.perfil.nomeCompleto.split(" ")[0]} data={`${DIAS[diaDaSemana(hoje)].curto.toLowerCase()}, ${dataCurta(hoje)}`} />
      {/* Atualiza sozinho quando a aula começa ou termina. */}
      <AtualizarNaHora
        momentos={[aoVivo?.fim, aoVivo && new Date(Date.parse(aoVivo.fim) + 30 * 60_000).toISOString(), proxima?.inicio, doEstudio?.aula.inicio]}
        aCada={!aoVivo && proxima && Date.parse(proxima.inicio) - agora.getTime() < 2 * 3_600_000 ? 60_000 : undefined}
      />

      {/* Decisões 108 e 113: a aula acontecendo agora e tudo o que precisa do aluno, antes de qualquer outra coisa. */}
      {/* Decisão 187: no computador, os pedidos em cima e, embaixo, a próxima aula ao lado do resto. */}
      <div className="contents lg:mx-auto lg:grid lg:w-full lg:max-w-5xl lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:items-start lg:gap-8 lg:px-8 lg:pt-8">
      <div className="mx-auto flex w-full max-w-md flex-col gap-4 px-5 py-5 empty:hidden lg:col-span-2 lg:-mb-4 lg:block lg:max-w-none lg:columns-2 lg:p-0 lg:*:mb-4 lg:*:break-inside-avoid lg:has-[>:only-child]:columns-1">
      {/* Decisão 171: criou a conta pelo link do personal e ainda não aceitou. */}
      {convite && <ConvitePendente codigo={convite.codigo} personal={convite.personal} falta={perfilCompleto(conta) ? null : juntarComE(faltaNoPerfil(conta))} />}

      {painel && <PainelDaAula d={painel} />}

      {personais
        .filter((p) => suspensas[p.vinculoId])
        .map((p) => (
          <Link
            key={p.vinculoId}
            href="/aluno/pagamentos"
            role="alert"
            className="flex items-center gap-3 rounded-[24px] border-2 border-bad bg-surface p-4"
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

      {vagasAbertas.length > 0 && <AvisosDeVaga lista={vagasAbertas} />}
      {minhaVez.length > 0 && <FilaDeEspera lista={minhaVez} />}
      {cobrancas.filter(urgente).map(cobranca)}
      {/* Decisão 183: a mensalidade atrasada do estúdio também sobe. */}
      {estudios
        .filter((x) => x.mensalidade && x.mensalidade.vencimento < hoje)
        .map(({ e, mensalidade: c }) => (
          <Link key={"est" + e.id} href="/aluno/pagamentos" className="flex items-center gap-3 rounded-[16px] border-2 border-bad bg-surface p-4 text-[17px] text-ink">
            <span className="min-w-0 flex-1">
              <strong className="block text-bad">
                {c!.tipo === "taxa" ? "Taxa de matrícula" : "Mensalidade"} {textoDoVencimento(c!.vencimento, hoje).split(" (")[0]}
              </strong>
              <span className="text-ink-2">Pagar {e.nome} com Pix</span>
            </span>
            <strong className="letra shrink-0 text-[28px]">{centavosParaReais(c!.valorCentavos).replace(/,00$/, "")}</strong>
          </Link>
        ))}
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

      </div>

      {destaque ? (
        <DestaqueDaAula aula={destaque} />
      ) : personais.length === 0 && estudios.length === 0 ? (
        !convite && (
          <DestaqueSemAula
            titulo="Falta o seu professor"
            texto='Já recebeu um link de convite? Abra o link de novo e toque em "Aceitar convite". Se não, peça ao seu personal.'
          />
        )
      ) : (
        <DestaqueSemAula titulo="Nenhuma aula marcada" texto="Quando houver uma aula sua, ela aparece aqui." />
      )}

      <div className="mx-auto flex w-full max-w-md flex-col gap-5 px-5 pt-5 text-white *:empty:hidden lg:max-w-none lg:p-0">
        {(personais.length > 0 || estudios.length > 0) && <SemanaDoAluno hoje={diaDaSemana(hoje)} dias={semana} />}
        <NumerosDoAluno lista={numeros} />
        {cobrancas.filter((c) => !urgente(c)).map(cobranca)}

        <div className="flex flex-col gap-4 text-ink empty:hidden">
      <InstalarApp />
      <AtivarNotificacoes texto="Receba o lembrete 1 hora antes da aula, as respostas do seu personal e o aviso de vencimento da matrícula." />
      <ComunicadosDoAluno lista={comunicados} />
      {meusPedidos.length > 0 && <PedidosDeFrequencia lista={meusPedidos} coordenacao={false} />}
      {esperandoVaga.length > 0 && <AvisosDeVaga lista={esperandoVaga} />}
      {naFila.length > 0 && <FilaDeEspera lista={naFila} />}
        </div>

        {estudios.map(({ e, proxima: p, reposicoes, mensalidade }) => {
          // Decisão 101: faltando 10 dias ou menos, a reposição fica em destaque (sem notificação no celular).
          const vencendo = reposicoes.length > 0 && reposicoes[0].validoAte <= somarDias(hoje, 10);
          return (
            <Link key={e.id} href={`/aluno/estudio/${e.id}`} className="flex items-center gap-3 border-t border-white/20 pt-4">
              <span className="min-w-0 flex-1">
                <span className="block text-[17px] font-bold break-words">{e.nome}</span>
                <span className="block text-[17px] text-claro">{p ? `${p.modalidade}: ${quando(p.inicio)}` : "Nenhuma aula sua nos próximos dias"}</span>
                {reposicoes.length > 0 && (
                  <span className={`block text-[17px] ${vencendo ? "font-bold text-lime" : "text-claro"}`}>
                    {reposicoes.length} {reposicoes.length === 1 ? "reposição" : "reposições"} para usar até {dataCurta(reposicoes[0].validoAte)}
                    {vencendo && ". Marque já"}
                  </span>
                )}
                {mensalidade && mensalidade.vencimento >= hoje && (
                  <span className="block text-[17px] font-bold text-lime">
                    {mensalidade.tipo === "taxa" ? "Taxa de matrícula" : "Mensalidade"} vence {dataCurta(mensalidade.vencimento)}: pagar
                  </span>
                )}
              </span>
              <span className="text-[22px]" aria-hidden="true">›</span>
            </Link>
          );
        })}

        <SeusProfessores lista={professores} conversa={Object.fromEntries(personais.map((p) => [p.vinculoId, linkWhatsapp(p.whatsapp, `Oi, ${p.nome.split(" ")[0]}!`)]))} />
      </div>
      </div>
    </div>
  );
}
