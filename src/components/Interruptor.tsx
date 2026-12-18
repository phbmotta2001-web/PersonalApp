"use client";

/** Decisão 156: interruptor simples (ex.: "Dar reposição"). */
export function Interruptor({
  ligado,
  mudar,
  titulo,
  texto,
  ocupado = false,
  cor = "bg-brand",
}: {
  ligado: boolean;
  mudar: (v: boolean) => void;
  titulo: string;
  texto?: string;
  ocupado?: boolean;
  cor?: string;
}) {
  return (
    <button type="button" role="switch" aria-checked={ligado} disabled={ocupado} onClick={() => mudar(!ligado)} className="flex items-center gap-3 text-left disabled:opacity-60">
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-bold">{titulo}</span>
        {texto && <span className="block text-[13px] text-ink-3">{texto}</span>}
      </span>
      <span aria-hidden="true" className={`flex h-6 w-10 shrink-0 items-center rounded-full p-0.5 transition-colors ${ligado ? cor : "bg-line"}`}>
        <span className={`size-5 rounded-full bg-surface shadow transition-transform ${ligado ? "translate-x-4" : ""}`} />
      </span>
    </button>
  );
}
