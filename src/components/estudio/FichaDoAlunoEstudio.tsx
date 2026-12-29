"use client";

import { useEffect, useState, useTransition } from "react";
import { fichaDoAlunoEstudio, removerReposicaoDoEstudio, salvarAnotacoesDoAluno, salvarTreinoDoAluno, type FichaDoAlunoEstudio as Ficha } from "@/data/estudio";
import { dataCurta } from "@/lib/expediente";
import { EditorDeTreino } from "../EditorDeTreino";
import { RespostasDoAluno } from "./RespostasDoAluno";
import { HorariosDoAluno, PausaDoAluno } from "./HorariosEPausaDoAluno";
import { Aviso } from "../Formulario";
import { confirmar } from "../Confirmacao";
import { Icone } from "../Icone";

const NIVEL = { iniciante: "Iniciante", intermediario: "Intermediário", avancado: "Avançado" } as const;
const CAIXA = "flex flex-col gap-1.5 rounded-[16px] border border-line bg-surface p-3";
const TITULO = "text-[13px] font-extrabold tracking-[0.05em] text-ink-3 uppercase";

/**
 * Ficha do aluno do estúdio (decisões 73 e 74): limitações e objetivos (os do perfil do aluno no
 * P-Bell e as anotações da equipe) e, opcional, o treino de cada dia da semana, escrito pelo professor.
 */
export function FichaDoAlunoEstudio({ alunoId }: { alunoId: string }) {
  const [ficha, setFicha] = useState<Ficha | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [versao, setVersao] = useState(0);
  const [removendo, setRemovendo] = useState<string | null>(null);
  const [erroRep, setErroRep] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    fichaDoAlunoEstudio(alunoId).then((r) => {
      if (!vivo) return;
      if (r.ok) setFicha(r.ficha);
      else setErro(r.erro);
    });
    return () => {
      vivo = false;
    };
  }, [alunoId, versao]);
  const recarregar = () => setVersao((v) => v + 1);

  if (erro) return <Aviso>{erro}</Aviso>;
  if (!ficha) return <p className="text-[15px] text-ink-3">Abrindo a ficha…</p>;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-2.5 sm:grid-cols-2">
      {/* Decisão 100: quantas reposições o aluno tem para usar. */}
      {ficha.reposicoes && (
      <div className={CAIXA + " sm:col-span-2"}>
        <span className={TITULO}>Reposições</span>
        {ficha.reposicoes.length === 0 ? (
          <p className="text-[15px] text-ink-2">Nenhuma reposição para usar.</p>
        ) : (
          <>
            <p className="text-[15px] font-bold">
              {ficha.reposicoes.length} {ficha.reposicoes.length === 1 ? "reposição" : "reposições"} para usar
            </p>
            <ul className="flex flex-col text-[15px] text-ink-2">
              {ficha.reposicoes.map((r) => (
                <li key={r.id} className="flex min-h-11 items-center gap-2">
                  <span className="flex-1">
                    {r.modalidade} · vale até {dataCurta(r.validoAte)}
                  </span>
                  {r.podeRemover && (
                    <button
                      type="button"
                      disabled={removendo === r.id}
                      aria-label={`Remover a reposição de ${r.modalidade} que vale até ${dataCurta(r.validoAte)}`}
                      onClick={async () => {
                        const ok = await confirmar(
                          `Remover esta reposição? ${r.modalidade}, vale até ${dataCurta(r.validoAte)}. O aluno deixa de poder usá-la.`,
                          { botao: "Remover", perigo: true },
                        );
                        if (!ok) return;
                        setRemovendo(r.id);
                        const res = await removerReposicaoDoEstudio(r.id);
                        setRemovendo(null);
                        if (!res.ok) return setErroRep(res.erro);
                        setErroRep(null);
                        recarregar();
                      }}
                      className="grid size-11 place-items-center rounded-full text-ink-3 active:bg-surface-2 disabled:opacity-50"
                    >
                      <Icone nome="fechar" className="size-[18px]" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
            <Aviso>{erroRep}</Aviso>
          </>
        )}
      </div>
      )}
      {/* Decisão 127: trocar os horários de vez e pausar o aluno. */}
      <HorariosDoAluno alunoId={alunoId} ficha={ficha} recarregar={recarregar} />
      <PausaDoAluno alunoId={alunoId} ficha={ficha} recarregar={recarregar} />
      <Caixa
        alunoId={alunoId}
        campo="limitacoes"
        titulo="Limitações"
        doAluno={ficha.restricoes ?? (ficha.semRestricoes ? "Declarou que não tem limitações." : null)}
        comApp={ficha.comApp}
        inicial={ficha.limitacoesEstudio}
        exemplo="Ex.: relatou dor no ombro direito em 12/11"
      />
      <Caixa
        alunoId={alunoId}
        campo="objetivos"
        titulo="Objetivos"
        doAluno={ficha.objetivo ? `${ficha.objetivo}${ficha.nivel ? ` · nível ${NIVEL[ficha.nivel].toLowerCase()}` : ""}` : null}
        comApp={ficha.comApp}
        inicial={ficha.objetivosEstudio}
        exemplo="Ex.: quer correr uma meia maratona em abril"
      />
      <TreinoDaSemana alunoId={alunoId} ficha={ficha} />
      <RespostasDoAluno alunoId={alunoId} />
    </div>
  );
}

/**
 * Limitações ou objetivos (decisão 74): o que o aluno escreveu no perfil (só leitura) e as anotações
 * da equipe do estúdio, que ficam só no estúdio.
 */
function Caixa({
  alunoId,
  campo,
  titulo,
  doAluno,
  comApp,
  inicial,
  exemplo,
}: {
  alunoId: string;
  campo: "limitacoes" | "objetivos";
  titulo: string;
  doAluno: string | null;
  comApp: boolean;
  inicial: string;
  exemplo: string;
}) {
  const [texto, setTexto] = useState(inicial);
  const [salvo, setSalvo] = useState(inicial);
  const [aviso, setAviso] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null);
  const [ocupado, iniciar] = useTransition();
  return (
    <section className={CAIXA} aria-label={titulo}>
      <h3 className={TITULO}>{titulo}</h3>
      {doAluno ? (
        <p className="text-[15px] whitespace-pre-line">
          <span className="block text-[13px] font-semibold text-ink-3">Do perfil do aluno</span>
          {doAluno}
        </p>
      ) : (
        <p className="text-[13px] text-ink-3">{comApp ? "O aluno ainda não preencheu no perfil." : "Sem app: anote aqui o que o aluno contar."}</p>
      )}
      <label className="flex flex-col gap-1 text-[13px] font-semibold text-ink-3">
        Anotações do estúdio
        <textarea
          rows={2}
          maxLength={500}
          value={texto}
          onChange={(e) => {
            setAviso(null);
            setTexto(e.target.value);
          }}
          placeholder={exemplo}
          className="rounded-[16px] border border-line bg-surface px-3 py-2 text-[15px] font-normal text-ink outline-none focus:border-brand"
        />
      </label>
      <Aviso tipo={aviso?.tipo ?? "erro"}>{aviso?.texto}</Aviso>
      {texto !== salvo && (
        <button
          type="button"
          disabled={ocupado}
          onClick={() =>
            iniciar(async () => {
              const r = await salvarAnotacoesDoAluno(alunoId, campo, texto);
              if (!r.ok) return setAviso({ tipo: "erro", texto: r.erro });
              setSalvo(texto.trim());
              setTexto(texto.trim());
              setAviso({ tipo: "ok", texto: "Salvo. O perfil do aluno não muda." });
            })
          }
          className="min-h-[40px] self-start rounded-[16px] bg-brand px-4 text-[15px] font-bold text-brand-ink"
        >
          {ocupado ? "Salvando…" : "Salvar"}
        </button>
      )}
    </section>
  );
}

function TreinoDaSemana({ alunoId, ficha }: { alunoId: string; ficha: Ficha }) {
  return (
    <section className={CAIXA + " sm:col-span-2"} aria-label="Treino de cada dia">
      <h3 className={TITULO}>
        Treino de cada dia <span className="font-semibold tracking-normal normal-case">(opcional, o aluno vê no app)</span>
      </h3>
      <EditorDeTreino
        dias={ficha.dias}
        inicial={ficha.treino}
        salvar={(dia, texto) => salvarTreinoDoAluno(alunoId, dia, texto)}
        maximo={300}
        semDias="Coloque o aluno numa turma para escrever o treino de cada dia."
      />
    </section>
  );
}
