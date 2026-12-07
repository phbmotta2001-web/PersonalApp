"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { cadastrarAlunoPelaEquipe } from "@/data/aluno-estudio";
import { mensagemDoConviteDoEstudio } from "../ConvidarParaOPBell";
import { linkWhatsapp } from "@/lib/convite";
import { Aviso, Campo, ESTILO_BOTAO_PRINCIPAL, ESTILO_CAIXA } from "../Formulario";
import { GradeDeTurmas, type TurmaDaGrade } from "./GradeDeTurmas";

/**
 * Decisão 98: o professor (e a coordenação) cadastra um aluno com nome e WhatsApp, pode pôr nas
 * turmas dele e recebe o link do app para mandar. A coordenação é avisada.
 */
export function CadastrarAlunoDaEquipe({
  estudioId,
  estudioNome,
  turmas,
}: {
  estudioId: string;
  estudioNome: string;
  /** As turmas do professor, com as vagas livres. */
  turmas: TurmaDaGrade[];
}) {
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  const [nome, setNome] = useState("");
  const [zap, setZap] = useState("");
  // Decisão 120: um horário por dia (dia → turma).
  const [porDia, setPorDia] = useState<Record<number, string>>({});
  const escolhidas = Object.values(porDia).filter(Boolean);
  // Toque na turma: marca (no lugar da outra do mesmo dia) ou desmarca.
  const tocar = (t: TurmaDaGrade) => {
    if (porDia[t.dia] === t.id) {
      const resto = { ...porDia };
      delete resto[t.dia];
      return setPorDia(resto);
    }
    if (t.livres > 0) setPorDia({ ...porDia, [t.dia]: t.id });
  };
  const [feito, setFeito] = useState<{ nome: string; whatsapp: string; link: string; jaUsa: boolean } | null>(null);
  const [copiado, setCopiado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, iniciar] = useTransition();

  const limpar = () => {
    setNome("");
    setZap("");
    setPorDia({});
    setFeito(null);
    setCopiado(false);
    setErro(null);
  };

  if (!aberto)
    return (
      <button type="button" onClick={() => setAberto(true)} className="rounded-[12px] border border-estudio/40 bg-estudio-soft/50 px-4 py-3 text-left font-bold text-estudio">
        + Cadastrar aluno
      </button>
    );

  if (feito) {
    const mensagem = mensagemDoConviteDoEstudio(feito.nome, estudioNome, feito.link, feito.jaUsa);
    return (
      <>
      <section className="flex flex-col gap-3 rounded-[20px] border border-estudio/40 bg-surface p-4" aria-label="Aluno cadastrado">
        <p className="font-bold">{feito.nome} está no estúdio.</p>
        <p className="text-[15px] text-ink-2">
          {feito.jaUsa ? "Já usa o P-Bell: mande o link para entrar na turma" : "Mande o link do app"} (vale 14 dias). A coordenação foi avisada.
        </p>
        <div className="flex flex-wrap gap-x-5 gap-y-2 font-bold">
          <a href={linkWhatsapp(feito.whatsapp, mensagem)} target="_blank" rel="noreferrer" className="text-brand">
            {feito.jaUsa ? "Convidar para a turma" : "Enviar no WhatsApp"}
          </a>
          <button
            type="button"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(feito.link);
                setCopiado(true);
              } catch {
                setCopiado(false);
              }
            }}
            className="text-brand"
          >
            {copiado ? "Copiado" : "Copiar link"}
          </button>
        </div>
      </section>
      <button type="button" onClick={limpar} className="rounded-[12px] border border-estudio/40 bg-estudio-soft/50 px-4 py-3 text-left font-bold text-estudio">
        + Cadastrar aluno
      </button>
      </>
    );
  }

  return (
    <section className="flex flex-col gap-3 rounded-[20px] border border-estudio/40 bg-surface p-4" aria-label="Cadastrar aluno">
      <h2 className="font-bold">Cadastrar aluno</h2>
      <Campo id="cad-nome" rotulo="Nome">
        <input id="cad-nome" value={nome} maxLength={80} autoComplete="off" onChange={(e) => setNome(e.target.value)} className={ESTILO_CAIXA} />
      </Campo>
      <Campo id="cad-zap" rotulo="WhatsApp" ajuda="Com DDD.">
        <input
          id="cad-zap"
          type="tel"
          inputMode="tel"
          autoComplete="off"
          placeholder="(21) 99999-0000"
          value={zap}
          onChange={(e) => setZap(e.target.value)}
          className={ESTILO_CAIXA}
        />
      </Campo>
      {turmas.length > 0 && (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1.5 text-[15px] font-bold text-ink-2">Nas suas turmas (opcional)</legend>
          {/* Decisão 137: na grade da semana, como na agenda. Um horário por dia. */}
          <GradeDeTurmas turmas={turmas} minhas={[]} escolhidas={porDia} tocar={tocar} />
          <span className="text-[13px] text-ink-3">Sem turma, a coordenação escolhe depois.</span>
        </fieldset>
      )}
      <Aviso>{erro}</Aviso>
      <div className="flex items-center gap-4">
        <button
          type="button"
          disabled={ocupado}
          onClick={() =>
            iniciar(async () => {
              setErro(null);
              const r = await cadastrarAlunoPelaEquipe(estudioId, nome, zap, escolhidas.filter((id) => (turmas.find((t) => t.id === id)?.livres ?? 0) > 0));
              if (!r.ok) return setErro(r.erro);
              setFeito({ nome: nome.trim(), whatsapp: zap, link: r.link, jaUsa: r.jaUsa });
              router.refresh();
            })
          }
          className={ESTILO_BOTAO_PRINCIPAL + " flex-1 sm:flex-none"}
        >
          {ocupado ? "Cadastrando…" : "Cadastrar"}
        </button>
        <button
          type="button"
          onClick={() => {
            limpar();
            setAberto(false);
          }}
          className="font-bold text-ink-3"
        >
          Cancelar
        </button>
      </div>
    </section>
  );
}
