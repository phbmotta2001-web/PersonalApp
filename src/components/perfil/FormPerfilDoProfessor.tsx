"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Avatar, corPorId } from "@/components/Avatar";
import { CampoDataDeNascimento } from "@/components/CampoDataDeNascimento";
import { Chip } from "@/components/Chip";
import { confirmar } from "@/components/Confirmacao";
import { Aviso, Campo, ESTILO_BOTAO_PRINCIPAL, ESTILO_BOTAO_SECUNDARIO, ESTILO_CAIXA } from "@/components/Formulario";
import { Icone } from "@/components/Icone";
import type { Resposta } from "@/data/conta";
import { apagarFotoDeProfessor, guardarFotoDeProfessor, salvarPerfilDeProfessor } from "@/data/perfil-professor";
import { enderecoDaFoto, ESPECIALIZACOES, MAXIMO_DE_ESPECIALIZACOES, MAXIMO_DE_FOTOS, type PerfilDoProfessor } from "@/lib/perfil-professor";
import { reduzirFoto } from "@/lib/reduzir-foto";

/** Decisão 177: o professor edita o próprio perfil. As fotos salvam na hora; os textos, no botão. */
export function FormPerfilDoProfessor({ perfil, id }: { perfil: PerfilDoProfessor; id: string }) {
  const router = useRouter();
  const [d, setD] = useState({
    descricao: perfil.descricao,
    especializacoes: perfil.especializacoes,
    formacao: perfil.formacao,
    cursos: perfil.cursos,
    nascimento: perfil.nascimento ?? "",
  });
  const [outra, setOutra] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [erroDaFoto, setErroDaFoto] = useState<string | null>(null);
  const [salvo, setSalvo] = useState(false);
  const [mudou, setMudou] = useState(false);
  const [salvando, iniciar] = useTransition();
  const [enviando, iniciarFoto] = useTransition();
  const mudar = (parte: Partial<typeof d>) => {
    setSalvo(false);
    setMudou(true);
    setD((x) => ({ ...x, ...parte }));
  };

  const agirNaFoto = (fazer: () => Promise<Resposta>) =>
    iniciarFoto(async () => {
      setErroDaFoto(null);
      try {
        const r = await fazer();
        if (!r.ok) return setErroDaFoto(r.erro);
        router.refresh();
      } catch {
        setErroDaFoto("Não deu certo com essa foto. Confira sua internet ou tente outra.");
      }
    });
  const enviar = (e: React.ChangeEvent<HTMLInputElement>, principal: boolean) => {
    const arquivo = e.target.files?.[0];
    e.target.value = "";
    if (arquivo) agirNaFoto(async () => guardarFotoDeProfessor(await reduzirFoto(arquivo), principal));
  };
  const apagar = async (foto: string) => {
    if (await confirmar("Apagar esta foto?", { botao: "Apagar", perigo: true })) agirNaFoto(() => apagarFotoDeProfessor(foto));
  };

  const alternar = (e: string) =>
    mudar({ especializacoes: d.especializacoes.includes(e) ? d.especializacoes.filter((x) => x !== e) : [...d.especializacoes, e] });
  const cheia = d.especializacoes.length >= MAXIMO_DE_ESPECIALIZACOES;
  const incluirOutra = () => {
    const nome = outra.trim();
    if (nome && !cheia && !d.especializacoes.some((x) => x.toLowerCase() === nome.toLowerCase())) mudar({ especializacoes: [...d.especializacoes, nome] });
    setOutra("");
  };

  return (
    <div className="flex flex-col gap-5 px-[18px] pt-2 pb-28">
      <p className="flex items-center gap-1.5 text-[15px] text-ink-3">
        <Icone nome="cadeado" className="size-4 shrink-0" /> Só os seus alunos veem. Preencha o que quiser.
      </p>

      <section className="flex flex-col gap-3 rounded-[24px] border border-line bg-surface p-4" aria-label="Fotos">
        <div className="flex items-center gap-4">
          <Avatar nome={perfil.nome} cor={corPorId(id)} tamanho="grande" foto={perfil.principal} />
          <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
            <p className="text-[17px] font-bold">{perfil.nome}</p>
            <BotaoDeFoto rotulo={perfil.principal ? "Trocar foto" : "Pôr foto de perfil"} ocupado={enviando} aoEscolher={(e) => enviar(e, true)} />
            {perfil.principal && (
              <button type="button" disabled={enviando} onClick={() => apagar(perfil.principal!)} className="min-h-9 text-[15px] font-semibold text-bad disabled:opacity-60">
                Apagar foto
              </button>
            )}
          </div>
        </div>
        <ul className="grid grid-cols-3 gap-2">
          {perfil.fotos.map((f, i) => (
            <li key={f} className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element -- foto protegida por login, já reduzida */}
              <img src={enderecoDaFoto(f)} alt={`Foto ${i + 1}`} className="aspect-square w-full rounded-[16px] bg-surface-2 object-cover" />
              <button
                type="button"
                disabled={enviando}
                aria-label={`Apagar a foto ${i + 1}`}
                onClick={() => apagar(f)}
                className="absolute top-1 right-1 grid size-9 place-items-center rounded-full bg-black/60 text-white"
              >
                <Icone nome="fechar" className="size-4" />
              </button>
            </li>
          ))}
          {perfil.fotos.length < MAXIMO_DE_FOTOS && (
            <li>
              <label className={`grid aspect-square cursor-pointer place-content-center justify-items-center gap-1 rounded-[16px] border border-dashed border-line text-[13px] font-semibold text-brand focus-within:border-brand ${enviando ? "opacity-60" : ""}`}>
                <Icone nome="mais" className="size-5" />
                {enviando ? "Enviando…" : "Foto"}
                <input type="file" accept="image/*" disabled={enviando} onChange={(e) => enviar(e, false)} className="sr-only" aria-label="Adicionar foto" />
              </label>
            </li>
          )}
        </ul>
        <Aviso>{erroDaFoto}</Aviso>
      </section>

      <form
        className="flex flex-col gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          iniciar(async () => {
            setErro(null);
            setSalvo(false);
            try {
              const r = await salvarPerfilDeProfessor(d);
              if (!r.ok) return setErro(r.erro);
              setSalvo(true);
              setMudou(false);
              router.refresh();
            } catch {
              setErro("Não deu certo agora. Confira sua internet.");
            }
          });
        }}
      >
        <Campo id="descricao" rotulo="Sobre você">
          <textarea id="descricao" rows={4} maxLength={1000} value={d.descricao} onChange={(e) => mudar({ descricao: e.target.value })} placeholder="Como você trabalha, sua experiência…" className={`${ESTILO_CAIXA} py-3`} />
        </Campo>
        <div className="flex flex-col gap-2" role="group" aria-label="Especializações">
          <p className="text-[15px] font-bold text-ink-2">Especializações</p>
          <div className="flex flex-wrap gap-2">
            {[...ESPECIALIZACOES, ...d.especializacoes.filter((x) => !ESPECIALIZACOES.includes(x))].map((e) => (
              <Chip key={e} ativo={d.especializacoes.includes(e)} onClick={() => (d.especializacoes.includes(e) || !cheia) && alternar(e)}>
                {e}
              </Chip>
            ))}
          </div>
          <div className="flex gap-2">
            <input
              aria-label="Outra especialização"
              value={outra}
              maxLength={40}
              placeholder="Outra"
              onChange={(e) => setOutra(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== "Enter") return;
                e.preventDefault();
                incluirOutra();
              }}
              className={ESTILO_CAIXA}
            />
            <button type="button" disabled={!outra.trim() || cheia} onClick={incluirOutra} className="shrink-0 rounded-full border border-line bg-surface px-4 text-[15px] font-bold disabled:opacity-50">
              Incluir
            </button>
          </div>
          {cheia && <p className="text-[13px] text-ink-3">Você já escolheu {MAXIMO_DE_ESPECIALIZACOES}, o máximo.</p>}
        </div>
        <Campo id="formacao" rotulo="Formação" ajuda="Uma por linha.">
          <textarea id="formacao" rows={2} maxLength={1000} value={d.formacao} onChange={(e) => mudar({ formacao: e.target.value })} placeholder="Ex.: Educação Física, UFRJ" className={`${ESTILO_CAIXA} py-3`} />
        </Campo>
        <Campo id="cursos" rotulo="Cursos" ajuda="Um por linha.">
          <textarea id="cursos" rows={3} maxLength={1000} value={d.cursos} onChange={(e) => mudar({ cursos: e.target.value })} placeholder="Ex.: Treinamento funcional, 2024" className={`${ESTILO_CAIXA} py-3`} />
        </Campo>
        <Campo id="nascimento" rotulo="Data de nascimento" ajuda="O aluno vê só a idade.">
          <CampoDataDeNascimento id="nascimento" valor={d.nascimento} aoMudar={(nascimento) => mudar({ nascimento })} autoComplete="bday" className={ESTILO_CAIXA} />
        </Campo>
        <Aviso>{erro}</Aviso>
        {salvo && <Aviso tipo="ok">Perfil salvo.</Aviso>}
        <button type="submit" disabled={salvando} className={ESTILO_BOTAO_PRINCIPAL}>
          {salvando ? "Salvando…" : "Salvar"}
        </button>
        {/* Só com tudo salvo: sair daqui perderia o que foi digitado. */}
        {!mudou && (
          <Link href="/agenda/perfil/ver" className={ESTILO_BOTAO_SECUNDARIO}>
            Ver como o aluno vê
          </Link>
        )}
      </form>
    </div>
  );
}

function BotaoDeFoto({ rotulo, ocupado, aoEscolher }: { rotulo: string; ocupado: boolean; aoEscolher: (e: React.ChangeEvent<HTMLInputElement>) => void }) {
  return (
    <label className={`flex min-h-10 cursor-pointer items-center rounded-full bg-brand-soft px-4 text-[15px] font-bold text-brand focus-within:ring-2 focus-within:ring-brand ${ocupado ? "opacity-60" : ""}`}>
      {ocupado ? "Enviando…" : rotulo}
      <input type="file" accept="image/*" disabled={ocupado} onChange={aoEscolher} className="sr-only" />
    </label>
  );
}
