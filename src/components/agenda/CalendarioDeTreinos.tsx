"use client";

import { useState, useTransition } from "react";
import { calendarioDeTreinos, type DiaDoCalendario, type TreinoFeito } from "@/data/treino";
import { dataCurta, diaDaSemana, emBrasilia, somarDias } from "@/lib/expediente";
import { duracaoCurta } from "@/lib/treino";
import { ROTULO_SENSACAO } from "../TreinosFeitosLista";

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const SEMANA = ["D", "S", "T", "Q", "Q", "S", "S"];
const COR: Record<DiaDoCalendario, string> = {
  treinou: "bg-ok text-white",
  faltou: "bg-bad text-white",
  marcada: "bg-gold-soft text-gold ring-1 ring-gold/40",
};
const LEGENDA: { tipo: DiaDoCalendario; rotulo: string; ponto: string }[] = [
  { tipo: "treinou", rotulo: "Treinou", ponto: "bg-ok" },
  { tipo: "faltou", rotulo: "Faltou", ponto: "bg-bad" },
  { tipo: "marcada", rotulo: "Aula marcada", ponto: "bg-gold" },
];

function somarMes(mes: string, n: number): string {
  const [a, m] = mes.split("-").map(Number);
  const d = new Date(Date.UTC(a, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/**
 * Decisão 168: o histórico de treinos do aluno num mini calendário: verde onde treinou (aula ou
 * sozinho), vermelho onde faltou e perdeu a aula, amarelo nas aulas que ainda vão acontecer.
 * Tocar num dia mostra o que foi treinado nele.
 */
export function CalendarioDeTreinos({
  vinculoId,
  hoje,
  inicial,
  feitos,
}: {
  vinculoId: string;
  hoje: string;
  /** O mês de hoje, já carregado. */
  inicial: Record<string, DiaDoCalendario>;
  /** Os treinos feitos mais recentes (para o detalhe do dia). */
  feitos: TreinoFeito[];
}) {
  const atual = hoje.slice(0, 7);
  const [mes, setMes] = useState(atual);
  const [dias, setDias] = useState<Record<string, Record<string, DiaDoCalendario>>>({ [atual]: inicial });
  const [escolhido, setEscolhido] = useState<string | null>(null);
  const [carregando, iniciar] = useTransition();

  const ir = (n: number) => {
    const novo = somarMes(mes, n);
    setMes(novo);
    setEscolhido(null);
    if (!dias[novo])
      iniciar(async () => {
        const r = await calendarioDeTreinos(vinculoId, novo).catch(() => ({}));
        setDias((d) => ({ ...d, [novo]: r }));
      });
  };

  const doMes = dias[mes] ?? {};
  const primeiro = `${mes}-01`;
  const vazios = diaDaSemana(primeiro);
  const total = Number(somarDias(`${somarMes(mes, 1)}-01`, -1).slice(8, 10));
  const contagem = Object.values(doMes).reduce((c, t) => ({ ...c, [t]: (c[t] ?? 0) + 1 }), {} as Record<string, number>);
  const doDia = escolhido ? feitos.filter((t) => emBrasilia(t.quando).data === escolhido) : [];

  return (
    <section className="flex flex-col gap-3 rounded-[24px] border border-line bg-surface p-4" aria-label="Treinos feitos">
      <div className="flex items-center gap-2">
        <h3 className="flex-1 text-[17px] font-semibold">Treinos feitos</h3>
        <button type="button" onClick={() => ir(-1)} className="grid size-9 place-items-center rounded-full border border-line font-bold" aria-label="Mês anterior">
          ‹
        </button>
        <span className="min-w-[92px] text-center text-[15px] font-bold first-letter:uppercase">
          {MESES[Number(mes.slice(5, 7)) - 1]}
          {mes.slice(0, 4) !== hoje.slice(0, 4) ? ` ${mes.slice(0, 4)}` : ""}
        </span>
        <button type="button" onClick={() => ir(1)} className="grid size-9 place-items-center rounded-full border border-line font-bold" aria-label="Próximo mês">
          ›
        </button>
      </div>

      <div className={`grid grid-cols-7 gap-1 text-center ${carregando ? "opacity-50" : ""}`}>
        {SEMANA.map((d, i) => (
          <span key={i} className="text-[12px] font-semibold text-ink-3">
            {d}
          </span>
        ))}
        {Array.from({ length: vazios }, (_, i) => (
          <span key={`v${i}`} />
        ))}
        {Array.from({ length: total }, (_, i) => {
          const data = `${mes}-${String(i + 1).padStart(2, "0")}`;
          const tipo = doMes[data];
          return (
            <button
              key={data}
              type="button"
              onClick={() => setEscolhido(escolhido === data ? null : data)}
              aria-label={`${dataCurta(data)}${tipo ? `: ${LEGENDA.find((l) => l.tipo === tipo)?.rotulo}` : ""}`}
              aria-pressed={escolhido === data}
              className={`mx-auto grid size-9 place-items-center rounded-full text-[14px] tabular-nums ${tipo ? `font-bold ${COR[tipo]}` : "text-ink-2"} ${
                data === hoje ? "outline-2 outline-offset-1 outline-ink" : ""
              } ${escolhido === data ? "ring-2 ring-ink ring-offset-1" : ""}`}
            >
              {i + 1}
            </button>
          );
        })}
      </div>

      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-ink-2" aria-label="Legenda">
        {LEGENDA.map((l) => (
          <li key={l.tipo} className="flex items-center gap-1.5">
            <span className={`size-2.5 rounded-full ${l.ponto}`} aria-hidden="true" />
            {l.rotulo}
            {contagem[l.tipo] ? <b className="tabular-nums">{contagem[l.tipo]}</b> : null}
          </li>
        ))}
      </ul>

      {escolhido && (
        <div className="flex flex-col gap-1 border-t border-line pt-3">
          {doDia.length === 0 ? (
            <p className="text-[15px] text-ink-3">
              {doMes[escolhido] === "faltou"
                ? `Faltou em ${dataCurta(escolhido)}.`
                : doMes[escolhido] === "marcada"
                  ? `Aula marcada em ${dataCurta(escolhido)}.`
                  : doMes[escolhido] === "treinou"
                    ? `Treinou em ${dataCurta(escolhido)}.`
                    : `Nada em ${dataCurta(escolhido)}.`}
            </p>
          ) : (
            doDia.map((t) => (
              <div key={t.id} className="flex flex-col gap-0.5 py-1">
                <div className="flex items-baseline gap-2">
                  <span className="min-w-0 flex-1 truncate text-[15px] font-bold">{[t.nome, t.foco].filter(Boolean).join(" · ") || "Treino"}</span>
                  <span className="shrink-0 text-[15px] font-bold tabular-nums">{duracaoCurta(t.minutos)}</span>
                </div>
                <span className="text-[13px] text-ink-3">
                  {[
                    t.tipo === "aula" ? "Aula" : "Sozinho",
                    t.feitos > 0 ? `${t.feitos}${t.total > 0 ? ` de ${t.total}` : ""} exercícios` : null,
                    t.sensacao ? ROTULO_SENSACAO[t.sensacao] : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
                {t.dor && <span className="text-[13px] font-semibold text-bad">“{t.dor}”</span>}
              </div>
            ))
          )}
        </div>
      )}
    </section>
  );
}
