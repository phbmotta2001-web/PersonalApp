/** Decisão 131: abre o vídeo de execução do exercício (link do YouTube) fora do app. */
export function VideoDoExercicio({ link, className = "" }: { link: string; className?: string }) {
  return (
    <a
      href={link}
      target="_blank"
      rel="noopener noreferrer"
      className={`inline-flex min-h-9 items-center gap-1.5 self-start rounded-full border border-line bg-surface px-3 text-[14px] font-semibold text-brand ${className}`}
    >
      <svg viewBox="0 0 24 24" className="size-4" fill="currentColor" aria-hidden="true">
        <path d="M8 5.5v13l10.5-6.5z" />
      </svg>
      Ver vídeo de execução
    </a>
  );
}
