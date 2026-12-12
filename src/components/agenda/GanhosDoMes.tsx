import type { GanhosDoMes as Ganhos } from "@/data/ganhos";
import { centavosParaReais } from "@/lib/matricula";
import { ConfirmarGanhoDoEstudio } from "./ConfirmarGanhoDoEstudio";

/**
 * Decisão 102: no Financeiro do personal, quanto recebe no mês por origem — cada estúdio, personal,
 * consultoria online e aulas avulsas — e o total. Só aparecem as origens com valor.
 */
export function GanhosDoMes({ ganhos, mes }: { ganhos: Ganhos; mes: string }) {
  const linhas: { rotulo: string; valor: number; detalhe?: string; estudio?: (typeof ganhos.estudios)[number] }[] = [
    ...ganhos.estudios.map((e) => ({ rotulo: e.nome, valor: e.valor, detalhe: e.pago ? "Recebido" : "Previsão do estúdio", estudio: e })),
    { rotulo: "Personal", valor: ganhos.personal, detalhe: "Mensalidades dos alunos presenciais" },
    { rotulo: "Consultoria online", valor: ganhos.online, detalhe: "Alunos online e híbridos" },
    { rotulo: "Aulas avulsas", valor: ganhos.avulsas },
  ].filter((l) => l.valor > 0);
  if (linhas.length === 0) return null;
  return (
    <section className="flex flex-col gap-2 rounded-[24px] border border-line bg-surface p-4" aria-label="Quanto você recebe no mês">
      <h2 className="text-[17px] font-semibold">Quanto você recebe em {mes}</h2>
      <ul className="flex flex-col divide-y divide-line">
        {linhas.map((l) => (
          <li key={l.rotulo} className="flex flex-col gap-1.5 py-2">
            <div className="flex items-center gap-3">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{l.rotulo}</span>
                {l.detalhe && <span className={`block text-[13px] ${l.estudio?.pago ? "font-semibold text-ok" : "text-ink-3"}`}>{l.detalhe}</span>}
              </span>
              <span className="text-[17px] font-bold tabular-nums">{centavosParaReais(l.valor)}</span>
            </div>
            {/* Decisão 145: o professor confirma o que recebeu do estúdio (pode mudar o valor). */}
            {l.estudio && ganhos.mes && (
              <div className="flex justify-end">
                <ConfirmarGanhoDoEstudio estudioId={l.estudio.estudioId} mes={ganhos.mes} previsao={l.estudio.previsao} pago={l.estudio.pago} />
              </div>
            )}
          </li>
        ))}
      </ul>
      <div className="flex items-center gap-3 border-t-2 border-line pt-2">
        <span className="flex-1 font-extrabold">Total do mês</span>
        <span className="text-[20px] font-extrabold text-ok tabular-nums">{centavosParaReais(ganhos.total)}</span>
      </div>
      <p className="text-[13px] text-ink-3">Inclui o que já recebeu e o que ainda vai receber neste mês.</p>
    </section>
  );
}
