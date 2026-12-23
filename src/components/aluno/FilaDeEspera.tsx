"use client";

import { confirmar } from "@/components/Confirmacao";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { entrarNaTurma, sairDaFila, type FilaDoAluno } from "@/data/aluno-estudio";
import { dataCurta, emBrasilia } from "@/lib/expediente";
import { Aviso } from "../Formulario";

/**
 * Decisão 94: no Início do aluno, cada fila de espera aparece grande, com a posição e
 * "Sair da fila". Quando é a vez dele, "Entrar na turma" com o prazo de 24 h.
 */
export function FilaDeEspera({ lista }: { lista: FilaDoAluno[] }) {
  const router = useRouter();
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, iniciar] = useTransition();
  const agir = (fazer: () => Promise<{ ok: true } | { ok: false; erro: string }>) =>
    iniciar(async () => {
      setErro(null);
      const r = await fazer();
      if (!r.ok) return setErro(r.erro);
      router.refresh();
    });

  return (
    <section className="flex flex-col gap-3" aria-label="Lista de espera">
      {lista.map((f) => {
        const vez = f.situacao === "oferecida";
        return (
          <div key={f.turmaId} className={`flex flex-col gap-3 rounded-[24px] border-2 p-4 ${vez ? "border-brand bg-brand-soft" : "border-info bg-info-soft"}`}>
            <div>
              <p className={`text-[13px] font-bold tracking-wide uppercase ${vez ? "text-brand" : "text-info"}`}>
                {vez ? "Abriu vaga no horário fixo" : "Fila do horário fixo"}
              </p>
              <p className="font-display text-[24px] leading-tight font-extrabold">{f.turma}</p>
              <p className="text-[15px] text-ink-2">
                Toda semana · {f.estudio}
                {f.trocar && ` · no lugar da de ${f.trocar}`}
              </p>
              <p className="mt-1 text-[15px] font-semibold">
                {vez
                  ? f.expiraEm
                    ? `Entre até ${dataCurta(emBrasilia(f.expiraEm).data)} às ${emBrasilia(f.expiraEm).hora}. Depois, a vaga vai para o próximo.`
                    : "Entre na turma antes que a vaga vá para o próximo."
                  : `Você é o ${f.posicao}º da fila. Quando abrir vaga, você é avisado.`}
              </p>
            </div>
            <div className="flex gap-2">
              {vez && (
                <button
                  type="button"
                  disabled={ocupado}
                  onClick={() => agir(() => entrarNaTurma(f.turmaId))}
                  className="min-h-12 flex-1 rounded-full bg-brand px-4 font-bold text-brand-ink"
                >
                  Entrar na turma
                </button>
              )}
              <button
                type="button"
                disabled={ocupado}
                onClick={async () => {
                  if ((await confirmar(`Sair da fila do horário fixo de ${f.turma}?`, { perigo: true }))) agir(() => sairDaFila(f.turmaId));
                }}
                className="min-h-12 flex-1 rounded-full border border-line bg-surface px-4 font-bold text-bad"
              >
                Sair da fila
              </button>
            </div>
            {!vez && (
              <Link href={`/aluno/estudio/${f.estudioId}`} className="text-[15px] font-bold text-info">
                Ver a agenda do estúdio ›
              </Link>
            )}
          </div>
        );
      })}
      <Aviso>{erro}</Aviso>
    </section>
  );
}
