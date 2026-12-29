import type { Metadata } from "next";
import Link from "next/link";
import { assinaturaDoContrato } from "@/data/contrato";
import { Suspense } from "react";
import { AnotacoesDoAluno } from "@/components/agenda/AnotacoesDoAluno";
import { listarAnotacoes } from "@/data/anotacoes";
import { AbasDaFicha } from "@/components/agenda/AbasDaFicha";
import { RespostasDosQuestionarios } from "@/components/online/RespostasDosQuestionarios";
import { listarCheckins } from "@/data/questionarios";
import { ConvidarParaConta } from "@/components/agenda/ConvidarParaConta";
import { PausasDoAluno } from "@/components/agenda/PausasDoAluno";
import { EncerrarVinculo } from "@/components/agenda/EncerrarVinculo";
import { SuspensaoAutomatica } from "@/components/agenda/SuspensaoAutomatica";
import { EvolucaoDasCargas } from "@/components/agenda/EvolucaoDasCargas";
import { TreinoDaFicha } from "@/components/agenda/TreinoDaFicha";
import { CalendarioDeTreinos } from "@/components/agenda/CalendarioDeTreinos";
import { Avatar } from "@/components/Avatar";
import { BotaoVoltar } from "@/components/BotaoVoltar";
import { Cabecalho, Carregando } from "@/components/Formulario";
import { Icone } from "@/components/Icone";
import { ReposicoesGuardadas } from "@/components/ReposicoesGuardadas";
import { aulasDoMes, reposicoesDoVinculo } from "@/data/aulas";
import { ReposicoesDoAluno } from "@/components/agenda/ReposicoesDoAluno";
import { lerRegras } from "@/data/aulas";
import { listarCobrancas } from "@/data/cobrancas";
import { listarPausas } from "@/data/pausas";
import { lerFichaDoAluno } from "@/data/convites";
import { exigirPersonal } from "@/data/exigir-personal";
import { evolucaoDoTreino, treinoCompleto, calendarioDeTreinos, treinosFeitos } from "@/data/treino";
import { lerMatricula, matriculasSuspensas, proximaAulaPorAluno } from "@/data/matriculas";
import { rotuloGenero, rotuloNivel } from "@/lib/aluno";
import { resumoDoMes } from "@/lib/aula";
import { linkWhatsapp } from "@/lib/convite";
import { COR_COBRANCA, descricaoDaCobranca, ROTULO_COBRANCA, situacaoDaCobranca } from "@/lib/cobranca";
import { agoraEmBrasilia, dataCurta } from "@/lib/expediente";
import { centavosParaReais, resumoDaModalidade, resumoDosHorarios, textoDaAula } from "@/lib/matricula";
import { formatarWhatsapp } from "@/lib/personal";
import { origemDoSite } from "@/lib/supabase/servidor";
import { dataCompleta, fimDaMatricula } from "@/lib/plano";
import { AvaliacaoFisica } from "@/components/agenda/AvaliacaoFisica";
import { FormulariosDaFicha } from "@/components/agenda/FormulariosDaFicha";
import { avaliacoesDoVinculo, pedidoDeAvaliacao } from "@/data/avaliacoes";
import { formulariosDoVinculo } from "@/data/formularios-personal";

export const metadata: Metadata = {
  title: "Ficha do aluno",
};

export default function PaginaFichaDoAluno({ params }: PageProps<"/agenda/alunos/[vinculo]">) {
  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col lg:max-w-4xl">
      <Cabecalho titulo="Aluno">
        <BotaoVoltar reserva="/agenda/alunos" className="hover:bg-surface-2" />
      </Cabecalho>
      <Suspense fallback={<Carregando />}>
        <Ficha params={params} />
      </Suspense>
    </div>
  );
}

async function Ficha({ params }: { params: PageProps<"/agenda/alunos/[vinculo]">["params"] }) {
  const { vinculo } = await params;
  await exigirPersonal(`/agenda/alunos/${vinculo}`);
  const hojeBr = agoraEmBrasilia().data;
  const [a, matricula, proximas, { disponiveis: reposicoes, guardadas }, doMes, cobrancas, suspensas, origem, pausas, regras, treino, evolucao, avaliacoes, formularios, pedidoAvaliacao, contrato, feitos, calendario, checkins, anotacoes] = await Promise.all([
    lerFichaDoAluno(vinculo),
    lerMatricula(vinculo),
    proximaAulaPorAluno(),
    reposicoesDoVinculo(vinculo),
    aulasDoMes(vinculo),
    listarCobrancas(vinculo),
    matriculasSuspensas(),
    origemDoSite(),
    listarPausas(vinculo, hojeBr),
    lerRegras(),
    treinoCompleto(vinculo),
    evolucaoDoTreino(vinculo),
    avaliacoesDoVinculo(vinculo),
    formulariosDoVinculo(vinculo),
    pedidoDeAvaliacao(vinculo),
    assinaturaDoContrato(vinculo),
    treinosFeitos(vinculo),
    calendarioDeTreinos(vinculo, hojeBr.slice(0, 7)),
    listarCheckins(vinculo),
    listarAnotacoes(vinculo),
  ]);
  const fimDoPlanoAtual = matricula ? fimDaMatricula(matricula, hojeBr) : null;
  const suspensaDesde = suspensas[vinculo];
  const hoje = agoraEmBrasilia().data;
  const atrasado = cobrancas.some((c) => situacaoDaCobranca(c, hoje) === "atrasada");
  const resumo = resumoDoMes(doMes);
  const proxima = proximas[vinculo];

  if (!a)
    return (
      <div className="flex flex-col gap-3 px-[18px] pt-4 text-[15px] text-ink-2">
        <p>Este aluno não está mais ligado a você, ou o endereço está errado.</p>
        <Link href="/agenda/alunos" className="font-semibold text-brand">
          Ver meus alunos
        </Link>
      </div>
    );

  const primeiro = a.nomeCompleto.split(" ")[0];
  const online = matricula != null && matricula.modalidade !== "presencial";
  const soma = (l: number[]) => l.reduce((n, v) => n + v, 0);
  // Em aberto primeiro (a que vence antes em cima); depois as outras, da mais nova para a mais antiga.
  const abertas = cobrancas.filter((c) => c.situacao === "aberta");
  const extrato = [...abertas, ...cobrancas.filter((c) => c.situacao !== "aberta").reverse()];
  const linhaDaCobranca = (c: (typeof cobrancas)[number]) => {
    const sc = situacaoDaCobranca(c, hoje);
    return (
      <li key={c.id}>
        <Link
          href={`/agenda/cobrancas/${c.id}`}
          className={`flex items-center gap-2 rounded-full border bg-surface px-3 py-2.5 text-[15px] ${sc === "atrasada" ? "border-bad/50" : "border-line"}`}
        >
          <span className="min-w-0 flex-1">
            <span className="block truncate">{descricaoDaCobranca(c)}</span>
            <span className="block text-[13px] text-ink-3">{c.situacao === "aberta" ? "vence" : "venceu"} em {dataCurta(c.vencimento)}</span>
          </span>
          <span className="font-bold tabular-nums">{centavosParaReais(c.situacao === "paga" ? (c.valorPagoCentavos ?? c.valorCentavos) : c.valorCentavos)}</span>
          <span className={`rounded-full px-2 py-0.5 text-[13px] font-bold ${COR_COBRANCA[sc]}`}>{ROTULO_COBRANCA[sc]}</span>
        </Link>
      </li>
    );
  };
  const endereco = [a.endereco, a.bairro, a.cidade, a.cep].filter(Boolean).join(" · ");

  return (
    <>
    {/* Decisão 182: o nome na faixa, com o que mais se faz a partir da ficha a um toque. */}
    <div className="topo-area flex flex-col gap-3 px-[18px] pt-1 pb-4 xl:flex-row xl:flex-wrap xl:items-center">
      <div className="flex items-center gap-3 xl:flex-1">
        <Avatar nome={a.nomeCompleto} cor="av6" tamanho="medio" />
        <div className="min-w-0 flex-1">
          <h2 className="text-[30px]! leading-none! break-words">{a.nomeCompleto}</h2>
          <p className="mt-1 text-[15px] text-ink-3">
            {[`${a.idade} anos${a.semConta?.menor ? " (menor)" : ""}`, a.semConta ? "não usa o app" : rotuloGenero(a.genero), `desde ${new Date(a.aceitoEm).toLocaleDateString("pt-BR", { month: "2-digit", year: "numeric", timeZone: "America/Sao_Paulo" })}`].join(" · ")}
          </p>
        </div>
      </div>
      {suspensaDesde ? (
        <p className="text-[15px] font-bold text-bad xl:order-last xl:basis-full">
          Matrícula suspensa desde {new Date(`${suspensaDesde}T12:00:00`).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })} · marque a
          mensalidade como paga para liberar
        </p>
      ) : (
        atrasado && <p className="text-[15px] font-bold text-bad xl:order-last xl:basis-full">Mensalidade atrasada</p>
      )}
      <div className="flex gap-2 *:flex-1 xl:shrink-0 xl:*:px-5 xl:*:whitespace-nowrap">
        {a.whatsapp && (
          <a
            href={linkWhatsapp(a.whatsapp, `Oi, ${(a.semConta?.menor && a.semConta.responsavelNome ? a.semConta.responsavelNome : a.nomeCompleto).split(" ")[0]}!`)}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-11 items-center justify-center gap-1.5 rounded-full bg-lime px-3 text-[15px] font-bold text-lime-ink"
          >
            <Icone nome="conversa" className="size-4" /> {a.semConta?.menor ? "Responsável" : "WhatsApp"}
          </a>
        )}
        <Link href={`/agenda/aula/nova?aluno=${vinculo}`} className="flex min-h-11 items-center justify-center gap-1.5 rounded-full border border-line px-3 text-[15px] font-bold">
          <Icone nome="mais" className="size-4" /> Marcar aula
        </Link>
      </div>
    </div>
    <div className="flex flex-col gap-5 px-[18px] pt-4 pb-6">
      {/* Decisão 175: a ficha em abas, para não ser uma lista só. */}
      <AbasDaFicha
        abas={[
          {
            valor: "resumo",
            rotulo: "Resumo",
            emColunas: true,
            conteudo: (
              <>
      {/* Restrições primeiro: é o que o personal precisa ver antes de tudo. */}
      <section
        className={`flex items-start gap-3 rounded-[24px] p-4 lg:col-span-2 ${a.restricoes ? "bg-gold-soft text-gold" : "bg-ok-soft text-ok"}`}
      >
        <Icone nome="escudo" className="mt-0.5 size-5" />
        <div className="text-[15px]">
          <p className="font-bold">
            {a.semConta
              ? a.restricoes ? "Observações" : "Sem observações"
              : a.restricoes ? "Restrições e limitações" : "Sem restrições declaradas"}
          </p>
          {a.restricoes && <p className="mt-1 whitespace-pre-line text-ink">{a.restricoes}</p>}
          {a.restricoesDeclaradasEm && (
            <p className="mt-1 text-[13px] opacity-80">
              Declaração de {new Date(a.restricoesDeclaradasEm).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}
            </p>
          )}
        </div>
      </section>

      {proxima && (
        <section className="flex items-start gap-3 rounded-[24px] bg-brand p-4 text-brand-ink">
          <Icone nome="calendario" className="mt-0.5 size-5 shrink-0" />
          <p className="text-[15px]">
            <span className="block text-[13px] opacity-80">Próxima aula</span>
            <span className="font-bold">{textoDaAula(proxima.inicio, proxima.local)}</span>
          </p>
        </section>
      )}

      {matricula ? (
        <Link href="?aba=cadastro" replace scroll={false} className="flex items-center gap-3 rounded-[24px] border border-line bg-surface p-4">
          <Icone nome="calendario" className="size-5 shrink-0 text-brand" />
          <span className="min-w-0 flex-1">
            <span className="block text-[13px] text-ink-3">{resumoDaModalidade(matricula)}</span>
            <span className="block text-[15px] font-bold">
              {matricula.modalidade === "online" ? "Sem horário na agenda" : resumoDosHorarios(matricula.horarios, matricula.intervaloSemanas)}
            </span>
          </span>
          <span className="text-ink-3" aria-hidden="true">›</span>
        </Link>
      ) : (
        <Link href="?aba=cadastro" replace scroll={false} className="flex items-center gap-3 rounded-[24px] border border-dashed border-brand bg-brand-soft p-4 text-brand">
          <Icone nome="calendario" className="size-5 shrink-0" />
          <span className="flex-1 text-[15px] font-bold">Ainda sem matrícula: criar</span>
          <span aria-hidden="true">›</span>
        </Link>
      )}

      {a.semConta && (
        <section className="flex flex-col gap-3 rounded-[24px] border border-line bg-surface p-4" aria-label="Aluno sem app">
          <div className="flex items-center gap-2">
            <h3 className="flex-1 text-[17px] font-bold">Não usa o app</h3>
            <Link href={`/agenda/alunos/${vinculo}/editar`} className="text-[15px] font-semibold text-brand">
              Editar dados
            </Link>
          </div>
          {a.semConta.menor && a.semConta.responsavelNome && (
            <p className="text-[15px] text-ink-2">
              Responsável: <strong>{a.semConta.responsavelNome}</strong>
              {a.semConta.responsavelWhatsapp && ` · ${formatarWhatsapp(a.semConta.responsavelWhatsapp)}`}. Cobranças e
              avisos pelo WhatsApp vão para o responsável.
            </p>
          )}
          <ConvidarParaConta
            vinculoId={vinculo}
            nome={a.nomeCompleto}
            whatsapp={a.semConta.whatsapp}
            origem={origem}
            codigo={a.semConta.conviteCodigo}
            expiraEm={a.semConta.conviteExpiraEm}
          />
        </section>
      )}

      <section className="grid grid-cols-2 gap-2 lg:col-span-2 xl:grid-cols-4" aria-label="Este mês">
        <Numero titulo="Aulas dadas no mês" valor={resumo.dadas} />
        <Numero titulo="Faltas no mês" valor={resumo.faltas} />
        <Numero titulo="Canceladas no mês" valor={resumo.canceladas} />
        <Numero
          titulo={reposicoes.length === 1 ? "Reposição disponível" : "Reposições disponíveis"}
          valor={reposicoes.length}
          detalhe={reposicoes[0] ? `a 1ª vale até ${dataCurta(reposicoes[0].validoAte)}` : undefined}
        />
      </section>

      {/* Decisão 145: cada reposição com um "x" (combinou outra coisa com o aluno). */}
      <ReposicoesDoAluno lista={reposicoes} />
      <ReposicoesGuardadas lista={guardadas} />

      <Link href={`/agenda/historico?aluno=${vinculo}`} className="self-end text-[15px] font-semibold text-brand lg:col-span-2 lg:justify-self-end">
        Ver calendário de aulas ›
      </Link>

              </>
            ),
          },
          {
            valor: "treinos",
            rotulo: "Treinos",
            conteudo: (
              <>
      {/* Decisão 136: os treinos do aluno (com os dias da semana de cada um) e a evolução nas aulas. */}
      <TreinoDaFicha treino={treino} base={`/agenda/alunos/${vinculo}/treino`} quem="personal" vinculoId={vinculo} />
      {/* Decisão 168: os treinos num mini calendário (verde treinou, vermelho faltou, amarelo marcada); o dia mostra o detalhe. */}
      <CalendarioDeTreinos vinculoId={vinculo} hoje={hojeBr} inicial={calendario} feitos={feitos.lista} />
              </>
            ),
          },
          {
            valor: "evolucao",
            rotulo: "Evolução",
            conteudo: (
              <>
      {evolucao.length > 0 ? (
        <EvolucaoDasCargas pontos={evolucao} />
      ) : (
        <p className="text-[15px] text-ink-3">A evolução das cargas aparece aqui depois do primeiro treino registrado.</p>
      )}
      {/* Decisão 117: relatório do mês (gráficos, total levantado e medidas), para ver e enviar ao aluno. */}
      <Link
        href={`/agenda/alunos/${vinculo}/relatorio`}
        className="flex min-h-12 items-center gap-3 rounded-full border border-line bg-surface px-4 text-[15px] font-bold"
      >
        <Icone nome="estrela" className="size-5 text-brand" />
        <span className="flex-1">Relatório do mês</span>
        <span className="text-ink-3" aria-hidden="true">›</span>
      </Link>

      <AvaliacaoFisica
        vinculoId={vinculo}
        lista={avaliacoes}
        hoje={hojeBr}
        quem="personal"
        pedido={a.semConta ? null : pedidoAvaliacao}
        nomeAluno={a.nomeCompleto.split(" ")[0]}
      />
              </>
            ),
          },
          {
            valor: "anotacoes",
            rotulo: "Anotações",
            conteudo: <AnotacoesDoAluno vinculoId={vinculo} lista={anotacoes} />,
          },
          {
            valor: "questionarios",
            rotulo: "Questionários",
            conteudo: (
              <>
      {/* Decisão 105: ParQ e anamnese (aluno com o app). */}
      {!a.semConta && <FormulariosDaFicha vinculoId={vinculo} nome={a.nomeCompleto} whatsapp={a.whatsapp} lista={formularios} />}
      {a.semConta && <p className="text-[15px] text-ink-3">{primeiro} não usa o app, então não recebe questionários. O convite está em Resumo.</p>}

      {!a.semConta && (checkins.length > 0 || online) && (
        <>
          {checkins.some((c) => !c.respondidoEm) && (
            <p className="rounded-[16px] bg-gold-soft px-3.5 py-2.5 text-[15px] font-semibold text-gold">
              Aguardando resposta: {checkins.filter((c) => !c.respondidoEm).map((c) => c.titulo).join(", ")}
            </p>
          )}
          <RespostasDosQuestionarios respondidos={checkins.filter((c) => c.respondidoEm)} primeiro={primeiro} />
        </>
      )}

      {matricula && matricula.modalidade !== "presencial" && (
        <Link
          href={`/agenda/online/${vinculo}`}
          className="flex items-center gap-3 rounded-[24px] border border-info/40 bg-info-soft p-3.5 text-info"
        >
          <span className="flex-1 text-[15px] font-bold">Enviar e programar questionários</span>
          <span aria-hidden="true">›</span>
        </Link>
      )}
              </>
            ),
          },
          {
            valor: "financeiro",
            rotulo: "Financeiro",
            alerta: atrasado,
            conteudo: (
              <>
      <section className="flex flex-col gap-3 rounded-[24px] border border-line bg-surface p-4" aria-label="Resumo financeiro">
        <div className="grid grid-cols-2 gap-3">
          <p>
            <span className="block text-[13px] text-ink-3">Em aberto</span>
            <span className={`text-[20px] font-extrabold tabular-nums ${atrasado ? "text-bad" : ""}`}>{centavosParaReais(soma(abertas.map((c) => c.valorCentavos)))}</span>
          </p>
          <p>
            <span className="block text-[13px] text-ink-3">Pago em {hoje.slice(0, 4)}</span>
            <span className="text-[20px] font-extrabold text-ok tabular-nums">
              {centavosParaReais(soma(cobrancas.filter((c) => c.situacao === "paga" && c.pagoEm?.startsWith(hoje.slice(0, 4))).map((c) => c.valorPagoCentavos ?? c.valorCentavos)))}
            </span>
          </p>
        </div>
        {matricula?.valorCentavos != null && (
          <p className="text-[15px] text-ink-2">
            {matricula.valorAulaCentavos != null
              ? `${centavosParaReais(matricula.valorAulaCentavos)} por aula`
              : `${centavosParaReais(matricula.valorCentavos)} ${matricula.cicloMeses === 1 ? "por mês" : `a cada ${matricula.cicloMeses} meses`}`}
            {matricula.diaVencimento != null && ` · vence dia ${matricula.diaVencimento}`}
          </p>
        )}
        {matricula && <SuspensaoAutomatica vinculoId={vinculo} ligada={matricula.suspenderSeAtrasar} />}
      </section>

      <section className="flex flex-col gap-1.5" aria-label="Cobranças">
        <div className="flex items-center gap-2">
          <h3 className="flex-1 text-[17px] font-semibold">Cobranças</h3>
          <Link href={`/agenda/cobrancas/nova?aluno=${vinculo}`} className="text-[15px] font-semibold text-brand">
            + Cobrança
          </Link>
        </div>
        {cobrancas.length === 0 && <p className="text-[15px] text-ink-3">Nenhuma cobrança ainda.</p>}
        <ul className="flex flex-col gap-1.5">{extrato.slice(0, 6).map(linhaDaCobranca)}</ul>
        {extrato.length > 6 && (
          <details className="group">
            <summary className="cursor-pointer list-none py-2 text-center text-[15px] font-bold text-brand group-open:hidden">Ver mais {extrato.length - 6}</summary>
            <ul className="flex flex-col gap-1.5">{extrato.slice(6).map(linhaDaCobranca)}</ul>
          </details>
        )}
      </section>
              </>
            ),
          },
          {
            valor: "cadastro",
            rotulo: "Cadastro",
            conteudo: (
              <>
        {/* Decisão 126: se o aluno já assinou o contrato atual. */}
        {!a.semConta && contrato !== "sem" && (
          <p className={`text-[13px] font-semibold ${contrato.assinadoEm ? "text-ok" : "text-gold"}`}>
            {contrato.assinadoEm
              ? `Contrato assinado em ${new Date(contrato.assinadoEm).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}`
              : "Ainda não assinou o contrato (assina ao abrir o app)"}
          </p>
        )}
      {matricula ? (
        <>
        <section className="flex flex-col gap-2 rounded-[24px] border border-line bg-surface p-4">
          <div className="flex items-center gap-2">
            <Icone nome="calendario" className="size-[18px] text-brand" />
            <h3 className="flex-1 text-[17px] font-bold">Matrícula</h3>
            <Link href={`/agenda/alunos/${vinculo}/matricula`} className="text-[15px] font-semibold text-brand">
              Alterar
            </Link>
          </div>
          <p className="text-[13px] font-bold text-brand">{resumoDaModalidade(matricula)}</p>
          <p className="text-[17px] font-extrabold">
            {matricula.modalidade === "online"
              ? "Sem horário na agenda"
              : resumoDosHorarios(matricula.horarios, matricula.intervaloSemanas)}
          </p>
          <p className="text-[15px] text-ink-2">
            {[
              matricula.modalidade !== "online" && `Aulas de ${matricula.duracao} min`,
              matricula.modalidade !== "online" && matricula.local,
              matricula.valorCentavos != null &&
                (matricula.valorAulaCentavos != null
                  ? `${centavosParaReais(matricula.valorAulaCentavos)} por aula, cobrado pelas aulas ${matricula.cicloMeses === 1 ? "do mês" : "do período"}`
                  : `${centavosParaReais(matricula.valorCentavos)} ${matricula.cicloMeses === 1 ? "por mês" : `a cada ${matricula.cicloMeses} meses`}${matricula.valorForaDoPadrao ? " (fora do padrão)" : ""}`),
              matricula.diaVencimento != null && `vence dia ${matricula.diaVencimento}`,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <p className="text-[13px] text-ink-3">
            Desde {new Date(`${matricula.inicio}T12:00:00`).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}
            {fimDoPlanoAtual && ` · ${fimDoPlanoAtual === matricula.fim ? "termina em" : "plano atual até"} ${dataCompleta(fimDoPlanoAtual)}`}
          </p>
        </section>
          <PausasDoAluno
            vinculoId={vinculo}
            nome={a.nomeCompleto}
            pausas={pausas.atuais}
            diasUsados={pausas.diasComDescontoNoAno}
            limite={regras.pausaDias}
            valorMensalCentavos={matricula.valorCentavos != null ? Math.round(matricula.valorCentavos / matricula.cicloMeses) : null}
            hoje={hojeBr}
          />
        </>
      ) : (
        <Link
          href={`/agenda/alunos/${vinculo}/matricula`}
          className="flex items-center gap-3 rounded-[24px] border border-dashed border-brand bg-brand-soft p-4 text-brand"
        >
          <Icone nome="calendario" className="size-5" />
          <span className="flex-1">
            <span className="block text-[15px] font-bold">Criar matrícula</span>
            <span className="block text-[13px]">Horários fixos, local e valor. As aulas entram na sua agenda.</span>
          </span>
          <span aria-hidden="true">›</span>
        </Link>
      )}

      {a.semConta ? (
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2.5 rounded-[24px] border border-line bg-surface p-4 text-[15px]">
        <Linha nome="Nascimento" valor={new Date(`${a.semConta.dataNascimento}T12:00:00`).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })} />
        <Linha nome="WhatsApp do aluno" valor={a.semConta.whatsapp ? formatarWhatsapp(a.semConta.whatsapp) : null} />
        {a.semConta.menor && (
          <Linha
            nome="Responsável"
            valor={[a.semConta.responsavelNome, a.semConta.responsavelWhatsapp && formatarWhatsapp(a.semConta.responsavelWhatsapp)].filter(Boolean).join(" · ") || null}
          />
        )}
      </dl>
      ) : (
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2.5 rounded-[24px] border border-line bg-surface p-4 text-[15px]">
        <Linha nome="Objetivo" valor={a.objetivo} desde={a.datas.objetivo} />
        <Linha nome="Nível" valor={rotuloNivel(a.nivel)} />
        <Linha nome="Peso" valor={a.pesoKg != null ? `${a.pesoKg.toLocaleString("pt-BR")} kg` : null} desde={a.datas.peso_kg} />
        <Linha nome="Altura" valor={a.alturaCm != null ? `${a.alturaCm.toLocaleString("pt-BR")} cm` : null} desde={a.datas.altura_cm} />
        <Linha nome="Outras medidas" valor={a.outrasMedidas} desde={a.datas.outras_medidas} />
        <Linha nome="Endereço" valor={endereco || null} />
        <Linha
          nome="WhatsApp"
          valor={a.whatsapp ? `${formatarWhatsapp(a.whatsapp)}${a.avisosWhatsapp ? "" : " (não quer avisos)"}` : "Não informado"}
        />
      </dl>
      )}

      <EncerrarVinculo
        vinculoId={a.vinculoId}
        depois="/agenda/alunos"
        aviso={
          a.semConta
            ? `Ao encerrar, ${a.nomeCompleto.split(" ")[0]} sai da sua lista de alunos e as aulas futuras saem da agenda.`
            : `Ao encerrar, ${a.nomeCompleto.split(" ")[0]} sai da sua lista de alunos, as aulas futuras saem da agenda e você deixa de ver o cadastro dele. A conta do aluno continua existindo.`
        }
      />
              </>
            ),
          },
        ]}
      />
    </div>
    </>
  );
}

function Numero({ titulo, valor, detalhe }: { titulo: string; valor: number; detalhe?: string }) {
  return (
    <div className="rounded-[16px] border border-line bg-surface px-3 py-2.5">
      <p className="text-[24px] font-extrabold tabular-nums">{valor}</p>
      <p className="text-[13px] text-ink-3">{titulo}</p>
      {detalhe && <p className="text-[13px] text-ink-3">{detalhe}</p>}
    </div>
  );
}

function Linha({ nome, valor, desde }: { nome: string; valor: string | null; desde?: string }) {
  return (
    <>
      <dt className="text-ink-3">{nome}</dt>
      <dd className="font-semibold">
        {valor || <span className="font-normal text-ink-3">—</span>}
        {valor && desde && (
          <span className="block text-[13px] font-normal text-ink-3">
            informado em {new Date(desde).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}
          </span>
        )}
      </dd>
    </>
  );
}
