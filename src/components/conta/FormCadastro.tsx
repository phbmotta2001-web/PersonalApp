"use client";

import { ReenviarEmail } from "@/components/conta/ReenviarEmail";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import { cadastrar } from "@/data/conta";
import { GENEROS, LIMITES, problemasDoCadastro, type DadosCadastro } from "@/lib/aluno";
import {
  AJUDA_CONSENTIMENTO_WHATSAPP,
  AVISO_CONSENTIMENTO_OBRIGATORIO_PEDIDO,
  TEXTO_CONSENTIMENTO_SAUDE,
  TEXTO_CONSENTIMENTO_WHATSAPP,
} from "@/lib/consentimento";
import { destinoSeguro } from "@/lib/destino";
import { frase } from "@/lib/formato";
import { Chip } from "../Chip";
import { Aviso, Campo, ESTILO_BOTAO_PRINCIPAL, ESTILO_CAIXA } from "../Formulario";
import { AceiteDosTermos } from "./AceiteDosTermos";
import { CampoDataDeNascimento } from "../CampoDataDeNascimento";

const VAZIO: DadosCadastro = {
  email: "",
  senha: "",
  nomeCompleto: "",
  dataNascimento: "",
  genero: null,
  consentimentoSaude: false,
  whatsapp: "",
  avisosWhatsapp: false,
};

/** Hoje menos 18 anos, no formato AAAA-MM-DD (limite do campo de data). */
function dataMaxima(): string {
  const d = new Date();
  d.setFullYear(d.getFullYear() - LIMITES.idadeMinima);
  return d.toISOString().slice(0, 10);
}

/**
 * Cadastro do ALUNO. Na Fase 1 aparece dentro da página do convite (`voltar` = o próprio
 * convite), para o aluno voltar a ele depois de confirmar o e-mail.
 */
export function FormCadastro({ voltar: voltarPadrao, termos = false }: { voltar?: string; termos?: boolean } = {}) {
  const router = useRouter();
  const voltar = destinoSeguro(useSearchParams().get("voltar") ?? voltarPadrao);
  const [dados, setDados] = useState(VAZIO);
  const [tentou, setTentou] = useState(false);
  // Decisão 109: sem marcar os termos, não cria a conta.
  const [aceite, setAceite] = useState(!termos);
  const [erro, setErro] = useState<string | null>(null);
  const [enviadoPara, setEnviadoPara] = useState<string | null>(null);
  const [enviando, iniciarEnvio] = useTransition();

  const problemas = problemasDoCadastro(dados);
  const mudar = (parte: Partial<DadosCadastro>) => {
    setErro(null);
    setDados({ ...dados, ...parte });
  };

  function enviar(e: React.FormEvent) {
    e.preventDefault();
    setTentou(true);
    if (problemas.length > 0 || !aceite) return;
    iniciarEnvio(async () => {
      try {
        const r = await cadastrar(dados, voltar);
        if (!r.ok) {
          setErro(r.erro);
          return;
        }
        if (!r.logado) return setEnviadoPara(dados.email.trim());
        router.replace(voltar);
        router.refresh();
      } catch {
        setErro("Não foi possível criar a conta agora. Confira sua internet e tente de novo.");
      }
    });
  }

  if (enviadoPara) {
    return (
      <div className="flex flex-col gap-4 px-[18px] pt-4 pb-6">
        <h2 className="text-[22px] font-extrabold">Confira seu e-mail</h2>
        <p className="text-ink-2">
          Enviamos um link de confirmação para <b>{enviadoPara}</b>. Clique nele para ativar sua
          conta.
        </p>
        <ul className="list-disc space-y-1 pl-5 text-[14px] text-ink-3">
          <li>Abra o link <b>neste mesmo navegador</b>.</li>
          <li>Não chegou? Procure no spam (no Hotmail e no Outlook, na pasta Lixo Eletrônico). A mensagem pode levar alguns minutos.</li>
          <li>Se este e-mail já tinha conta, use a opção Entrar.</li>
        </ul>
        <ReenviarEmail email={enviadoPara} voltar={voltar} />
        <Link href={`/entrar?voltar=${encodeURIComponent(voltar)}`} className="font-semibold text-brand">
          Ir para Entrar
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={enviar} noValidate className="flex flex-col gap-4 px-[18px] pt-2 pb-6">
      <Campo id="cad-email" rotulo="E-mail">
        <input
          id="cad-email"
          type="email"
          autoComplete="email"
          value={dados.email}
          onChange={(e) => mudar({ email: e.target.value })}
          className={ESTILO_CAIXA}
        />
      </Campo>

      <Campo id="cad-senha" rotulo="Senha" ajuda={`Pelo menos ${LIMITES.senha} caracteres.`}>
        <input
          id="cad-senha"
          type="password"
          autoComplete="new-password"
          value={dados.senha}
          onChange={(e) => mudar({ senha: e.target.value })}
          className={ESTILO_CAIXA}
        />
      </Campo>

      <Campo id="cad-nome" rotulo="Nome completo" ajuda="Depois do cadastro, só o suporte consegue alterar.">
        <input
          id="cad-nome"
          autoComplete="name"
          maxLength={LIMITES.nome.max}
          value={dados.nomeCompleto}
          onChange={(e) => mudar({ nomeCompleto: e.target.value })}
          className={ESTILO_CAIXA}
        />
      </Campo>

      <Campo id="cad-whatsapp" rotulo="WhatsApp" opcional ajuda="Com DDD. Sem número, você não recebe avisos por WhatsApp.">
        <input
          id="cad-whatsapp"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          placeholder="(21) 99999-0000"
          value={dados.whatsapp}
          onChange={(e) => mudar({ whatsapp: e.target.value })}
          className={ESTILO_CAIXA}
        />
      </Campo>

      <label className="flex items-start gap-3 rounded-2xl border border-line bg-surface p-3.5">
        <input
          type="checkbox"
          checked={dados.avisosWhatsapp}
          onChange={(e) => mudar({ avisosWhatsapp: e.target.checked })}
          className="mt-0.5 size-5 shrink-0 accent-[var(--brand)]"
        />
        <span className="text-[14px] text-ink-2">
          <b className="block text-ink">{TEXTO_CONSENTIMENTO_WHATSAPP}</b>
          {AJUDA_CONSENTIMENTO_WHATSAPP}
        </span>
      </label>

      <Campo
        id="cad-nascimento"
        rotulo="Data de nascimento"
        ajuda="Só maiores de 18 anos. O personal vê a sua idade, nunca a data."
      >
        <CampoDataDeNascimento
          id="cad-nascimento"
          autoComplete="bday"
          max={dataMaxima()}
          valor={dados.dataNascimento}
          aoMudar={(d) => mudar({ dataNascimento: d })}
          className={ESTILO_CAIXA}
        />
      </Campo>

      <fieldset className="flex flex-col gap-[7px]">
        <legend className="mb-[7px] text-[14px] font-bold text-ink-2">
          Gênero <span className="font-normal text-ink-3">(opcional)</span>
        </legend>
        <div className="flex flex-wrap gap-2">
          {GENEROS.map((g) => (
            <Chip
              key={g.valor}
              ativo={dados.genero === g.valor}
              onClick={() => mudar({ genero: dados.genero === g.valor ? null : g.valor })}
            >
              {g.rotulo}
            </Chip>
          ))}
        </div>
        <p className="text-[13px] text-ink-3">
          Usado para mostrar personais especializados em treino feminino ou masculino. Quem marca
          &quot;Outro&quot;, &quot;Prefiro não informar&quot; ou não responde vê todos os personais.
        </p>
      </fieldset>

      <label className="flex items-start gap-3 rounded-2xl border border-line bg-surface p-3.5">
        <input
          type="checkbox"
          checked={dados.consentimentoSaude}
          onChange={(e) => mudar({ consentimentoSaude: e.target.checked })}
          className="mt-0.5 size-5 shrink-0 accent-[var(--brand)]"
        />
        <span className="text-[14px] text-ink-2">
          <b className="block text-ink">Dados de saúde</b>
          {TEXTO_CONSENTIMENTO_SAUDE}
          <span className="mt-1 block text-ink-3">{AVISO_CONSENTIMENTO_OBRIGATORIO_PEDIDO}</span>
        </span>
      </label>

      <Aviso>{erro ?? (tentou && problemas.length > 0 ? frase(problemas) : null)}</Aviso>

      {termos && <AceiteDosTermos marcado={aceite} mudar={setAceite} profissional={false} faltou={tentou && !aceite} />}
      <button type="submit" disabled={enviando} className={ESTILO_BOTAO_PRINCIPAL}>
        {enviando ? "Criando conta…" : "Criar conta"}
      </button>

      <p className="text-center text-[14px] text-ink-3">
        Já tem conta?{" "}
        <Link href={`/entrar?voltar=${encodeURIComponent(voltar)}`} className="font-semibold text-brand">
          Entrar
        </Link>
      </p>
    </form>
  );
}
