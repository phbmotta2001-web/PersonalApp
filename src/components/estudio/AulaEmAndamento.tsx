"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { marcarPresenca, type AulaParaChamada } from "@/data/estudio";
import { emBrasilia } from "@/lib/expediente";
import { Aviso } from "../Formulario";
import { FichaDoAlunoEstudio } from "./FichaDoAlunoEstudio";

type Marca = "presente" | "falta";

/**
 * Decisão 87: durante a aula, no Início do professor, uma caixa grande com os alunos da turma e
 * os botões de presença e falta. Cada toque já grava; quem ficar sem marca recebe presença no fim.
 */
export function AulaEmAndamento({ aula }: { aula: AulaParaChamada }) {
  const [marcas, setMarcas] = useState<Record<string, Marca | undefined>>(() =>
    Object.fromEntries(aula.alunos.map((a) => [a.id, a.situacao === "presente" || a.situacao === "falta" ? a.situacao : undefined])),
  );
  const [erro, setErro] = useState<string | null>(null);
  // Decisão 127: toque no nome abre a ficha do aluno ali mesmo.
  const [aberto, setAberto] = useState<string | null>(null);
  const [, iniciar] = useTransition();

  const marcar = (alunoId: string, situacao: Marca) => {
    const antes = marcas[alunoId];
    setErro(null);
    setMarcas((m) => ({ ...m, [alunoId]: situacao }));
    iniciar(async () => {
      const r = await marcarPresenca(aula.id, alunoId, situacao);
      if (!r.ok) {
        setErro(r.erro);
        setMarcas((m) => ({ ...m, [alunoId]: antes }));
      }
    });
  };

  const presentes = Object.values(marcas).filter((m) => m === "presente").length;
  return (
    <section className="flex flex-col gap-3 rounded-[24px] bg-estudio dark:bg-estudio-fundo p-5 text-white" aria-label="Aula em andamento">
      <div className="flex items-center gap-2">
        <span className="size-2.5 animate-pulse rounded-full bg-lime" aria-hidden="true" />
        <span className="text-[15px] font-extrabold tracking-[0.06em] uppercase">Aula em andamento</span>
      </div>
      <p className="font-display text-[22px] leading-tight font-extrabold">
        {aula.modalidade} · {emBrasilia(aula.inicio).hora} às {emBrasilia(aula.fim).hora}
      </p>
      <p className="-mt-2 text-[14px] opacity-85">
        {aula.estudioNome} · {presentes} de {aula.alunos.length} presente{aula.alunos.length === 1 ? "" : "s"}
      </p>

      {aula.alunos.length === 0 ? (
        <p className="rounded-[18px] bg-surface p-3.5 text-ink-2">Nenhum aluno nesta turma.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-line rounded-[18px] bg-surface px-3.5 text-ink">
          {aula.alunos.map((a) => {
            const m = marcas[a.id];
            return (
              <li key={a.id} className="flex flex-col gap-2 py-2.5">
                <div className="flex items-center gap-2">
                <span className="min-w-0 flex-1">
                  <button
                    type="button"
                    aria-expanded={aberto === a.id}
                    onClick={() => setAberto(aberto === a.id ? null : a.id)}
                    className={`flex max-w-full items-center gap-1 text-left text-[16px] font-semibold ${m === "falta" ? "text-ink-3 line-through" : a.experimental ? "text-info" : ""}`}
                  >
                    <span className="truncate">{a.nome}</span>
                    <span className="shrink-0 text-[13px] text-ink-3" aria-hidden="true">{aberto === a.id ? "▴" : "▾"}</span>
                  </button>
                  {a.situacao === "falta_avisada" && m === undefined && <span className="block text-[13px] font-semibold text-gold">Avisou que ia faltar</span>}
                  {a.reposicao && <span className="block text-[13px] font-semibold text-estudio">Reposição</span>}
                  {a.experimental && <span className="block text-[13px] font-semibold text-info">Aula experimental</span>}
                  {/* Decisão 106: o treino do aluno neste dia. */}
                  {a.treino && (
                    <span className="mt-0.5 block text-[14px] whitespace-pre-line text-ink-2">
                      <b className="text-estudio">Treino:</b> {a.treino}
                    </span>
                  )}
                </span>
                <button
                  type="button"
                  aria-pressed={m === "presente"}
                  aria-label={`${a.nome}: presente`}
                  onClick={() => marcar(a.id, "presente")}
                  className={`flex h-11 items-center gap-1 rounded-[12px] border px-2.5 text-[14px] font-bold ${
                    m === "presente" ? "border-transparent bg-ok text-surface" : "border-line text-ink-2"
                  }`}
                >
                  <span aria-hidden="true">✓</span> Presente
                </button>
                <button
                  type="button"
                  aria-pressed={m === "falta"}
                  aria-label={`${a.nome}: falta`}
                  onClick={() => marcar(a.id, "falta")}
                  className={`flex h-11 items-center gap-1 rounded-[12px] border px-2.5 text-[14px] font-bold ${
                    m === "falta" ? "border-transparent bg-bad text-white" : "border-line text-ink-2"
                  }`}
                >
                  <span aria-hidden="true">✕</span> Falta
                </button>
                </div>
                {aberto === a.id && (
                  <div className="rounded-[14px] border-2 border-estudio bg-surface-2 p-3">
                    <FichaDoAlunoEstudio alunoId={a.id} />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {erro && (
        <div className="rounded-[14px] bg-surface p-2">
          <Aviso tipo="erro">{erro}</Aviso>
        </div>
      )}
      <p className="text-[13px] opacity-85">
        Cada toque já fica salvo. Quem ficar sem marca recebe presença no fim da aula.{" "}
        <Link href={`/agenda/turma/${aula.id}`} className="font-bold underline">
          Abrir a chamada
        </Link>
      </p>
    </section>
  );
}
