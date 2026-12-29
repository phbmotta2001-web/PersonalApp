"use client";

import { useEffect, useState } from "react";
import { Aviso } from "@/components/Formulario";
import { Icone } from "@/components/Icone";
import { enderecoDaFoto, MAXIMO_DE_FOTOS } from "@/lib/perfil-professor";
import { useFotoDoPerfil } from "./useFotoDoPerfil";

/** Decisão 178: as fotos em grade, de ponta a ponta; tocar abre em tela cheia. `dono`: inclui e apaga. */
export function GradeDeFotos({ fotos, nome, dono }: { fotos: string[]; nome: string; dono: boolean }) {
  const [aberta, setAberta] = useState<number | null>(null);
  const { erro, ocupado, enviar, apagar } = useFotoDoPerfil();
  if (!fotos.length && !dono) return null;
  return (
    <section aria-label="Fotos" className="flex flex-col gap-2">
      <ul className="-mx-[18px] grid grid-cols-3 gap-0.5">
        {fotos.map((f, i) => (
          <li key={f}>
            <button type="button" onClick={() => setAberta(i)} aria-label={`Abrir a foto ${i + 1}`} className="block w-full">
              {/* eslint-disable-next-line @next/next/no-img-element -- foto protegida por login, já reduzida */}
              <img src={enderecoDaFoto(f)} alt="" loading="lazy" className="aspect-square w-full bg-surface-2 object-cover" />
            </button>
          </li>
        ))}
        {dono && fotos.length < MAXIMO_DE_FOTOS && (
          <li>
            <label className={`grid aspect-square cursor-pointer place-content-center justify-items-center gap-1 bg-brand-soft text-[15px] font-bold text-brand focus-within:ring-2 focus-within:ring-brand focus-within:ring-inset ${ocupado ? "animate-pulse" : ""}`}>
              <Icone nome="mais" className="size-6" />
              {ocupado ? "Enviando…" : "Foto"}
              <input type="file" accept="image/*" disabled={ocupado} onChange={(e) => enviar(e, false)} className="sr-only" aria-label="Adicionar foto" />
            </label>
          </li>
        )}
      </ul>
      <Aviso>{erro}</Aviso>
      {aberta !== null && fotos.length > 0 && (
        <TelaCheia
          fotos={fotos}
          inicial={aberta}
          nome={nome}
          fechar={() => setAberta(null)}
          apagar={
            dono
              ? (f) => {
                  setAberta(null);
                  apagar(f);
                }
              : undefined
          }
        />
      )}
    </section>
  );
}

function TelaCheia({ fotos, inicial, nome, fechar, apagar }: { fotos: string[]; inicial: number; nome: string; fechar: () => void; apagar?: (foto: string) => void }) {
  const [atual, setAtual] = useState(inicial);
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && fechar();
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [fechar]);
  return (
    <div role="dialog" aria-modal="true" aria-label={`Fotos de ${nome}`} className="fixed inset-0 z-50 flex flex-col bg-black text-white">
      <div className="flex items-center gap-2 px-3 pt-[max(12px,env(safe-area-inset-top))] pb-2">
        <button type="button" autoFocus onClick={fechar} aria-label="Fechar" className="grid size-11 place-items-center rounded-full bg-white/15">
          <Icone nome="fechar" />
        </button>
        <p className="flex-1 text-center text-[15px] font-semibold tabular-nums">
          {atual + 1} de {fotos.length}
        </p>
        {apagar ? (
          <button type="button" onClick={() => apagar(fotos[Math.min(atual, fotos.length - 1)])} className="min-h-11 px-2 text-[15px] font-bold">
            Apagar
          </button>
        ) : (
          <span className="size-11" />
        )}
      </div>
      <ul
        className="flex min-h-0 flex-1 snap-x snap-mandatory overflow-x-auto pb-[env(safe-area-inset-bottom)] [scrollbar-width:none]"
        ref={(el) => {
          // Só ao abrir: começa na foto tocada.
          if (el && !el.dataset.pronto) {
            el.dataset.pronto = "1";
            el.scrollLeft = inicial * el.clientWidth;
          }
        }}
        onScroll={(e) => setAtual(Math.round(e.currentTarget.scrollLeft / Math.max(1, e.currentTarget.clientWidth)))}
      >
        {fotos.map((f, i) => (
          <li key={f} className="grid h-full w-full shrink-0 snap-center place-items-center">
            {/* eslint-disable-next-line @next/next/no-img-element -- foto protegida por login, já reduzida */}
            <img src={enderecoDaFoto(f)} alt={`Foto ${i + 1} de ${nome}`} className="max-h-full max-w-full object-contain" />
          </li>
        ))}
      </ul>
    </div>
  );
}
