import Link from "next/link";
import { ESTILO_BOTAO_PRINCIPAL } from "../Formulario";

/** Decisão 171: o aluno criou a conta pelo link do personal e ainda não aceitou o convite. */
export function ConvitePendente({ codigo, personal, falta }: { codigo: string; personal: string; falta: string | null }) {
  const convite = `/convite/${codigo}`;
  return (
    <section className="flex flex-col gap-3 rounded-[24px] border-2 border-brand bg-brand-soft p-4" aria-label="Convite do personal">
      <div>
        <p className="text-[13px] font-bold tracking-wide text-brand uppercase">Falta pouco</p>
        <p className="font-display text-[24px] leading-tight font-extrabold">Aceite o convite de {personal}</p>
        <p className="mt-1 text-[15px] text-ink-2">{falta ? `Antes, complete seu perfil: ${falta}.` : "Seu perfil está completo. É só aceitar."}</p>
      </div>
      <Link href={falta ? `/perfil?voltar=${encodeURIComponent(convite)}` : convite} className={ESTILO_BOTAO_PRINCIPAL}>
        {falta ? "Completar meu perfil" : "Ver e aceitar o convite"}
      </Link>
    </section>
  );
}
