import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { EditorDoTreinoDoDia } from "@/components/agenda/EditorDoTreinoDoDia";
import { BotaoVoltar } from "@/components/BotaoVoltar";
import { Cabecalho, Carregando } from "@/components/Formulario";
import { lerFichaDoAluno } from "@/data/convites";
import { exigirPersonal } from "@/data/exigir-personal";
import { lerMatricula } from "@/data/matriculas";
import { ResolverAlteracao } from "@/components/ControlesDoTreino";
import { meusNomesDeExercicios, pedidosDeAlteracaoTreino, treinoCompleto } from "@/data/treino";

export const metadata: Metadata = {
  title: "Treino",
};

// Decisões 114 e 136: um treino do aluno (nome, dias da semana, o que será trabalhado e os exercícios).
export default function PaginaTreinoDoDia({ params, searchParams }: PageProps<"/agenda/alunos/[vinculo]/treino/[dia]">) {
  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col lg:max-w-2xl">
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
  params: PageProps<"/agenda/alunos/[vinculo]/treino/[dia]">["params"];
  searchParams: PageProps<"/agenda/alunos/[vinculo]/treino/[dia]">["searchParams"];
}) {
  const { vinculo, dia: diaTexto } = await params;
  // Decisão 143: aberto pelo painel da aula em andamento, volta para o Início.
  const daAula = (await searchParams).de === "aula";
  await exigirPersonal(`/agenda/alunos/${vinculo}/treino/${diaTexto}`);
  const dia = Number(diaTexto);
  const [aluno, matricula, treino, nomes, pedidos] = await Promise.all([
    lerFichaDoAluno(vinculo),
    lerMatricula(vinculo),
    treinoCompleto(vinculo),
    meusNomesDeExercicios(),
    pedidosDeAlteracaoTreino(),
  ]);
  const ficha = `/agenda/alunos/${vinculo}`;
  const volta = daAula ? "/agenda" : ficha;
  // Decisão 136: o número do treino (Treino A, B…), não mais o dia da semana.
  const este = treino.treinos.find((t) => t.n === dia);
  const pedido = pedidos.find((p) => p.vinculoId === vinculo && p.treino === dia);
  const diasDeAula = [...new Set(matricula?.horarios.map((h) => h.dia) ?? [])];
  const outrosTreinos = treino.treinos.filter((t) => t.n !== dia).map((t) => ({ nome: t.nome, dias: t.dias }));

  if (!aluno || !este)
    return (
      <div className="flex flex-col gap-3 px-[18px] pt-6 text-[15px] text-ink-2">
        <p>{aluno ? "Este treino não existe mais." : "Este aluno não está mais ligado a você, ou o endereço está errado."}</p>
        <Link href={aluno ? ficha : "/agenda/alunos"} className="font-semibold text-brand">
          {aluno ? "Voltar para a ficha" : "Ver meus alunos"}
        </Link>
      </div>
    );

  return (
    <>
      <Cabecalho titulo={este.nome}>
        <BotaoVoltar reserva={volta} className="hover:bg-surface-2" />
      </Cabecalho>
      <div className="flex flex-col gap-4 px-[18px] pb-10">
        <p className="text-[15px] text-ink-3">{aluno.nomeCompleto}</p>
        {/* Decisão 183: o que o aluno pediu fica à vista enquanto o personal muda o treino. */}
        {pedido && (
          <div className="flex flex-col gap-1 rounded-[16px] bg-gold-soft p-3 text-[15px]">
            <p>
              <b>{pedido.aluno} pediu alteração</b>
              {pedido.texto ? `: “${pedido.texto}”` : "."}
            </p>
            <ResolverAlteracao vinculoId={vinculo} treino={dia} />
          </div>
        )}
        <EditorDoTreinoDoDia
          vinculoId={vinculo}
          dia={dia}
          nomeInicial={este.nome}
          diasIniciais={este.dias}
          diasDeAula={diasDeAula}
          outrosTreinos={outrosTreinos}
          focoInicial={treino.focos[dia] ?? ""}
          exerciciosIniciais={treino.exercicios[dia] ?? []}
          nomes={nomes}
          voltar={volta}
          voltarAoSalvar={daAula}
        />
      </div>
    </>
  );
}
