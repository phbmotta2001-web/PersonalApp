"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useState } from "react";
import { Icone, type NomeIcone } from "../Icone";
import { PilulaDasAbas } from "../PilulaDasAbas";
import { useTecladoAberto } from "../useTecladoAberto";
import { NavGrudada } from "../NavGrudada";

// Decisão de 22/10/2026: cinco abas (a Agenda vem logo depois do Início, mais perto do polegar).
const ABAS: { href: string; rotulo: string; icone: NomeIcone }[] = [
  { href: "/agenda", rotulo: "Início", icone: "casa" },
  { href: "/agenda/calendario", rotulo: "Agenda", icone: "calendario" },
  { href: "/agenda/alunos", rotulo: "Alunos", icone: "pessoas" },
  { href: "/agenda/financeiro", rotulo: "Financeiro", icone: "dinheiro" },
  { href: "/agenda/perfil", rotulo: "Perfil", icone: "usuario" },
];

/** Barra fixa embaixo com as abas do personal (como num app). No computador, o TrilhoDoPersonal. */

// Quem só trabalha no estúdio (sem cadastro de personal) vê só Início, Agenda e Perfil.
const DO_ESTUDIO = ["/agenda", "/agenda/calendario", "/agenda/perfil"];
export function BarraCliente({ soEstudio }: { soEstudio: boolean }) {
  return (
    <Suspense fallback={<Barra caminho="" soEstudio={soEstudio} />}>
      <BarraNoCaminho soEstudio={soEstudio} />
    </Suspense>
  );
}

function BarraNoCaminho({ soEstudio }: { soEstudio: boolean }) {
  return <Barra caminho={usePathname()} soEstudio={soEstudio} />;
}

function Barra({ caminho, soEstudio }: { caminho: string; soEstudio: boolean }) {
  const teclado = useTecladoAberto();
  const abas = soEstudio ? ABAS.filter((a) => DO_ESTUDIO.includes(a.href)) : ABAS;
  const eAtiva = (href: string) => caminho === href;
  // Decisão 147: a pílula vai para a última aba tocada na hora e fica lá até a tela dela chegar,
  // mesmo com vários toques rápidos (as telas tocadas antes podem chegar no meio do caminho).
  const [toques, setToques] = useState<{ lista: string[]; em: string } | null>(null);
  const ultimo = toques?.lista[toques.lista.length - 1];
  // Chegou na última aba tocada: a fila acaba (assim o "voltar" do celular não fica preso nela).
  if (toques && ultimo && eAtiva(ultimo)) setToques(null);
  const pendente = !!toques && !!ultimo && !eAtiva(ultimo) && (caminho === toques.em || toques.lista.some(eAtiva));
  const indice = pendente ? abas.findIndex((a) => a.href === ultimo) : abas.findIndex((a) => eAtiva(a.href));
  const tocar = (href: string) => setToques(pendente && toques ? { em: toques.em, lista: [...toques.lista, href] } : { em: caminho, lista: [href] });
  // A barra fica no layout da área: aparece só nas telas das abas (não nas fichas e formulários).
  if (!abas.some((a) => a.href === caminho)) return null;
  return (
    <NavGrudada
      aria-label="Principal"
      className={`${teclado ? "hidden" : ""} barra-fixa barra-escura z-20 border-t lg:hidden border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur`}
    >
      <ul className="relative mx-auto grid max-w-md" style={{ gridTemplateColumns: `repeat(${abas.length}, minmax(0, 1fr))` }}>
        <PilulaDasAbas indice={indice} total={abas.length} chave={soEstudio ? "personal-estudio" : "personal"} />
        {abas.map((a, i) => {
          const ativa = i === indice;
          return (
            <li key={a.href} className="relative">
              <Link
                href={a.href}
                onClick={() => tocar(a.href)}
                aria-current={ativa ? "page" : undefined}
                className={`aba-macia flex min-h-[64px] flex-col items-center justify-center gap-1 pt-2.5 pb-2 text-[13px] ${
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
    </NavGrudada>
  );
}
