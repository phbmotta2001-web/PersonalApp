import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { EncerrarVinculo } from "@/components/agenda/EncerrarVinculo";
import { BotaoVoltar } from "@/components/BotaoVoltar";
import { Avatar } from "@/components/Avatar";
import { Cabecalho, Carregando } from "@/components/Formulario";
import { Icone } from "@/components/Icone";
import { listarMeusPersonais } from "@/data/convites";
import { professoresDoAluno } from "@/data/perfil-professor";
import { exigirAluno } from "@/data/exigir-aluno";
import { AulasDoAluno } from "@/components/aluno/AulasDoAluno";
import { CobrancasDoAluno } from "@/components/aluno/CobrancasDoAluno";
import { regrasParaAluno } from "@/data/aluno-aulas";
import { ReposicoesGuardadas } from "@/components/ReposicoesGuardadas";
import { reposicoesDoVinculo } from "@/data/aulas";
import { cobrancasDoAluno, pixDaCobranca, pixParaAluno } from "@/data/cobrancas";
import { checkinsPendentesDoAluno } from "@/data/questionarios";
import { evolucaoDoTreino, meusRelatorios } from "@/data/treino";
import { nomeDoMes } from "@/lib/relatorio";
import { EvolucaoDasCargas } from "@/components/agenda/EvolucaoDasCargas";
import { AvaliacaoFisica } from "@/components/agenda/AvaliacaoFisica";
import { avaliacoesDoVinculo, pedidoDeAvaliacao } from "@/data/avaliacoes";
import { lerMatricula, matriculasSuspensas, pedidosRecusadosDoAluno, proximasAulasDoAluno } from "@/data/matriculas";
import { linkWhatsapp } from "@/lib/convite";
import { agoraEmBrasilia } from "@/lib/expediente";
import { resumoDaModalidade, resumoDosHorarios } from "@/lib/matricula";
import { formatarWhatsapp } from "@/lib/personal";

export const metadata: Metadata = {
  title: "Meu personal",
};

export default function PaginaMeuPersonal({ params }: PageProps<"/aluno/personal/[vinculo]">) {
  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col pb-28">
      <Cabecalho titulo="Seu personal">
        <BotaoVoltar reserva="/aluno" className="hover:bg-surface-2" />
      </Cabecalho>
      <Suspense fallback={<Carregando />}>
        <Conteudo params={params} />
      </Suspense>
    </div>
  );
}

// Uma aba por personal ligado ao aluno.
async function Conteudo({ params }: { params: PageProps<"/aluno/personal/[vinculo]">["params"] }) {
  const { vinculo } = await params;
  await exigirAluno(`/aluno/personal/${vinculo}`);
  const personais = await listarMeusPersonais();
  const p = personais.find((x) => x.vinculoId === vinculo);

  if (!p)
    return (
      <>

        <div className="flex flex-col gap-3 px-[18px] pt-4 text-[15px] text-ink-2">
          <p>Você não está mais ligado a este personal.</p>
          <Link href="/aluno" className="font-semibold text-brand">
            Voltar para a minha área
          </Link>
        </div>
      </>
    );

  const primeiro = p.nome.split(" ")[0];
  const [matricula, aulas, { disponiveis: reposicoes, guardadas }, regras, recusados, cobrancas, pixDoPersonal, questionarios, suspensas, evolucao, avaliacoes, pedidoAvaliacao, relatorios, professores] = await Promise.all([
    lerMatricula(vinculo),
    proximasAulasDoAluno(vinculo),
    reposicoesDoVinculo(vinculo),
    regrasParaAluno(vinculo),
    pedidosRecusadosDoAluno(vinculo),
    cobrancasDoAluno(vinculo),
    pixParaAluno(vinculo),
    checkinsPendentesDoAluno(vinculo),
    matriculasSuspensas(),
    evolucaoDoTreino(vinculo),
    avaliacoesDoVinculo(vinculo),
    pedidoDeAvaliacao(vinculo),
    meusRelatorios(),
    professoresDoAluno(),
  ]);
  const professor = professores.find((x) => x.vinculoId === vinculo);
  const meusRelatoriosAqui = relatorios.filter((r) => r.vinculoId === vinculo);
  const suspensaDesde = suspensas[vinculo];
  const hoje = agoraEmBrasilia().data;
  const pixPorCobranca = Object.fromEntries(
    (
      await Promise.all(
        cobrancas.filter((c) => c.situacao === "aberta").map(async (c) => [c.id, await pixDaCobranca(pixDoPersonal, c)] as const),
      )
    ).filter((par): par is readonly [string, { codigo: string; qrSvg: string }] => par[1] !== null),
  );

  return (
    <>

      <div className="flex flex-col gap-5 px-[18px] pt-3 pb-6">
        <div className="flex items-center gap-3 rounded-[24px] bg-deep p-4 text-on-deep">
          <Avatar nome={p.nome} cor="av1" foto={professor?.fotoId} tamanho="medio" />
          <div className="min-w-0 flex-1">
            <p className="text-[17px] font-extrabold">{p.nome}</p>
            <p className="text-[15px] text-on-deep-2">
              Seu personal desde {new Date(p.aceitoEm).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}
              {p.cref && ` · CREF ${p.cref}`}
            </p>
            {professor && (
              <Link href={`/aluno/professor/${professor.id}`} className="inline-flex min-h-9 items-center text-[15px] font-bold underline underline-offset-4">
                Ver perfil
              </Link>
            )}
          </div>
        </div>

        {/* Decisão 108: o que o personal pediu fica em cima. Com o pedido em aberto, a avaliação sobe. */}
        {!suspensaDesde && questionarios.map((q) => (
          <Link
            key={q.id}
            href={`/aluno/questionario/${q.id}`}
            className="flex items-center gap-3 rounded-[24px] border-2 border-gold bg-gold-soft p-4"
          >
            <span className="flex-1">
              <span className="block text-[15px] font-bold text-gold">{q.titulo}</span>
              <span className="block text-[13px] text-ink-2">{primeiro} está esperando suas respostas. Leva uns 2 minutos.</span>
            </span>
            <span className="rounded-[16px] bg-brand px-3 py-2 text-[15px] font-bold text-brand-ink">Responder</span>
          </Link>
        ))}

        {pedidoAvaliacao?.pedidaEm && <AvaliacaoFisica vinculoId={vinculo} lista={avaliacoes} hoje={hoje} quem="aluno" pedido={pedidoAvaliacao} />}

        <a
          href={linkWhatsapp(p.whatsapp, `Oi, ${primeiro}!`)}
          target="_blank"
          rel="noopener noreferrer"
          className="flex min-h-11 items-center justify-center gap-1.5 rounded-full border border-line bg-surface px-3 text-[15px] font-bold"
        >
          <Icone nome="conversa" className="size-4" /> Mensagem no WhatsApp · {formatarWhatsapp(p.whatsapp)}
        </a>

        {suspensaDesde && (
          <section className="flex flex-col gap-2 rounded-[24px] border-2 border-bad bg-bad/5 p-4" role="alert">
            <p className="flex items-center gap-2 text-[17px] font-extrabold text-bad">
              <Icone nome="cadeado" className="size-5" /> Matrícula suspensa
            </p>
            <p className="text-[15px] text-ink-2">
              Sua matrícula venceu sem pagamento e está suspensa desde{" "}
              {new Date(`${suspensaDesde}T12:00:00`).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}. Enquanto isso, você não consegue
              cancelar, remarcar nem marcar aulas, nem responder questionários.
            </p>
            <p className="text-[15px] font-semibold">
              Pague abaixo e toque em &quot;Já paguei&quot;. Quando {primeiro} confirmar, tudo volta ao normal.
            </p>
          </section>
        )}

        {suspensaDesde ? null : matricula ? (
          <section className="flex flex-col gap-3 rounded-[24px] border border-line bg-surface p-4">
            <div>
              <p className="text-[13px] font-semibold text-ink-3">{resumoDaModalidade(matricula)}</p>
              {matricula.modalidade === "online" ? (
                <p className="text-[17px] font-bold">Acompanhamento online com {primeiro}</p>
              ) : (
                <>
                  <p className="text-[17px] font-extrabold">
                    {resumoDosHorarios(matricula.horarios, matricula.intervaloSemanas)}
                  </p>
                  <p className="text-[15px] text-ink-2">
                    {[`Aulas de ${matricula.duracao} min`, matricula.local].filter(Boolean).join(" · ")}
                  </p>
                </>
              )}
            </div>
          </section>
        ) : (
          <section className="rounded-[24px] border border-dashed border-line p-4 text-[15px] text-ink-3">
            {primeiro} ainda não marcou seus horários fixos. Quando marcar, suas aulas aparecem aqui.
          </section>
        )}

        {/* Decisão 136: os treinos ficam na aba Treinos; aqui, a evolução nas aulas. */}
        <EvolucaoDasCargas pontos={evolucao} />
        {/* Decisão 117: os relatórios do mês que o personal enviou. */}
        {meusRelatoriosAqui.length > 0 && (
          <section className="flex flex-col gap-1 rounded-[24px] border border-line bg-surface px-4 py-3" aria-label="Relatórios do mês">
            <h3 className="text-[17px] font-bold">Relatórios do mês</h3>
            <ul className="flex flex-col divide-y divide-line">
              {meusRelatoriosAqui.map((r) => (
                <li key={r.mes}>
                  <Link href={`/aluno/personal/${vinculo}/relatorio/${r.mes}`} className="flex items-center gap-2 py-2.5 text-[15px] font-semibold">
                    <Icone nome="estrela" className="size-4 text-brand" />
                    <span className="flex-1 first-letter:uppercase">{nomeDoMes(r.mes)}</span>
                    <span className="text-ink-3" aria-hidden="true">›</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Decisões 105 e 107: a evolução; o aluno também registra, e vê o pedido do personal. */}
        {!pedidoAvaliacao?.pedidaEm && <AvaliacaoFisica vinculoId={vinculo} lista={avaliacoes} hoje={hoje} quem="aluno" pedido={pedidoAvaliacao} />}

        {!suspensaDesde && <ReposicoesGuardadas lista={guardadas} />}
        {!suspensaDesde && (aulas.length > 0 || reposicoes.length > 0 || recusados.length > 0) && (
          <section className="rounded-[24px] border border-line bg-surface p-4">
            <AulasDoAluno
              vinculoId={vinculo}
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
              agora={new Date().toISOString()}
            />
          </section>
        )}

        {cobrancas.length > 0 && (
          <section className="rounded-[24px] border border-line bg-surface p-4">
            <CobrancasDoAluno cobrancas={cobrancas} pix={pixPorCobranca} nomePersonal={p.nome} hoje={hoje} />
          </section>
        )}

        <p className="text-[13px] text-ink-3">
          {primeiro} vê o seu perfil completo (objetivo, nível, restrições, medidas, endereço e WhatsApp), sua idade e o
          dia do seu aniversário. Nunca o seu e-mail.
        </p>

        <EncerrarVinculo
          vinculoId={p.vinculoId}
          depois="/aluno"
          aviso={`Ao encerrar, ${primeiro} deixa de ver o seu cadastro e você sai da lista de alunos dele. Sua conta continua existindo.`}
        />
      </div>
    </>
  );
}
