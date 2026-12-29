"use client";

import Link from "next/link";
import { useState } from "react";
import { DIAS, dataCurta, diaDaSemana, minParaHora } from "@/lib/expediente";

export interface DiaDaSemanaNoInicio {
  /** "AAAA-MM-DD" */
  data: string;
  /** Horários livres para marcar, em minutos. */
  livres: number[];
  trabalha: boolean;
  feriado: string | null;
  aulas: { id: string; href: string; hora: string; nome: string; detalhe: string | null; estudio: boolean }[];
}

/** Decisão 175: os dias desta semana no Início; tocar abre o dia, com os horários livres para marcar reposição. */
export function DiasDaSemana({ dias, hoje, soAulas = false }: { dias: DiaDaSemanaNoInicio[]; hoje: string; /** Quem só dá aula no estúdio não marca aula: sem horários livres nem folga. */ soAulas?: boolean }) {
  const [aberto, setAberto] = useState<string | null>(null);
  const d = dias.find((x) => x.data === aberto);
  return (
    <>
    <section className="flex flex-col gap-3 rounded-[24px] border border-line bg-surface p-3 lg:hidden" aria-label="Esta semana">
      <div className="grid grid-cols-7 gap-1">
        {dias.map((x) => (
          <button
            key={x.data}
            type="button"
            aria-expanded={x.data === aberto}
            aria-label={`${DIAS[diaDaSemana(x.data)].nome}, ${dataCurta(x.data)}${x.data === hoje ? ", hoje" : ""}`}
            onClick={() => setAberto(x.data === aberto ? null : x.data)}
            className={`min-h-11 rounded-full text-[14px] font-bold ${
              x.data === aberto ? "bg-brand text-brand-ink" : x.data === hoje ? "bg-brand-soft text-brand" : x.data < hoje ? "text-ink-3" : "text-ink"
            }`}
          >
            {DIAS[diaDaSemana(x.data)].curto}
          </button>
        ))}
      </div>
      {d && (
        <div className="flex flex-col gap-3 px-1 pb-1">
          <div className="flex items-baseline gap-2">
            <h2 className="flex-1 text-[17px] font-semibold">
              {DIAS[diaDaSemana(d.data)].nome}, {dataCurta(d.data)}
            </h2>
            <Link href={`/agenda/calendario?dia=${d.data}`} className="text-[15px] font-semibold text-brand">
              Agenda ›
            </Link>
          </div>
          {d.feriado && <p className="text-[13px] font-semibold text-gold">Feriado: {d.feriado}</p>}
          {d.data >= hoje &&
            (d.livres.length > 0 ? (
              <div className="flex flex-col gap-1.5">
                <p className="text-[13px] text-ink-3">Horários livres: toque para marcar aula ou reposição</p>
                <div className="grid grid-cols-4 gap-1.5">
                  {d.livres.map((m) => (
                    <Link
                      key={m}
                      href={`/agenda/aula/nova?dia=${d.data}&hora=${m}`}
                      className="grid min-h-11 place-items-center rounded-full border border-brand text-[15px] font-bold text-brand tabular-nums"
                    >
                      {minParaHora(m)}
                    </Link>
                  ))}
                </div>
              </div>
            ) : (
              <p className="text-[15px] text-ink-3">
                {d.trabalha ? "Nenhum horário livre." : "Dia de folga."}{" "}
                <Link href={`/agenda/aula/nova?dia=${d.data}`} className="font-semibold text-brand">
                  Marcar mesmo assim
                </Link>
              </p>
            ))}
          {d.aulas.length > 0 ? (
            <ul className="flex flex-col divide-y divide-line border-t border-line">
              {d.aulas.map((a) => (
                <li key={a.id}>
                  <Link href={a.href} className="flex items-center gap-3 py-2 text-[15px]">
                    <span className="w-12 shrink-0 font-extrabold tabular-nums">{a.hora}</span>
                    <span className={`min-w-0 flex-1 truncate font-semibold ${a.estudio ? "text-estudio" : ""}`}>{a.nome}</span>
                    {a.detalhe && <span className="shrink-0 text-[13px] text-ink-3">{a.detalhe}</span>}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            d.data < hoje && <p className="text-[15px] text-ink-3">Nenhuma aula neste dia.</p>
          )}
        </div>
      )}
    </section>

    {/* Decisão 188: no computador, a semana inteira aberta, com as aulas de cada dia. */}
    <section className="hidden rounded-[24px] border border-line bg-surface p-4 lg:order-last lg:col-span-2 lg:flex lg:flex-col lg:gap-3" aria-label="Esta semana">
      <div className="flex items-baseline">
        <h2 className="flex-1">Esta semana</h2>
        <Link href="/agenda/calendario?ver=semana" className="text-[15px] font-semibold text-brand">
          Agenda ›
        </Link>
      </div>
      <ol className="grid grid-cols-7 gap-2">
        {dias.map((x) => (
          <li key={x.data} className={`flex min-h-52 min-w-0 flex-col gap-1.5 rounded-[6px] p-2 ${x.data === hoje ? "bg-brand-soft" : "bg-surface-2"}`}>
            <Link
              href={`/agenda/calendario?dia=${x.data}`}
              aria-current={x.data === hoje ? "date" : undefined}
              className={`flex items-baseline justify-between gap-1 px-1 pb-1 ${x.data === hoje ? "text-brand" : x.data < hoje ? "text-ink-3" : ""}`}
            >
              <span className="text-[15px] font-bold">{DIAS[diaDaSemana(x.data)].curto}</span>
              <span className="letra text-[22px] leading-none">{Number(x.data.slice(8))}</span>
            </Link>
            {x.feriado && <p className="px-1 text-[13px] font-semibold text-gold">{x.feriado}</p>}
            {x.aulas.map((a) => (
              <Link
                key={a.id}
                href={a.href}
                title={a.nome}
                className={`block rounded-[4px] border-l-[3px] bg-surface px-2 py-1.5 hover:brightness-95 ${a.estudio ? "border-estudio" : "border-brand"}`}
              >
                <span className="block text-[13px] font-extrabold tabular-nums">{a.hora}</span>
                <span className={`block truncate text-[14px] font-semibold ${a.estudio ? "text-estudio" : ""}`}>{a.nome}</span>
                {a.detalhe && <span className="block text-[13px] text-ink-3">{a.detalhe}</span>}
              </Link>
            ))}
            {soAulas ? null : x.data >= hoje && x.livres.length > 0 ? (
              <Link href={`/agenda/calendario?dia=${x.data}`} className="mt-auto px-1 py-1 text-[13px] font-semibold text-brand">
                {x.livres.length} {x.livres.length === 1 ? "horário livre" : "horários livres"} ›
              </Link>
            ) : (
              !x.trabalha && x.aulas.length === 0 && !x.feriado && <p className="px-1 text-[13px] text-ink-3">Folga</p>
            )}
          </li>
        ))}
      </ol>
    </section>
    </>
  );
}
