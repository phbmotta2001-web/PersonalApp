/**
 * Decisão 182: a faixa do alto das telas principais do professor (verde) e da coordenação
 * (verde-petróleo), de ponta a ponta. `aoLado`: o que fica à direita do título; `children`: o que
 * vem embaixo dele, ainda na faixa (números, mês, botões).
 */
export function TopoDaArea({
  titulo,
  sobre,
  sub,
  aoLado,
  antes,
  children,
}: {
  titulo: React.ReactNode;
  /** Linha pequena em cima do título. */
  sobre?: React.ReactNode;
  sub?: React.ReactNode;
  antes?: React.ReactNode;
  aoLado?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <header className="topo-area flex flex-col gap-3 px-[18px] pt-5 pb-4 lg:px-8 lg:pt-7 lg:pb-5">
      <div className="flex items-center gap-3">
        {antes}
        <div className="min-w-0 flex-1">
          {sobre && <p className="truncate text-[15px] text-on-deep-2">{sobre}</p>}
          <h1 className="letra text-[44px] leading-none break-words lg:text-[52px]">{titulo}</h1>
          {sub && <p className="mt-1 text-[15px] text-on-deep-2">{sub}</p>}
        </div>
        {aoLado}
      </div>
      {children}
    </header>
  );
}
