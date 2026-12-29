/**
 * Decisão 182: cada assunto dos Ajustes fechado numa linha, com o que vale hoje embaixo do nome.
 * O título de dentro some (.grupo-ajuste, no globals.css): ele já está na linha.
 */
export function GrupoDeAjuste({ titulo, resumo, aberto, children }: { titulo: string; resumo: string; aberto?: boolean; children: React.ReactNode }) {
  return (
    <details open={aberto} className="grupo-ajuste group rounded-[24px] border border-line bg-surface">
      <summary className="flex min-h-16 cursor-pointer list-none items-center gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1">
          <span className="block text-[17px] font-bold">{titulo}</span>
          <span className="block text-[15px] text-ink-3">{resumo}</span>
        </span>
        <span aria-hidden="true" className="text-[20px] text-ink-3 transition-transform group-open:rotate-90">
          ›
        </span>
      </summary>
      <div className="px-4 pb-4">{children}</div>
    </details>
  );
}
