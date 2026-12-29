import Link from "next/link";

/**
 * Decisão 174: escolhe entre a agenda da semana (com datas, faltas e reposições) e a agenda
 * permanente (os horários fixos, iguais toda semana). Vale para aluno, professor e coordenação.
 */
export function SeletorDaAgenda({ permanente, semana, fixa }: { permanente: boolean; semana: string; fixa: string }) {
  const opcao = (ativo: boolean) =>
    `grid min-h-11 place-items-center rounded-full px-2 text-center text-[15px] font-bold ${ativo ? "bg-estudio text-white shadow-sm dark:bg-estudio-fundo" : "text-ink-2"}`;
  return (
    <div className="flex flex-col gap-1.5">
      <nav className="grid grid-cols-2 gap-1 rounded-full border border-line bg-surface p-1 lg:w-80" aria-label="Qual agenda">
        <Link href={semana} scroll={false} replace aria-current={permanente ? undefined : "true"} className={opcao(!permanente)}>
          Da semana
        </Link>
        <Link href={fixa} scroll={false} replace aria-current={permanente ? "true" : undefined} className={opcao(permanente)}>
          Permanente
        </Link>
      </nav>
      {permanente && <p className="text-center text-[13px] lg:text-left text-ink-3">Horários fixos, iguais toda semana. Faltas e reposições ficam na agenda da semana.</p>}
    </div>
  );
}
