import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { BotaoSair } from "@/components/estudio/BotaoSair";
import { Cabecalho, Carregando, ESTILO_BOTAO_PRINCIPAL } from "@/components/Formulario";
import { situacaoDoCadastro } from "@/data/conta";
import { usuarioAtual } from "@/lib/supabase/servidor";
import { CONTATO } from "@/lib/textos-legais";

export const metadata: Metadata = {
  title: "Seu cadastro",
};

// Decisão 128: personal, estúdio e academia esperam a aprovação da equipe. O bloqueio é do
// banco (sem aprovação não existe conta de personal); esta tela só explica.
export default function PaginaAguardando() {
  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col">
      <Cabecalho titulo="Seu cadastro" />
      <Suspense fallback={<Carregando />}>
        <Conteudo />
      </Suspense>
    </div>
  );
}

async function Conteudo() {
  const [{ id }, situacao] = await Promise.all([usuarioAtual(), situacaoDoCadastro()]);
  if (!id) redirect("/entrar");
  // Já aprovado (ou conta de aluno): segue para a área da pessoa.
  if (!situacao) redirect("/inicio");
  return <TelaDeEspera recusado={situacao === "recusado"} />;
}

function TelaDeEspera({ recusado }: { recusado: boolean }) {
  return (
    <div className="flex flex-col gap-4 px-[18px] pt-2 pb-8">
      <section className="flex flex-col gap-2 rounded-[24px] border border-line bg-surface p-5 text-ink-2">
        <h2 className="text-[20px] font-extrabold text-ink">{recusado ? "Cadastro não aprovado" : "Cadastro em análise"}</h2>
        {recusado ? (
          <p>
            Seu cadastro não foi aprovado para esta fase da beta. Dúvidas? Fale com a gente em <b>{CONTATO}</b>.
          </p>
        ) : (
          <>
            <p>Recebemos seu cadastro. A beta do P-Bell tem vagas limitadas, e a nossa equipe aprova cada acesso.</p>
            <p>Quando seu acesso for liberado, é só abrir o P-Bell de novo.</p>
          </>
        )}
      </section>
      {!recusado && (
        <>
          {/* <a>, não Link: abre de novo do zero, sem a tela guardada no aparelho. */}
          <a href="/aguardando" className={ESTILO_BOTAO_PRINCIPAL}>
            Ver se já foi liberado
          </a>
          <p className="text-[15px] text-ink-3">
            É professor e recebeu o convite de um estúdio? Abra o link do convite e toque em Entrar na equipe. Não precisa esperar.
          </p>
        </>
      )}
      <div className="flex items-center justify-between gap-3 pt-2">
        <BotaoSair />
        <Link href="/conta/excluir" className="text-[15px] font-semibold text-ink-3 underline">
          Excluir minha conta
        </Link>
      </div>
    </div>
  );
}
