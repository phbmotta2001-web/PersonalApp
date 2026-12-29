import Link from "next/link";
import { Avatar, corPorId } from "@/components/Avatar";
import { textoDoVencimento } from "@/lib/cobranca";
import { centavosParaReais } from "@/lib/matricula";

export interface ItemQueFalta {
  chave: string;
  href: string;
  nome: string;
  vinculoId: string;
  vencimento: string;
  valor: number;
  avisou: boolean;
}

const A_VISTA = 5;

/**
 * Decisão 175: embaixo da barra do mês, de quem é o dinheiro que falta e quando deve vir. A soma da
 * lista é o que falta para a barra encher; o que vem do estúdio fica à parte (a barra não conta).
 */
export function FaltaReceber({ itens, estudios, hoje }: { itens: ItemQueFalta[]; estudios: { nome: string; valor: number }[]; hoje: string }) {
  if (itens.length === 0 && estudios.length === 0) return null;
  const atrasado = itens.filter((i) => i.vencimento < hoje).reduce((s, i) => s + i.valor, 0);
  const linha = (i: ItemQueFalta) => {
    const atrasada = i.vencimento < hoje;
    return (
      <li key={i.chave}>
        <Link href={i.href} className="flex items-center gap-3 py-2.5">
          <Avatar nome={i.nome} cor={corPorId(i.vinculoId)} tamanho="pequeno" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[15px] font-bold">{i.nome}</span>
            <span className={`block text-[13px] ${i.avisou ? "font-semibold text-ok" : atrasada ? "font-semibold text-bad" : "text-ink-3"}`}>
              {i.avisou ? "Avisou que pagou: confirme" : textoDoVencimento(i.vencimento, hoje)}
            </span>
          </span>
          <span className={`text-[15px] font-extrabold tabular-nums ${atrasada && !i.avisou ? "text-bad" : ""}`}>{centavosParaReais(i.valor)}</span>
          <span className="text-ink-3" aria-hidden="true">›</span>
        </Link>
      </li>
    );
  };
  return (
    <section className="flex flex-col rounded-[24px] border border-line bg-surface px-4 py-3" aria-label="Falta receber neste mês">
      {itens.length > 0 && (
        <>
          <div className="flex items-baseline gap-2">
            <h2 className="flex-1 text-[17px] font-semibold">Falta receber</h2>
            <span className="text-[17px] font-extrabold tabular-nums">{centavosParaReais(itens.reduce((s, i) => s + i.valor, 0))}</span>
          </div>
          {atrasado > 0 && <p className="text-[13px] font-semibold text-bad">{centavosParaReais(atrasado)} em atraso</p>}
          <ul className="flex flex-col divide-y divide-line">{itens.slice(0, A_VISTA).map(linha)}</ul>
          {itens.length > A_VISTA && (
            <details className="group border-t border-line">
              <summary className="cursor-pointer list-none py-2.5 text-center text-[15px] font-bold text-brand group-open:hidden">Ver mais {itens.length - A_VISTA}</summary>
              <ul className="flex flex-col divide-y divide-line">{itens.slice(A_VISTA).map(linha)}</ul>
            </details>
          )}
        </>
      )}
      {estudios.map((e) => (
        <p key={e.nome} className={`flex items-center gap-3 py-2.5 text-[15px] ${itens.length > 0 ? "border-t border-line" : ""}`}>
          <span className="min-w-0 flex-1">
            <span className="block truncate font-bold text-estudio">{e.nome}</span>
            <span className="block text-[13px] text-ink-3">Previsão do estúdio, sem data marcada. Não entra na barra.</span>
          </span>
          <span className="font-extrabold tabular-nums">{centavosParaReais(e.valor)}</span>
        </p>
      ))}
    </section>
  );
}
