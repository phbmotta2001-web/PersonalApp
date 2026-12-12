"use client";

import { CampoDeHora } from "@/components/Escolhas";
import { DIAS, opcoesDeHora } from "@/lib/expediente";
import type { Funcionamento } from "@/lib/funcionamento";

/** Dias e horários de funcionamento: marque os dias abertos e o horário de abrir e fechar. */
export function HorarioDeFuncionamento({ valor, mudar }: { valor: Funcionamento; mudar: (f: Funcionamento) => void }) {
  const abre = opcoesDeHora(0, 1410);
  const fecha = opcoesDeHora(30, 1440);
  return (
    <ul className="flex flex-col divide-y divide-line rounded-[16px] border border-line bg-surface px-3">
      {DIAS.map((d) => {
        const h = valor[d.valor];
        return (
          <li key={d.valor} className="flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1 py-1.5">
            <label className="flex w-28 items-center gap-2 text-[15px] font-semibold">
              <input
                type="checkbox"
                checked={!!h}
                onChange={(e) => mudar({ ...valor, [d.valor]: e.target.checked ? (valor[1] ?? { inicio: 360, fim: 1320 }) : undefined })}
                className="size-4 accent-[var(--brand)]"
              />
              {d.nome}
            </label>
            {h ? (
              <span className="flex items-center gap-2 text-[15px] text-ink-3">
                <CampoDeHora compacto rotulo={`${d.nome}: abre`} valor={h.inicio} opcoes={abre} mudar={(m) => mudar({ ...valor, [d.valor]: { ...h, inicio: m } })} />
                às
                <CampoDeHora compacto rotulo={`${d.nome}: fecha`} valor={h.fim} opcoes={fecha} mudar={(m) => mudar({ ...valor, [d.valor]: { ...h, fim: m } })} />
              </span>
            ) : (
              <span className="text-[15px] text-ink-3">Fechado</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
