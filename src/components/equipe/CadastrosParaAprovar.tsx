"use client";

import { useState, useTransition } from "react";
import { decidirCadastro, type CadastroNoPainel } from "@/data/equipe";
import { linkWhatsapp } from "@/lib/convite";
import { Aviso } from "../Formulario";

const TIPO = { personal: "Personal", empresa: "Estúdio ou academia", professor: "Professor" };
const BOTAO = "min-h-11 flex-1 rounded-[12px] px-4 text-[15px] font-bold disabled:opacity-60";

/** Decisão 128: cadastros esperando a aprovação da equipe, no topo do painel. */
export function CadastrosParaAprovar({ iniciais }: { iniciais: CadastroNoPainel[] }) {
  // O que foi decidido agora continua na tela, para avisar a pessoa pelo WhatsApp.
  const [decididos, setDecididos] = useState<Record<string, { cadastro: CadastroNoPainel; aprovado: boolean }>>({});
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, iniciar] = useTransition();

  const aprovados = Object.values(decididos).filter((d) => d.aprovado).map((d) => d.cadastro);
  const recusadosAgora = Object.values(decididos).filter((d) => !d.aprovado).map((d) => d.cadastro);
  const abertos = iniciais.filter((c) => !decididos[c.id]);
  const pendentes = abertos.filter((c) => c.situacao === "pendente");
  const recusados = [...recusadosAgora, ...abertos.filter((c) => c.situacao === "recusado")];

  function decidir(cadastro: CadastroNoPainel, aprovado: boolean) {
    setErro(null);
    iniciar(async () => {
      try {
        const r = await decidirCadastro(cadastro.id, aprovado);
        if (!r.ok) return setErro(r.erro);
        setDecididos((d) => ({ ...d, [cadastro.id]: { cadastro, aprovado } }));
      } catch {
        setErro("Não foi possível salvar agora. Confira sua internet e tente de novo.");
      }
    });
  }

  return (
    <section className="flex flex-col gap-3" aria-label="Cadastros para aprovar">
      <h2 className="text-[18px] font-bold">Cadastros para aprovar ({pendentes.length})</h2>
      <Aviso>{erro}</Aviso>

      {aprovados.map((c) => (
        <div key={c.id} role="status" className="flex flex-wrap items-center gap-2 rounded-[18px] bg-ok-soft p-4 text-ok">
          <span className="font-bold">{c.nome} aprovado</span>
          <a
            href={linkWhatsapp(
              c.whatsapp,
              `Oi, ${c.nome.split(" ")[0]}! Seu acesso à beta do P-Bell foi liberado. É só entrar em https://pbell.com.br com seu e-mail e senha.`,
            )}
            target="_blank"
            rel="noopener noreferrer"
            className="ml-auto text-[14px] font-semibold underline"
          >
            Avisar pelo WhatsApp ›
          </a>
        </div>
      ))}

      {pendentes.length === 0 ? (
        <p className="text-ink-3">Nenhum cadastro esperando.</p>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {pendentes.map((c) => (
            <li key={c.id} className="flex flex-col gap-3 rounded-[18px] border-2 border-brand bg-surface p-4">
              <Dados cadastro={c} />
              <div className="flex gap-2">
                <button type="button" disabled={ocupado} onClick={() => decidir(c, false)} className={`${BOTAO} border border-line text-bad`}>
                  Recusar
                </button>
                <button
                  type="button"
                  disabled={ocupado}
                  onClick={() => decidir(c, true)}
                  className={`${BOTAO} bg-lime text-lime-ink`}
                >
                  Aprovar
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {recusados.length > 0 && (
        <details className="rounded-[18px] border border-line bg-surface p-4">
          <summary className="cursor-pointer font-semibold">Recusados ({recusados.length})</summary>
          <ul className="mt-3 flex flex-col divide-y divide-line">
            {recusados.map((c) => (
              <li key={c.id} className="flex flex-col gap-2 py-3">
                <Dados cadastro={c} />
                <button
                  type="button"
                  disabled={ocupado}
                  onClick={() => decidir(c, true)}
                  className="min-h-11 self-start text-[14px] font-semibold text-brand disabled:opacity-60"
                >
                  Aprovar mesmo assim
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

function Dados({ cadastro: c }: { cadastro: CadastroNoPainel }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[16px] font-bold">{c.nome}</span>
        <span className="rounded-full bg-brand-soft px-2 py-0.5 text-[12.5px] font-bold text-brand">{TIPO[c.tipo]}</span>
        <a
          href={linkWhatsapp(c.whatsapp, `Oi, ${c.nome.split(" ")[0]}! Recebi seu cadastro no P-Bell.`)}
          target="_blank"
          rel="noopener noreferrer"
          className="ml-auto text-[14px] font-semibold text-brand"
        >
          WhatsApp ›
        </a>
      </div>
      {c.estudio && <p className="text-[14.5px] font-semibold text-ink-2">{c.estudio}</p>}
      <p className="text-[13px] break-words text-ink-3">
        {c.email} · {c.criadoEm}
        {c.cref && ` · CREF ${c.cref}`}
      </p>
      {!c.emailConfirmado && <p className="text-[13px] text-gold">Ainda não confirmou o e-mail.</p>}
      {c.tipo === "professor" && c.situacao === "pendente" && (
        <p className="text-[13px] text-ink-3">Ainda não aceitou o convite do estúdio. Com um convite válido, entra sem a sua aprovação.</p>
      )}
    </div>
  );
}
