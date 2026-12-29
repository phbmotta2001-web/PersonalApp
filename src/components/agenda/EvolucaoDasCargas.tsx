"use client";

import { useState } from "react";
import type { PontoDeTreino } from "@/lib/treino";
import { Grafico } from "./AvaliacaoFisica";

/**
 * Decisão 114: a evolução de cada exercício nas aulas (carga, ou repetições quando o exercício
 * não tem carga). Os dados vêm do que personal e aluno registram no "treino em andamento".
 */
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

export function EvolucaoDasCargas({ pontos, destaque = false }: { pontos: PontoDeTreino[]; /** Decisão 155: título próprio fora e o ganho em destaque. */ destaque?: boolean }) {
  // Um exercício por id (ou pelo nome, se saiu da ficha); o mais recente primeiro.
  const grupos = new Map<string, { nome: string; pontos: PontoDeTreino[] }>();
  for (const p of pontos) {
    const chave = p.exercicioId ?? `nome:${p.nome}`;
    const g = grupos.get(chave) ?? { nome: p.nome, pontos: [] };
    g.nome = p.nome;
    g.pontos.push(p);
    grupos.set(chave, g);
  }
  // Primeiro o exercício com mais registros (o gráfico abre nele).
  const lista = [...grupos.entries()].sort(([, a], [, b]) => b.pontos.length - a.pontos.length);
  const [escolhido, setEscolhido] = useState(lista[0]?.[0]);
  if (lista.length === 0) return null;
  const g = grupos.get(escolhido ?? "") ?? lista[0][1];
  const porCarga = g.pontos.some((p) => p.cargaKg != null);
  // Decisão 117: a unidade do registro mais recente (kg, lb ou placas) e segundos nas isometrias.
  const ultimo = g.pontos[g.pontos.length - 1];
  const sufixo = porCarga ? ` ${ultimo.unidade}` : ultimo.medida === "segundos" ? " s" : " rep.";
  const sufixoLongo = porCarga ? ` ${ultimo.unidade}` : ultimo.medida === "segundos" ? " segundos" : " repetições";
  const deOutraUnidade = (p: PontoDeTreino) => porCarga && p.unidade !== ultimo.unidade;
  // Um ponto por dia: o maior valor do dia.
  const porDia = new Map<string, number>();
  for (const p of g.pontos) {
    if (deOutraUnidade(p)) continue;
    const v = porCarga ? p.cargaKg : p.repeticoes;
    if (v == null) continue;
    porDia.set(p.data, Math.max(v, porDia.get(p.data) ?? -Infinity));
  }
  // Decisão 156: o treino mudou (exercícios trocados ou em outra ordem): o gráfico recomeça daí.
  const desde = ultimo.desde;
  const serie = [...porDia.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([data, valor]) => ({ data, valor }));

  return (
    <section className="flex flex-col gap-3 rounded-[24px] border border-line bg-surface p-4" aria-label="Evolução nos treinos">
      {!destaque && <h3 className="text-[17px] font-bold">Evolução nos treinos</h3>}
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Exercício">
        {lista.map(([chave, x]) => (
          <button
            key={chave}
            type="button"
            aria-pressed={chave === (escolhido ?? lista[0][0])}
            onClick={() => setEscolhido(chave)}
            className={`rounded-full border px-3 py-1.5 text-[13px] font-semibold ${
              chave === (escolhido ?? lista[0][0]) ? "border-ink bg-ink text-app" : "border-line bg-surface text-ink-2"
            }`}
          >
            {x.nome}
          </button>
        ))}
      </div>
      {destaque && serie.length >= 2 && (
        <p className="text-[15px]">
          <strong className={`font-display text-[22px] font-extrabold ${serie[serie.length - 1].valor > serie[0].valor ? "text-ok" : ""}`}>
            {serie[serie.length - 1].valor > serie[0].valor ? "+" : ""}
            {(serie[serie.length - 1].valor - serie[0].valor).toLocaleString("pt-BR")}
            {sufixo}
          </strong>{" "}
          <span className="text-ink-3">desde {MESES[Number(serie[0].data.slice(5, 7)) - 1]}</span>
        </p>
      )}
      {serie.length >= 2 ? (
        <Grafico pontos={serie} unidade={sufixo} />
      ) : (
        <p className="text-[15px] text-ink-3">
          {serie.length === 1
            ? `${serie[0].valor.toLocaleString("pt-BR")}${sufixoLongo} no último treino. O gráfico aparece a partir do segundo dia de treino.`
            : "Ainda sem carga ou repetições registradas."}
        </p>
      )}
      <p className="text-[13px] text-ink-3">
        {porCarga ? "Maior carga" : ultimo.medida === "segundos" ? "Maior tempo" : "Repetições"} registrada em cada treino · {g.pontos.length} {g.pontos.length === 1 ? "registro" : "registros"}
        {desde && ` · desde a mudança do treino em ${desde.slice(8, 10)}/${desde.slice(5, 7)}`}
      </p>
    </section>
  );
}
