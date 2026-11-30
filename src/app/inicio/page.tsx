import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Carregando } from "@/components/Formulario";
import { situacaoDoCadastro, tipoDaConta } from "@/data/conta";

export const metadata: Metadata = {
  title: { absolute: "P-Bell" },
};

// Onde o app instalado abre: cada um vai para a sua área.
export default function PaginaInicio() {
  return (
    <Suspense fallback={<Carregando />}>
      <Encaminhar />
    </Suspense>
  );
}

async function Encaminhar(): Promise<null> {
  const tipo = await tipoDaConta();
  if (!tipo && (await situacaoDoCadastro())) redirect("/aguardando");
  redirect(tipo === "personal" ? "/agenda" : tipo === "aluno" ? "/aluno" : "/entrar");
}
