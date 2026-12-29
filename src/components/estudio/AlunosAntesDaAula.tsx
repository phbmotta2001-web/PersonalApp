"use client";

import { confirmar } from "@/components/Confirmacao";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { avisarFaltaNoEstudio, desfazerFaltaNoEstudio, trocarHorarioNoEstudio } from "@/data/aluno-estudio";
import { type AlunoNaChamada } from "@/data/estudio";
import { Aviso, ESTILO_BOTAO_PRINCIPAL } from "../Formulario";
import { EscolherAulaNaGrade } from "./EscolherAulaNaGrade";
import { FichaNaAula, NomeQueAbreFicha } from "./NomeQueAbreFicha";
import { Interruptor } from "../Interruptor";
import { ReposicaoDaFalta } from "./ReposicaoDaFalta";
import { agoraEmBrasilia, ondeRepoe } from "@/lib/expediente";

const BOTAO = "min-h-11 shrink-0 rounded-[16px] border px-3 text-[15px] font-semibold";

/**
 * Antes da chamada: a lista da aula. O professor avisa a falta de um aluno por ele ou, decisão 100,
 * troca o aluno de horário só neste dia (o lugar dele na turma continua o mesmo).
 */
export function AlunosAntesDaAula({
  aulaId,
  alunos,
  estudioId,
  dataDaAula,
  equipe,
  inicio,
  prazoH,
}: {
  aulaId: string;
  /** Início da aula (ISO) e prazo do estúdio para avisar a falta (decisão 156). */
  inicio: string;
  prazoH: number;
  alunos: AlunoNaChamada[];
  estudioId: string;
  /** "AAAA-MM-DD" desta aula. */
  dataDaAula: string;
  equipe: { personalId: string; nome: string }[];
}) {
  const router = useRouter();
  const [aviso, setAviso] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null);
  const [trocando, setTrocando] = useState<string | null>(null);
  const [aberto, setAberto] = useState<string | null>(null);
  // Decisão 156: "Marcar falta" abre o botão "Dar reposição" (ligado se ainda está no prazo).
  const [faltando, setFaltando] = useState<{ id: string; noPrazo: boolean; dar: boolean } | null>(null);
  const [ocupado, iniciar] = useTransition();
  const primeiro = (nome: string) => nome.split(" ")[0];

  const rotulo = (a: AlunoNaChamada) =>
    a.situacao === "falta_avisada"
      ? a.trocou
        ? { texto: a.repoeEm ? `Trocou: vem ${ondeRepoe(a.repoeEm, dataDaAula, agoraEmBrasilia().data)}` : "Trocou de horário neste dia", cor: "text-info" }
        : { texto: a.repoeEm ? `Vai faltar · repõe ${ondeRepoe(a.repoeEm, dataDaAula, agoraEmBrasilia().data)}` : "Vai faltar", cor: "text-gold" }
      : a.troca
        ? { texto: "Veio de outro horário", cor: "text-info" }
        : a.reposicao
          ? { texto: "Reposição", cor: "text-estudio" }
          : null;

  return (
    <div className="flex flex-col gap-2">
      <ul className="flex flex-col divide-y divide-line rounded-[24px] border border-line bg-surface px-4">
        {alunos.map((a) => {
          const r = rotulo(a);
          const daTurma = !a.reposicao && !a.experimental && !a.troca;
          return (
            <li key={a.id} className="flex flex-col gap-2 py-2.5">
              <div className="flex flex-wrap items-center gap-2">
                {/* Decisão 183: no celular o nome fica numa linha só dele, sem cortar. */}
                <span className="min-w-0 flex-1 basis-full sm:basis-0">
                  <NomeQueAbreFicha nome={a.nome} aberta={aberto === a.id} alternar={() => setAberto(aberto === a.id ? null : a.id)} />
                  {r && <span className={`block text-[13px] font-semibold ${r.cor}`}>{r.texto}</span>}
                  {/* Decisão 106: o treino do aluno neste dia. */}
                  {a.treino && <span className="mt-0.5 block text-[15px] whitespace-pre-line text-ink-2"><b className="text-estudio">Treino:</b> {a.treino}</span>}
                </span>
                {daTurma && a.situacao !== "falta_avisada" && (
                  <button
                    type="button"
                    disabled={ocupado}
                    onClick={() => {
                      setAviso(null);
                      setFaltando(null);
                      setTrocando(trocando === a.id ? null : a.id);
                    }}
                    className={`${BOTAO} ${trocando === a.id ? "border-info bg-info-soft text-info" : "border-line text-ink-2"}`}
                  >
                    Trocar horário
                  </button>
                )}
                <button
                  type="button"
                  disabled={ocupado}
                  onClick={() => {
                    setTrocando(null);
                    setAviso(null);
                    if (a.situacao !== "falta_avisada") {
                      const noPrazo = new Date().getTime() <= Date.parse(inicio) - prazoH * 3_600_000;
                      setFaltando(faltando?.id === a.id ? null : { id: a.id, noPrazo, dar: noPrazo });
                      return;
                    }
                    iniciar(async () => {
                      if (!(await confirmar(`Desfazer a falta de ${primeiro(a.nome)}?`))) return;
                      const x = await desfazerFaltaNoEstudio(aulaId, a.id);
                      setAviso(x.ok ? { tipo: "ok", texto: `${primeiro(a.nome)} volta para a aula.` } : { tipo: "erro", texto: x.erro });
                      router.refresh();
                    });
                  }}
                  className={`${BOTAO} ${a.situacao === "falta_avisada" ? "border-brand text-brand" : "border-line text-ink-2"}`}
                >
                  {/* Botão (não é aviso): o professor registra a falta que o aluno avisou fora do app. */}
                  {a.situacao === "falta_avisada" ? (a.trocou ? "Desfazer troca" : "Desfazer falta") : "Marcar falta"}
                </button>
              </div>
              {faltando?.id === a.id && (
                <div className="flex flex-col gap-2 rounded-[16px] bg-surface-2 p-3">
                  <Interruptor
                    ligado={faltando.dar}
                    cor="bg-estudio"
                    mudar={(dar) => setFaltando({ ...faltando, dar })}
                    titulo="Dar reposição"
                    texto={faltando.noPrazo ? `Avisou com ${prazoH} h ou mais de antecedência.` : `Fora do prazo de ${prazoH} h. Ligue só se for uma exceção.`}
                  />
                  <button
                    type="button"
                    disabled={ocupado}
                    onClick={() =>
                      iniciar(async () => {
                        const x = await avisarFaltaNoEstudio(aulaId, a.id, faltando.dar);
                        setFaltando(null);
                        setAviso(
                          x.ok
                            ? { tipo: "ok", texto: x.credito ? `Falta marcada: ${primeiro(a.nome)} ganhou uma reposição.` : "Falta marcada, sem reposição." }
                            : { tipo: "erro", texto: x.erro },
                        );
                        router.refresh();
                      })
                    }
                    className={ESTILO_BOTAO_PRINCIPAL}
                  >
                    {ocupado ? "Salvando…" : "Confirmar falta"}
                  </button>
                </div>
              )}
              {/* Decisão 156: dá para mudar depois se a falta dá reposição. */}
              {a.situacao === "falta_avisada" && !a.trocou && <ReposicaoDaFalta key={String(a.ganhouReposicao)} aulaId={aulaId} alunoId={a.id} ganhou={!!a.ganhouReposicao} />}
              {trocando === a.id && (
                <TrocarHorario
                  aulaId={aulaId}
                  aluno={a}
                  estudioId={estudioId}
                  dataDaAula={dataDaAula}
                  equipe={equipe}
                  terminar={(texto) => {
                    setTrocando(null);
                    setAviso({ tipo: "ok", texto });
                    router.refresh();
                  }}
                />
              )}
              {aberto === a.id && <FichaNaAula alunoId={a.id} />}
            </li>
          );
        })}
      </ul>
      <Aviso tipo={aviso?.tipo ?? "erro"}>{aviso?.texto}</Aviso>
    </div>
  );
}

/** Escolher a aula (com vaga) para onde o aluno vai só neste dia. */
function TrocarHorario({
  aulaId,
  aluno,
  estudioId,
  dataDaAula,
  equipe,
  terminar,
}: {
  aulaId: string;
  aluno: AlunoNaChamada;
  estudioId: string;
  dataDaAula: string;
  equipe: { personalId: string; nome: string }[];
  terminar: (texto: string) => void;
}) {
  const [destino, setDestino] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, iniciar] = useTransition();

  return (
    <div className="flex flex-col gap-2 rounded-[16px] bg-info-soft/60 p-3">
      <p className="text-[13px] text-ink-2">
        Só neste dia: nas outras semanas, {aluno.nome.split(" ")[0]} continua no horário dele. O professor da outra aula é avisado.
      </p>
      {/* Decisão 137: a aula é escolhida na grade da semana, como na agenda. */}
      <EscolherAulaNaGrade
        estudioId={estudioId}
        dataInicial={dataDaAula}
        equipe={equipe}
        pode={(x) => x.id !== aulaId && x.alunos < x.vagas}
        escolhida={destino}
        escolher={(x) => {
          setErro(null);
          setDestino(x?.id ?? null);
        }}
      />
      <Aviso>{erro}</Aviso>
      {destino && (
        <button
          type="button"
          disabled={ocupado}
          onClick={() =>
            iniciar(async () => {
              setErro(null);
              const r = await trocarHorarioNoEstudio(aulaId, aluno.id, destino);
              if (!r.ok) return setErro(r.erro);
              terminar(`${aluno.nome.split(" ")[0]} vai à aula de ${r.aula}.`);
            })
          }
          className={ESTILO_BOTAO_PRINCIPAL}
        >
          {ocupado ? "Trocando…" : "Confirmar troca"}
        </button>
      )}
    </div>
  );
}
