"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { criarPausaDoAluno, encerrarPausaDoAluno, salvarTurmasDoAluno, type FichaDoAlunoEstudio as Ficha } from "@/data/estudio";
import { DIAS, dataCurta, minParaHora } from "@/lib/expediente";
import { Aviso } from "../Formulario";
import { GradeDeTurmas } from "./GradeDeTurmas";

const CAIXA = "flex flex-col gap-2 rounded-[14px] border border-line bg-surface p-3";
const TITULO = "text-[12.5px] font-extrabold tracking-[0.05em] text-ink-3 uppercase";
const BOTAO = "self-start text-[14px] font-bold text-estudio";
const BOTAO_CHEIO = "rounded-[12px] bg-estudio px-4 py-2 text-[14.5px] font-bold text-white dark:bg-estudio-fundo";
const nomeDoDia = (d: number) => DIAS.find((x) => x.valor === d)?.curto ?? "";

/**
 * Decisão 127: na ficha do aluno do estúdio, trocar os horários de vez (dias da semana e o horário de
 * cada dia). A coordenação é avisada quando o professor troca.
 */
export function HorariosDoAluno({ alunoId, ficha, recarregar }: { alunoId: string; ficha: Ficha; recarregar: () => void }) {
  const turmaPorId = new Map(ficha.turmasDoEstudio.map((t) => [t.id, t]));
  const atuais = ficha.minhasTurmas.flatMap((id) => {
    const t = turmaPorId.get(id);
    return t ? [t] : [];
  });
  const router = useRouter();
  const [editando, setEditando] = useState(false);
  const [porDia, setPorDia] = useState<Record<number, string>>({});
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, iniciar] = useTransition();
  const podeEscolher = (t: { id: string; livres: number }) => t.livres > 0 || ficha.minhasTurmas.includes(t.id);

  const abrir = () => {
    setPorDia(Object.fromEntries(atuais.map((t) => [t.dia, t.id])));
    setErro(null);
    setEditando(true);
  };
  // Toque na turma: marca (no lugar da outra do mesmo dia) ou desmarca.
  const tocar = (t: { id: string; dia: number; livres: number }) => {
    if (porDia[t.dia] === t.id) {
      const resto = { ...porDia };
      delete resto[t.dia];
      return setPorDia(resto);
    }
    if (podeEscolher(t)) setPorDia({ ...porDia, [t.dia]: t.id });
  };

  return (
    <div className={CAIXA}>
      <span className={TITULO}>Horários</span>
      {!editando ? (
        <>
          <p className="text-[15px] text-ink-2">
            {atuais.length ? atuais.map((t) => `${nomeDoDia(t.dia)} ${minParaHora(t.inicioMin)} · ${t.modalidade}`).join(" · ") : "Sem turma"}
          </p>
          <button type="button" onClick={abrir} className={BOTAO}>
            Trocar horários ›
          </button>
        </>
      ) : (
        <>
          {/* Decisão 137: os horários na grade da semana, como na agenda. Um horário por dia. */}
          <GradeDeTurmas turmas={ficha.turmasDoEstudio} minhas={ficha.minhasTurmas} escolhidas={porDia} tocar={tocar} />
          <p className="text-[13px] text-ink-3">
            {Object.keys(porDia).length === 0
              ? "Nenhum horário marcado."
              : Object.values(porDia)
                  .map((id) => turmaPorId.get(id))
                  .filter((x) => !!x)
                  .sort((x, y) => x.dia - y.dia || x.inicioMin - y.inicioMin)
                  .map((x) => `${nomeDoDia(x.dia)} ${minParaHora(x.inicioMin)}`)
                  .join(" · ")}
          </p>
          <Aviso>{erro}</Aviso>
          <div className="flex items-center gap-4">
            <button
              type="button"
              disabled={ocupado}
              onClick={() =>
                iniciar(async () => {
                  const r = await salvarTurmasDoAluno(alunoId, Object.values(porDia).filter(Boolean));
                  if (!r.ok) return setErro(r.erro);
                  setEditando(false);
                  recarregar();
                  router.refresh();
                })
              }
              className={BOTAO_CHEIO}
            >
              {ocupado ? "Salvando…" : "Salvar horários"}
            </button>
            <button type="button" onClick={() => setEditando(false)} className="text-[14px] font-semibold text-ink-3">
              Cancelar
            </button>
          </div>
          <p className="text-[13px] text-ink-3">Vale de agora em diante, toda semana. Para trocar só um dia, use a troca de horário na aula.</p>
        </>
      )}
    </div>
  );
}

/** Decisão 127: pausa do aluno (viagem…): as aulas do período viram falta avisada e reposição. */
export function PausaDoAluno({ alunoId, ficha, recarregar }: { alunoId: string; ficha: Ficha; recarregar: () => void }) {
  const [abrindo, setAbrindo] = useState(false);
  const [de, setDe] = useState("");
  const [ate, setAte] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, iniciar] = useTransition();
  const campo = "min-h-10 rounded-[10px] border border-line bg-surface px-2 text-[15px] text-ink";

  return (
    <div className={CAIXA}>
      <span className={TITULO}>Pausa</span>
      {ficha.pausas.length === 0 && !abrindo && <p className="text-[15px] text-ink-2">Sem pausa marcada.</p>}
      {ficha.pausas.map((p) => (
        <div key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="text-[15px] font-bold">
            Pausa de {dataCurta(p.de)} a {dataCurta(p.ate)}
          </span>
          <button
            type="button"
            disabled={ocupado}
            onClick={() => {
              if (!window.confirm("Encerrar a pausa? As aulas que ainda não aconteceram voltam ao normal.")) return;
              iniciar(async () => {
                const r = await encerrarPausaDoAluno(p.id);
                if (!r.ok) return setErro(r.erro);
                recarregar();
              });
            }}
            className="text-[14px] font-bold text-bad"
          >
            Encerrar
          </button>
        </div>
      ))}
      {abrindo ? (
        <>
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1 text-[13.5px] font-semibold text-ink-2">
              De
              <input type="date" value={de} onChange={(e) => setDe(e.target.value)} className={campo} />
            </label>
            <label className="flex flex-col gap-1 text-[13.5px] font-semibold text-ink-2">
              Até
              <input type="date" value={ate} min={de || undefined} onChange={(e) => setAte(e.target.value)} className={campo} />
            </label>
          </div>
          <p className="text-[13px] text-ink-3">As aulas desse período ficam como falta avisada, a vaga fica livre e cada aula vira uma reposição.</p>
          <Aviso>{erro}</Aviso>
          <div className="flex items-center gap-4">
            <button
              type="button"
              disabled={ocupado}
              onClick={() =>
                iniciar(async () => {
                  const r = await criarPausaDoAluno(alunoId, de, ate);
                  if (!r.ok) return setErro(r.erro);
                  setAbrindo(false);
                  setDe("");
                  setAte("");
                  recarregar();
                })
              }
              className={BOTAO_CHEIO}
            >
              {ocupado ? "Salvando…" : "Salvar pausa"}
            </button>
            <button type="button" onClick={() => setAbrindo(false)} className="text-[14px] font-semibold text-ink-3">
              Cancelar
            </button>
          </div>
        </>
      ) : (
        <>
          <Aviso>{erro}</Aviso>
          <button
            type="button"
            onClick={() => {
              setErro(null);
              setAbrindo(true);
            }}
            className={BOTAO}
          >
            Pausar aluno (viagem…) ›
          </button>
        </>
      )}
    </div>
  );
}
