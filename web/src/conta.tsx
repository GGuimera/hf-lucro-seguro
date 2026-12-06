import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { api, type Api, type Sessao } from "./api";

export type Plano = "produtor" | "agronomo" | "analista";
export type Perfil = {
  id: string; nome: string; papel: Plano; uf: string | null; plano_ativo: Plano; plano_pedido: Plano;
  pago_ate: string | null; criado_em: string;
};

type Conta = {
  pronto: boolean; api: Api | null; sessao: Sessao | null; perfil: Perfil | null; admin: boolean;
  plano: Plano; recarregar: () => Promise<void>;
};
const Ctx = createContext<Conta>({ pronto: false, api: null, sessao: null, perfil: null, admin: false, plano: "produtor", recarregar: async () => {} });
export const useConta = () => useContext(Ctx);

/** Effective plan, mirroring plano_efetivo() in schema.sql: an expired paid plan counts as produtor. */
export function planoEfetivo(p: Perfil | null): Plano {
  if (!p || p.plano_ativo === "produtor") return "produtor";
  return p.pago_ate && p.pago_ate >= new Date().toISOString().slice(0, 10) ? p.plano_ativo : "produtor";
}

export function ProvedorConta({ children }: { children: ReactNode }) {
  const [a, setA] = useState<Api | null>(null);
  const [sessao, setSessao] = useState<Sessao | null>(null);
  const [perfil, setPerfil] = useState<Perfil | null>(null);
  const [admin, setAdmin] = useState(false);
  const [pronto, setPronto] = useState(false);

  async function carregar(x: Api, s: Sessao | null) {
    setSessao(s);
    const [p, ad] = s ? await Promise.all([x.perfil(s.id), x.ehAdmin(s.id)]) : [null, false];
    setPerfil(p); setAdmin(ad); setPronto(true);
  }

  useEffect(() => {
    let parar = () => {};
    api.then(async (x) => {
      setA(x);
      await carregar(x, await x.sessao());
      parar = x.ouvir((s) => { void carregar(x, s); });
    });
    return () => parar();
  }, []);

  const valor: Conta = { pronto, api: a, sessao, perfil, admin, plano: planoEfetivo(perfil),
    recarregar: async () => { if (a) await carregar(a, await a.sessao()); } };
  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>;
}
