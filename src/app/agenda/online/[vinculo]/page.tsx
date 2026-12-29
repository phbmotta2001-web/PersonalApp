import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BotaoVoltar } from "@/components/BotaoVoltar";
import { Cabecalho, Carregando } from "@/components/Formulario";
import { LinkWhatsappQuestionario } from "@/components/online/LinkWhatsappQuestionario";
import { RespostasDosQuestionarios } from "@/components/online/RespostasDosQuestionarios";
import { ProgramacoesDoAluno } from "@/components/online/ProgramacoesDoAluno";
import { listarMeusAlunos } from "@/data/convites";
import { exigirPersonal } from "@/data/exigir-personal";
import { lerMatricula } from "@/data/matriculas";
import { listarCheckins, listarProgramacoes, listarQuestionarios } from "@/data/questionarios";
import { linkWhatsapp } from "@/lib/convite";
import { agoraEmBrasilia, diaDaSemana, emBrasilia } from "@/lib/expediente";
import { resumoDaModalidade } from "@/lib/matricula";
import { mensagemDoQuestionario } from "@/lib/questionario";
import { origemDoSite } from "@/lib/supabase/servidor";

export const metadata: Metadata = {
  title: "Acompanhamento online",
};

export default function PaginaAlunoOnline({ params }: PageProps<"/agenda/online/[vinculo]">) {
  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col lg:max-w-3xl">
      <Cabecalho titulo="Acompanhamento">
        <BotaoVoltar reserva="/agenda/online" className="hover:bg-surface-2" />
      </Cabecalho>
      <Suspense fallback={<Carregando />}>
        <Conteudo params={params} />
      </Suspense>
    </div>
  );
}

const quando = (iso: string) => {
  const { data, hora } = emBrasilia(iso);
  return `${data.slice(8, 10)}/${data.slice(5, 7)} às ${hora}`;
};

async function Conteudo({ params }: { params: PageProps<"/agenda/online/[vinculo]">["params"] }) {
  const { vinculo } = await params;
  await exigirPersonal(`/agenda/online/${vinculo}`);
  const hoje = agoraEmBrasilia().data;
  const [alunos, matricula, questionarios, programacoes, checkins, origem] = await Promise.all([
    listarMeusAlunos(),
    lerMatricula(vinculo),
    listarQuestionarios(),
    listarProgramacoes(vinculo),
    listarCheckins(vinculo),
    origemDoSite(),
  ]);
  const aluno = alunos.find((a) => a.vinculoId === vinculo && a.situacao === "ativo");
  if (!aluno)
    return (
      <div className="flex flex-col gap-3 px-[18px] pt-4 text-[15px] text-ink-2">
        <p>Este aluno não está mais ligado a você.</p>
        <Link href="/agenda/online" className="font-semibold text-brand">
          Ver alunos online
        </Link>
      </div>
    );

  const primeiro = aluno.nome.split(" ")[0];
  const pendentes = checkins.filter((c) => !c.respondidoEm);
  const respondidos = checkins.filter((c) => c.respondidoEm);

  return (
    <div className="flex flex-col gap-5 px-[18px] pt-2 pb-6">
      <header className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[20px] font-extrabold">{aluno.nome}</h2>
          <p className="text-[13px] font-bold text-info">{matricula ? resumoDaModalidade(matricula) : "Sem matrícula"}</p>
        </div>
        <Link href={`/agenda/alunos/${vinculo}`} className="text-[15px] font-semibold text-brand">
          Ficha ›
        </Link>
      </header>

      {pendentes.length > 0 && (
        <section className="flex flex-col gap-2" aria-label="Questionários pendentes">
          <h2 className="text-[17px] font-semibold">Aguardando resposta</h2>
          {pendentes.map((c) => (
            <div key={c.id} className="flex items-center gap-3 rounded-[16px] border border-gold bg-gold-soft p-3">
              <span className="min-w-0 flex-1 text-[15px]">
                <span className="block font-bold text-gold">{c.titulo}</span>
                <span className="block text-[13px] text-ink-2">
                  desde {quando(c.disponivelEm)}
                  {c.enviadoEm ? ` · link enviado em ${quando(c.enviadoEm)}` : " · link ainda não enviado"}
                </span>
              </span>
              <LinkWhatsappQuestionario
                checkinId={c.id}
                enviado={!!c.enviadoEm}
                href={linkWhatsapp(aluno.whatsapp, mensagemDoQuestionario(primeiro, c.titulo, `${origem}/aluno/questionario/${c.id}`))}
              />
            </div>
          ))}
        </section>
      )}

      {aluno.semConta ? (
        // Sem conta, o aluno não tem como abrir o questionário (precisa entrar no P-Bell).
        <p className="rounded-[16px] border border-dashed border-line p-3 text-[15px] text-ink-3">
          {primeiro} não usa o app, então não recebe questionários. Para isso, convide-o para ter conta (na ficha do aluno).
        </p>
      ) : (
        <ProgramacoesDoAluno
          vinculoId={vinculo}
          programacoes={programacoes}
          questionarios={questionarios}
          hoje={hoje}
          diaSemanaHoje={diaDaSemana(hoje)}
        />
      )}

      <RespostasDosQuestionarios respondidos={respondidos} primeiro={primeiro} />
    </div>
  );
}
