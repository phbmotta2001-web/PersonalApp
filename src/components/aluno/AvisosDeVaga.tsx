"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { cancelarAvisoDeVaga, marcarReposicaoNoEstudio, type AvisoDeVaga } from "@/data/aluno-estudio";
import { dataCurta, diaDaSemana, emBrasilia, nomeDoDia } from "@/lib/expediente";
import { Aviso } from "../Formulario";

/**
 * Decisão 170: no Início do aluno, as aulas em que pediu "me avise se abrir vaga neste dia".
 * Com vaga, "Quero a vaga" (quem marcar primeiro fica). Não é a fila do horário fixo.
 */
export function AvisosDeVaga({ lista }: { lista: AvisoDeVaga[] }) {
  const router = useRouter();
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, iniciar] = useTransition();
  const agir = (fazer: () => Promise<{ ok: true } | { ok: false; erro: string }>) =>
    iniciar(async () => {
      setErro(null);
      const r = await fazer();
      if (!r.ok) setErro(r.erro);
      router.refresh();
    });

  return (
    <section className="flex flex-col gap-3" aria-label="Avisos de vaga">
      {[...lista]
        .sort((a, b) => Number(b.vaga) - Number(a.vaga))
        .map((a) => {
          const { data, hora } = emBrasilia(a.inicio);
          return (
            <div key={a.aulaId} className={`flex flex-col gap-3 rounded-[24px] border-2 p-4 ${a.vaga ? "border-brand bg-brand-soft" : "border-line bg-surface"}`}>
              <div>
                <p className={`text-[13px] font-bold tracking-wide uppercase ${a.vaga ? "text-brand" : "text-ink-3"}`}>
                  {a.vaga ? "Abriu vaga neste dia" : "Esperando vaga só neste dia"}
                </p>
                <p className="font-display text-[24px] leading-tight font-extrabold">
                  {nomeDoDia(diaDaSemana(data))}, {dataCurta(data)} às {hora}
                </p>
                <p className="text-[15px] text-ink-2">
                  {a.modalidade} · {a.estudio}
                </p>
                <p className="mt-1 text-[15px] font-semibold">
                  {a.vaga ? "Quem marcar primeiro fica com a vaga. Usa uma reposição sua." : "Se abrir vaga, você é avisado."}
                </p>
              </div>
              <div className="flex gap-2">
                {a.vaga && (
                  <button
                    type="button"
                    disabled={ocupado}
                    onClick={() => agir(() => marcarReposicaoNoEstudio(a.aulaId))}
                    className="min-h-12 flex-1 rounded-full bg-brand px-4 font-bold text-brand-ink"
                  >
                    Quero a vaga
                  </button>
                )}
                <button
                  type="button"
                  disabled={ocupado}
                  onClick={() => agir(() => cancelarAvisoDeVaga(a.aulaId))}
                  className="min-h-12 flex-1 rounded-full border border-line bg-surface px-4 font-bold text-bad"
                >
                  Não quero mais
                </button>
              </div>
            </div>
          );
        })}
      <Aviso>{erro}</Aviso>
    </section>
  );
}
