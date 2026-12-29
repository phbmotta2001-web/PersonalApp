import type { Metadata } from "next";
import { meusEstudiosComoAluno } from "@/data/aluno-estudio";
import { lerMatricula } from "@/data/matriculas";
import { MensalidadesNoEstudio } from "@/components/aluno/MensalidadesNoEstudio";
import { meuPlanoNoEstudio, minhasMensalidadesNoEstudio } from "@/data/mensalidade-estudio";
import { dataCompleta, fimDaMatricula, fimDoPlano, NOME_DO_PLANO } from "@/lib/plano";
import { Suspense } from "react";
import { CobrancasDoAluno } from "@/components/aluno/CobrancasDoAluno";
import { TopoDoAluno } from "@/components/aluno/TopoDoAluno";
import { Carregando } from "@/components/Formulario";
import { cobrancasDoAluno, pixDaCobranca, pixParaAluno } from "@/data/cobrancas";
import { listarMeusPersonais } from "@/data/convites";
import { exigirAluno } from "@/data/exigir-aluno";
import { agoraEmBrasilia } from "@/lib/expediente";

export const metadata: Metadata = {
  title: "Pagamentos",
};

export default function PaginaPagamentosDoAluno() {
  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col lg:max-w-5xl">
      <TopoDoAluno titulo="Pagamentos" />
      <Suspense fallback={<Carregando />}>
        <Conteudo />
      </Suspense>
    </div>
  );
}

// Aba "Pagamentos" do aluno: matrícula e cobranças de cada personal, com Pix e "Já paguei".
async function Conteudo() {
  await exigirAluno("/aluno/pagamentos");
  const hoje = agoraEmBrasilia().data;
  const [personais, estudios] = await Promise.all([listarMeusPersonais(), meusEstudiosComoAluno()]);
  // Decisão 183: as mensalidades do estúdio também se pagam aqui (antes, só na página dele).
  const noEstudio = (
    await Promise.all(
      estudios.map(async (e) => {
        const [lista, plano] = await Promise.all([minhasMensalidadesNoEstudio(e.id), meuPlanoNoEstudio(e.id)]);
        const fim = plano ? fimDoPlano(plano.meses, plano.inicio, hoje) : null;
        return { e, lista, plano: plano && fim ? { meses: plano.meses, fim } : null };
      }),
    )
  ).filter((x) => x.lista.length > 0 || x.plano);
  const blocos = await Promise.all(
    personais.map(async (p) => {
      const [cobrancas, pixDoPersonal, matricula] = await Promise.all([cobrancasDoAluno(p.vinculoId), pixParaAluno(p.vinculoId), lerMatricula(p.vinculoId)]);
      const pix = Object.fromEntries(
        (
          await Promise.all(
            cobrancas.filter((c) => c.situacao === "aberta").map(async (c) => [c.id, await pixDaCobranca(pixDoPersonal, c)] as const),
          )
        ).filter((par): par is readonly [string, { codigo: string; qrSvg: string }] => par[1] !== null),
      );
      // Decisão 103: até quando vai o plano (data de término ou fim do ciclo de 3, 6 ou 12 meses).
      const fim = matricula ? fimDaMatricula(matricula, hoje) : null;
      const plano = matricula && fim ? { fim, termina: fim === matricula.fim, meses: matricula.cicloMeses } : null;
      return { p, cobrancas, pix, plano };
    }),
  );
  const comCobranca = blocos.filter((b) => b.cobrancas.length > 0 || b.plano);

  return (
    <div className="flex flex-col gap-4 px-[18px] pt-5 pb-28 lg:grid lg:grid-cols-2 lg:items-start lg:gap-5 lg:px-8 lg:pt-8 lg:pb-12 lg:[&>:only-child]:col-span-2">
      {comCobranca.length === 0 && noEstudio.length === 0 && (
        <p className="rounded-[24px] border border-dashed border-line p-4 text-[15px] text-ink-3">
          Nenhuma cobrança por enquanto. Quando a sua matrícula tiver mensalidade, ela aparece aqui com o Pix.
        </p>
      )}
      {comCobranca.map(({ p, cobrancas, pix, plano }) => (
        <section key={p.vinculoId} className="flex flex-col gap-2 rounded-[24px] border border-line bg-surface p-4" aria-label={`Pagamentos para ${p.nome}`}>
          {comCobranca.length + noEstudio.length > 1 && <h2 className="letra text-[30px] leading-none">Para {p.nome.split(" ")[0]}</h2>}
          {plano && (
            <p className="text-[15px] text-ink-2">
              {plano.termina ? "Seu plano termina em " : `Plano ${NOME_DO_PLANO[plano.meses].toLowerCase()}: vai até `}
              <b>{dataCompleta(plano.fim)}</b>
              {!plano.termina && " (renova sozinho)"}
            </p>
          )}
          {cobrancas.length > 0 && <CobrancasDoAluno cobrancas={cobrancas} pix={pix} nomePersonal={p.nome} hoje={hoje} />}
        </section>
      ))}
      {noEstudio.map(({ e, lista, plano }) => (
        <MensalidadesNoEstudio key={e.id} lista={lista} estudio={e.nome} hoje={hoje} plano={plano} titulo={`Para ${e.nome}`} />
      ))}
    </div>
  );
}
