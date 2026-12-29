import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BotaoVoltar } from "@/components/BotaoVoltar";
import { Cabecalho, Carregando, ESTILO_BOTAO_PRINCIPAL, ESTILO_BOTAO_SECUNDARIO } from "@/components/Formulario";
import { Icone } from "@/components/Icone";
import { PerfilDoProfessorVisto } from "@/components/perfil/PerfilDoProfessorVisto";
import { listarMeusPersonais } from "@/data/convites";
import { exigirAluno } from "@/data/exigir-aluno";
import { lerPerfilDoProfessor, professoresDoAluno } from "@/data/perfil-professor";
import { linkWhatsapp } from "@/lib/convite";

export const metadata: Metadata = {
  title: "Seu professor",
};

export default function PaginaDoProfessor({ params }: PageProps<"/aluno/professor/[id]">) {
  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col">
      <Cabecalho titulo="Seu professor">
        <BotaoVoltar reserva="/aluno" className="hover:bg-surface-2" />
      </Cabecalho>
      <Suspense fallback={<Carregando />}>
        <Conteudo params={params} />
      </Suspense>
    </div>
  );
}

// Decisão 177: o perfil que o professor preencheu. O banco só abre para os alunos dele.
async function Conteudo({ params }: { params: PageProps<"/aluno/professor/[id]">["params"] }) {
  const { id } = await params;
  await exigirAluno(`/aluno/professor/${id}`);
  const [perfil, professores, personais] = await Promise.all([lerPerfilDoProfessor(id), professoresDoAluno(), listarMeusPersonais()]);
  if (!perfil)
    return (
      <div className="flex flex-col gap-3 px-[18px] pt-4 text-[15px] text-ink-2">
        <p>Este professor não está mais ligado a você.</p>
        <Link href="/aluno" className="font-semibold text-brand">
          Voltar para a minha área
        </Link>
      </div>
    );
  const vinculo = professores.find((p) => p.id === id)?.vinculoId ?? null;
  const personal = personais.find((p) => p.vinculoId === vinculo);
  const primeiro = perfil.nome.split(" ")[0];
  return (
    <div className="px-[18px] pt-2 pb-28">
      <PerfilDoProfessorVisto perfil={perfil} id={id}>
        {personal && (
          <div className="flex flex-col gap-2">
            <Link href={`/aluno/personal/${personal.vinculoId}`} className={ESTILO_BOTAO_PRINCIPAL}>
              Aulas, pagamentos e evolução
            </Link>
            <a href={linkWhatsapp(personal.whatsapp, `Oi, ${primeiro}!`)} target="_blank" rel="noopener noreferrer" className={ESTILO_BOTAO_SECUNDARIO}>
              <Icone nome="conversa" className="size-5" /> WhatsApp
            </a>
          </div>
        )}
      </PerfilDoProfessorVisto>
    </div>
  );
}
