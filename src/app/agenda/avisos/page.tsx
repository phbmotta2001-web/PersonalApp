import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { MarcarAvisosLidos } from "@/components/agenda/MarcarAvisosLidos";
import { BotaoVoltar } from "@/components/BotaoVoltar";
import { Cabecalho, Carregando } from "@/components/Formulario";
import { Icone, type NomeIcone } from "@/components/Icone";
import { listarAvisos, type Aviso } from "@/data/avisos";
import { exigirPersonal } from "@/data/exigir-personal";
import { emBrasilia } from "@/lib/expediente";
import { textoDaAula } from "@/lib/matricula";

export const metadata: Metadata = {
  title: "Avisos",
};

export default function PaginaAvisos() {
  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col lg:max-w-2xl">
      <Cabecalho titulo="Avisos">
        <BotaoVoltar reserva="/agenda" className="hover:bg-surface-2" />
      </Cabecalho>
      <Suspense fallback={<Carregando />}>
        <Conteudo />
      </Suspense>
    </div>
  );
}

/** Decisão 110: o mesmo ícone e a mesma cor do "Precisa de você" (e da landing) para cada tipo. */
function iconeDoAviso(tipo: Aviso["tipo"]): { nome: NomeIcone; tom: string } {
  switch (tipo) {
    case "pediu_reposicao":
    case "pediu_remarcacao":
    case "cancelou_com_reposicao":
      return { nome: "calendario", tom: "text-gold" };
    case "cancelou_em_cima":
    case "recusou_sugestao":
    case "sugestao_expirou":
      return { nome: "calendario", tom: "text-bad" };
    case "marcou_reposicao":
    case "remarcou":
      return { nome: "calendario", tom: "text-brand" };
    case "aceitou_sugestao":
    case "avisou_pagamento":
      return { nome: "certo", tom: "text-ok" };
    case "respondeu_checkin":
      return { nome: "conversa", tom: "text-info" };
  }
}

/** O que o aluno fez, em português. */
function texto(a: Aviso): string {
  const aula = a.aula ? textoDaAula(a.aula.inicio, null) : "uma aula";
  const nova = a.aulaNova ? textoDaAula(a.aulaNova.inicio, null) : "outro horário";
  const nome = a.nome.split(" ")[0];
  switch (a.tipo) {
    case "cancelou_com_reposicao":
      return `${nome} cancelou a aula de ${aula} e ganhou uma reposição.`;
    case "cancelou_em_cima":
      return `${nome} cancelou em cima da hora a aula de ${aula}. Conta como dada.`;
    case "marcou_reposicao":
      return `${nome} marcou uma reposição para ${nova}.`;
    case "remarcou":
      return `${nome} remarcou a aula de ${aula} para ${nova}.`;
    case "pediu_reposicao":
      return `${nome} pediu uma reposição para ${nova}. Aceite, recuse ou sugira outro horário.`;
    case "pediu_remarcacao":
      return `${nome} pediu para remarcar a aula de ${aula} para ${nova}. Aceite, recuse ou sugira outro horário.`;
    case "aceitou_sugestao":
      return `${nome} aceitou o novo horário: ${nova}.`;
    case "recusou_sugestao":
      return a.aula
        ? `${nome} não aceitou remarcar a aula de ${aula} para ${nova}. A aula continua marcada: cancele ou mantenha.`
        : `${nome} recusou o horário que você sugeriu (${nova}).`;
    case "sugestao_expirou":
      return a.aula
        ? `${nome} não respondeu o pedido para remarcar a aula de ${aula}. A aula continua marcada: cancele ou mantenha.`
        : `${nome} não respondeu o horário que você sugeriu (${nova}).`;
    case "respondeu_checkin":
      return `${nome} respondeu o questionário de acompanhamento.`;
    case "avisou_pagamento":
      return `${nome} avisou que pagou uma cobrança. Confira no seu banco e confirme.`;
  }
}

async function Conteudo() {
  await exigirPersonal("/agenda/avisos");
  const avisos = await listarAvisos();
  const haNaoLidos = avisos.some((a) => !a.lido);

  if (avisos.length === 0)
    return (
      <div className="flex flex-col items-center gap-2 px-[18px] pt-10 text-center text-[15px] text-ink-3">
        <Icone nome="sino" className="size-8" />
        <p>Nenhum aviso ainda.</p>
        <p className="text-[13px]">Quando um aluno cancelar, remarcar ou marcar reposição pelo app, aparece aqui.</p>
      </div>
    );

  return (
    <ul className="flex flex-col gap-2 px-[18px] pt-2 pb-6">
      <MarcarAvisosLidos haNaoLidos={haNaoLidos} />
      {avisos.map((a) => {
        // Recusa ou falta de resposta ao pedido do personal: a decisão (cancelar ou manter) fica na aula original.
        const naOriginal = (a.tipo === "recusou_sugestao" || a.tipo === "sugestao_expirou") && a.aula;
        const alvo = a.cobrancaId ? null : naOriginal ? a.aula?.id : (a.aulaNova?.id ?? a.aula?.id);
        const destino = a.cobrancaId
          ? `/agenda/cobrancas/${a.cobrancaId}`
          : a.checkinId && a.vinculoId
            ? `/agenda/online/${a.vinculoId}`
            : alvo
              ? `/agenda/aula/${alvo}`
              : null;
        const quando = emBrasilia(a.criadoEm);
        const conteudo = (
          <>
            <Icone nome={iconeDoAviso(a.tipo).nome} className={`mt-0.5 size-[18px] shrink-0 ${iconeDoAviso(a.tipo).tom}`} />
            <span className="min-w-0 flex-1">
              <span className={`block text-[15px] ${a.lido ? "text-ink-2" : "font-semibold"}`}>{texto(a)}</span>
              <span className="block text-[13px] text-ink-3">
                {quando.data.slice(8, 10)}/{quando.data.slice(5, 7)} às {quando.hora}
                {!a.lido && " · novo"}
              </span>
            </span>
          </>
        );
        return (
          <li key={a.id}>
            {destino ? (
              <Link
                href={destino}
                className={`flex items-start gap-3 rounded-[16px] border p-3 ${a.lido ? "border-line bg-surface" : "border-brand bg-brand-soft"}`}
              >
                {conteudo}
              </Link>
            ) : (
              <div className="flex items-start gap-3 rounded-[16px] border border-line bg-surface p-3">{conteudo}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
