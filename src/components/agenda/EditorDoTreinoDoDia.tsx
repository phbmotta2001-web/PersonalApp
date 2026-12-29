"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { removerTreino, salvarDadosDoTreino, salvarTreinoDoDia, treinoCompleto, type ExercicioParaSalvar } from "@/data/treino";
import { DIAS } from "@/lib/expediente";
import { DESCANSOS, lerNumero, linkDoYoutube, textoDaProximaAula, UNIDADES, type Exercicio, type MedidaDaSerie, type Unidade } from "@/lib/treino";
import { Aviso, ESTILO_CAIXA } from "../Formulario";
import { NomeDoExercicio } from "./NomeDoExercicio";

// Decisão 114: o personal monta o treino de um dia: o que será trabalhado (aparece no "próximo
// treino") e os exercícios, um por linha, com séries, repetições, carga e descanso.
// Decisão 117: carga em kg, lb ou placas; repetições ou segundos (isometria); observação.
// Decisão 129: a ficha mostra os valores que vêm das aulas; mudar aqui vale mais do que eles.
// Decisão 136: cada treino tem nome e os dias da semana em que é o da aula (cada dia em um treino só).

interface Linha {
  chave: number;
  id?: string;
  nome: string;
  series: string;
  repeticoes: string;
  carga: string;
  descanso: string;
  unidade: Unidade;
  medida: MedidaDaSerie;
  obs: string;
  video: string;
  /** O que veio do banco (para salvar só o que mudou) e as séries da próxima aula, se diferentes da ficha. */
  antes?: { carga: number | null; repeticoes: string | null };
  proxima?: string;
  /** Usar a carga e as repetições daqui em todas as séries. */
  limpar?: boolean;
}

let proximaChave = 1;
const paraLinha = (e: Exercicio): Linha => ({
  chave: proximaChave++,
  id: e.id,
  nome: e.nome,
  series: e.series ? String(e.series) : "",
  repeticoes: e.repeticoes ?? "",
  carga: e.cargaKg != null ? String(e.cargaKg).replace(".", ",") : "",
  descanso: e.descansoSeg != null ? String(e.descansoSeg) : "",
  unidade: e.unidade,
  medida: e.medida,
  obs: e.obs ?? "",
  video: e.video ?? "",
  antes: { carga: e.cargaKg, repeticoes: e.repeticoes },
  proxima: textoDaProximaAula(e),
});
const linhaVazia = (): Linha => ({ chave: proximaChave++, nome: "", series: "3", repeticoes: "", carga: "", descanso: "60", unidade: "kg", medida: "reps", obs: "", video: "" });
// Escolha pequena dentro do rótulo do campo (kg/lb/placas, repetições/segundos).
const ESCOLHA = "-my-1 rounded-[6px] bg-transparent py-0.5 text-[13px] font-bold text-brand outline-none";

const CAMPO = "min-h-11 rounded-[16px] border border-line bg-surface px-2.5 text-[15px] text-ink outline-none focus:border-brand";

export function EditorDoTreinoDoDia({
  vinculoId,
  dia,
  nomeInicial,
  diasIniciais,
  diasDeAula = [],
  outrosTreinos = [],
  focoInicial,
  exerciciosIniciais,
  nomes = [],
  voltar,
  voltarAoSalvar = false,
}: {
  vinculoId: string;
  /** Número do treino. */
  dia: number;
  nomeInicial: string;
  /** Dias da semana em que este treino é o da aula. */
  diasIniciais: number[];
  /** Dias de aula da matrícula (em destaque). */
  diasDeAula?: number[];
  /** Os outros treinos e os dias deles (um dia escolhido aqui sai do outro). */
  outrosTreinos?: { nome: string; dias: number[] }[];
  focoInicial: string;
  exerciciosIniciais: Exercicio[];
  /** Nomes de exercícios que o personal já usa, para sugerir. */
  nomes?: string[];
  voltar: string;
  /** Decisão 143: aberto durante a aula, volta para ela depois de salvar. */
  voltarAoSalvar?: boolean;
}) {
  const router = useRouter();
  const [nome, setNome] = useState(nomeInicial);
  const [semana, setSemana] = useState<number[]>(diasIniciais);
  const [foco, setFoco] = useState(focoInicial);
  const [linhas, setLinhas] = useState<Linha[]>(() => (exerciciosIniciais.length ? exerciciosIniciais.map(paraLinha) : [linhaVazia()]));
  const [aviso, setAviso] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null);
  const [confirmarApagar, setConfirmarApagar] = useState(false);
  const [ocupado, iniciar] = useTransition();
  // A tela pode ficar guardada no aparelho: quando chega ficha nova (depois de uma aula, por
  // exemplo) e não há mudança por salvar, mostra os valores novos.
  const [sujo, setSujo] = useState(false);
  const versao = JSON.stringify([nomeInicial, diasIniciais, focoInicial, exerciciosIniciais]);
  const [versaoVista, setVersaoVista] = useState(versao);
  if (versao !== versaoVista && !sujo && !ocupado) {
    setVersaoVista(versao);
    setNome(nomeInicial);
    setSemana(diasIniciais);
    setFoco(focoInicial);
    setLinhas(exerciciosIniciais.length ? exerciciosIniciais.map(paraLinha) : [linhaVazia()]);
  }
  // Dias escolhidos aqui que estavam em outro treino (saem dele ao salvar).
  const tirados = outrosTreinos
    .map((o) => ({ nome: o.nome, dias: o.dias.filter((d) => semana.includes(d) && !diasIniciais.includes(d)) }))
    .filter((o) => o.dias.length > 0);

  const mudar = (chave: number, parte: Partial<Linha>) => {
    setAviso(null);
    setSujo(true);
    setLinhas((ls) => ls.map((l) => (l.chave === chave ? { ...l, ...parte } : l)));
  };
  const mover = (i: number, d: -1 | 1) => {
    setSujo(true);
    setLinhas((ls) => {
      const n = [...ls];
      [n[i], n[i + d]] = [n[i + d], n[i]];
      return n;
    });
  };

  const remover = () =>
    iniciar(async () => {
      const r = await removerTreino(vinculoId, dia);
      if (!r.ok) return setAviso({ tipo: "erro", texto: r.erro });
      router.push(voltar);
      router.refresh();
    });

  const salvar = () => {
    // Linhas totalmente vazias são ignoradas.
    const usadas = linhas.filter((l) => l.nome.trim() || l.repeticoes.trim() || l.carga.trim() || l.obs.trim() || l.video.trim());
    if (usadas.some((l) => !l.nome.trim())) return setAviso({ tipo: "erro", texto: "Escreva o nome de cada exercício." });
    const semVideo = usadas.findIndex((l) => linkDoYoutube(l.video) === false);
    if (semVideo >= 0) return setAviso({ tipo: "erro", texto: `O vídeo do exercício ${linhas.indexOf(usadas[semVideo]) + 1} precisa ser um link do YouTube.` });
    const ex: ExercicioParaSalvar[] = usadas.map((l) => ({
      id: l.id,
      nome: l.nome,
      series: l.series ? Number(l.series) : null,
      repeticoes: l.repeticoes.trim() || null,
      cargaKg: lerNumero(l.carga),
      descansoSeg: l.descanso ? Number(l.descanso) : null,
      unidade: l.unidade,
      medida: l.medida,
      obs: l.obs.trim() || null,
      video: linkDoYoutube(l.video) || null,
      antes: l.antes,
      limpar: l.limpar,
    }));
    if (ex.some((e) => e.cargaKg != null && Number.isNaN(e.cargaKg))) return setAviso({ tipo: "erro", texto: "Confira as cargas (só números, como 40 ou 12,5)." });
    if (!nome.trim()) return setAviso({ tipo: "erro", texto: "Dê um nome ao treino." });
    iniciar(async () => {
      if (nome.trim() !== nomeInicial || semana.join() !== diasIniciais.join()) {
        const d = await salvarDadosDoTreino(vinculoId, dia, nome, semana);
        if (!d.ok) return setAviso({ tipo: "erro", texto: d.erro });
      }
      const r = await salvarTreinoDoDia(vinculoId, dia, foco, ex);
      if (!r.ok) return setAviso({ tipo: "erro", texto: r.erro });
      if (voltarAoSalvar) {
        router.push(voltar);
        router.refresh();
        return;
      }
      // Lê o que ficou salvo: os exercícios novos ganham id e entram os valores vindos das aulas.
      const salvos = (await treinoCompleto(vinculoId)).exercicios[dia];
      if (salvos?.length === ex.length) setLinhas(salvos.length ? salvos.map(paraLinha) : [linhaVazia()]);
      setSujo(false);
      router.refresh();
      setAviso({ tipo: "ok", texto: "Treino salvo." });
    });
  };

  return (
    <div className="flex flex-col gap-4">
      <label className="flex flex-col gap-1.5">
        <span className="text-[15px] font-bold text-ink-2">Nome do treino</span>
        <input
          value={nome}
          maxLength={40}
          onChange={(e) => {
            setAviso(null);
            setSujo(true);
            setNome(e.target.value);
          }}
          placeholder="Ex.: Treino A"
          className={ESTILO_CAIXA}
        />
      </label>

      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1.5 text-[15px] font-bold text-ink-2">Dias da semana</legend>
        <div className="grid grid-cols-7 gap-1">
          {DIAS.map((d) => {
            const ativo = semana.includes(d.valor);
            return (
              <button
                key={d.valor}
                type="button"
                aria-pressed={ativo}
                aria-label={d.nome}
                onClick={() => {
                  setAviso(null);
                  setSujo(true);
                  setSemana((xs) => (ativo ? xs.filter((x) => x !== d.valor) : [...xs, d.valor].sort((a, b) => a - b)));
                }}
                className={`min-h-10 rounded-full border text-[13px] font-semibold ${
                  ativo ? "border-ink bg-ink text-app" : diasDeAula.includes(d.valor) ? "border-brand bg-surface text-brand" : "border-line bg-surface text-ink-3"
                }`}
              >
                {d.curto}
              </button>
            );
          })}
        </div>
        <span className="text-[13px] text-ink-3">
          {semana.length === 0
            ? "Sem dia fixo: dá para escolher este treino na aula."
            : "Nesses dias, é o treino que aparece na aula."}
          {diasDeAula.length > 0 && " Em destaque, os dias de aula do aluno."}
        </span>
        {tirados.length > 0 && (
          <span className="text-[13px] font-semibold text-gold">
            {tirados.map((o) => `${o.dias.map((d) => DIAS[d].curto).join(", ")} sai do ${o.nome}`).join(" · ")}.
          </span>
        )}
      </fieldset>

      <label className="flex flex-col gap-1.5">
        <span className="text-[15px] font-bold text-ink-2">O que será trabalhado</span>
        <input
          value={foco}
          maxLength={120}
          onChange={(e) => {
            setAviso(null);
            setSujo(true);
            setFoco(e.target.value);
          }}
          placeholder="Ex.: peito e tríceps"
          className={ESTILO_CAIXA}
        />
        <span className="text-[13px] text-ink-3">Aparece para você e para o aluno no próximo treino.</span>
      </label>

      <section className="flex flex-col gap-2" aria-label="Exercícios">
        <h2 className="text-[15px] font-bold text-ink-2">Exercícios</h2>
        <ol className="flex flex-col gap-2.5">
          {linhas.map((l, i) => (
            <li key={l.chave} className="flex flex-col gap-2 rounded-[16px] border border-line bg-surface p-3">
              <div className="flex items-center gap-2">
                <span className="grid size-7 shrink-0 place-items-center rounded-full bg-surface-2 text-[13px] font-bold text-ink-2">{i + 1}</span>
                <NomeDoExercicio
                  rotulo={`Exercício ${i + 1}`}
                  valor={l.nome}
                  nomes={nomes}
                  aoMudar={(nome) => mudar(l.chave, { nome })}
                  className={`${CAMPO} font-semibold`}
                />
                <button
                  type="button"
                  onClick={() => {
                    setSujo(true);
                    setLinhas((ls) => ls.filter((x) => x.chave !== l.chave));
                  }}
                  aria-label={`Tirar o exercício ${i + 1}`}
                  className="grid size-10 shrink-0 place-items-center rounded-full text-[20px] text-ink-3"
                >
                  ×
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <label className="flex flex-col justify-end gap-0.5 text-[13px] font-semibold text-ink-3">
                  Séries
                  <select value={l.series} onChange={(e) => mudar(l.chave, { series: e.target.value })} className={CAMPO}>
                    <option value="">—</option>
                    {Array.from({ length: 10 }, (_, k) => (
                      <option key={k + 1} value={k + 1}>
                        {k + 1}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="flex flex-col justify-end gap-0.5 text-[13px] font-semibold text-ink-3">
                  <select
                    aria-label={`Repetições ou segundos no exercício ${i + 1}`}
                    value={l.medida}
                    onChange={(e) => mudar(l.chave, { medida: e.target.value as MedidaDaSerie })}
                    className={`${ESCOLHA} self-start`}
                  >
                    <option value="reps">Repetições</option>
                    <option value="segundos">Segundos</option>
                  </select>
                  <input
                    aria-label={l.medida === "segundos" ? "Segundos" : "Repetições"}
                    value={l.repeticoes}
                    maxLength={20}
                    onChange={(e) => mudar(l.chave, { repeticoes: e.target.value })}
                    placeholder={l.medida === "segundos" ? "30" : "10 ou 8-12"}
                    className={CAMPO}
                  />
                </div>
                <div className="flex flex-col justify-end gap-0.5 text-[13px] font-semibold text-ink-3">
                  <span className="flex items-center gap-1">
                    Carga
                    <select
                      aria-label={`Unidade da carga no exercício ${i + 1}`}
                      value={l.unidade}
                      onChange={(e) => mudar(l.chave, { unidade: e.target.value as Unidade })}
                      className={ESCOLHA}
                    >
                      {UNIDADES.map((u) => (
                        <option key={u.valor} value={u.valor}>
                          ({u.rotulo})
                        </option>
                      ))}
                    </select>
                  </span>
                  <input
                    aria-label="Carga"
                    value={l.carga}
                    inputMode="decimal"
                    onChange={(e) => mudar(l.chave, { carga: e.target.value })}
                    placeholder="—"
                    className={`${CAMPO} tabular-nums`}
                  />
                </div>
                <label className="flex flex-col justify-end gap-0.5 text-[13px] font-semibold text-ink-3">
                  Descanso
                  <select value={l.descanso} onChange={(e) => mudar(l.chave, { descanso: e.target.value })} className={CAMPO}>
                    <option value="">—</option>
                    {DESCANSOS.map((d) => (
                      <option key={d.valor} value={d.valor}>
                        {d.rotulo}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              {l.proxima && !l.limpar && (
                <div className="flex flex-col gap-1 rounded-[16px] bg-surface-2 px-2.5 py-2 text-[13px] text-ink-2">
                  <p>
                    <b>Próxima aula:</b> {l.proxima}
                  </p>
                  <button type="button" onClick={() => mudar(l.chave, { limpar: true })} className="min-h-9 self-start font-semibold text-brand">
                    Usar os valores acima em todas as séries
                  </button>
                </div>
              )}
              <input
                aria-label={`Observações do exercício ${i + 1}`}
                value={l.obs}
                maxLength={200}
                onChange={(e) => mudar(l.chave, { obs: e.target.value })}
                placeholder="Observações (ex.: banco no 3º furo, pegada fechada)"
                className={`${CAMPO} text-[15px]`}
              />
              <input
                aria-label={`Vídeo do exercício ${i + 1} (link do YouTube)`}
                value={l.video}
                maxLength={300}
                type="url"
                inputMode="url"
                autoComplete="off"
                onChange={(e) => mudar(l.chave, { video: e.target.value })}
                placeholder="Vídeo de execução: link do YouTube (opcional)"
                className={`${CAMPO} text-[15px] ${linkDoYoutube(l.video) === false ? "border-bad" : ""}`}
              />
              {linhas.length > 1 && (
                <div className="flex gap-3 text-[13px] font-semibold text-ink-3">
                  {i > 0 && (
                    <button type="button" onClick={() => mover(i, -1)}>
                      ↑ Subir
                    </button>
                  )}
                  {i < linhas.length - 1 && (
                    <button type="button" onClick={() => mover(i, 1)}>
                      ↓ Descer
                    </button>
                  )}
                </div>
              )}
            </li>
          ))}
        </ol>
        <button
          type="button"
          onClick={() => {
            setSujo(true);
            setLinhas((ls) => [...ls, linhaVazia()]);
          }}
          className="min-h-11 rounded-full border border-dashed border-brand text-[15px] font-bold text-brand"
        >
          + Adicionar exercício
        </button>
      </section>

      <Aviso tipo={aviso?.tipo ?? "erro"}>{aviso?.texto}</Aviso>
      <button
        type="button"
        disabled={ocupado}
        onClick={salvar}
        className="min-h-12 rounded-full bg-brand text-[15px] font-bold text-brand-ink"
      >
        {ocupado ? "Salvando…" : "Salvar treino"}
      </button>

      {confirmarApagar ? (
        <div className="flex flex-col gap-2 rounded-[16px] border border-bad/40 p-3">
          <p className="text-[15px]">Remover {nomeInicial}? O que já foi registrado nas aulas continua no gráfico e no relatório.</p>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" disabled={ocupado} onClick={remover} className="min-h-11 rounded-full bg-bad font-bold text-white">
              Remover
            </button>
            <button type="button" onClick={() => setConfirmarApagar(false)} className="min-h-11 rounded-full border border-line font-bold">
              Voltar
            </button>
          </div>
        </div>
      ) : (
        <button type="button" onClick={() => setConfirmarApagar(true)} className="self-center text-[15px] font-semibold text-bad">
          Remover este treino
        </button>
      )}
    </div>
  );
}
