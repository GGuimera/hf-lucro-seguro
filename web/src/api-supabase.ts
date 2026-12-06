import { createClient } from "@supabase/supabase-js";
import type { Api, Sessao } from "./api";
import type { Perfil } from "./conta";

const sb = createClient(import.meta.env.VITE_SUPABASE_URL as string, import.meta.env.VITE_SUPABASE_ANON_KEY as string);
const volta = `${location.origin}${import.meta.env.BASE_URL}#/conta`;
const sessao = (s: { user: { id: string; email?: string } } | null): Sessao | null => (s ? { id: s.user.id, email: s.user.email ?? "" } : null);

function traduzir(msg: string) {
  if (/already registered|already exists/i.test(msg)) return "Este e-mail já tem conta. Entre ou recupere a senha.";
  if (/confirm/i.test(msg)) return "Confirme o e-mail antes de entrar: abra o link que enviamos.";
  if (/invalid login/i.test(msg)) return "E-mail ou senha não conferem.";
  if (/password/i.test(msg)) return "A senha precisa de pelo menos 8 caracteres.";
  if (/email/i.test(msg)) return "Confira o e-mail: parece incompleto.";
  return "Não deu agora. Tente de novo em alguns minutos.";
}
const res = (error: { message: string } | null) => (error ? { erro: traduzir(error.message) } : {});

export const apiSupabase: Api = {
  modo: "supabase",
  sessao: async () => sessao((await sb.auth.getSession()).data.session),
  ouvir(cb) {
    const { data } = sb.auth.onAuthStateChange((_e, s) => cb(sessao(s)));
    return () => data.subscription.unsubscribe();
  },
  async cadastrar({ email, senha, nome, papel, uf }) {
    const { data, error } = await sb.auth.signUp({ email, password: senha,
      options: { data: { nome, papel, uf, consentimento: "true" }, emailRedirectTo: volta } });
    return error ? res(error) : { confirmar: !data.session };
  },
  entrar: async (email, senha) => res((await sb.auth.signInWithPassword({ email, password: senha })).error),
  sair: async () => { await sb.auth.signOut(); },
  recuperar: async (email) => res((await sb.auth.resetPasswordForEmail(email, { redirectTo: volta })).error),
  trocarSenha: async (senha) => res((await sb.auth.updateUser({ password: senha })).error),
  perfil: async (id) => ((await sb.from("perfis").select("*").eq("id", id).maybeSingle()).data as Perfil) ?? null,
  ehAdmin: async (id) => !!(await sb.from("admins").select("user_id").eq("user_id", id).maybeSingle()).data,
  pedirPlano: async (id, plano) => res((await sb.from("perfis").update({ plano_pedido: plano }).eq("id", id)).error),
  async listar() {
    const { data, error } = await sb.from("perfis").select("*").order("criado_em", { ascending: false });
    return error ? { erro: "Não deu para ler as contas." } : { dados: data as Perfil[] };
  },
  ativar: async (uid, plano, ate) => res((await sb.rpc("ativar_plano", { uid, plano, ate })).error),
  async baixarPago(caminho) {
    const { data, error } = await sb.storage.from("pago").download(caminho);
    if (error || !data) return { erro: "Não deu para abrir os dados do seu plano. Confira se o plano está ativo." };
    return { dados: JSON.parse(await data.text()) };
  },
};
