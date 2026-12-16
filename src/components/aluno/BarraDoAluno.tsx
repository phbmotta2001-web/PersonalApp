"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useState } from "react";
import { Icone, type NomeIcone } from "../Icone";
import { PilulaDasAbas } from "../PilulaDasAbas";
import { useTecladoAberto } from "../useTecladoAberto";

// Redesign "Foco no hoje" (22/10/2026): o aluno também tem abas embaixo, juntando
// todos os personais dele em cada uma.
const ABAS: { href: string; rotulo: string; icone: NomeIcone }[] = [
  { href: "/aluno", rotulo: "Início", icone: "casa" },
  { href: "/aluno/aulas", rotulo: "Aulas", icone: "calendario" },
  // Decisão 136: os treinos que o personal montou.
  { href: "/aluno/treinos", rotulo: "Treinos", icone: "estrela" },
  { href: "/aluno/pagamentos", rotulo: "Pagamentos", icone: "dinheiro" },
  { href: "/perfil", rotulo: "Perfil", icone: "usuario" },
];

/** Barra fixa embaixo com as abas do aluno. */
export function BarraDoAluno() {
  return (
    <Suspense fallback={<Barra caminho="" />}>
      <BarraNoCaminho />
    </Suspense>
  );
}

function BarraNoCaminho() {
  return <Barra caminho={usePathname()} />;
}

function Barra({ caminho }: { caminho: string }) {
  const teclado = useTecladoAberto();
  // Decisão 147: a pílula vai para a aba tocada na hora, antes de a tela nova chegar.
  const [tocada, setTocada] = useState<{ href: string; em: string } | null>(null);
  const eAtiva = (href: string) =>
    href === "/aluno"
      ? caminho === "/aluno" || (caminho.startsWith("/aluno/personal") && !caminho.includes("/treino/"))
      : href === "/aluno/treinos"
        ? caminho.startsWith(href) || (caminho.startsWith("/aluno/personal") && caminho.includes("/treino/"))
        : caminho.startsWith(href);
  const indice = tocada?.em === caminho ? ABAS.findIndex((a) => a.href === tocada.href) : ABAS.findIndex((a) => eAtiva(a.href));
  return (
    <nav
      aria-label="Principal"
      className={`${teclado ? "hidden" : ""} fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur`}
    >
      <ul className="relative mx-auto grid max-w-md grid-cols-5">
        <PilulaDasAbas indice={indice} total={ABAS.length} chave="aluno" />
        {ABAS.map((a, i) => {
          const ativa = i === indice;
          return (
            <li key={a.href} className="relative">
              <Link
                href={a.href}
                onClick={() => setTocada({ href: a.href, em: caminho })}
                aria-current={ativa ? "page" : undefined}
                className={`aba-macia flex min-h-[64px] flex-col items-center justify-center gap-1 pt-2.5 pb-2 text-[15px] ${
                  ativa ? "font-bold text-brand" : "font-semibold text-ink-3"
                }`}
              >
                <Icone nome={a.icone} className="size-7" />
                {a.rotulo}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
