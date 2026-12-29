import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BotaoVoltar } from "@/components/BotaoVoltar";
import { Carregando, ESTILO_BOTAO_PRINCIPAL, ESTILO_BOTAO_SECUNDARIO } from "@/components/Formulario";
import { Icone } from "@/components/Icone";
import { PaginaDePerfil } from "@/components/perfil/PaginaDePerfil";
import { listarMeusPersonais } from "@/data/convites";
import { exigirAluno } from "@/data/exigir-aluno";
import { historiaComProfessor, lerPerfilDoProfessor, professoresDoAluno } from "@/data/perfil-professor";
import { linkWhatsapp } from "@/lib/convite";
import { juntarComE } from "@/lib/formato";

export const metadata: Metadata = {
  title: "Seu professor",
};

export default function PaginaDoProfessor({ params }: PageProps<"/aluno/professor/[id]">) {
  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col lg:max-w-3xl lg:pt-6">
      <Suspense fallback={<Carregando />}>
        <Conteudo params={params} />
      </Suspense>
    </div>
  );
}

// Decisões 177 e 178: a página do professor. O banco só abre para os alunos dele.
async function Conteudo({ params }: { params: PageProps<"/aluno/professor/[id]">["params"] }) {
  const { id } = await params;
  await exigirAluno(`/aluno/professor/${id}`);
  const [perfil, professores, personais, historia] = await Promise.all([
    lerPerfilDoProfessor(id),
    professoresDoAluno(),
    listarMeusPersonais(),
    historiaComProfessor(id),
  ]);
  if (!perfil)
    return (
      <div className="flex flex-col gap-3 px-[18px] pt-6 text-[15px] text-ink-2">
        <p>Este professor não está mais ligado a você.</p>
        <Link href="/aluno" className="font-semibold text-brand">
          Voltar para a minha área
        </Link>
      </div>
    );
  const professor = professores.find((p) => p.id === id);
  const personal = personais.find((p) => p.vinculoId === professor?.vinculoId);
  return (
    <PaginaDePerfil
      perfil={perfil}
      id={id}
      papel={juntarComE([...(personal ? ["Seu personal"] : []), ...(professor?.estudios ?? [])])}
      historia={historia}
      noAlto={<BotaoVoltar reserva="/aluno" className="bg-black/40 text-white backdrop-blur" />}
    >
      {personal && (
        <>
          <a href={linkWhatsapp(personal.whatsapp, `Oi, ${perfil.nome.split(" ")[0]}!`)} target="_blank" rel="noopener noreferrer" className={ESTILO_BOTAO_PRINCIPAL}>
            <Icone nome="conversa" className="size-5" /> Conversar
          </a>
          <Link href={`/aluno/personal/${personal.vinculoId}`} className={ESTILO_BOTAO_SECUNDARIO}>
            Minhas aulas
          </Link>
        </>
      )}
    </PaginaDePerfil>
  );
}
