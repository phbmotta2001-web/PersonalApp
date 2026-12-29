"use client";

import { useEffect, useState, useTransition } from "react";
import { aulasDoEstudio, type AulaNaAgendaDoEstudio } from "@/data/estudio";
import { DIAS, agoraEmBrasilia, dataCurta, diaDaSemana, emBrasilia, instante, minParaHora, somarDias } from "@/lib/expediente";
import { PX_POR_MIN, emFaixas, faixaDeHorarios, fimEmMinutos, minutoDe } from "@/lib/grade-da-semana";

/**
 * Decisão 137: escolher uma aula do estúdio na grade da semana (a mesma da agenda), no lugar da
 * lista de horários. As aulas que dá para escolher ficam claras; as outras, apagadas.
 */
export function EscolherAulaNaGrade({
  estudioId,
  dataInicial,
  pode,
  escolhida,
  escolher,
  equipe,
  vazio = "Nenhuma aula com vaga nesta semana.",
}: {
  estudioId: string;
  /** Abre na semana deste dia ("AAAA-MM-DD"). */
  dataInicial: string;
  /** Se a aula pode ser escolhida (as aulas que já passaram e as canceladas nunca podem). */
  pode: (a: AulaNaAgendaDoEstudio) => boolean;
  escolhida: string | null;
  escolher: (a: AulaNaAgendaDoEstudio | null) => void;
  equipe: { personalId: string; nome: string }[];
  vazio?: string;
}) {
  const domingoDe = (d: string) => somarDias(d, -diaDaSemana(d));
  const [semana, setSemana] = useState(domingoDe(dataInicial));
  const [aulas, setAulas] = useState<AulaNaAgendaDoEstudio[] | null>(null);
  const [agora, setAgora] = useState(0);
  const hoje = agora ? agoraEmBrasilia(new Date(agora)).data : dataInicial;
  const primeira = domingoDe(hoje < dataInicial ? hoje : dataInicial);
  const [carregando, carregar] = useTransition();
  const professor = (id: string | null) => equipe.find((m) => m.personalId === id)?.nome.split(" ")[0] ?? "";

  const buscar = (s: string) =>
    carregar(async () => {
      const lista = await aulasDoEstudio(estudioId, instante(s, 0).toISOString(), instante(somarDias(s, 7), 0).toISOString());
      setAgora(Date.now());
      setAulas(lista.filter((a) => a.tipo === "turma"));
    });
  const irPara = (s: string) => {
    setSemana(s);
    setAulas(null);
    escolher(null);
    buscar(s);
  };

  // Abre já na semana pedida.
  useEffect(() => {
    buscar(domingoDe(dataInicial));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const valida = (a: AulaNaAgendaDoEstudio) => !a.cancelada && Date.parse(a.inicio) > agora && pode(a);
  const lista = aulas ?? [];
  const colunas = Array.from({ length: 7 }, (_, i) => somarDias(semana, i))
    .map((d) => ({ data: d, doDia: lista.filter((a) => emBrasilia(a.inicio).data === d) }))
    .filter((c) => c.doDia.length > 0);
  const temValida = lista.some(valida);
  const limites =
    lista.length > 0 ? [{ inicio: Math.min(...lista.map((a) => minutoDe(a.inicio))), fim: Math.max(...lista.map((a) => fimEmMinutos(a))) }] : [];
  const { de, altura, horas } = faixaDeHorarios(limites, lista);
  const sel = lista.find((a) => a.id === escolhida) ?? null;

  return (
    <div className="flex flex-col gap-2">
      <nav className="flex items-center gap-2" aria-label="Semana">
        {semana > primeira ? (
          <button type="button" onClick={() => irPara(somarDias(semana, -7))} className="grid size-9 place-items-center rounded-full border border-line bg-surface font-bold" aria-label="Semana anterior">
            ‹
          </button>
        ) : (
          <span className="size-9" />
        )}
        <span className="flex-1 text-center text-[15px] font-bold">
          {dataCurta(semana)} a {dataCurta(somarDias(semana, 6))}
        </span>
        <button type="button" onClick={() => irPara(somarDias(semana, 7))} className="grid size-9 place-items-center rounded-full border border-line bg-surface font-bold" aria-label="Próxima semana">
          ›
        </button>
      </nav>

      {carregando || !aulas ? (
        <p className="text-[15px] text-ink-3">Buscando as aulas…</p>
      ) : !temValida ? (
        <p className="text-[15px] text-ink-3">{vazio}</p>
      ) : (
        <div className="max-h-[60dvh] isolate overflow-auto rounded-[16px] border border-line bg-surface">
          <div className="grid" style={{ gridTemplateColumns: `40px repeat(${colunas.length}, minmax(84px, 1fr))` }}>
            <div className="sticky top-0 left-0 z-30 border-b border-line bg-surface" />
            {colunas.map((c) => (
              <div
                key={c.data}
                className={`sticky top-0 z-20 flex flex-col items-center border-b border-l border-line bg-surface py-1.5 text-[13px] font-bold ${c.data === hoje ? "text-brand" : "text-ink"}`}
              >
                <span>{c.data === hoje ? "Hoje" : DIAS[diaDaSemana(c.data)].curto}</span>
                <span className="text-[12px] font-semibold text-ink-3">{dataCurta(c.data)}</span>
              </div>
            ))}

            <div className="sticky left-0 z-10 bg-surface" style={{ height: altura }}>
              {horas.map((h) => (
                <span key={h} className={`absolute right-1 text-[11px] text-ink-3 ${h === de ? "translate-y-0.5" : "-translate-y-1/2"}`} style={{ top: (h - de) * PX_POR_MIN }}>
                  {minParaHora(h)}
                </span>
              ))}
            </div>

            {colunas.map((c) => {
              const faixas = emFaixas(c.doDia, fimEmMinutos);
              return (
                <div key={c.data} className="relative border-l border-line" style={{ height: altura }}>
                  {horas.map((h) => (
                    <div key={h} className="absolute inset-x-0 border-t border-line/60" style={{ top: (h - de) * PX_POR_MIN }} />
                  ))}
                  {c.doDia.map((a) => {
                    const ini = minutoDe(a.inicio);
                    const fimA = Math.max(ini + 30, fimEmMinutos(a));
                    const { faixa, total } = faixas.get(a.id) ?? { faixa: 0, total: 1 };
                    const ok = valida(a);
                    const marcada = escolhida === a.id;
                    return (
                      <button
                        key={a.id}
                        type="button"
                        disabled={!ok}
                        aria-pressed={marcada}
                        aria-label={`${DIAS[diaDaSemana(c.data)].curto} ${emBrasilia(a.inicio).hora}, ${a.modalidade}: ${a.alunos} de ${a.vagas} vagas ocupadas`}
                        onClick={() => escolher(marcada ? null : a)}
                        className={`absolute z-[5] flex flex-col overflow-hidden rounded-[8px] border border-l-[3px] px-1.5 py-0.5 text-left text-[12px] leading-tight ${
                          marcada
                            ? "border-estudio bg-estudio text-white ring-2 ring-estudio/40 dark:bg-estudio-fundo"
                            : ok
                              ? "border-estudio bg-estudio-soft text-ink"
                              : "border-line bg-surface-2 text-ink-3 opacity-60"
                        } ${a.cancelada ? "line-through" : ""}`}
                        style={{
                          top: (ini - de) * PX_POR_MIN + 2,
                          height: (fimA - ini) * PX_POR_MIN - 4,
                          left: `calc(${(faixa / total) * 100}% + ${total > 1 ? 1 : 3}px)`,
                          width: `calc(${100 / total}% - ${total > 1 ? 2 : 6}px)`,
                        }}
                      >
                        <span className="flex items-center gap-1">
                          <span className="min-w-0 flex-1 truncate font-bold">{a.modalidade}</span>
                          <span className="shrink-0 font-extrabold tabular-nums">
                            {a.alunos}/{a.vagas}
                          </span>
                        </span>
                        <span className="truncate text-[11px] font-semibold opacity-85">{professor(a.professorId)}</span>
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {sel ? (
        <p className="text-[15px]">
          <b>
            {DIAS[diaDaSemana(emBrasilia(sel.inicio).data)].curto}, {dataCurta(emBrasilia(sel.inicio).data)} às {emBrasilia(sel.inicio).hora}
          </b>{" "}
          · {sel.modalidade}
          {professor(sel.professorId) && <span className="text-ink-3"> · {professor(sel.professorId)}</span>}
        </p>
      ) : (
        aulas && temValida && <p className="text-[13px] text-ink-3">Toque numa aula em destaque para escolher.</p>
      )}
    </div>
  );
}
