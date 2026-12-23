"use server";

// Cadastro, entrar, sair e troca de e-mail. Roda só no servidor.
// A senha nunca é guardada pelo P-Bell: o Supabase guarda só uma versão
// embaralhada (hash) que não pode ser revertida.

import { redirect } from "next/navigation";
import { problemasDoCadastro, type DadosCadastro } from "@/lib/aluno";
import {
  VERSAO_CONSENTIMENTO_SAUDE,
  VERSAO_CONSENTIMENTO_WHATSAPP,
  VERSAO_TERMO_CONFIDENCIALIDADE,
} from "@/lib/consentimento";
import { codigoDoConvite } from "@/lib/convite";
import { destinoSeguro } from "@/lib/destino";
import { TERMOS_PUBLICADOS } from "@/lib/recursos";
import { VERSAO_TERMOS } from "@/lib/textos-legais";
import { frase } from "@/lib/formato";
import { problemasDoCadastroEmpresa, type DadosCadastroEmpresa } from "@/lib/empresa";
import type { Funcionamento } from "@/lib/funcionamento";
import { problemasDoCadastroPersonal, soDigitos, type DadosCadastroPersonal, type EstadoCadastroProfessor } from "@/lib/personal";
import { criarClienteSupabase, origemDoSite, usuarioAtual } from "@/lib/supabase/servidor";

export type Resposta = { ok: true } | { ok: false; erro: string };
/** logado: a conta já entrou (sem confirmação de e-mail); se não, o link foi enviado por e-mail. */
export type RespostaCadastro = { ok: true; logado: boolean } | { ok: false; erro: string };

/** Mensagens do Supabase (em inglês) → português simples. */
function traduzirErro(mensagem: string | undefined): string {
  const m = (mensagem ?? "").toLowerCase();
  if (m.includes("invalid login credentials")) return "E-mail ou senha incorretos.";
  if (m.includes("email not confirmed"))
    return "Confirme seu e-mail antes de entrar. Procure a mensagem do P-Bell na sua caixa de entrada (e no spam).";
  // Proteção contra senhas vazadas do Supabase: a senha apareceu em algum vazamento da internet.
  if (m.includes("known to be weak") || m.includes("easy to guess") || m.includes("pwned"))
    return "Essa senha já apareceu em vazamentos de dados na internet e não é segura. Escolha outra.";
  if (m.includes("password")) return "Essa senha não foi aceita. Use pelo menos 8 caracteres, misturando letras e números.";
  if (m.includes("rate limit") || m.includes("too many") || m.includes("security purposes"))
    return "Muitas tentativas em pouco tempo. Espere alguns minutos e tente de novo.";
  if (m.includes("database error saving new user"))
    return "Não foi possível criar a conta. Confira a data de nascimento: o cadastro é só para maiores de 18 anos.";
  if (m.includes("already") && m.includes("registered")) return "Este e-mail já tem conta. Use a opção Entrar.";
  if (m.includes("sending") || m.includes("not authorized") || m.includes("smtp"))
    return "Não conseguimos enviar o e-mail agora. Tente de novo em alguns minutos ou fale com a equipe do P-Bell.";
  // Fica registrado nos logs do servidor (sem senha), para descobrir o motivo.
  console.error("Supabase recusou a conta:", mensagem);
  return "Algo deu errado. Tente de novo em instantes.";
}

export async function cadastrar(dados: DadosCadastro, voltar?: string): Promise<RespostaCadastro> {
  const problemas = problemasDoCadastro(dados);
  if (problemas.length > 0) return { ok: false, erro: frase(problemas) };

  const supabase = await criarClienteSupabase();
  const destino = destinoSeguro(voltar);
  const { data, error } = await supabase.auth.signUp({
    email: dados.email.trim(),
    password: dados.senha,
    options: {
      emailRedirectTo: `${await origemDoSite()}/auth/confirmar?voltar=${encodeURIComponent(destino)}`,
      // O banco cria o perfil do aluno com estes dados (função criar_aluno_no_cadastro).
      data: {
        tipo_conta: "aluno",
        // Versão dos Termos e da Política aceita ao criar a conta (só depois de publicados).
        termos_versao: TERMOS_PUBLICADOS ? VERSAO_TERMOS : undefined,
        nome_completo: dados.nomeCompleto.trim(),
        data_nascimento: dados.dataNascimento,
        genero: dados.genero ?? "",
        consentimento_saude_versao: dados.consentimentoSaude ? VERSAO_CONSENTIMENTO_SAUDE : "",
        whatsapp: soDigitos(dados.whatsapp ?? ""),
        consentimento_whatsapp_versao: dados.avisosWhatsapp ? VERSAO_CONSENTIMENTO_WHATSAPP : "",
        // Decisão 171: o convite fica na conta. Se o aluno sair do caminho do link, o Início mostra "Aceitar convite".
        convite: codigoDoConvite(destino) ?? undefined,
      },
    },
  });

  // Por segurança, o Supabase não conta se o e-mail já tinha conta: a resposta é a mesma.
  // Sem confirmação de e-mail ligada, a sessão já vem pronta: a conta entra direto.
  return error ? { ok: false, erro: traduzirErro(error.message) } : { ok: true, logado: data.session != null };
}

/** Cadastro de PERSONAL. Fica esperando a aprovação da equipe (decisão 128); só depois a conta é criada. */
export async function cadastrarPersonal(dados: DadosCadastroPersonal): Promise<RespostaCadastro> {
  const problemas = problemasDoCadastroPersonal(dados);
  if (problemas.length > 0) return { ok: false, erro: frase(problemas) };

  const supabase = await criarClienteSupabase();
  const { data, error } = await supabase.auth.signUp({
    email: dados.email.trim(),
    password: dados.senha,
    options: {
      emailRedirectTo: `${await origemDoSite()}/auth/confirmar?voltar=/agenda`,
      data: {
        tipo_conta: "personal",
        termos_versao: TERMOS_PUBLICADOS ? VERSAO_TERMOS : undefined,
        nome_completo: dados.nomeCompleto.trim(),
        whatsapp: soDigitos(dados.whatsapp),
        // Sem CREF, as duas informações ficam fora (o banco guarda vazio).
        cref: dados.cref.trim().toUpperCase() || undefined,
        cref_uf: (dados.cref.trim() && dados.crefUf.trim().toUpperCase()) || undefined,
        termo_confidencialidade: VERSAO_TERMO_CONFIDENCIALIDADE,
      },
    },
  });

  // Por segurança, o Supabase não conta se o e-mail já tinha conta: a resposta é a mesma.
  // Sem confirmação de e-mail ligada, a sessão já vem pronta: a conta entra direto.
  return error ? { ok: false, erro: traduzirErro(error.message) } : { ok: true, logado: data.session != null };
}

/**
 * Cadastro curto do PROFISSIONAL convidado por um estúdio: só nome, WhatsApp, e-mail e senha.
 * Entra direto na equipe, sem o primeiro acesso de personal (que fica opcional depois). Quem libera
 * a conta, sem esperar a aprovação, é o convite válido, conferido pelo banco.
 */
export async function cadastrarProfessorDoEstudio(
  dados: DadosCadastroPersonal,
  codigo: string,
): Promise<RespostaCadastro & { estudio?: string }> {
  const problemas = problemasDoCadastroPersonal({ ...dados, cref: "", crefUf: "" });
  if (problemas.length > 0) return { ok: false, erro: frase(problemas) };
  if (typeof codigo !== "string" || !/^[A-Za-z0-9_-]{4,64}$/.test(codigo)) return { ok: false, erro: "Convite inválido." };

  const supabase = await criarClienteSupabase();
  const { data, error } = await supabase.auth.signUp({
    email: dados.email.trim(),
    password: dados.senha,
    options: {
      // Se precisar confirmar o e-mail, volta ao convite para entrar na equipe.
      emailRedirectTo: `${await origemDoSite()}/auth/confirmar?voltar=${encodeURIComponent(`/estudio/convite/${codigo}`)}`,
      data: {
        tipo_conta: "personal",
        conta: "professor",
        termos_versao: TERMOS_PUBLICADOS ? VERSAO_TERMOS : undefined,
        nome_completo: dados.nomeCompleto.trim(),
        whatsapp: soDigitos(dados.whatsapp),
        termo_confidencialidade: VERSAO_TERMO_CONFIDENCIALIDADE,
      },
    },
  });
  if (error) return { ok: false, erro: traduzirErro(error.message) };
  if (!data.session) return { ok: true, logado: false };
  const { data: estudio, error: erroConvite } = await supabase.rpc("aceitar_convite_estudio", { p_codigo: codigo });
  if (erroConvite) console.error("Convite do estúdio não aceito no cadastro:", erroConvite.message);
  return { ok: true, logado: true, estudio: (estudio as string | null) ?? undefined };
}

/**
 * Decisão 146: o mesmo cadastro do professor, para quando o botão é tocado antes de o app
 * carregar (ou num navegador antigo, que não roda o app): o formulário vai direto ao servidor e
 * a página volta com o resultado, em vez de recarregar em branco.
 */
export async function cadastrarProfessorPeloFormulario(_antes: EstadoCadastroProfessor | null, form: FormData): Promise<EstadoCadastroProfessor> {
  const texto = (nome: string) => {
    const v = form.get(nome);
    return typeof v === "string" ? v : "";
  };
  const dados: DadosCadastroPersonal = {
    email: texto("email"),
    senha: texto("senha"),
    nomeCompleto: texto("nome"),
    whatsapp: texto("whatsapp"),
    cref: "",
    crefUf: "",
    aceitouTermo: form.get("confidencialidade") != null,
  };
  const valores = { ...dados, senha: "" };
  if (TERMOS_PUBLICADOS && form.get("termos") == null) return { erro: "Marque que aceita os Termos de Uso e a Política de Privacidade.", valores };
  const r = await cadastrarProfessorDoEstudio(dados, texto("codigo"));
  if (!r.ok) return { erro: r.erro, valores };
  if (!r.logado) return { enviadoPara: dados.email.trim() };
  redirect(r.estudio ? `/agenda/estudio/${r.estudio}` : "/agenda");
}

/**
 * Cadastro da conta EMPRESARIAL (estúdio ou academia de rede). No banco é um personal (a
 * equipe do estúdio aponta para personais), do tipo "empresa". Espera a aprovação da equipe
 * (decisão 128); depois, abre na coordenação e cria o estúdio com os dados guardados aqui.
 */
export async function cadastrarEmpresa(dados: DadosCadastroEmpresa): Promise<RespostaCadastro> {
  const problemas = problemasDoCadastroEmpresa(dados);
  if (problemas.length > 0) return { ok: false, erro: frase(problemas) };

  const supabase = await criarClienteSupabase();
  const { data, error } = await supabase.auth.signUp({
    email: dados.email.trim(),
    password: dados.senha,
    options: {
      emailRedirectTo: `${await origemDoSite()}/auth/confirmar?voltar=/estudio`,
      data: {
        tipo_conta: "personal",
        conta: "empresa",
        // O estúdio é criado depois da aprovação, com estes dados.
        estudio_nome: dados.nomeEstudio.trim(),
        estudio_tipo: dados.tipo,
        estudio_funcionamento: dados.funcionamento,
        estudio_transito_livre: dados.transitoLivre !== false,
        termos_versao: TERMOS_PUBLICADOS ? VERSAO_TERMOS : undefined,
        nome_completo: dados.nomeCompleto.trim(),
        whatsapp: soDigitos(dados.whatsapp),
        termo_confidencialidade: VERSAO_TERMO_CONFIDENCIALIDADE,
      },
    },
  });
  return error ? { ok: false, erro: traduzirErro(error.message) } : { ok: true, logado: data.session != null };
}

/** A conta logada é empresarial (estúdio ou academia)? */
export async function souContaEmpresa(): Promise<boolean> {
  const supabase = await criarClienteSupabase();
  const { data } = await supabase.auth.getClaims();
  return data?.claims?.user_metadata?.conta === "empresa";
}

/** Nome e tipo informados no cadastro empresarial (para criar o estúdio depois da aprovação). */
export async function estudioDoCadastro(): Promise<{ nome: string; tipo: "estudio" | "academia"; funcionamento?: Funcionamento; transitoLivre?: boolean } | null> {
  const supabase = await criarClienteSupabase();
  const { data } = await supabase.auth.getClaims();
  const m = data?.claims?.user_metadata;
  if (m?.conta !== "empresa" || typeof m.estudio_nome !== "string") return null;
  return {
    nome: m.estudio_nome,
    tipo: m.estudio_tipo === "academia" ? "academia" : "estudio",
    funcionamento: typeof m.estudio_funcionamento === "object" && m.estudio_funcionamento ? (m.estudio_funcionamento as Funcionamento) : undefined,
    transitoLivre: m.estudio_transito_livre !== false,
  };
}

export type TipoConta = "personal" | "aluno";

/** Que tipo de conta está logada (ou null). Usado para levar cada um para a sua área. */
export async function tipoDaConta(): Promise<TipoConta | null> {
  const { supabase, id } = await usuarioAtual();
  if (!id) return null;
  const { data } = await supabase.rpc("tipo_da_conta");
  return data === "personal" || data === "aluno" ? data : null;
}

/**
 * Decisão 128: cadastro de personal, estúdio ou academia que ainda não virou conta.
 * null: ninguém logado, ou não há cadastro esperando (aluno ou conta já aprovada).
 */
export async function situacaoDoCadastro(): Promise<"pendente" | "recusado" | null> {
  const { supabase, id } = await usuarioAtual();
  if (!id) return null;
  const { data } = await supabase.rpc("situacao_do_cadastro");
  return data === "pendente" || data === "recusado" ? data : null;
}

export async function entrar(
  email: string,
  senha: string,
): Promise<{ ok: true; tipo: TipoConta | null; destino: string } | { ok: false; erro: string }> {
  if (typeof email !== "string" || typeof senha !== "string" || !email.trim() || !senha)
    return { ok: false, erro: "Preencha e-mail e senha." };
  const supabase = await criarClienteSupabase();
  const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: senha });
  if (error) return { ok: false, erro: traduzirErro(error.message) };
  const [{ data }, { data: equipe }, { data: claims }, { data: espera }] = await Promise.all([
    supabase.rpc("tipo_da_conta"),
    supabase.rpc("sou_da_equipe"),
    supabase.auth.getClaims(),
    supabase.rpc("situacao_do_cadastro"),
  ]);
  const tipo = data === "personal" || data === "aluno" ? data : null;
  // Para onde cada conta vai depois de entrar: a da equipe abre no painel da beta e a
  // empresarial, na coordenação do estúdio.
  const empresa = claims?.claims?.user_metadata?.conta === "empresa";
  const destino = equipe === true ? "/equipe" : espera ? "/aguardando" : empresa ? "/estudio" : tipo === "personal" ? "/agenda" : "/aluno";
  return { ok: true, tipo, destino };
}

export async function sair(): Promise<void> {
  const supabase = await criarClienteSupabase();
  await supabase.auth.signOut();
  redirect("/");
}

/**
 * Esqueci minha senha: envia o link para criar uma nova. Por segurança, a resposta é a mesma
 * com ou sem conta nesse e-mail. O modelo do e-mail no Supabase usa token_hash, para o link
 * abrir em qualquer navegador (no iPhone, o app instalado e o Safari não dividem a sessão).
 */
export async function pedirNovaSenha(email: string): Promise<Resposta> {
  const endereco = typeof email === "string" ? email.trim() : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(endereco)) return { ok: false, erro: "Informe um e-mail válido." };
  const supabase = await criarClienteSupabase();
  const { error } = await supabase.auth.resetPasswordForEmail(endereco, {
    redirectTo: `${await origemDoSite()}/auth/confirmar?voltar=/nova-senha`,
  });
  return error ? { ok: false, erro: traduzirErro(error.message) } : { ok: true };
}

/**
 * Reenvia o e-mail de confirmação do cadastro (o primeiro às vezes não chega, ou o Hotmail segura).
 * O Supabase só deixa pedir de novo depois de cerca de 1 minuto.
 */
export async function reenviarConfirmacao(email: string, voltar?: string): Promise<Resposta> {
  const endereco = typeof email === "string" ? email.trim() : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(endereco)) return { ok: false, erro: "Informe um e-mail válido." };
  const supabase = await criarClienteSupabase();
  const { error } = await supabase.auth.resend({
    type: "signup",
    email: endereco,
    options: { emailRedirectTo: `${await origemDoSite()}/auth/confirmar?voltar=${encodeURIComponent(destinoSeguro(voltar))}` },
  });
  if (!error) return { ok: true };
  const m = error.message.toLowerCase();
  if (m.includes("security purposes") || m.includes("rate limit") || m.includes("too many"))
    return { ok: false, erro: "Espere um minuto e peça de novo." };
  return { ok: false, erro: traduzirErro(error.message) };
}

/** Grava a senha nova de quem abriu o link do e-mail. */
export async function definirNovaSenha(senha: string): Promise<Resposta> {
  if (typeof senha !== "string" || senha.length < 8) return { ok: false, erro: "Use pelo menos 8 caracteres." };
  if (senha.length > 72) return { ok: false, erro: "Use uma senha com até 72 caracteres." };
  const { supabase, id } = await usuarioAtual();
  if (!id) return { ok: false, erro: "Este link venceu. Peça outro em Esqueci minha senha." };
  const { error } = await supabase.auth.updateUser({ password: senha });
  if (error?.message.toLowerCase().includes("different"))
    return { ok: false, erro: "A senha nova precisa ser diferente da anterior." };
  return error ? { ok: false, erro: traduzirErro(error.message) } : { ok: true };
}

/** Troca de e-mail: só vale depois de confirmar pelo link enviado ("Secure email change"). */
export async function trocarEmail(novoEmail: string): Promise<Resposta> {
  const { supabase, id, email } = await usuarioAtual();
  if (!id) return { ok: false, erro: "Entre na sua conta de novo." };
  const novo = typeof novoEmail === "string" ? novoEmail.trim() : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(novo)) return { ok: false, erro: "Informe um e-mail válido." };
  if (novo.toLowerCase() === email.toLowerCase()) return { ok: false, erro: "Esse já é o seu e-mail." };

  const { error } = await supabase.auth.updateUser(
    { email: novo },
    { emailRedirectTo: `${await origemDoSite()}/auth/confirmar?voltar=/perfil` },
  );
  return error ? { ok: false, erro: traduzirErro(error.message) } : { ok: true };
}

/**
 * Exclui a conta de quem está logado (aluno ou personal), depois de conferir a senha
 * de novo, para ninguém apagar a conta de outra pessoa com o celular dela aberto.
 * O banco apaga em cascata tudo o que é da conta (função excluir_minha_conta).
 */
export async function excluirConta(senha: string): Promise<Resposta> {
  const { supabase, id, email } = await usuarioAtual();
  if (!id) return { ok: false, erro: "Entre na sua conta de novo." };
  if (typeof senha !== "string" || !senha) return { ok: false, erro: "Digite sua senha para confirmar." };

  const conferencia = await supabase.auth.signInWithPassword({ email, password: senha });
  if (conferencia.error) return { ok: false, erro: "Senha incorreta." };

  const { error } = await supabase.rpc("excluir_minha_conta");
  if (error) return { ok: false, erro: "Não foi possível excluir a conta agora. Tente de novo." };

  // Confere no servidor de login que a conta sumiu mesmo antes de dizer que deu certo.
  const depois = await supabase.auth.getUser();
  if (depois.data.user?.id === id) return { ok: false, erro: "Não foi possível excluir a conta agora. Tente de novo." };

  await supabase.auth.signOut();
  return { ok: true };
}
