"use client";

import { DIAS, instante, minParaHora, somarDias } from "@/lib/expediente";
import { PX_POR_MIN, emFaixas, faixaDeHorarios, fimEmMinutos, minutoDe } from "@/lib/grade-da-semana";

const nomeDoDia = (d: number) => DIAS.find((x) => x.valor === d)?.curto ?? "";

export interface TurmaDaGrade {
  id: string;
  /** Dia da semana (0 = domingo). */
  dia: number;
  inicioMin: number;
  duracaoMin: number;
  modalidade: string;
  livres: number;
}
const DOMINGO = "2026-01-04";

/** Decisão 137: as turmas da semana na grade (dias lado a lado, cada turma na altura do horário). */
export function GradeDeTurmas({
  turmas,
  minhas,
  escolhidas,
  tocar,
}: {
  turmas: TurmaDaGrade[];
  /** Turmas em que o aluno já está (contam como livres para ele). */
  minhas: string[];
  escolhidas: Record<number, string>;
  tocar: (t: TurmaDaGrade) => void;
}) {
  // A grade trabalha com instantes: cada turma vira uma aula numa semana qualquer.
  const itens = turmas.map((t) => ({
    ...t,
    inicio: instante(somarDias(DOMINGO, t.dia), t.inicioMin).toISOString(),
    fim: instante(somarDias(DOMINGO, t.dia), t.inicioMin + t.duracaoMin).toISOString(),
  }));
  const dias = [...new Set(turmas.map((t) => t.dia))].sort((x, y) => x - y);
  if (dias.length === 0) return <p className="text-[15px] text-ink-3">O estúdio ainda não tem turmas.</p>;
  const limites = [{ inicio: Math.min(...itens.map((a) => minutoDe(a.inicio))), fim: Math.max(...itens.map((a) => fimEmMinutos(a))) }];
  const { de, altura, horas } = faixaDeHorarios(limites, itens);
  const escolhidasIds = new Set(Object.values(escolhidas));

  return (
    <div className="max-h-[60dvh] isolate overflow-auto rounded-[16px] border border-line bg-surface">
      <div className="grid" style={{ gridTemplateColumns: `40px repeat(${dias.length}, minmax(76px, 1fr))` }}>
        <div className="sticky top-0 left-0 z-30 border-b border-line bg-surface" />
        {dias.map((d) => (
          <div key={d} className="sticky top-0 z-20 border-b border-l border-line bg-surface py-1.5 text-center text-[13px] font-bold">
            {nomeDoDia(d)}
          </div>
        ))}
        <div className="sticky left-0 z-10 bg-surface" style={{ height: altura }}>
          {horas.map((h) => (
            <span key={h} className={`absolute right-1 text-[11px] text-ink-3 ${h === de ? "translate-y-0.5" : "-translate-y-1/2"}`} style={{ top: (h - de) * PX_POR_MIN }}>
              {minParaHora(h)}
            </span>
          ))}
        </div>
        {dias.map((d) => {
          const doDia = itens.filter((a) => a.dia === d);
          const faixas = emFaixas(doDia, fimEmMinutos);
          return (
            <div key={d} className="relative border-l border-line" style={{ height: altura }}>
              {horas.map((h) => (
                <div key={h} className="absolute inset-x-0 border-t border-line/60" style={{ top: (h - de) * PX_POR_MIN }} />
              ))}
              {doDia.map((a) => {
                const ini = minutoDe(a.inicio);
                const fimA = Math.max(ini + 30, fimEmMinutos(a));
                const { faixa, total } = faixas.get(a.id) ?? { faixa: 0, total: 1 };
                const marcada = escolhidasIds.has(a.id);
                const atual = minhas.includes(a.id);
                const livre = a.livres > 0 || atual;
                return (
                  <button
                    key={a.id}
                    type="button"
                    disabled={!marcada && !livre}
                    aria-pressed={marcada}
                    aria-label={`${nomeDoDia(d)} ${minParaHora(a.inicioMin)}, ${a.modalidade}${atual ? ", horário atual" : a.livres <= 0 ? ", cheia" : `, ${a.livres} vagas`}`}
                    onClick={() => tocar(a)}
                    className={`absolute z-[5] flex flex-col overflow-hidden rounded-[8px] border border-l-[3px] px-1.5 py-0.5 text-left text-[12px] leading-tight ${
                      marcada
                        ? "border-estudio bg-estudio text-white dark:bg-estudio-fundo"
                        : livre
                          ? "border-estudio bg-estudio-soft text-ink"
                          : "border-line bg-surface-2 text-ink-3 opacity-60"
                    }`}
                    style={{
                      top: (ini - de) * PX_POR_MIN + 2,
                      height: (fimA - ini) * PX_POR_MIN - 4,
                      left: `calc(${(faixa / total) * 100}% + ${total > 1 ? 1 : 3}px)`,
                      width: `calc(${100 / total}% - ${total > 1 ? 2 : 6}px)`,
                    }}
                  >
                    <span className="truncate font-bold">{a.modalidade}</span>
                    <span className="truncate text-[11px] font-semibold opacity-85">
                      {atual ? "Atual" : a.livres <= 0 ? "Cheia" : `${a.livres} ${a.livres === 1 ? "vaga" : "vagas"}`}
                    </span>
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}
