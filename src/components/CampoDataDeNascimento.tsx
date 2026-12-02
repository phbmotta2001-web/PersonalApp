"use client";

import { useState } from "react";

/** "AAAA-MM-DD" → "DD/MM/AAAA". */
const paraTexto = (iso: string) => (/^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "");

/** Só os números, com as barras no lugar: "15031990" → "15/03/1990". */
function mascara(texto: string): string {
  // O preenchimento automático do celular pode mandar "1990-03-15".
  const iso = texto.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const n = iso ? `${iso[3]}${iso[2]}${iso[1]}` : texto.replace(/\D/g, "").slice(0, 8);
  return [n.slice(0, 2), n.slice(2, 4), n.slice(4, 8)].filter(Boolean).join("/");
}

/** "DD/MM/AAAA" → "AAAA-MM-DD", só se a data existir e estiver entre 1900 e `max`. */
function paraIso(texto: string, max?: string): string | null {
  const m = texto.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return null;
  const [, d, mes, a] = m;
  const data = new Date(Date.UTC(Number(a), Number(mes) - 1, Number(d)));
  if (data.getUTCDate() !== Number(d) || data.getUTCMonth() !== Number(mes) - 1 || Number(a) < 1900) return null;
  const iso = `${a}-${mes}-${d}`;
  return max && iso > max ? null : iso;
}

/**
 * Decisão 134: a data de nascimento digitada (DD/MM/AAAA), sem o calendário que obrigava a
 * voltar ano por ano no computador. Entrega "AAAA-MM-DD" quando a data está completa e certa;
 * enquanto não está, entrega "" (o formulário pede a data).
 */
export function CampoDataDeNascimento({
  id,
  valor,
  aoMudar,
  max,
  autoComplete,
  className,
}: {
  id: string;
  valor: string;
  aoMudar: (iso: string) => void;
  /** Última data aceita ("AAAA-MM-DD"). */
  max?: string;
  autoComplete?: string;
  className: string;
}) {
  const [texto, setTexto] = useState(() => paraTexto(valor));
  // O formulário pode trocar o valor de fora (limpar depois de salvar, por exemplo).
  const [visto, setVisto] = useState(valor);
  if (valor !== visto) {
    setVisto(valor);
    if (valor !== (paraIso(texto, max) ?? "")) setTexto(paraTexto(valor));
  }
  const completo = texto.length === 10;
  const errado = completo && !paraIso(texto, max);
  return (
    <>
      <input
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete={autoComplete}
        placeholder="DD/MM/AAAA"
        maxLength={10}
        value={texto}
        aria-invalid={errado || undefined}
        aria-describedby={errado ? `${id}-erro` : undefined}
        onChange={(e) => {
          const t = mascara(e.target.value);
          setTexto(t);
          const iso = paraIso(t, max) ?? "";
          setVisto(iso);
          aoMudar(iso);
        }}
        className={`${className} tabular-nums ${errado ? "border-bad" : ""}`}
      />
      {errado && (
        <span id={`${id}-erro`} className="text-[13px] font-semibold text-bad">
          Confira a data (dia/mês/ano).
        </span>
      )}
    </>
  );
}
