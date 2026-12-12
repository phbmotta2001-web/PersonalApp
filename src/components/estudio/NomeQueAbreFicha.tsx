import { FichaDoAlunoEstudio } from "./FichaDoAlunoEstudio";

/** Nome do aluno na lista da aula: um toque abre (ou fecha) a ficha dele ali mesmo. */
export function NomeQueAbreFicha({ nome, aberta, alternar, className = "" }: { nome: string; aberta: boolean; alternar: () => void; className?: string }) {
  return (
    <button
      type="button"
      aria-expanded={aberta}
      onClick={alternar}
      className={`flex min-h-8 max-w-full items-center gap-1 text-left font-semibold ${className}`}
    >
      <span className="truncate">{nome}</span>
      <span className="shrink-0 text-[13px] text-ink-3" aria-hidden="true">
        {aberta ? "▴" : "▾"}
      </span>
    </button>
  );
}

export function FichaNaAula({ alunoId }: { alunoId: string }) {
  return (
    <div className="w-full rounded-[16px] border-2 border-estudio bg-surface-2 p-3">
      <FichaDoAlunoEstudio alunoId={alunoId} />
    </div>
  );
}
