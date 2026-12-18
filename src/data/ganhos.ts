"use server";

// Decisão 102: quanto o personal recebe no mês, por origem — estúdios, personal (presencial),
// consultoria online, aulas avulsas — e o total.

import { mensalidadesPrevistas } from "@/lib/cobranca";
import { criarClienteSupabase, usuarioAtual } from "@/lib/supabase/servidor";
import { ultimasMensalidades } from "@/lib/supabase/vencimentos";
import type { Resposta } from "./conta";

export interface GanhoDeEstudio {
  estudioId: string;
  nome: string;
  /** Pago (se a coordenação já marcou) ou a previsão do mês. */
  valor: number;
  pago: boolean;
  /** Decisão 145: a previsão do estúdio (para sugerir no "Recebi"). */
  previsao: number;
}

export interface GanhosDoMes {
  /** "AAAA-MM-01" */
  mes: string;
  estudios: GanhoDeEstudio[];
  personal: number;
  online: number;
  avulsas: number;
  total: number;
}

/** Ganhos do mês de "hoje" ("AAAA-MM-DD"): cobranças do mês (pagas ou em aberto), mensalidades a gerar e os estúdios. */
export async function ganhosDoMes(hoje: string): Promise<GanhosDoMes> {
  const zero: GanhosDoMes = { mes: "", estudios: [], personal: 0, online: 0, avulsas: 0, total: 0 };
  const { supabase, id } = await usuarioAtual();
  if (!id || !/^\d{4}-\d{2}-\d{2}$/.test(hoje)) return zero;
  const [a, m] = hoje.split("-").map(Number);
  const inicio = `${hoje.slice(0, 7)}-01`;
  const proximo = m === 12 ? `${a + 1}-01-01` : `${a}-${String(m + 1).padStart(2, "0")}-01`;
  const fimDoMes = new Date(Date.parse(`${proximo}T12:00:00Z`) - 86_400_000).toISOString().slice(0, 10);

  const [{ data: cobrancas }, { data: matriculas }, { data: mensalidades }, { data: estudios }] = await Promise.all([
    supabase
      .from("cobrancas")
      .select("tipo, valor_centavos, valor_pago_centavos, situacao, matriculas(modalidade)")
      .eq("personal_id", id)
      .neq("situacao", "cancelada")
      .gte("vencimento", inicio)
      .lt("vencimento", proximo),
    supabase
      .from("matriculas")
      .select("id, modalidade, valor_centavos, dia_vencimento, ciclo_meses, fim")
      .eq("personal_id", id)
      .eq("situacao", "ativa")
      .not("valor_centavos", "is", null)
      .not("dia_vencimento", "is", null),
    ultimasMensalidades(supabase, id),
    supabase.rpc("meus_ganhos_estudios", { p_mes: inicio }),
  ]);

  let personal = 0;
  let online = 0;
  let avulsas = 0;
  for (const c of cobrancas ?? []) {
    const valor = c.situacao === "paga" ? (c.valor_pago_centavos ?? c.valor_centavos) : c.valor_centavos;
    const modalidade = (c.matriculas as unknown as { modalidade: string } | null)?.modalidade;
    if (c.tipo === "avulsa") avulsas += valor;
    else if (modalidade === "online" || modalidade === "hibrido") online += valor;
    else personal += valor;
  }

  // Mensalidades que ainda vão ser geradas neste mês.
  const ultimo = new Map<string, string>();
  for (const c of mensalidades ?? [])
    if (c.matricula_id && (ultimo.get(c.matricula_id) ?? "") < c.vencimento) ultimo.set(c.matricula_id, c.vencimento);
  const previstas = (filtro: (modalidade: string) => boolean) =>
    mensalidadesPrevistas(
      (matriculas ?? [])
        .filter((mt) => filtro(mt.modalidade ?? "presencial"))
        .map((mt) => ({
          valorCentavos: mt.valor_centavos as number,
          diaVencimento: mt.dia_vencimento as number,
          cicloMeses: mt.ciclo_meses,
          fim: mt.fim,
          ultimoVencimento: ultimo.get(mt.id) ?? null,
        })),
      hoje,
      fimDoMes,
    );
  personal += previstas((x) => x !== "online" && x !== "hibrido");
  online += previstas((x) => x === "online" || x === "hibrido");

  const lista = ((estudios ?? []) as { estudio_id: string; nome: string; previsao_centavos: number; pago_em: string | null; valor_pago_centavos: number | null }[])
    .map((e) => ({
      estudioId: e.estudio_id,
      nome: e.nome,
      valor: e.pago_em ? (e.valor_pago_centavos ?? 0) : (e.previsao_centavos ?? 0),
      pago: e.pago_em != null,
      previsao: e.previsao_centavos ?? 0,
    }))
    .filter((e) => e.valor > 0 || e.previsao > 0);

  const total = personal + online + avulsas + lista.reduce((s, e) => s + e.valor, 0);
  return { mes: inicio, estudios: lista, personal, online, avulsas, total };
}

/** Decisão 145: o professor confirma o que recebeu do estúdio no mês (null desfaz). */
export async function confirmarGanhoDoEstudio(estudioId: string, mes: string, valorCentavos: number | null): Promise<Resposta> {
  if (valorCentavos != null && (!Number.isInteger(valorCentavos) || valorCentavos < 0)) return { ok: false, erro: "Confira o valor." };
  const supabase = await criarClienteSupabase();
  const { error } = await supabase.rpc("confirmar_meu_pagamento_estudio", { p_estudio: estudioId, p_mes: mes, p_valor_centavos: valorCentavos });
  if (!error) return { ok: true };
  const m = error.message ?? "";
  return { ok: false, erro: /Você não faz|Escolha um mês|Confira o valor/.test(m) ? m : "Não foi possível confirmar (falta atualizar o banco: migração 93)." };
}

// ─── Decisão 164: recebido por mês, por fonte (estúdios, personal, consultoria) ────────────

export interface FonteDeRenda {
  /** "estudio:<id>", "personal" ou "online". */
  chave: string;
  nome: string;
}

export interface RecebidoPorFonte {
  fontes: FonteDeRenda[];
  meses: { mes: string; total: number; por: Record<string, number> }[];
}

/**
 * Os últimos `meses` meses (o atual por último): o que entrou de cada fonte. Personal e
 * consultoria: cobranças pagas, pela data do pagamento (aulas avulsas contam como personal).
 * Estúdio: o valor que o professor confirmou ("Recebi"); nos meses que já passaram sem
 * confirmação, a previsão do estúdio. Só aparecem as fontes com algum valor no período.
 */
export async function recebidoPorFonte(hoje: string, meses = 6): Promise<RecebidoPorFonte> {
  const [a, m] = hoje.split("-").map(Number);
  const lista = Array.from({ length: meses }, (_, i) => {
    const d = new Date(Date.UTC(a, m - 1 - (meses - 1 - i), 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  });
  const vazio: RecebidoPorFonte = { fontes: [], meses: lista.map((mes) => ({ mes, total: 0, por: {} })) };
  const { supabase, id } = await usuarioAtual();
  if (!id) return vazio;
  const atual = hoje.slice(0, 7);
  const [{ data: pagas }, ...estudios] = await Promise.all([
    supabase
      .from("cobrancas")
      .select("pago_em, valor_pago_centavos, valor_centavos, matriculas(modalidade)")
      .eq("personal_id", id)
      .eq("situacao", "paga")
      .gte("pago_em", `${lista[0]}-01`),
    ...lista.map((mes) => supabase.rpc("meus_ganhos_estudios", { p_mes: `${mes}-01` })),
  ]);
  const por = new Map(lista.map((mes) => [mes, {} as Record<string, number>]));
  const somar = (mes: string, chave: string, valor: number) => {
    const p = por.get(mes);
    if (p && valor > 0) p[chave] = (p[chave] ?? 0) + valor;
  };
  for (const c of pagas ?? []) {
    if (!c.pago_em) continue;
    const modalidade = (c.matriculas as unknown as { modalidade: string } | null)?.modalidade;
    somar(c.pago_em.slice(0, 7), modalidade === "online" || modalidade === "hibrido" ? "online" : "personal", c.valor_pago_centavos ?? c.valor_centavos);
  }
  const nomes = new Map<string, string>();
  estudios.forEach(({ data }, i) => {
    const mes = lista[i];
    for (const e of (data ?? []) as { estudio_id: string; nome: string; previsao_centavos: number; pago_em: string | null; valor_pago_centavos: number | null }[]) {
      nomes.set(e.estudio_id, e.nome);
      const valor = e.pago_em ? (e.valor_pago_centavos ?? 0) : mes < atual ? (e.previsao_centavos ?? 0) : 0;
      somar(mes, `estudio:${e.estudio_id}`, valor);
    }
  });
  const usadas = new Set(lista.flatMap((mes) => Object.keys(por.get(mes) ?? {})));
  const fontes: FonteDeRenda[] = [
    ...[...nomes.entries()].filter(([e]) => usadas.has(`estudio:${e}`)).map(([e, nome]) => ({ chave: `estudio:${e}`, nome })),
    ...(usadas.has("personal") ? [{ chave: "personal", nome: "Personal" }] : []),
    ...(usadas.has("online") ? [{ chave: "online", nome: "Consultoria" }] : []),
  ];
  return {
    fontes,
    meses: lista.map((mes) => {
      const p = por.get(mes) ?? {};
      return { mes, total: Object.values(p).reduce((s, v) => s + v, 0), por: p };
    }),
  };
}
