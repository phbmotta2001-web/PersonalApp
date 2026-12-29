"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { encerrarTreinoSozinho, iniciarTreinoSozinho, pedirAlteracaoTreino } from "@/data/treino";
import { confirmar } from "../Confirmacao";
import { Icone } from "../Icone";

/** Decisão 150: o aluno começa (ou continua) o treino sozinho, sem aula na agenda do personal. */
export function IniciarTreinoSozinho({ vinculoId, treino, continuar, vazio }: { vinculoId: string; treino: number; continuar: boolean; vazio: boolean }) {
  const router = useRouter();
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  return (
    <div className="flex flex-col gap-1">
      <button
        type="button"
        disabled={pendente || vazio}
        onClick={() =>
          iniciar(async () => {
            setErro(null);
            const r = await iniciarTreinoSozinho(vinculoId, treino);
            if (!r.ok || !r.sessao) return setErro(r.ok ? "Não foi possível começar o treino." : r.erro);
            router.push(`/aluno/treinos/sozinho/${r.sessao}`);
          })
        }
        className="flex min-h-12 w-full items-center justify-center rounded-full bg-lime text-[15px] font-bold text-lime-ink disabled:opacity-60"
      >
        {pendente ? "Abrindo…" : continuar ? "Continuar treino" : "Iniciar treino"}
      </button>
      {erro && <p className="text-[13px] font-semibold">{erro}</p>}
    </div>
  );
}

/** Decisão 150: pedido de alteração no treino (texto opcional); o personal recebe a notificação. */
export function SolicitarAlteracao({ vinculoId, treino, nome, jaPediu = false }: { vinculoId: string; treino: number; nome: string; /** O pedido ainda não foi resolvido pelo personal. */ jaPediu?: boolean }) {
  const [aberto, setAberto] = useState(false);
  const [texto, setTexto] = useState("");
  const [enviado, setEnviado] = useState(jaPediu);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, enviar] = useTransition();
  if (enviado)
    return (
      <p className="col-span-2 flex min-h-12 items-center justify-center gap-1.5 rounded-full bg-on-deep/12 text-[15px] font-bold">
        <Icone nome="certo" className="size-4" /> Pedido enviado ao seu personal
      </p>
    );
  if (!aberto)
    return (
      <button
        type="button"
        onClick={() => setAberto(true)}
        className="col-span-2 flex min-h-12 items-center justify-center gap-1.5 rounded-full border border-on-deep/30 text-[15px] font-bold"
      >
        <Icone nome="conversa" className="size-4" /> Solicitar alteração
      </button>
    );
  return (
    <div className="col-span-2 flex flex-col gap-2 rounded-[20px] bg-on-deep/12 p-3">
      <label htmlFor={`alt-${vinculoId}-${treino}`} className="text-[15px] font-bold">
        O que você quer mudar no {nome}? (opcional)
      </label>
      <textarea
        id={`alt-${vinculoId}-${treino}`}
        value={texto}
        maxLength={300}
        rows={3}
        onChange={(e) => setTexto(e.target.value)}
        placeholder="Ex.: dor no ombro, trocar o supino"
        className="rounded-[16px] bg-surface px-3 py-2 text-[15px] text-ink outline-none"
      />
      {erro && <p className="text-[13px] font-semibold">{erro}</p>}
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => setAberto(false)} className="min-h-11 rounded-full border border-on-deep/30 text-[15px] font-bold">
          Voltar
        </button>
        <button
          type="button"
          disabled={pendente}
          onClick={() =>
            enviar(async () => {
              setErro(null);
              const r = await pedirAlteracaoTreino(vinculoId, treino, texto);
              if (!r.ok) return setErro(r.erro);
              setEnviado(true);
            })
          }
          className="min-h-11 rounded-full bg-on-deep text-[15px] font-bold text-deep disabled:opacity-60"
        >
          {pendente ? "Enviando…" : "Enviar"}
        </button>
      </div>
    </div>
  );
}

/** Decisão 150: finaliza o treino feito sozinho e volta para os treinos. */
export function FinalizarTreinoSozinho({ sessaoId }: { sessaoId: string }) {
  const router = useRouter();
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, finalizar] = useTransition();
  return (
    <div className="flex flex-col gap-1">
      <button
        type="button"
        disabled={pendente}
        onClick={async () => {
          if (!(await confirmar("Finalizar o treino agora? O que você não marcou fica como não feito.", { botao: "Finalizar" }))) return;
          finalizar(async () => {
            const r = await encerrarTreinoSozinho(sessaoId);
            if (!r.ok) return setErro(r.erro);
            router.refresh();
          });
        }}
        className="flex min-h-12 w-full items-center justify-center rounded-full border border-on-deep/30 text-[15px] font-bold disabled:opacity-60"
      >
        {pendente ? "Finalizando…" : "Finalizar treino"}
      </button>
      {erro && <p className="text-[13px] font-semibold">{erro}</p>}
    </div>
  );
}
