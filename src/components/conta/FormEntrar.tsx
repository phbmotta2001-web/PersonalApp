"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import { entrar } from "@/data/conta";
import { destinoSeguro } from "@/lib/destino";
import { Aviso, Campo, ESTILO_BOTAO_PRINCIPAL, ESTILO_CAIXA } from "../Formulario";
import { ReenviarEmail } from "./ReenviarEmail";

export function FormEntrar() {
  const parametros = useSearchParams();
  const voltar = destinoSeguro(parametros.get("voltar"));
  const linkVencido = parametros.get("erro") === "link";
  const confirmadoEmOutroNavegador = parametros.get("aviso") === "confirmado";
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [entrando, iniciarEntrada] = useTransition();

  function enviar(e: React.FormEvent) {
    e.preventDefault();
    iniciarEntrada(async () => {
      try {
        const r = await entrar(email, senha);
        if (!r.ok) return setErro(r.erro);
        // Sem página de volta pedida, cada tipo de conta vai para a sua área.
        router.replace(parametros.get("voltar") ? voltar : r.destino);
        router.refresh();
      } catch {
        setErro("Não foi possível entrar agora. Confira sua internet e tente de novo.");
      }
    });
  }

  return (
    <form onSubmit={enviar} className="flex flex-col gap-4 px-[18px] pt-2 pb-6">
      {linkVencido && (
        // O link pode já ter sido usado (o Hotmail e o Outlook abrem os links sozinhos para conferir) e o
        // e-mail já estar confirmado: o aviso não fala em erro, só pede para entrar.
        <p role="status" className="rounded-[16px] bg-info-soft px-3.5 py-2.5 text-[15px] text-info">
          Entre com seu e-mail e senha. Se o e-mail ainda não estiver confirmado, avisamos aqui e você pode pedir um novo link.
        </p>
      )}
      {confirmadoEmOutroNavegador && (
        <Aviso tipo="ok" fixo>E-mail confirmado! Entre com seu e-mail e senha para continuar.</Aviso>
      )}

      <Campo id="ent-email" rotulo="E-mail">
        <input
          id="ent-email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => {
            setErro(null);
            setEmail(e.target.value);
          }}
          className={ESTILO_CAIXA}
        />
      </Campo>
      <Campo id="ent-senha" rotulo="Senha">
        <input
          id="ent-senha"
          type="password"
          autoComplete="current-password"
          value={senha}
          onChange={(e) => {
            setErro(null);
            setSenha(e.target.value);
          }}
          className={ESTILO_CAIXA}
        />
      </Campo>

      <Link href="/esqueci-senha" className="-mt-2 self-start text-[15px] font-semibold text-brand">
        Esqueci minha senha
      </Link>

      <Aviso>{erro}</Aviso>
      {/* Decisão 119: e-mail ainda não confirmado: dá para pedir o link de novo. */}
      {erro?.startsWith("Confirme seu e-mail") && <ReenviarEmail email={email} voltar={voltar} />}

      <button type="submit" disabled={entrando || !email || !senha} className={ESTILO_BOTAO_PRINCIPAL}>
        {entrando ? "Entrando…" : "Entrar"}
      </button>

      <p className="text-center text-[15px] text-ink-3">
        É personal e ainda não tem conta?{" "}
        <Link href="/cadastro" className="font-semibold text-brand">
          Criar conta de personal
        </Link>
        <span className="mt-1 block">
          Estúdio ou academia?{" "}
          <Link href="/cadastro/empresa" className="font-semibold text-brand">
            Criar conta empresarial
          </Link>
        </span>
        <span className="mt-1 block">Aluno: sua conta é criada pelo link de convite do seu personal.</span>
      </p>
    </form>
  );
}
