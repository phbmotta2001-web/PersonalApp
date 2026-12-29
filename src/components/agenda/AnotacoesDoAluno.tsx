"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { confirmar } from "@/components/Confirmacao";
import { apagarAnotacao, criarAnotacao, type Anotacao } from "@/data/anotacoes";
import { emBrasilia } from "@/lib/expediente";
import { Aviso, ESTILO_BOTAO_PRINCIPAL, ESTILO_CAIXA } from "../Formulario";
import { Icone } from "../Icone";

const dia = (iso: string) => emBrasilia(iso).data.split("-").reverse().join("/");

/** Decisão 176: anotações do personal sobre o aluno (o aluno não vê). */
export function AnotacoesDoAluno({ vinculoId, lista }: { vinculoId: string; lista: Anotacao[] }) {
  const router = useRouter();
  const [texto, setTexto] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, iniciar] = useTransition();
  const agir = (fazer: () => Promise<{ ok: true } | { ok: false; erro: string }>, depois?: () => void) =>
    iniciar(async () => {
      setErro(null);
      try {
        const r = await fazer();
        if (!r.ok) return setErro(r.erro);
        depois?.();
        router.refresh();
      } catch {
        setErro("Não deu certo agora. Confira sua internet.");
      }
    });
  return (
    <>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          agir(() => criarAnotacao(vinculoId, texto), () => setTexto(""));
        }}
        className="flex flex-col gap-2 rounded-[24px] border border-line bg-surface p-4"
      >
        <label htmlFor="anotacao" className="text-[17px] font-bold">
          Nova anotação
        </label>
        <textarea
          id="anotacao"
          rows={3}
          maxLength={1000}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder="Ex.: viaja em janeiro"
          className={`${ESTILO_CAIXA} py-3`}
        />
        <p className="flex items-center gap-1.5 text-[13px] text-ink-3">
          <Icone nome="cadeado" className="size-3.5" /> Só você vê. O aluno não tem acesso.
        </p>
        <Aviso>{erro}</Aviso>
        <button type="submit" disabled={ocupado || !texto.trim()} className={ESTILO_BOTAO_PRINCIPAL}>
          {ocupado ? "Salvando…" : "Salvar"}
        </button>
      </form>
      {lista.length > 0 && (
        <ul className="flex flex-col divide-y divide-line rounded-[24px] border border-line bg-surface px-4" aria-label="Anotações">
          {lista.map((n) => (
            <li key={n.id} className="flex items-start gap-2 py-3">
              <div className="min-w-0 flex-1">
                <p className="text-[13px] text-ink-3">{dia(n.criadaEm)}</p>
                <p className="text-[15px] break-words whitespace-pre-line">{n.texto}</p>
              </div>
              <button
                type="button"
                disabled={ocupado}
                aria-label={`Apagar a anotação de ${dia(n.criadaEm)}`}
                onClick={async () => {
                  if (await confirmar("Apagar esta anotação?", { botao: "Apagar", perigo: true })) agir(() => apagarAnotacao(n.id));
                }}
                className="grid size-10 shrink-0 place-items-center rounded-full text-ink-3 hover:bg-surface-2 hover:text-bad disabled:opacity-50"
              >
                <Icone nome="fechar" className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
