// Account operations used by the pages. Two backends with the same shape:
// Supabase (real site) and a browser-only test backend (`npm run teste`, never in a production build).
import type { Perfil, Plano } from "./conta";

export type Sessao = { id: string; email: string };
export type Resultado = { erro?: string };
export type Api = {
  modo: "supabase" | "teste" | "desligado";
  sessao(): Promise<Sessao | null>;
  ouvir(cb: (s: Sessao | null) => void): () => void;
  cadastrar(d: { email: string; senha: string; nome: string; papel: Plano; uf: string }): Promise<Resultado & { confirmar?: boolean }>;
  entrar(email: string, senha: string): Promise<Resultado>;
  sair(): Promise<void>;
  recuperar(email: string): Promise<Resultado>;
  trocarSenha(senha: string): Promise<Resultado>;
  perfil(id: string): Promise<Perfil | null>;
  ehAdmin(id: string): Promise<boolean>;
  pedirPlano(id: string, plano: Plano): Promise<Resultado>;
  listar(): Promise<Resultado & { dados?: Perfil[] }>;
  ativar(id: string, plano: Plano, ate: string): Promise<Resultado>;
  /** Paid-plan file ("agronomo/plantar.json"); the backend checks the plan: storage rules on the real site. */
  baixarPago(caminho: string): Promise<Resultado & { dados?: unknown }>;
  reiniciar?: () => void; // test backend only
};

const desligado: Api = {
  modo: "desligado",
  sessao: async () => null, ouvir: () => () => {},
  cadastrar: async () => ({ erro: "O cadastro ainda não está ligado." }),
  entrar: async () => ({ erro: "O acesso por conta ainda não está ligado." }),
  sair: async () => {}, recuperar: async () => ({ erro: "Indisponível." }), trocarSenha: async () => ({ erro: "Indisponível." }),
  perfil: async () => null, ehAdmin: async () => false, pedirPlano: async () => ({ erro: "Indisponível." }),
  listar: async () => ({ erro: "Indisponível." }), ativar: async () => ({ erro: "Indisponível." }),
  baixarPago: async () => ({ erro: "O acesso por conta ainda não está ligado." }),
};

async function escolher(): Promise<Api> {
  // MODE is fixed at build time: the test backend and its accounts are dropped from production builds.
  if (import.meta.env.MODE === "teste") return (await import("./teste/api-teste")).apiTeste;
  if (import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY) return (await import("./api-supabase")).apiSupabase;
  return desligado;
}
export const api: Promise<Api> = escolher();
