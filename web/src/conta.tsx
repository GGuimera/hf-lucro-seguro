import { createClient, type Session, type SupabaseClient } from "@supabase/supabase-js";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

// Public values (safe in the browser); they come from segredos/.env as VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY.
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const chave = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
export const supabase: SupabaseClient | null = url && chave ? createClient(url, chave) : null;

export type Plano = "produtor" | "agronomo" | "analista";
export type Perfil = {
  id: string; nome: string; papel: Plano; uf: string | null; plano_ativo: Plano; plano_pedido: Plano;
  pago_ate: string | null; criado_em: string;
};

type Conta = {
  pronto: boolean; sessao: Session | null; perfil: Perfil | null; admin: boolean;
  plano: Plano; recarregar: () => Promise<void>;
};
const Ctx = createContext<Conta>({ pronto: true, sessao: null, perfil: null, admin: false, plano: "produtor", recarregar: async () => {} });
export const useConta = () => useContext(Ctx);

/** Effective plan, mirroring plano_efetivo() in schema.sql: an expired paid plan counts as produtor. */
export function planoEfetivo(p: Perfil | null): Plano {
  if (!p || p.plano_ativo === "produtor") return "produtor";
  return p.pago_ate && p.pago_ate >= new Date().toISOString().slice(0, 10) ? p.plano_ativo : "produtor";
}

export function ProvedorConta({ children }: { children: ReactNode }) {
  const [sessao, setSessao] = useState<Session | null>(null);
  const [perfil, setPerfil] = useState<Perfil | null>(null);
  const [admin, setAdmin] = useState(false);
  const [pronto, setPronto] = useState(!supabase);

  async function carregar(s: Session | null) {
    setSessao(s);
    if (!supabase || !s) { setPerfil(null); setAdmin(false); setPronto(true); return; }
    const [p, a] = await Promise.all([
      supabase.from("perfis").select("*").eq("id", s.user.id).maybeSingle(),
      supabase.from("admins").select("user_id").eq("user_id", s.user.id).maybeSingle(),
    ]);
    setPerfil((p.data as Perfil) ?? null);
    setAdmin(!!a.data);
    setPronto(true);
  }

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => carregar(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => { void carregar(s); });
    return () => data.subscription.unsubscribe();
  }, []);

  const valor: Conta = { pronto, sessao, perfil, admin, plano: planoEfetivo(perfil), recarregar: () => carregar(sessao) };
  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>;
}
