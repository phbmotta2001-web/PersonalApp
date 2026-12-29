"use client";

import { CampoDeHora } from "@/components/Escolhas";
import { useState } from "react";
import type { TurmaDoEstudio } from "@/data/estudio";
import { opcoesDeHora } from "@/lib/expediente";
import { ESTILO_CAIXA } from "../Formulario";
import { EscolhaDeDias } from "./EscolhaDeDias";

const ROTULO = "flex flex-col gap-1 text-[15px] font-bold text-ink-2";

export interface Filtro {
  tipo: "turma" | "turno" | "todos";
  modalidade: string;
  dias: number[];
  de: number;
  ate: number;
}

export const FILTRO_INICIAL: Filtro = { tipo: "todos", modalidade: "", dias: [0, 1, 2, 3, 4, 5, 6], de: 0, ate: 1440 };

export function filtrar(turmas: TurmaDoEstudio[], f: Filtro) {
  return turmas.filter(
    (t) =>
      (f.tipo === "todos" || t.tipo === f.tipo) &&
      (!f.modalidade || t.modalidade === f.modalidade) &&
      f.dias.includes(t.diaSemana) &&
      t.inicioMin >= f.de &&
      t.inicioMin < f.ate,
  );
}

/** `dias`: os que já vêm marcados (na remoção, nenhum). */
export function useFiltro(dias = FILTRO_INICIAL.dias) {
  return useState<Filtro>({ ...FILTRO_INICIAL, dias });
}

/** Quais horários da semana (decisão 68): tipo, modalidade, dias e "começando das … às …". */
export function FiltroDeHorarios({ turmas, valor, mudar }: { turmas: TurmaDoEstudio[]; valor: Filtro; mudar: (f: Filtro) => void }) {
  const f = valor;
  const modalidades = [...new Set(turmas.filter((t) => f.tipo === "todos" || t.tipo === f.tipo).map((t) => t.modalidade))].sort((a, b) =>
    a.localeCompare(b, "pt-BR"),
  );
  return (
    <>
      <label className={ROTULO + " sm:max-w-xs"}>
        Modalidade
        <select value={f.modalidade} onChange={(e) => mudar({ ...f, modalidade: e.target.value })} className={ESTILO_CAIXA}>
          <option value="">Todas</option>
          {modalidades.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
      </label>
      <EscolhaDeDias valor={f.dias} mudar={(dias) => mudar({ ...f, dias })} />
      <div className="grid grid-cols-2 gap-3 sm:max-w-md">
        <label className={ROTULO}>
          Começando das
          <CampoDeHora rotulo="Começando das" valor={f.de} opcoes={opcoesDeHora(0, 1410)} mudar={(m) => mudar({ ...f, de: m, ate: Math.max(f.ate, m + 30) })} />
        </label>
        <label className={ROTULO}>
          Às
          <CampoDeHora rotulo="Até às" valor={f.ate} opcoes={opcoesDeHora(f.de + 30, 1440)} mudar={(m) => mudar({ ...f, ate: m })} />
        </label>
      </div>
    </>
  );
}
