"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { confirmar, escolher } from "@/components/Confirmacao";
import { salvarFuncionamento, type AlunoDoEstudio, type EstudioCompleto, type MembroDaEquipe, type ModeloDePagamento, type ValoresDePagamento } from "@/data/estudio";
import { FUNCIONAMENTO_PADRAO } from "@/lib/funcionamento";
import { GrupoDeAjuste } from "./GrupoDeAjuste";
import { HorarioDeFuncionamento } from "./HorarioDeFuncionamento";
import {
  gerarMensalidadesAgora,
  marcarMensalidade,
  receberMensalidadePrevista,
  marcarPagamentoProfessor,
  salvarConfigEstudio,
  salvarMensalidadeAluno,
  salvarPixEstudio,
  salvarPrecosEstudio,
  salvarPlanosEstudio,
  salvarPlanoAluno,
  salvarValorProfessor,
  type FinanceiroDoMes,
  type MesDeAlunos,
  type MesDoEstudio,
} from "@/data/estudio-financeiro";
import { COR_COBRANCA, ROTULO_COBRANCA, situacaoDaCobranca, textoDoVencimento } from "@/lib/cobranca";
import { linkWhatsapp } from "@/lib/convite";
import { centavosParaCampo, centavosParaReais, reaisParaCentavos } from "@/lib/matricula";
import { pixCopiaECola, TIPOS_CHAVE_PIX, type TipoChavePix } from "@/lib/pix";
import { VEZES_POR_SEMANA } from "@/lib/precos";
import { dataCompleta, fimDoPlano } from "@/lib/plano";
import { agoraEmBrasilia, minParaHora } from "@/lib/expediente";
import { Chip } from "../Chip";
import { TransitoLivreDoEstudio } from "./TransitoLivre";
import { Aviso, ESTILO_BOTAO_PRINCIPAL, ESTILO_CAIXA } from "../Formulario";

export const MODELOS: { valor: ModeloDePagamento; rotulo: string; texto: string }[] = [
  { valor: "hora", rotulo: "Por hora", texto: "Valor da hora × horas de aula dadas." },
  { valor: "aula_comissao", rotulo: "Hora-aula + comissão", texto: "Valor por aula dada + um valor por aluno presente." },
  { valor: "percentual", rotulo: "Percentual dos alunos", texto: "Uma % da mensalidade dos alunos das turmas dele." },
];

const ROTULO = "flex flex-col gap-1 text-[15px] font-bold text-ink-2";
const dataBr = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const reais = (v: number | null) => (v == null ? "—" : centavosParaReais(v));

/** Campo em reais que devolve centavos (null se vazio, NaN se inválido). */
function CampoDinheiro({
  rotulo,
  valor,
  onChange,
  dica,
}: {
  rotulo: string;
  valor: number | null;
  onChange: (centavos: number | null) => void;
  dica?: string;
}) {
  const [texto, setTexto] = useState(centavosParaCampo(valor));
  return (
    <label className={ROTULO}>
      {rotulo}
      <span className="relative">
        <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 font-semibold text-ink-3">R$</span>
        <input
          inputMode="decimal"
          value={texto}
          placeholder={dica ?? "0,00"}
          onChange={(e) => {
            setTexto(e.target.value);
            onChange(reaisParaCentavos(e.target.value));
          }}
          className={ESTILO_CAIXA + " pl-10"}
        />
      </span>
    </label>
  );
}

function CampoPercentual({ rotulo, valor, onChange, dica }: { rotulo: string; valor: number | null; onChange: (v: number | null) => void; dica?: string }) {
  const [texto, setTexto] = useState(valor == null ? "" : String(valor).replace(".", ","));
  return (
    <label className={ROTULO}>
      {rotulo}
      <span className="relative">
        <input
          inputMode="decimal"
          value={texto}
          placeholder={dica ?? "0"}
          onChange={(e) => {
            setTexto(e.target.value);
            const t = e.target.value.trim().replace(",", ".");
            onChange(t === "" ? null : /^\d{1,3}(\.\d{1,2})?$/.test(t) ? Number(t) : NaN);
          }}
          className={ESTILO_CAIXA + " pr-9"}
        />
        <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 font-semibold text-ink-3">%</span>
      </span>
    </label>
  );
}

const invalido = (v: ValoresDePagamento) =>
  [v.valorHora, v.valorAula, v.valorPorAluno, v.percentual].some((x) => x != null && Number.isNaN(x)) || (v.percentual ?? 0) > 100;

/** Os campos de valor do modelo de pagamento (padrão do estúdio ou de um professor). */
function CamposDoModelo({
  modelo,
  valores,
  mudar,
  padrao,
}: {
  modelo: ModeloDePagamento;
  valores: ValoresDePagamento;
  mudar: (v: ValoresDePagamento) => void;
  /** Valores do estúdio, para mostrar como dica no campo do professor. */
  padrao?: ValoresDePagamento;
}) {
  const dica = (v: number | null | undefined) => (v == null ? undefined : centavosParaCampo(v));
  if (modelo === "hora")
    return <CampoDinheiro rotulo="Valor da hora" valor={valores.valorHora} dica={dica(padrao?.valorHora)} onChange={(v) => mudar({ ...valores, valorHora: v })} />;
  if (modelo === "aula_comissao")
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        <CampoDinheiro rotulo="Por aula dada" valor={valores.valorAula} dica={dica(padrao?.valorAula)} onChange={(v) => mudar({ ...valores, valorAula: v })} />
        <CampoDinheiro
          rotulo="Por aluno presente"
          valor={valores.valorPorAluno}
          dica={dica(padrao?.valorPorAluno)}
          onChange={(v) => mudar({ ...valores, valorPorAluno: v })}
        />
      </div>
    );
  return (
    <CampoPercentual
      rotulo="% da mensalidade dos alunos dele"
      valor={valores.percentual}
      dica={padrao?.percentual == null ? undefined : String(padrao.percentual).replace(".", ",")}
      onChange={(v) => mudar({ ...valores, percentual: v })}
    />
  );
}

// ─── Ajustes do estúdio ──────────────────────────────────────────────────────

export function AjustesDoEstudio({ estudio }: { estudio: EstudioCompleto }) {
  const router = useRouter();
  const c = estudio.config;
  const [nome, setNome] = useState(estudio.nome);
  const [tipo, setTipo] = useState(c.tipo);
  const [modelo, setModelo] = useState(c.pagamentoModelo);
  const [valores, setValores] = useState(c.valores);
  const [max, setMax] = useState(c.maxAlunosTurma);
  const [aviso, setAviso] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null);
  const [ocupado, iniciar] = useTransition();
  const modeloEfetivo = tipo === "academia" ? "hora" : modelo;

  const precos = Object.values(c.precos).filter((v): v is number => v != null);
  return (
    <>
      <GrupoDeAjuste titulo="Estúdio e pagamento dos professores" resumo={`${estudio.nome} · ${MODELOS.find((m) => m.valor === (c.tipo === "academia" ? "hora" : c.pagamentoModelo))?.rotulo}`}>
      <section className="flex flex-col gap-4 rounded-[24px] border border-line bg-surface p-4" aria-label="Estúdio e professores">
        <label className={ROTULO}>
          Nome
          <input value={nome} maxLength={80} onChange={(e) => setNome(e.target.value)} className={ESTILO_CAIXA} />
        </label>
        <fieldset className="flex flex-col gap-1.5">
          <legend className="mb-1.5 text-[15px] font-bold text-ink-2">Tipo</legend>
          <div className="flex flex-wrap gap-2">
            <Chip ativo={tipo === "estudio"} onClick={() => setTipo("estudio")}>
              Estúdio
            </Chip>
            <Chip ativo={tipo === "academia"} onClick={() => setTipo("academia")}>
              Academia de rede
            </Chip>
          </div>
          {tipo === "academia" && <p className="text-[13px] text-ink-3">Na academia, o professor recebe por hora e o app não cobra os alunos.</p>}
        </fieldset>
        {tipo === "estudio" && (
          <fieldset className="flex flex-col gap-1.5">
            <legend className="mb-1.5 text-[15px] font-bold text-ink-2">Como os professores recebem</legend>
            <div className="flex flex-wrap gap-2">
              {MODELOS.map((m) => (
                <Chip key={m.valor} ativo={modelo === m.valor} onClick={() => setModelo(m.valor)}>
                  {m.rotulo}
                </Chip>
              ))}
            </div>
            <p className="text-[13px] text-ink-3">{MODELOS.find((m) => m.valor === modeloEfetivo)?.texto}</p>
          </fieldset>
        )}
        <CamposDoModelo modelo={modeloEfetivo} valores={valores} mudar={setValores} />
        <label className={ROTULO + " sm:max-w-[240px]"}>
          Máximo de alunos por turma
          <input type="number" min={1} max={100} value={max} onChange={(e) => setMax(Number(e.target.value))} className={ESTILO_CAIXA} />
        </label>
        <p className="text-[13px] text-ink-3">O valor vale para todos os professores. Em Professores dá para pôr um valor diferente para alguém.</p>
        <Aviso tipo={aviso?.tipo ?? "erro"}>{aviso?.texto}</Aviso>
        <button
          type="button"
          disabled={ocupado}
          onClick={() => {
            if (invalido(valores)) return setAviso({ tipo: "erro", texto: "Confira os valores." });
            iniciar(async () => {
              const r = await salvarConfigEstudio(estudio.id, { nome, tipo, pagamentoModelo: modeloEfetivo, valores, maxAlunosTurma: max });
              setAviso(r.ok ? { tipo: "ok", texto: "Salvo." } : { tipo: "erro", texto: r.erro });
              if (r.ok) router.refresh();
            });
          }}
          className={ESTILO_BOTAO_PRINCIPAL + " sm:w-auto"}
        >
          {ocupado ? "Salvando…" : "Salvar"}
        </button>
      </section>

      </GrupoDeAjuste>
      <GrupoDeAjuste titulo="Dias e horários de funcionamento" resumo={resumoDoFuncionamento(c.funcionamento)}>
        <FuncionamentoDoEstudio estudio={estudio} />
      </GrupoDeAjuste>
      <GrupoDeAjuste titulo="Trânsito dos alunos" resumo={c.transitoLivre ? "Livre: o aluno marca em qualquer turma com vaga" : "Desligado"}>
        <TransitoLivreDoEstudio estudioId={estudio.id} ligado={c.transitoLivre} />
      </GrupoDeAjuste>
      {c.tipo === "estudio" && (
        <GrupoDeAjuste
          titulo="Mensalidades e planos"
          resumo={precos.length === 0 ? "Tabela ainda vazia" : precos.length === 1 ? centavosParaReais(precos[0]) : `De ${centavosParaReais(Math.min(...precos))} a ${centavosParaReais(Math.max(...precos))}`}
        >
          <TabelaDeMensalidades estudio={estudio} />
          <PlanosDoEstudio estudio={estudio} />
        </GrupoDeAjuste>
      )}
      {c.tipo === "estudio" && (
        <GrupoDeAjuste titulo="Pix do estúdio" resumo={c.pix?.chave || "Sem chave cadastrada"}>
          <PixDoEstudio estudio={estudio} />
        </GrupoDeAjuste>
      )}
    </>
  );
}

/** "Seg a Sáb, 06:00 às 21:00" ou "6 dias por semana, das 06:00 às 21:00". */
function resumoDoFuncionamento(f: EstudioCompleto["config"]["funcionamento"]): string {
  const dias = Object.values(f).filter((d) => !!d);
  if (dias.length === 0) return "Ainda não definido";
  return `${dias.length} ${dias.length === 1 ? "dia" : "dias"} por semana, das ${minParaHora(Math.min(...dias.map((d) => d.inicio)))} às ${minParaHora(Math.max(...dias.map((d) => d.fim)))}`;
}

function FuncionamentoDoEstudio({ estudio }: { estudio: EstudioCompleto }) {
  const router = useRouter();
  const definido = Object.keys(estudio.config.funcionamento).length > 0;
  const [valor, setValor] = useState(definido ? estudio.config.funcionamento : FUNCIONAMENTO_PADRAO);
  const [aviso, setAviso] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null);
  const [ocupado, iniciar] = useTransition();
  return (
    <section className="flex flex-col gap-3 rounded-[24px] border border-line bg-surface p-4" aria-label="Funcionamento">
      <div>
        <h2 className="font-bold">Dias e horários de funcionamento</h2>
        <p className="text-[13px] text-ink-3">
          {definido ? "Turmas e turnos ficam dentro deste horário." : "Ainda não definido: confira e salve para a agenda usar este horário."}
        </p>
      </div>
      <HorarioDeFuncionamento valor={valor} mudar={setValor} />
      <Aviso tipo={aviso?.tipo ?? "erro"}>{aviso?.texto}</Aviso>
      <button
        type="button"
        disabled={ocupado}
        onClick={() =>
          iniciar(async () => {
            const r = await salvarFuncionamento(estudio.id, valor);
            setAviso(r.ok ? { tipo: "ok", texto: "Horário salvo." } : { tipo: "erro", texto: r.erro });
            if (r.ok) router.refresh();
          })
        }
        className={ESTILO_BOTAO_PRINCIPAL + " sm:w-auto"}
      >
        {ocupado ? "Salvando…" : "Salvar horário"}
      </button>
    </section>
  );
}

const NOME_PLANO: Record<number, string> = { 1: "Mensal", 3: "Trimestral", 6: "Semestral", 12: "Anual" };

function TabelaDeMensalidades({ estudio }: { estudio: EstudioCompleto }) {
  const router = useRouter();
  const [precos, setPrecos] = useState(estudio.config.precos);
  const [planos, setPlanos] = useState(estudio.config.planos);
  const [precosPlano, setPrecosPlano] = useState(estudio.config.precosPlano);
  const [comTaxa, setComTaxa] = useState(estudio.config.taxaMatricula != null);
  const [taxa, setTaxa] = useState<number | null>(estudio.config.taxaMatricula);
  const alternarPlano = (meses: 3 | 6 | 12) =>
    setPlanos(planos.some((p) => p.meses === meses) ? planos.filter((p) => p.meses !== meses) : [...planos, { meses, pagamento: "mensal" as const }].sort((a, b) => a.meses - b.meses));
  const valoresDosPlanos = Object.values(precosPlano).flatMap((x) => Object.values(x ?? {}));
  const [aviso, setAviso] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null);
  const [ocupado, iniciar] = useTransition();
  return (
    <section className="flex flex-col gap-3 rounded-[24px] border border-line bg-surface p-4" aria-label="Mensalidades">
      <div>
        <h2 className="font-bold">Mensalidades</h2>
        <p className="text-[13px] text-ink-3">Pelo número de turmas por semana do aluno. Deixe vazio o que o estúdio não oferece.</p>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {VEZES_POR_SEMANA.map((v) => (
          <CampoDinheiro key={v} rotulo={`${v}x na semana`} valor={precos[v] ?? null} onChange={(c) => setPrecos({ ...precos, [v]: c ?? undefined })} />
        ))}
      </div>
      <p className="text-[13px] text-ink-3">Valor diferente para um aluno: em Alunos, abra o aluno.</p>

      <div className="flex flex-col gap-2 border-t border-line pt-3">
        <p className="font-bold">Planos mais longos (opcionais)</p>
        <div className="flex flex-wrap gap-2">
          {([3, 6, 12] as const).map((m) => (
            <Chip key={m} ativo={planos.some((p) => p.meses === m)} onClick={() => alternarPlano(m)}>
              {NOME_PLANO[m]}
            </Chip>
          ))}
        </div>
        {planos.map((p) => (
          <div key={p.meses} className="flex flex-col gap-2 rounded-[16px] bg-surface-2 p-3">
            <p className="text-[15px] font-bold">{NOME_PLANO[p.meses]} · valor por mês</p>
            <div className="flex flex-wrap gap-2">
              <Chip ativo={p.pagamento === "mensal"} onClick={() => setPlanos(planos.map((x) => (x.meses === p.meses ? { ...x, pagamento: "mensal" } : x)))}>
                Paga mês a mês
              </Chip>
              <Chip ativo={p.pagamento === "unico"} onClick={() => setPlanos(planos.map((x) => (x.meses === p.meses ? { ...x, pagamento: "unico" } : x)))}>
                Paga de uma vez
              </Chip>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {VEZES_POR_SEMANA.map((v) => (
                <CampoDinheiro
                  key={v}
                  rotulo={`${v}x na semana`}
                  valor={precosPlano[p.meses]?.[v] ?? null}
                  dica={precos[v] == null ? undefined : centavosParaCampo(precos[v]!)}
                  onChange={(c) => setPrecosPlano({ ...precosPlano, [p.meses]: { ...precosPlano[p.meses], [v]: c ?? undefined } })}
                />
              ))}
            </div>
            {p.pagamento === "unico" && <p className="text-[13px] text-ink-3">O aluno paga {p.meses} meses juntos, no começo de cada período.</p>}
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-2 border-t border-line pt-3">
        <label className="flex items-center gap-2 font-bold">
          <input type="checkbox" checked={comTaxa} onChange={(e) => setComTaxa(e.target.checked)} className="size-5 accent-estudio" />
          Cobrar taxa de matrícula
        </label>
        {comTaxa && (
          <div className="sm:w-1/2">
            <CampoDinheiro rotulo="Valor da taxa" valor={taxa} onChange={setTaxa} />
            <p className="pt-1 text-[13px] text-ink-3">Sai junto com a primeira mensalidade dos alunos novos (dá para desmarcar no aluno).</p>
          </div>
        )}
      </div>

      <Aviso tipo={aviso?.tipo ?? "erro"}>{aviso?.texto}</Aviso>
      <button
        type="button"
        disabled={ocupado}
        onClick={() => {
          if ([...Object.values(precos), ...valoresDosPlanos].some((x) => x != null && Number.isNaN(x))) return setAviso({ tipo: "erro", texto: "Confira os valores." });
          if (comTaxa && (taxa == null || Number.isNaN(taxa))) return setAviso({ tipo: "erro", texto: "Digite o valor da taxa de matrícula." });
          iniciar(async () => {
            const oferecidos = Object.fromEntries(planos.map((p) => [p.meses, precosPlano[p.meses] ?? {}]));
            const a = await salvarPlanosEstudio(estudio.id, planos, comTaxa ? taxa : null);
            const r = a.ok ? await salvarPrecosEstudio(estudio.id, precos, oferecidos) : a;
            setAviso(r.ok ? { tipo: "ok", texto: "Tabela salva." } : { tipo: "erro", texto: r.erro });
            if (r.ok) router.refresh();
          });
        }}
        className={ESTILO_BOTAO_PRINCIPAL + " sm:w-auto"}
      >
        {ocupado ? "Salvando…" : "Salvar tabela"}
      </button>
    </section>
  );
}

function PixDoEstudio({ estudio }: { estudio: EstudioCompleto }) {
  const router = useRouter();
  const ini = estudio.config.pix;
  const [pix, setPix] = useState({
    tipo: (ini?.tipo ?? "cnpj") as TipoChavePix,
    chave: ini?.chave ?? "",
    nome: ini?.nome ?? estudio.nome.slice(0, 25),
    cidade: ini?.cidade ?? "",
  });
  const [aviso, setAviso] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null);
  const [ocupado, iniciar] = useTransition();
  const tipo = TIPOS_CHAVE_PIX.find((t) => t.valor === pix.tipo)!;
  return (
    <section className="flex flex-col gap-3 rounded-[24px] border border-line bg-surface p-4" aria-label="Pix do estúdio">
      <div>
        <h2 className="font-bold">Pix do estúdio</h2>
        <p className="text-[13px] text-ink-3">Os alunos pagam a mensalidade direto nesta chave.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {TIPOS_CHAVE_PIX.map((t) => (
          <Chip key={t.valor} ativo={pix.tipo === t.valor} onClick={() => setPix({ ...pix, tipo: t.valor })}>
            {t.rotulo}
          </Chip>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className={ROTULO}>
          Chave
          <input value={pix.chave} placeholder={tipo.exemplo} onChange={(e) => setPix({ ...pix, chave: e.target.value })} className={ESTILO_CAIXA} />
        </label>
        <label className={ROTULO}>
          Nome de quem recebe
          <input value={pix.nome} maxLength={25} onChange={(e) => setPix({ ...pix, nome: e.target.value })} className={ESTILO_CAIXA} />
        </label>
        <label className={ROTULO}>
          Cidade
          <input value={pix.cidade} maxLength={15} onChange={(e) => setPix({ ...pix, cidade: e.target.value })} className={ESTILO_CAIXA} />
        </label>
      </div>
      <Aviso tipo={aviso?.tipo ?? "erro"}>{aviso?.texto}</Aviso>
      <button
        type="button"
        disabled={ocupado}
        onClick={() =>
          iniciar(async () => {
            const r = await salvarPixEstudio(estudio.id, pix);
            setAviso(r.ok ? { tipo: "ok", texto: "Pix salvo." } : { tipo: "erro", texto: r.erro });
            if (r.ok) router.refresh();
          })
        }
        className={ESTILO_BOTAO_PRINCIPAL + " sm:w-auto"}
      >
        {ocupado ? "Salvando…" : "Salvar Pix"}
      </button>
    </section>
  );
}

// ─── Valor próprio de um professor (aba Professores) ─────────────────────────

export function ValorDoProfessor({ estudio, membro }: { estudio: EstudioCompleto; membro: MembroDaEquipe }) {
  const router = useRouter();
  const modelo = estudio.config.pagamentoModelo;
  const proprio = (v: ValoresDePagamento) =>
    modelo === "hora" ? v.valorHora != null : modelo === "aula_comissao" ? v.valorAula != null || v.valorPorAluno != null : v.percentual != null;
  const [aberto, setAberto] = useState(false);
  const [valores, setValores] = useState(membro.valores);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, iniciar] = useTransition();
  const salvar = (v: ValoresDePagamento) =>
    iniciar(async () => {
      if (invalido(v)) return setErro("Confira os valores.");
      const r = await salvarValorProfessor(estudio.id, membro.personalId, v);
      if (!r.ok) return setErro(r.erro);
      setAberto(false);
      router.refresh();
    });

  if (!aberto)
    return (
      <button type="button" onClick={() => setAberto(true)} className="text-left text-[13px] font-semibold text-brand">
        {proprio(membro.valores) ? "Valor próprio · alterar" : "Valor do estúdio · pôr valor próprio"}
      </button>
    );
  return (
    <div className="flex flex-col gap-2 rounded-[16px] bg-surface-2 p-3">
      <CamposDoModelo modelo={modelo} valores={valores} mudar={setValores} padrao={estudio.config.valores} />
      <Aviso>{erro}</Aviso>
      <div className="flex flex-wrap gap-3 text-[15px] font-bold">
        <button type="button" disabled={ocupado} onClick={() => salvar(valores)} className="rounded-full bg-brand px-3 py-1.5 text-brand-ink">
          {ocupado ? "Salvando…" : "Salvar"}
        </button>
        {proprio(membro.valores) && (
          <button type="button" disabled={ocupado} onClick={() => salvar({ valorHora: null, valorAula: null, valorPorAluno: null, percentual: null })} className="text-ink-3">
            Usar o do estúdio
          </button>
        )}
        <button type="button" onClick={() => setAberto(false)} className="text-ink-3">
          Cancelar
        </button>
      </div>
    </div>
  );
}

// ─── Mensalidade de um aluno (aba Alunos) ────────────────────────────────────

export function MensalidadeDoAluno({ estudio, aluno }: { estudio: EstudioCompleto; aluno: AlunoDoEstudio }) {
  const router = useRouter();
  const vezes = Math.min(7, aluno.turmas.length);
  const [plano, setPlano] = useState(aluno.planoMeses);
  const daTabela = vezes ? (estudio.config.precosPlano[plano]?.[vezes] ?? estudio.config.precos[vezes] ?? null) : null;
  const [valor, setValor] = useState(aluno.valorMensal);
  // Aluno que ainda não é cobrado: vence no dia em que começa (até o dia 28, que existe em todo mês).
  const [dia, setDia] = useState(aluno.diaVencimento ?? Math.min(28, Number(agoraEmBrasilia().data.slice(8, 10))));
  const mesAtual = agoraEmBrasilia().data.slice(0, 7);
  const [inicio, setInicio] = useState((aluno.planoInicio ?? `${mesAtual}-01`).slice(0, 7));
  const taxaDoEstudio = estudio.config.taxaMatricula;
  // Aluno que ainda não é cobrado: a taxa já vem marcada (se o estúdio cobra).
  const [taxa, setTaxa] = useState(aluno.taxaPendente || (!aluno.diaVencimento && taxaDoEstudio != null));
  const ofertas = [1, ...estudio.config.planos.map((p) => p.meses)];
  const unico = estudio.config.planos.find((p) => p.meses === plano)?.pagamento === "unico";
  const [aviso, setAviso] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null);
  const [ocupado, iniciar] = useTransition();
  const porPercentual = estudio.config.pagamentoModelo === "percentual";
  return (
    <div className="flex flex-col gap-2 border-t border-line pt-2.5">
      <p className="text-[15px] font-bold text-ink-2">
        Mensalidade{vezes ? ` · ${vezes}x na semana: ${reais(daTabela)} por mês na tabela` : ""}
      </p>
      {ofertas.length > 1 && (
        <div className="flex flex-wrap gap-2">
          {ofertas.map((m) => (
            <Chip key={m} ativo={plano === m} onClick={() => setPlano(m)}>
              {NOME_PLANO[m]}
            </Chip>
          ))}
        </div>
      )}
      {plano > 1 && (
        <label className={ROTULO + " sm:w-1/2"}>
          Começou em
          {/* Decisão 153: lista de meses (o campo de mês não existe no Safari do Mac nem no Firefox). */}
          <select value={inicio} onChange={(e) => setInicio(e.target.value)} className={ESTILO_CAIXA}>
            {mesesParaEscolher(mesAtual, inicio).map((m) => (
              <option key={m} value={m}>
                {nomeDoMes(m)}
              </option>
            ))}
          </select>
        </label>
      )}
      {plano > 1 && /^\d{4}-\d{2}$/.test(inicio) && (
        <p className="text-[13px] font-semibold text-ink-2">
          O plano atual vai até {dataCompleta(fimDoPlano(plano, `${inicio}-01`, agoraEmBrasilia().data)!)}{" "}
          (renova sozinho)
        </p>
      )}
      {plano > 1 && unico && daTabela != null && (
        <p className="text-[13px] text-ink-3">
          Paga {centavosParaReais((valor ?? daTabela) * plano)} de uma vez, a cada {plano} meses.
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <CampoDinheiro rotulo="Valor diferente (opcional)" valor={valor} dica={daTabela == null ? undefined : centavosParaCampo(daTabela)} onChange={setValor} />
        <label className={ROTULO}>
          Vence todo dia
          <select value={dia} onChange={(e) => setDia(Number(e.target.value))} className={ESTILO_CAIXA}>
            {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </label>
      </div>
      {taxaDoEstudio != null && (
        <label className="flex items-center gap-2 text-[15px]">
          <input type="checkbox" checked={taxa} onChange={(e) => setTaxa(e.target.checked)} className="size-5 accent-estudio" />
          Cobrar taxa de matrícula ({centavosParaReais(taxaDoEstudio)}) junto com a próxima mensalidade
        </label>
      )}
      {porPercentual && aluno.valorMensal != null && valor === aluno.valorMensal && (
        <p className="text-[13px] text-ink-3">
          Comissão do professor sobre o {aluno.comissaoCheia ? "valor cheio" : "valor alterado"}.
        </p>
      )}
      <Aviso tipo={aviso?.tipo ?? "erro"}>{aviso?.texto}</Aviso>
      <button
        type="button"
        disabled={ocupado}
        onClick={async () => {
          if (valor != null && Number.isNaN(valor)) return setAviso({ tipo: "erro", texto: "Confira o valor." });
          // Decisão 151: valor diferente no estúdio que paga por percentual: sobre qual valor é a comissão?
          let cheio: boolean | undefined;
          if (porPercentual && valor != null && daTabela != null && valor !== daTabela && valor !== aluno.valorMensal) {
            const r = await escolher(
              "Comissão do professor sobre qual valor?",
              `O percentual do professor sobre este aluno será calculado sobre o valor alterado (${centavosParaReais(valor)}) ou sobre o valor cheio da tabela (${centavosParaReais(daTabela)})?`,
              [`Valor alterado (${centavosParaReais(valor)})`, `Valor cheio (${centavosParaReais(daTabela)})`],
            );
            if (r == null) return;
            cheio = r === 1;
          }
          iniciar(async () => {
            const p = await salvarPlanoAluno(aluno.id, plano, plano > 1 ? `${inicio}-01` : null, taxaDoEstudio != null && taxa);
            if (!p.ok) return setAviso({ tipo: "erro", texto: p.erro });
            const r = await salvarMensalidadeAluno(aluno.id, valor, dia, cheio);
            setAviso(r.ok ? { tipo: "ok", texto: "Mensalidade salva." } : { tipo: "erro", texto: r.erro });
            if (r.ok) router.refresh();
          });
        }}
        className="self-start rounded-full bg-brand px-3 py-1.5 text-[15px] font-bold text-brand-ink"
      >
        {ocupado ? "Salvando…" : aluno.diaVencimento ? "Salvar mensalidade" : "Começar a cobrar"}
      </button>
    </div>
  );
}

/** "AAAA-MM": dos últimos 2 anos até 2 meses à frente (e o mês já salvo, se estiver fora disso). */
function mesesParaEscolher(atual: string, salvo: string): string[] {
  const lista: string[] = [];
  for (let n = 2; n >= -24; n--) lista.push(mudarMes(atual, n));
  if (/^\d{4}-\d{2}$/.test(salvo) && !lista.includes(salvo)) lista.push(salvo);
  return lista.sort().reverse();
}

/** "2026-12" → "dezembro de 2026" */
const nomeDoMes = (m: string) => `${NOMES_MES[Number(m.slice(5, 7)) - 1]} de ${m.slice(0, 4)}`;

// ─── Financeiro do mês ───────────────────────────────────────────────────────

const NOMES_MES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const mudarMes = (mes: string, n: number) => {
  const [a, m] = mes.split("-").map(Number);
  const d = new Date(Date.UTC(a, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
};

/** "R$ 3,2 mil" / "R$ 850" — para caber em cima das barras. */
function curto(centavos: number): string {
  const r = centavos / 100;
  if (r >= 1000) return `${(Math.round(r / 100) / 10).toLocaleString("pt-BR")} mil`;
  return `R$ ${Math.round(r)}`;
}
const MES_CURTO = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

/** Receita (mensalidades recebidas) × custo dos professores, mês a mês (decisão 62). */
function GraficoDoEstudio({
  historico: brutos,
  academia,
  mes,
  previsto,
}: {
  historico: MesDoEstudio[];
  academia: boolean;
  mes: string;
  /** Mês atual ou futuro: a receita e o custo previstos para o mês escolhido. */
  previsto: { receita: number; professores: number } | null;
}) {
  if (brutos.length === 0) return null;
  const historico = brutos.map((h) => ({
    ...h,
    prevista: h.mes === mes && previsto ? previsto.receita : null,
    professores: h.mes === mes && previsto ? previsto.professores : h.professores,
  }));
  const maior = Math.max(1, ...historico.map((h) => Math.max(academia ? 0 : Math.max(h.receita, h.prevista ?? 0), h.professores)));
  const barra = (v: number) => `${v > 0 ? Math.max(3, Math.round((v / maior) * 100)) : 0}%`;
  return (
    <section className="flex flex-col gap-3 rounded-[24px] border border-line bg-surface p-4" aria-label="Meses anteriores">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <h3 className="flex-1 text-[17px] font-bold">{academia ? "Professores por mês" : "Receita × professores"}</h3>
        {!academia && (
          <span className="flex items-center gap-1.5 text-[13px] text-ink-2">
            <span className="size-3 rounded-[4px] bg-estudio" /> Recebido
          </span>
        )}
        {!academia && previsto && (
          <span className="flex items-center gap-1.5 text-[13px] text-ink-2">
            <span className="size-3 rounded-[4px] bg-estudio/25" /> Previsto
          </span>
        )}
        <span className="flex items-center gap-1.5 text-[13px] text-ink-2">
          <span className="size-3 rounded-[4px] bg-estudio-claro" /> Professores
        </span>
      </div>
      <div className="flex h-44 items-end gap-2 lg:h-56 lg:gap-4">
        {historico.map((h) => {
          const atual = h.mes === mes;
          const nome = MES_CURTO[Number(h.mes.slice(5)) - 1];
          return (
            <div key={h.mes} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1">
              <div className="flex h-full w-full items-end justify-center gap-1">
                {!academia && (
                  <div className="flex h-full w-1/2 max-w-7 flex-col items-center justify-end gap-0.5">
                    <span className="text-[10.5px] text-ink-3 tabular-nums">
                      {h.prevista != null ? (h.prevista > 0 ? curto(h.prevista) : "") : h.receita > 0 ? curto(h.receita) : ""}
                    </span>
                    {h.prevista != null ? (
                      <span
                        className="flex w-full flex-col justify-end overflow-hidden rounded-t-[6px] rounded-b-[2px] bg-estudio/25"
                        style={{ height: barra(Math.max(h.prevista, h.receita)) }}
                        title={`Previsto em ${nome}: ${centavosParaReais(h.prevista)} · recebido ${centavosParaReais(h.receita)}`}
                      >
                        <span className="w-full bg-estudio" style={{ height: `${Math.min(100, Math.round((h.receita / Math.max(1, h.prevista, h.receita)) * 100))}%` }} />
                      </span>
                    ) : (
                      <span
                        className={`w-full rounded-t-[6px] rounded-b-[2px] bg-estudio ${atual ? "" : "opacity-55"}`}
                        style={{ height: barra(h.receita) }}
                        title={`Recebido em ${nome}: ${centavosParaReais(h.receita)}`}
                      />
                    )}
                  </div>
                )}
                <div className="flex h-full w-1/2 max-w-7 flex-col items-center justify-end gap-0.5">
                  <span className="text-[10.5px] text-ink-3 tabular-nums">{h.professores > 0 ? curto(h.professores) : ""}</span>
                  <span
                    className={`w-full rounded-t-[6px] rounded-b-[2px] bg-estudio-claro ${atual ? "" : "opacity-55"}`}
                    style={{ height: barra(h.professores) }}
                    title={`Professores em ${nome}: ${centavosParaReais(h.professores)}`}
                  />
                </div>
              </div>
              <span className={`text-[13px] ${atual ? "font-bold text-ink" : "text-ink-3"}`}>{nome}</span>
            </div>
          );
        })}
      </div>
      {!academia && (() => {
        const h = historico.find((x) => x.mes === mes);
        if (!h) return null;
        const saldo = (h.prevista ?? h.receita) - h.professores;
        return (
          <p className="text-[15px] text-ink-2">
            {h.prevista != null ? "Previsto neste mês, receita menos professores: " : "Neste mês, receita menos professores: "}
            <b className={saldo < 0 ? "text-bad" : "text-ok"}>{centavosParaReais(saldo)}</b>
          </p>
        );
      })()}
    </section>
  );
}

/** Planos (vezes na semana) com o preço da tabela e quantos alunos estão em cada um. */
function PlanosDoEstudio({ estudio }: { estudio: EstudioCompleto }) {
  const planos = new Map<number, { alunos: number; diferentes: number; total: number }>();
  let semTurma = 0;
  for (const a of estudio.alunos) {
    const vezes = Math.min(7, a.turmas.length);
    if (vezes === 0) {
      semTurma++;
      continue;
    }
    const p = planos.get(vezes) ?? { alunos: 0, diferentes: 0, total: 0 };
    p.alunos++;
    if (a.valorMensal != null) p.diferentes++;
    p.total += a.valorMensal ?? estudio.config.precos[vezes] ?? 0;
    planos.set(vezes, p);
  }
  const linhas = [...new Set([...Object.keys(estudio.config.precos).map(Number), ...planos.keys()])]
    .filter((v) => estudio.config.precos[v] != null || planos.has(v))
    .sort((a, b) => a - b);
  const total = [...planos.values()].reduce((s, p) => s + p.total, 0);
  const alunos = (n: number) => `${n} aluno${n === 1 ? "" : "s"}`;
  return (
    <section className="flex flex-col gap-2" aria-label="Planos">
      <h3 className="text-[17px] font-bold">Planos</h3>
      {linhas.length === 0 ? (
        <p className="text-ink-3">Cadastre a tabela de mensalidades em Ajustes e as turmas dos alunos para ver os planos.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-line rounded-[24px] border border-line bg-surface px-4">
          {linhas.map((v) => {
            const p = planos.get(v);
            const preco = estudio.config.precos[v];
            return (
              <li key={v} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3">
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">
                    {v}x na semana{preco != null && <span className="font-normal text-ink-3"> · {centavosParaReais(preco)}</span>}
                  </span>
                  {p && p.diferentes > 0 && (
                    <span className="block text-[13px] text-ink-3">
                      {p.diferentes} com valor diferente da tabela
                    </span>
                  )}
                </span>
                <span className="rounded-full bg-brand-soft px-2.5 py-0.5 text-[13px] font-bold text-brand">{alunos(p?.alunos ?? 0)}</span>
                <span className="w-24 text-right font-extrabold tabular-nums">{p ? centavosParaReais(p.total) : "—"}</span>
              </li>
            );
          })}
          <li className="flex items-center gap-3 py-3">
            <span className="flex-1 font-bold">Total por mês</span>
            <span className="font-extrabold tabular-nums">{centavosParaReais(total)}</span>
          </li>
        </ul>
      )}
      {semTurma > 0 && <p className="text-[13px] text-ink-3">{alunos(semTurma)} sem turma (fora dos planos).</p>}
    </section>
  );
}

/** Mensalidade do aluno pelo plano (vezes na semana) ou pela exceção dele. */
/** Valor POR MÊS do aluno: exceção, tabela do plano dele ou tabela mensal (decisão 90). */
const mensalidadeDe = (estudio: EstudioCompleto, a: AlunoDoEstudio) => {
  if (a.turmas.length === 0) return 0;
  const v = Math.min(7, a.turmas.length);
  return a.valorMensal ?? estudio.config.precosPlano[a.planoMeses]?.[v] ?? estudio.config.precos[v] ?? 0;
};

/** O que o aluno paga no mês ("AAAA-MM"): no plano pago de uma vez, o total só no 1º mês de cada período. */
const cobrancaNoMes = (estudio: EstudioCompleto, a: AlunoDoEstudio, mes: string) => {
  const valor = mensalidadeDe(estudio, a);
  const plano = estudio.config.planos.find((p) => p.meses === a.planoMeses);
  if (!plano || plano.pagamento !== "unico") return valor;
  const [ai, mi] = (a.planoInicio ?? `${mes}-01`).split("-").map(Number);
  const [am, mm] = mes.split("-").map(Number);
  const passados = am * 12 + mm - (ai * 12 + mi);
  return passados >= 0 && passados % plano.meses === 0 ? valor * plano.meses : 0;
};

/**
 * Decisão 85: a projeção do mês, bem grande. Arrecadado sobre o total previsto, quanto falta e quem
 * ainda não pagou, com o valor e o vencimento. No mês atual e nos próximos, entram também as
 * mensalidades que ainda não foram geradas (elas aparecem 7 dias antes do vencimento).
 */
function contasDoMes(estudio: EstudioCompleto, mes: string, hoje: string, dados: FinanceiroDoMes) {
  const ativas = dados.mensalidades.filter((x) => x.situacao !== "cancelada");
  const [a, m] = mes.split("-").map(Number);
  const ultimoDia = new Date(Date.UTC(a, m, 0)).getUTCDate();
  const previstas =
    mes < hoje.slice(0, 7)
      ? []
      : estudio.alunos
          // Todo aluno ativo com plano entra na previsão do mês, mesmo sem dia de vencimento (vencimento vazio).
          // Decisão 183: quem teve a mensalidade cancelada neste mês não volta como previsão.
          .filter((x) => cobrancaNoMes(estudio, x, mes) > 0 && !dados.mensalidades.some((c) => c.alunoId === x.id))
          .map((x) => ({
            id: `prevista-${x.id}`,
            alunoId: x.id,
            aluno: x.nome,
            vencimento: x.diaVencimento == null ? "" : `${mes}-${String(Math.min(x.diaVencimento, ultimoDia)).padStart(2, "0")}`,
            valor: cobrancaNoMes(estudio, x, mes),
            alunoAvisou: false,
          }));
  const arrecadado = ativas.filter((x) => x.situacao === "paga").reduce((s, x) => s + x.valor, 0);
  const total = ativas.reduce((s, x) => s + x.valor, 0) + previstas.reduce((s, x) => s + x.valor, 0);
  const falta = total - arrecadado;
  const devendo = [...ativas.filter((x) => x.situacao === "aberta"), ...previstas].sort((x, y) => (x.vencimento || "9999").localeCompare(y.vencimento || "9999"));
  return { arrecadado, total, falta, devendo };
}

/** Mensagem para cobrar a mensalidade pelo WhatsApp, com o Pix do estúdio. */
function mensagemDeCobranca(estudio: EstudioCompleto, nome: string, valor: number, vencimento: string, hoje: string) {
  const atrasada = vencimento < hoje;
  const linhas = [`Oi, ${nome.split(" ")[0]}! ${atrasada ? "Passando para lembrar" : "Lembrete"} de ${estudio.nome}: a mensalidade de ${centavosParaReais(valor)} ${textoDoVencimento(vencimento, hoje)}.`];
  const pix = estudio.config.pix;
  if (pix?.chave) {
    try {
      linhas.push("", "Pix copia e cola:", pixCopiaECola({ ...pix, tipo: pix.tipo as TipoChavePix }, valor, "MENSALIDADE"));
    } catch {
      linhas.push("", `Pix: ${pix.chave}`);
    }
  }
  linhas.push("", "Obrigado!");
  return linhas.join("\n");
}

function QuemFaltaPagar({ estudio, mes, hoje, dados }: { estudio: EstudioCompleto; mes: string; hoje: string; dados: FinanceiroDoMes }) {
  const router = useRouter();
  const [todos, setTodos] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, iniciar] = useTransition();
  // Confirmar o pagamento direto da lista. Decisão 104: a prevista (ainda não gerada) é criada já paga.
  const recebido = (c: { id: string; alunoId: string; vencimento: string; valor: number }) =>
    iniciar(async () => {
      setErro(null);
      const r = c.id.startsWith("prevista-")
        ? await receberMensalidadePrevista(c.alunoId, mes, c.vencimento, c.valor)
        : await marcarMensalidade(c.id, "paga");
      if (!r.ok) return setErro(r.erro);
      router.refresh();
    });
  const cancelar = async (c: { id: string; aluno: string; valor: number }) => {
    if (!(await confirmar(`Cancelar esta mensalidade? ${c.aluno} deixa de dever ${centavosParaReais(c.valor)}. Dá para desfazer na lista de baixo.`, { botao: "Cancelar mensalidade", perigo: true }))) return;
    iniciar(async () => {
      setErro(null);
      const x = await marcarMensalidade(c.id, "cancelada");
      if (!x.ok) return setErro(x.erro);
      router.refresh();
    });
  };
  const { devendo } = contasDoMes(estudio, mes, hoje, dados);
  // Por padrão, só quem vence em até 7 dias (ou já venceu); "Ver todos" mostra o resto.
  const [ah, mh, dh] = hoje.split("-").map(Number);
  const limite = new Date(Date.UTC(ah, mh - 1, dh + 7)).toISOString().slice(0, 10);
  const proximos = devendo.filter((c) => c.vencimento !== "" && c.vencimento <= limite);
  const mostrar = todos ? devendo : proximos;

  return (
    <section className="flex flex-col gap-2" aria-label="Quem falta pagar">
      {devendo.length === 0 && <p className="text-ink-2">Ninguém devendo neste mês.</p>}
      {devendo.length > 0 && (
        <div className="flex flex-col gap-1 rounded-[24px] border border-line bg-surface p-4">
          <h3 className="font-bold">Falta pagar ({devendo.length})</h3>
          {mostrar.length === 0 && <p className="py-1 text-[15px] text-ink-3">Ninguém vence nos próximos 7 dias.</p>}
          <ul className="flex flex-col divide-y divide-line">
            {mostrar.map((c) => {
              const atrasada = c.vencimento !== "" && c.vencimento < hoje;
              const aluno = estudio.alunos.find((x) => x.id === c.alunoId);
              const cobrar = c.vencimento !== "" && c.vencimento <= limite && aluno;
              return (
                <li key={c.id} className="flex flex-col gap-2 py-3 text-[15px]">
                  <span className="flex items-start gap-3">
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold">{c.aluno}</span>
                      <span className={`block text-[13px] ${atrasada ? "font-semibold text-bad" : "text-ink-3"}`}>
                        {!c.vencimento ? "sem dia de vencimento" : atrasada ? `venceu em ${dataBr(c.vencimento)}` : c.vencimento === hoje ? "vence hoje" : `vence em ${dataBr(c.vencimento)}`}
                        {c.alunoAvisou && " · avisou que pagou"}
                      </span>
                    </span>
                    <span className="letra text-[22px] leading-none tabular-nums">{centavosParaReais(c.valor)}</span>
                  </span>
                  <span className="flex flex-wrap items-center gap-2 *:min-h-10">
                    {(cobrar || !c.id.startsWith("prevista-")) && (
                      <button type="button" disabled={ocupado} onClick={() => recebido(c)} className="rounded-full bg-brand px-3.5 font-bold text-brand-ink">
                        Recebido
                      </button>
                    )}
                    {cobrar && (
                      <a
                        href={linkWhatsapp(aluno.whatsapp ?? "", mensagemDeCobranca(estudio, aluno.nome, c.valor, c.vencimento, hoje))}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center rounded-full border border-line px-3.5 font-bold"
                      >
                        Cobrar no WhatsApp
                      </a>
                    )}
                    {!c.id.startsWith("prevista-") && (
                      <button type="button" disabled={ocupado} onClick={() => cancelar(c)} className="ml-auto px-1 text-ink-3">
                        Cancelar
                      </button>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
          <Aviso>{erro}</Aviso>
          {devendo.length > proximos.length && (
            <button type="button" onClick={() => setTodos(!todos)} className="self-start pt-1 text-[15px] font-bold text-estudio">
              {todos ? "Mostrar só os próximos 7 dias" : `Ver todos (${devendo.length})`}
            </button>
          )}
        </div>
      )}
    </section>
  );
}

/** Decisão 84: ticket médio, receita dos planos, potencial com as turmas cheias e o custo com professores. */
function VisaoGeral({ estudio, custo }: { estudio: EstudioCompleto; custo: number }) {
  const valores = estudio.alunos.map((a) => mensalidadeDe(estudio, a)).filter((v) => v > 0);
  const receita = valores.reduce((s, v) => s + v, 0);
  const ticket = valores.length ? Math.round(receita / valores.length) : 0;
  const turmas = estudio.turmas.filter((t) => t.tipo === "turma");
  const vagas = turmas.reduce((s, t) => s + t.vagas, 0);
  const ocupadas = turmas.reduce((s, t) => s + Math.min(t.alunos.length, t.vagas), 0);
  // Cada aluno ocupa, em média, algumas vagas por semana: com as turmas cheias, cabem vagas ÷ essa média.
  const vezes = valores.length && ocupadas ? ocupadas / valores.length : 0;
  const cabem = vezes ? Math.floor(vagas / vezes) : 0;
  const potencial = cabem * ticket;
  const resultado = receita - custo;
  return (
    <section className="flex flex-col gap-2" aria-label="Visão geral">
      <h3 className="text-[17px] font-bold">Visão geral</h3>
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-3">
        <Cartao rotulo="Ticket médio" valor={centavosParaReais(ticket)} texto={`${valores.length} aluno${valores.length === 1 ? "" : "s"} com plano`} />
        <Cartao rotulo="Receita por mês" valor={centavosParaReais(receita)} texto="soma dos planos" />
        <Cartao
          rotulo="Potencial com turmas cheias"
          valor={potencial > receita ? centavosParaReais(potencial) : "—"}
          texto={potencial > receita ? `+${centavosParaReais(potencial - receita)} com ${cabem - valores.length} alunos a mais` : "crie turmas e coloque alunos"}
        />
        <Cartao rotulo="Custo com professores" valor={centavosParaReais(custo)} texto={receita ? `${Math.round((custo / receita) * 100)}% da receita` : "no mês"} />
        <Cartao rotulo="Resultado previsto" valor={centavosParaReais(resultado)} texto="receita menos professores" cor={resultado < 0 ? "text-bad" : "text-ok"} />
      </div>
    </section>
  );
}

function Cartao({ rotulo, valor, texto, cor = "text-ink" }: { rotulo: string; valor: string; texto: string; cor?: string }) {
  return (
    <div className="flex flex-col gap-0.5 rounded-[24px] border border-line bg-surface p-3">
      <p className="text-[13px] text-ink-3">{rotulo}</p>
      <p className={`text-[17px] font-extrabold tabular-nums sm:text-[24px] ${cor}`}>{valor}</p>
      <p className="text-[13px] text-ink-3">{texto}</p>
    </div>
  );
}

/** Quanto cada profissional custa no mês (previsto, com as aulas que ainda vão acontecer). */
function CustoComProfissionais({ estudio, custos, previsto, receita }: { estudio: EstudioCompleto; custos: Record<string, number>; previsto: boolean; receita: number | null }) {
  const linhas = estudio.equipe.map((p) => ({ id: p.personalId, nome: p.nome, valor: custos[p.personalId] ?? 0 })).sort((x, y) => y.valor - x.valor);
  const total = linhas.reduce((s, l) => s + l.valor, 0);
  const maior = Math.max(1, ...linhas.map((l) => l.valor));
  // Estúdio: quanto da receita prevista vai para cada um. Academia (sem receita): parte do custo total.
  const fatia = (v: number) =>
    receita != null ? (receita ? `${Math.round((v / receita) * 100)}% da receita` : "—") : total ? `${Math.round((v / total) * 100)}%` : "—";
  return (
    <section className="flex flex-col gap-2" aria-label="Custo com profissionais">
      <h3 className="text-[17px] font-bold">Custo com profissionais</h3>
      <ul className="flex flex-col gap-2.5 rounded-[24px] border border-line bg-surface p-4">
        {linhas.map((l) => (
          <li key={l.id} className="flex flex-col gap-1">
            <span className="flex gap-2 text-[15px]">
              <span className="min-w-0 flex-1 truncate font-semibold">{l.nome}</span>
              <span className="font-extrabold tabular-nums">{centavosParaReais(l.valor)}</span>
              <span className="w-24 text-right text-[13px] text-ink-3 tabular-nums">{fatia(l.valor)}</span>
            </span>
            <div className="h-2 overflow-hidden rounded-full bg-surface-2">
              <div className="h-full rounded-full bg-estudio" style={{ width: `${Math.round((l.valor / maior) * 100)}%` }} />
            </div>
          </li>
        ))}
        <li className="flex items-baseline gap-2 border-t border-line pt-2 font-bold">
          <span className="flex-1">Total</span>
          <span className="tabular-nums">{centavosParaReais(total)}</span>
          {receita != null && <span className="w-24 text-right text-[13px] font-normal text-ink-3 tabular-nums">{fatia(total)}</span>}
        </li>
      </ul>
      <p className="text-[13px] text-ink-3">{estudio.config.pagamentoModelo === "percentual"
          ? "Pelo mês: a % da mensalidade dos alunos das turmas de cada um, mais as substituições."
          : previsto
            ? "Previsto para o mês: as aulas já dadas e as que ainda vão acontecer."
            : "As aulas já dadas no mês."}</p>
    </section>
  );
}

/**
 * Decisão 84: alunos ativos mês a mês, com quem entrou e quem saiu, e a projeção dos próximos 3
 * meses no ritmo dos últimos 3 (entradas menos saídas).
 */
function GraficoDeCrescimento({ crescimento, ticket }: { crescimento: MesDeAlunos[]; ticket: number }) {
  if (crescimento.length < 2) return null;
  const ultimos = crescimento.slice(-3);
  const ritmo = ultimos.reduce((s, x) => s + x.novos - x.saidas, 0) / ultimos.length;
  const atual = crescimento[crescimento.length - 1];
  const anterior = crescimento[crescimento.length - 2];
  const projecao = [1, 2, 3].map((k) => {
    const [a, m] = atual.mes.split("-").map(Number);
    const d = new Date(Date.UTC(a, m - 1 + k, 1));
    return { mes: `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`, ativos: Math.max(0, Math.round(atual.ativos + ritmo * k)) };
  });
  const maior = Math.max(1, ...crescimento.map((x) => x.ativos), ...projecao.map((x) => x.ativos));
  const altura = (v: number) => `${v > 0 ? Math.max(3, Math.round((v / maior) * 100)) : 0}%`;
  const nome = (mes: string) => MES_CURTO[Number(mes.slice(5)) - 1];
  const variacao = anterior.ativos ? Math.round(((atual.ativos - anterior.ativos) / anterior.ativos) * 100) : null;
  const fim = projecao[2];
  const porMes = Math.round(ritmo * 10) / 10;
  return (
    <section className="flex flex-col gap-3 rounded-[24px] border border-line bg-surface p-4" aria-label="Crescimento">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <h3 className="flex-1 text-[17px] font-bold">Crescimento de alunos</h3>
        <span className="flex items-center gap-1.5 text-[13px] text-ink-2">
          <span className="size-3 rounded-[4px] bg-estudio" /> Alunos
        </span>
        <span className="flex items-center gap-1.5 text-[13px] text-ink-2">
          <span className="size-3 rounded-[4px] border border-dashed border-estudio bg-estudio-soft" /> Projeção
        </span>
      </div>
      <div className="flex h-44 items-end gap-1.5 lg:h-56 lg:gap-3">
        {crescimento.map((x) => (
          <div key={x.mes} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1">
            <span className="text-[11.5px] font-bold tabular-nums">{x.ativos || ""}</span>
            <span
              className={`w-full max-w-9 rounded-t-[6px] rounded-b-[2px] bg-estudio ${x === atual ? "" : "opacity-60"}`}
              style={{ height: altura(x.ativos) }}
              title={`${nome(x.mes)}: ${x.ativos} alunos, ${x.novos} entraram, ${x.saidas} saíram`}
            />
            <span className={`text-[12px] ${x === atual ? "font-bold" : "text-ink-3"}`}>{nome(x.mes)}</span>
            <span className="text-[11px] leading-tight tabular-nums">
              {x.novos > 0 && <span className="text-ok">+{x.novos}</span>}
              {x.novos > 0 && x.saidas > 0 && " "}
              {x.saidas > 0 && <span className="text-bad">−{x.saidas}</span>}
              {!x.novos && !x.saidas && <span className="text-ink-3">0</span>}
            </span>
          </div>
        ))}
        {projecao.map((x) => (
          <div key={x.mes} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1">
            <span className="text-[11.5px] text-ink-3 tabular-nums">{x.ativos || ""}</span>
            <span
              className="w-full max-w-9 rounded-t-[6px] rounded-b-[2px] border border-dashed border-estudio bg-estudio-soft"
              style={{ height: altura(x.ativos) }}
              title={`${nome(x.mes)} (projeção): ${x.ativos} alunos`}
            />
            <span className="text-[12px] text-ink-3">{nome(x.mes)}</span>
            <span className="text-[11px] leading-tight text-ink-3">prev.</span>
          </div>
        ))}
      </div>
      <p className="text-[15px] text-ink-2">
        Este mês: <b className="text-ok">+{atual.novos}</b> {atual.novos === 1 ? "entrou" : "entraram"}, <b className="text-bad">−{atual.saidas}</b>{" "}
        {atual.saidas === 1 ? "saiu" : "saíram"}
        {variacao != null && ` (${variacao >= 0 ? "+" : ""}${variacao}% de alunos em relação a ${nome(anterior.mes)})`}.
      </p>
      <p className="text-[15px] text-ink-2">
        No ritmo dos últimos 3 meses ({porMes >= 0 ? "+" : ""}
        {porMes.toLocaleString("pt-BR")} por mês), em {nome(fim.mes)}: <b>{fim.ativos} alunos</b>
        {ticket > 0 && (
          <>
            , cerca de <b>{centavosParaReais(fim.ativos * ticket)}</b> por mês
          </>
        )}
        .
      </p>
    </section>
  );
}

export function FinanceiroDoEstudio({
  estudio,
  mes,
  hoje,
  dados,
  historico,
  crescimento,
  previsao,
  resumo,
}: {
  /** O resumo do mês, montado no servidor (decisão 101). */
  resumo?: React.ReactNode;
  estudio: EstudioCompleto;
  mes: string;
  hoje: string;
  dados: FinanceiroDoMes;
  historico: MesDoEstudio[];
  crescimento: MesDeAlunos[];
  previsao: Record<string, number> | null;
}) {
  const router = useRouter();
  const [a, m] = mes.split("-").map(Number);
  const link = (n: number) => `/estudio/${estudio.id}?aba=financeiro&mes=${mudarMes(mes, n)}`;
  const academia = estudio.config.tipo === "academia";
  // Custo de cada profissional: a previsão do mês (migração 46) ou, sem ela, o que já foi dado.
  const custos = previsao ?? Object.fromEntries(dados.professores.map((p) => [p.personalId, p.valorPago ?? p.valor]));
  const custo = Object.values(custos).reduce((s, v) => s + v, 0);
  const contas = contasDoMes(estudio, mes, hoje, dados);
  const receitaPrevista = contas.total;
  // Decisão 182: a página ficou em quatro abas, com o recebido do mês sempre em cima.
  const [parte, setParte] = useState<"resumo" | "receber" | "pagar" | "historico">("resumo");
  const pct = contas.total ? Math.min(100, Math.round((contas.arrecadado / contas.total) * 100)) : 0;
  const semPagar = contas.devendo.filter((c) => c.vencimento !== "" && c.vencimento < hoje).length;
  const mesAtualOuFuturo = mes >= hoje.slice(0, 7);
  const comPlano = estudio.alunos.map((x) => mensalidadeDe(estudio, x)).filter((v) => v > 0);
  const ticket = comPlano.length ? Math.round(comPlano.reduce((s, v) => s + v, 0) / comPlano.length) : 0;

  return (
    <div className="flex flex-col gap-4">
      <div className="topo-area topo-segue -mt-[17px] flex flex-col gap-3 pb-4 lg:-mt-[25px]">
        <nav className="flex items-center gap-2" aria-label="Mês">
          <Link href={link(-1)} scroll={false} className="grid size-10 place-items-center rounded-full border border-line font-bold" aria-label="Mês anterior">
            ‹
          </Link>
          <h2 className="flex-1 text-center first-letter:uppercase lg:w-56 lg:flex-none">
            {NOMES_MES[m - 1]} de {a}
          </h2>
          <Link href={link(1)} scroll={false} className="grid size-10 place-items-center rounded-full border border-line font-bold" aria-label="Próximo mês">
            ›
          </Link>
        </nav>
        {!academia && (
          <div className="flex flex-col gap-2">
            <p className="flex flex-wrap items-baseline gap-x-2">
              <span className="letra text-[48px] leading-none tabular-nums">{centavosParaReais(contas.arrecadado)}</span>
              <span className="text-[15px] text-ink-3">recebidos de {centavosParaReais(contas.total)}</span>
            </p>
            <div className="h-3 overflow-hidden rounded-[2px] bg-surface-2" role="progressbar" aria-label="Recebido do previsto no mês" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
              <div className="h-full bg-lime" style={{ width: `${pct}%` }} />
            </div>
            <p className="text-[15px] font-semibold">
              {contas.falta > 0 ? `Faltam ${centavosParaReais(contas.falta)}` : contas.total > 0 ? "Tudo recebido!" : "Nenhuma mensalidade neste mês."}
            </p>
          </div>
        )}
      </div>

      <div role="tablist" aria-label="Partes do financeiro" className="flex gap-1 *:min-w-0 *:flex-auto min-[375px]:gap-1.5">
        {(
          [
            ["resumo", "Resumo"],
            ["receber", "Receber"],
            ["pagar", "Pagar"],
            ["historico", "Histórico"],
          ] as const
        )
          .filter(([v]) => !academia || v !== "receber")
          .map(([v, rotulo]) => (
            <button
              key={v}
              type="button"
              role="tab"
              aria-selected={parte === v}
              onClick={() => setParte(v)}
              className={`flex min-h-11 items-center justify-center gap-1.5 rounded-full border px-1 text-[14px] font-bold min-[375px]:px-2 min-[375px]:text-[15px] ${parte === v ? "border-estudio bg-estudio text-white dark:bg-estudio-fundo" : "border-line bg-surface text-ink-2"}`}
            >
              {rotulo}
              {v === "receber" && semPagar > 0 && (
                <span className="grid min-w-5 place-items-center rounded-full bg-bad px-1 text-[13px] text-white" aria-label={`${semPagar} em atraso`}>
                  {semPagar}
                </span>
              )}
            </button>
          ))}
      </div>

      {parte === "resumo" && (
        <>
          {resumo}
          {!academia && <VisaoGeral estudio={estudio} custo={custo} />}
          {academia && <CustoComProfissionais estudio={estudio} custos={custos} previsto={previsao != null} receita={null} />}
        </>
      )}
      {parte === "receber" && !academia && (
        <>
          <QuemFaltaPagar estudio={estudio} mes={mes} hoje={hoje} dados={dados} />
          <Mensalidades estudio={estudio} hoje={hoje} dados={dados} atualizar={() => router.refresh()} />
        </>
      )}
      {parte === "pagar" && (
        <>
          <Professores estudio={estudio} mes={mes} hoje={hoje} dados={dados} atualizar={() => router.refresh()} />
          {!academia && <CustoComProfissionais estudio={estudio} custos={custos} previsto={previsao != null} receita={receitaPrevista} />}
        </>
      )}
      {parte === "historico" && (
        <>
          <GraficoDoEstudio
            historico={historico}
            academia={academia}
            mes={mes}
            previsto={mesAtualOuFuturo && !academia ? { receita: receitaPrevista, professores: custo } : null}
          />
          {!academia && <GraficoDeCrescimento crescimento={crescimento} ticket={ticket} />}
        </>
      )}
    </div>
  );
}

/** Alunos das turmas do professor e a soma das mensalidades deles (dividida pelas turmas, como no banco). */
function baseDoPercentual(estudio: EstudioCompleto, professorId: string) {
  const turmas = new Map(estudio.turmas.filter((t) => t.tipo === "turma").map((t) => [t.id, t.professorId]));
  let alunos = 0;
  let base = 0;
  for (const a of estudio.alunos) {
    const minhas = a.turmas.filter((id) => turmas.has(id));
    const dele = minhas.filter((id) => turmas.get(id) === professorId).length;
    if (!dele) continue;
    alunos++;
    base += (mensalidadeDe(estudio, a) * dele) / minhas.length;
  }
  return { alunos, base: Math.round(base) };
}

function Professores({ estudio, mes, hoje, dados, atualizar }: { estudio: EstudioCompleto; mes: string; hoje: string; dados: FinanceiroDoMes; atualizar: () => void }) {
  const [ocupado, iniciar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  const modelo = estudio.config.pagamentoModelo;
  const detalhe = (p: FinanceiroDoMes["professores"][number]) => {
    const horas = (p.minutos / 60).toLocaleString("pt-BR", { maximumFractionDigits: 1 });
    const aulas = `${p.aulas} aula${p.aulas === 1 ? "" : "s"}`;
    if (modelo === "hora") return `${aulas} · ${horas} h`;
    if (modelo === "aula_comissao") return `${aulas} · ${p.presencas} presença${p.presencas === 1 ? "" : "s"}`;
    // Decisão 183: num mês que já passou, as turmas de hoje não explicam aquele valor.
    if (mes < hoje.slice(0, 7)) return "Pelas turmas e mensalidades daquele mês";
    // Decisão 86: a conta do percentual, por extenso (alunos, % e a base), e o que vem à parte.
    const b = baseDoPercentual(estudio, p.personalId);
    const pct = estudio.equipe.find((m) => m.personalId === p.personalId)?.valores.percentual ?? estudio.config.valores.percentual ?? 0;
    const extra = p.valor - Math.round((b.base * pct) / 100);
    const conta = b.alunos
      ? `${b.alunos} aluno${b.alunos === 1 ? "" : "s"} · ${String(pct).replace(".", ",")}% de ${centavosParaReais(b.base)}`
      : "Nenhum aluno nas turmas dele";
    return extra > 0 ? `${conta} + ${centavosParaReais(extra)} de substituições e turnos` : conta;
  };
  return (
    <section className="flex flex-col gap-2" aria-label="Pagamento dos professores">
      <h3 className="text-[17px] font-bold">Pagamento dos professores</h3>
      <p className="text-[13px] text-ink-3">
        {modelo === "percentual"
          ? "Pelo mês: a % da mensalidade dos alunos das turmas de cada professor. Substituições são pagas à parte, por aula."
          : "Conta as aulas já dadas e não canceladas."}{" "}
        O pagamento é feito por fora; aqui você marca o que já pagou.
      </p>
      {dados.professores.length === 0 ? (
        <p className="text-ink-3">Nenhum professor neste mês.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-line rounded-[24px] border border-line bg-surface px-4">
          {dados.professores.map((p) => (
            <li key={p.personalId} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3">
              <span className={p.pagoEm ? "min-w-0 flex-1 basis-3/5" : "min-w-0 flex-1"}>
                <span className="block font-semibold">{p.nome}</span>
                <span className="block text-[13px] text-ink-3">{detalhe(p)}</span>
              </span>
              <span className="font-extrabold">{centavosParaReais(p.valorPago ?? p.valor)}</span>
              {p.pagoEm ? (
                <span className="flex items-center gap-2 text-[13px]">
                  <span className="rounded-full bg-ok-soft px-2 py-0.5 font-bold text-ok">pago {dataBr(p.pagoEm)}</span>
                  <button
                    type="button"
                    disabled={ocupado}
                    onClick={() =>
                      iniciar(async () => {
                        const r = await marcarPagamentoProfessor(estudio.id, p.personalId, mes, null);
                        if (!r.ok) return setErro(r.erro);
                        atualizar();
                      })
                    }
                    className="font-semibold text-ink-3"
                  >
                    desfazer
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  disabled={ocupado || p.valor === 0}
                  onClick={() =>
                    iniciar(async () => {
                      const r = await marcarPagamentoProfessor(estudio.id, p.personalId, mes, p.valor);
                      if (!r.ok) return setErro(r.erro);
                      atualizar();
                    })
                  }
                  className="rounded-full bg-brand px-3 py-1.5 text-[15px] font-bold text-brand-ink disabled:opacity-40"
                >
                  Marcar pago
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      <Aviso>{erro}</Aviso>
    </section>
  );
}

function Mensalidades({ estudio, hoje, dados, atualizar }: { estudio: EstudioCompleto; hoje: string; dados: FinanceiroDoMes; atualizar: () => void }) {
  const [ocupado, iniciar] = useTransition();
  const [aviso, setAviso] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null);
  // Decisão 182: as que faltam pagar já estão na lista de cima; aqui ficam só as pagas e as canceladas.
  const resolvidas = dados.mensalidades.filter((c) => c.situacao !== "aberta");
  const semVencimento = estudio.alunos.filter((a) => a.turmas.length > 0 && a.diaVencimento == null).length;
  const marcar = (id: string, s: "aberta") =>
    iniciar(async () => {
      const r = await marcarMensalidade(id, s);
      if (!r.ok) return setAviso({ tipo: "erro", texto: r.erro });
      atualizar();
    });
  return (
    <section className="flex flex-col gap-2" aria-label="Mensalidades dos alunos">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="flex-1 text-[17px] font-bold">Já resolvidas</h3>
        <button
          type="button"
          disabled={ocupado}
          onClick={() =>
            iniciar(async () => {
              const r = await gerarMensalidadesAgora(estudio.id);
              setAviso(r.ok ? { tipo: "ok", texto: r.criadas ? `${r.criadas} mensalidade${r.criadas === 1 ? "" : "s"} nova${r.criadas === 1 ? "" : "s"}.` : "Nada novo: as mensalidades aparecem 7 dias antes do vencimento." } : { tipo: "erro", texto: r.erro });
              if (r.ok) atualizar();
            })
          }
          className="text-[15px] font-bold text-brand"
        >
          Atualizar agora
        </button>
      </div>
      {semVencimento > 0 && (
        <p className="rounded-[16px] bg-gold-soft px-3 py-2 text-[15px] text-gold">
          {semVencimento} aluno{semVencimento === 1 ? "" : "s"} sem dia de vencimento: abra em Alunos para começar a cobrar.
        </p>
      )}
      {resolvidas.length === 0 ? (
        <p className="text-ink-3">{dados.mensalidades.length === 0 ? "Nenhuma mensalidade neste mês. Elas aparecem 7 dias antes do vencimento." : "Nenhuma paga ainda neste mês."}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-line rounded-[24px] border border-line bg-surface px-4">
          {resolvidas.map((c) => {
            const s = situacaoDaCobranca(c, hoje);
            return (
              <li key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3">
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{c.aluno}</span>
                  <span className="block text-[13px] text-ink-3">
                    vence {dataBr(c.vencimento)}
                  </span>
                </span>
                <span className="font-extrabold">{centavosParaReais(c.valor)}</span>
                <span className={`rounded-full px-2 py-0.5 text-[13px] font-bold ${COR_COBRANCA[s]}`}>{ROTULO_COBRANCA[s]}</span>
                <span className="flex gap-3 text-[13px] font-semibold">
                  <button type="button" disabled={ocupado} onClick={() => marcar(c.id, "aberta")} className="min-h-10 px-1 text-ink-3">
                    Desfazer
                  </button>
                </span>
              </li>
            );
          })}
        </ul>
      )}
      <Aviso tipo={aviso?.tipo ?? "erro"}>{aviso?.texto}</Aviso>
    </section>
  );
}
