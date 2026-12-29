"use client";

import { confirmar } from "@/components/Confirmacao";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { encerrarTreino, jaViDor, naoEnviarRelatorio, escolherTreinoDaAula, iniciarAulaAgora, iniciarTreino, resolverAlteracaoTreino } from "@/data/treino";

// Decisão 117: o personal começa o treino antes da hora, encerra antes do fim e troca o treino da aula.

export function IniciarTreino({ aulaId }: { aulaId: string }) {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  return (
    <div className="col-span-2 flex flex-col gap-1">
      <button
        type="button"
        disabled={pendente}
        onClick={() =>
          iniciar(async () => {
            const r = await iniciarTreino(aulaId);
            if (!r.ok) return setErro(r.erro);
            router.refresh();
          })
        }
        className="flex min-h-12 items-center justify-center gap-2 rounded-full bg-lime text-[15px] font-extrabold text-lime-ink disabled:opacity-60"
      >
        ▶ {pendente ? "Começando…" : "Iniciar treino agora"}
      </button>
      {erro && <p className="text-[15px] font-semibold text-on-deep">{erro}</p>}
    </div>
  );
}

/** Decisão 143: na ficha, ao lado de cada treino, começa a aula agora com ele e abre o Início. */
export function IniciarAulaComTreino({ vinculoId, treino, nome }: { vinculoId: string; treino: number; nome: string }) {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  return (
    <div className="flex shrink-0 flex-col items-end gap-1">
      <button
        type="button"
        disabled={pendente}
        onClick={async () => {
          setErro(null);
          if (!(await confirmar(`Começar a aula agora com ${nome}? Se o aluno tem aula daqui a pouco, ela começa já. Se não, uma aula avulsa entra na agenda de hoje.`, { botao: "Começar agora" }))) return;
          iniciar(async () => {
            const r = await iniciarAulaAgora(vinculoId, treino);
            if (!r.ok) return setErro(r.erro);
            router.push("/agenda");
          });
        }}
        className="flex min-h-11 items-center gap-1.5 rounded-full bg-lime px-3 text-[13px] font-extrabold text-lime-ink disabled:opacity-60"
      >
        ▶ {pendente ? "Começando…" : "Iniciar"}
      </button>
      {erro && <p className="max-w-[220px] text-right text-[13px] font-semibold text-bad">{erro}</p>}
    </div>
  );
}

export function EncerrarTreino({ aulaId }: { aulaId: string }) {
  const router = useRouter();
  const [pendente, encerrar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-1">
      <button
        type="button"
        disabled={pendente}
        onClick={async () => {
          if (!(await confirmar("Finalizar a aula agora? O painel da aula sai do Início."))) return;
          encerrar(async () => {
            const r = await encerrarTreino(aulaId);
            if (!r.ok) return setErro(r.erro);
            router.refresh();
          });
        }}
        className="flex min-h-12 items-center justify-center rounded-full border border-on-deep/30 text-[15px] font-bold disabled:opacity-60"
      >
        {pendente ? "Finalizando…" : "Finalizar aula"}
      </button>
      {erro && <p className="text-[15px] font-semibold">{erro}</p>}
    </div>
  );
}

/** Decisão 133: não enviar o relatório de um aluno; o aviso dele sai do "Precisa de você". */
export function NaoEnviarRelatorio({ vinculoId, mes }: { vinculoId: string; mes: string }) {
  const router = useRouter();
  const [pendente, decidir] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-1">
      <button
        type="button"
        disabled={pendente}
        onClick={() =>
          decidir(async () => {
            const r = await naoEnviarRelatorio(vinculoId, mes);
            if (!r.ok) return setErro(r.erro);
            router.refresh();
          })
        }
        className="min-h-9 self-start rounded-full border border-line px-3 text-[13px] font-semibold text-ink-2 disabled:opacity-60"
      >
        {pendente ? "Tirando…" : "Não enviar"}
      </button>
      {erro && <p className="text-[13px] font-semibold text-bad">{erro}</p>}
    </div>
  );
}

/** Troca o treino da aula (decisão 136: por outro treino do aluno). O padrão é o ligado ao dia da aula. */
export function TrocarTreino({
  aulaId,
  dias,
  escolhido,
  padrao,
}: {
  aulaId: string;
  dias: { dia: number; nome: string; foco: string | null }[];
  escolhido: number | null;
  padrao: number | null;
}) {
  const router = useRouter();
  const [pendente, trocar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  if (dias.length < 2 && dias.some((d) => d.dia === escolhido)) return null;
  return (
    <label className="flex flex-col gap-1 text-[13px] font-semibold text-ink-3">
      {escolhido == null ? "Escolher o treino" : "Trocar o treino"}
      <select
        value={escolhido ?? ""}
        disabled={pendente}
        onChange={(ev) => {
          if (ev.target.value === "") return;
          const dia = Number(ev.target.value);
          trocar(async () => {
            const r = await escolherTreinoDaAula(aulaId, dia === padrao ? null : dia);
            if (!r.ok) return setErro(r.erro);
            setErro(null);
            router.refresh();
          });
        }}
        className="min-h-11 rounded-[16px] border border-line bg-surface px-3 text-[15px] font-semibold text-ink"
      >
        {(escolhido == null || !dias.some((d) => d.dia === escolhido)) && <option value="">Escolha o treino</option>}
        {dias.map((d) => (
          <option key={d.dia} value={d.dia}>
            {d.nome}
            {d.foco ? `: ${d.foco}` : ""}
            {d.dia === padrao ? " (o de hoje)" : ""}
          </option>
        ))}
      </select>
      {erro && <span className="text-bad">{erro}</span>}
    </label>
  );
}

/** Decisão 150: o personal marca o pedido de alteração do treino como resolvido (sai do "Precisa de você"). */
export function ResolverAlteracao({ vinculoId, treino }: { vinculoId: string; treino: number }) {
  const router = useRouter();
  const [pendente, resolver] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-1">
      <button
        type="button"
        disabled={pendente}
        onClick={() =>
          resolver(async () => {
            const r = await resolverAlteracaoTreino(vinculoId, treino);
            if (!r.ok) return setErro(r.erro);
            router.refresh();
          })
        }
        className="min-h-11 self-start pr-4 text-[15px] font-semibold text-ink-2 underline disabled:opacity-60"
      >
        {pendente ? "Marcando…" : "Já resolvi"}
      </button>
      {erro && <p className="text-[13px] font-semibold text-bad">{erro}</p>}
    </div>
  );
}

/** Decisão 155: o personal viu a dor que o aluno relatou (sai do "Precisa de você"). */
export function JaViDor({ respostaId }: { respostaId: string }) {
  const router = useRouter();
  const [pendente, marcar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-1">
      <button
        type="button"
        disabled={pendente}
        onClick={() =>
          marcar(async () => {
            const r = await jaViDor(respostaId);
            if (!r.ok) return setErro(r.erro);
            router.refresh();
          })
        }
        className="min-h-11 self-start pr-4 text-[15px] font-semibold text-ink-2 underline disabled:opacity-60"
      >
        {pendente ? "Marcando…" : "Já vi"}
      </button>
      {erro && <p className="text-[13px] font-semibold text-bad">{erro}</p>}
    </div>
  );
}
