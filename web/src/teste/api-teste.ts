// Browser-only account backend for local tests: same behaviour as the Supabase rules
// (new accounts start as produtor, paid plans wait for the admin, only the admin activates).
import type { Api, Sessao } from "../api";
import type { Perfil, Plano } from "../conta";
import { CONTAS_TESTE } from "./contas";

type Conta = { email: string; senha: string; admin: boolean; perfil: Perfil };
const K_CONTAS = "ps.teste.contas", K_SESSAO = "ps.teste.sessao";
const hoje = () => new Date().toISOString().slice(0, 10);
const em30 = () => new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10);

function semear(): Conta[] {
  return CONTAS_TESTE.map((c, i) => ({
    email: c.email, senha: c.senha, admin: !!c.admin,
    perfil: { id: `teste-${i + 1}`, nome: c.nome, papel: c.papel, uf: "MG", plano_ativo: c.ativo, plano_pedido: c.ativo,
      pago_ate: c.ativo === "produtor" ? null : em30(), criado_em: `${hoje()}T08:00:00Z` },
  }));
}
const ler = (): Conta[] => JSON.parse(localStorage.getItem(K_CONTAS) ?? "null") ?? semear();
const gravar = (c: Conta[]) => localStorage.setItem(K_CONTAS, JSON.stringify(c));
const ouvintes = new Set<(s: Sessao | null) => void>();
const atual = (): Sessao | null => {
  const id = localStorage.getItem(K_SESSAO);
  const c = id ? ler().find((x) => x.perfil.id === id) : undefined;
  return c ? { id: c.perfil.id, email: c.email } : null;
};
const avisar = () => ouvintes.forEach((f) => f(atual()));
const espera = () => new Promise((r) => setTimeout(r, 250)); // feel the loading states

function reiniciarContasTeste() {
  localStorage.removeItem(K_CONTAS); localStorage.removeItem(K_SESSAO); avisar();
}

export const apiTeste: Api = {
  modo: "teste",
  reiniciar: reiniciarContasTeste,
  sessao: async () => atual(),
  ouvir(cb) { ouvintes.add(cb); return () => { ouvintes.delete(cb); }; },
  async cadastrar({ email, senha, nome, papel, uf }) {
    await espera();
    const contas = ler();
    if (contas.some((c) => c.email.toLowerCase() === email.toLowerCase())) return { erro: "Este e-mail já tem conta. Entre ou recupere a senha." };
    if (senha.length < 8) return { erro: "A senha precisa de pelo menos 8 caracteres." };
    const id = `teste-${Date.now()}`;
    contas.push({ email, senha, admin: false, perfil: { id, nome, papel, uf: uf || null, plano_ativo: "produtor", plano_pedido: papel,
      pago_ate: null, criado_em: new Date().toISOString() } });
    gravar(contas); localStorage.setItem(K_SESSAO, id); avisar();
    return { confirmar: false };
  },
  async entrar(email, senha) {
    await espera();
    const c = ler().find((x) => x.email.toLowerCase() === email.toLowerCase() && x.senha === senha);
    if (!c) return { erro: "E-mail ou senha não conferem." };
    localStorage.setItem(K_SESSAO, c.perfil.id); avisar();
    return {};
  },
  async sair() { localStorage.removeItem(K_SESSAO); avisar(); },
  recuperar: async () => ({}),
  async trocarSenha(senha) {
    if (senha.length < 8) return { erro: "A senha precisa de pelo menos 8 caracteres." };
    const s = atual(); const contas = ler(); const c = contas.find((x) => x.perfil.id === s?.id);
    if (c) { c.senha = senha; gravar(contas); }
    return {};
  },
  perfil: async (id) => ler().find((c) => c.perfil.id === id)?.perfil ?? null,
  ehAdmin: async (id) => !!ler().find((c) => c.perfil.id === id)?.admin,
  async pedirPlano(id, plano: Plano) {
    const contas = ler(); const c = contas.find((x) => x.perfil.id === id);
    if (c) { c.perfil.plano_pedido = plano; gravar(contas); }
    return {};
  },
  async listar() {
    const s = atual();
    if (!s || !ler().find((c) => c.perfil.id === s.id)?.admin) return { erro: "Não deu para ler as contas." };
    return { dados: ler().map((c) => c.perfil).sort((a, b) => b.criado_em.localeCompare(a.criado_em)) };
  },
  async baixarPago(caminho) {
    // same rule as the storage policy in supabase/schema.sql: agronomo/ for Agrônomo and Analista, analista/ for Analista
    const c = ler().find((x) => x.perfil.id === atual()?.id);
    const nivel = { produtor: 0, agronomo: 1, analista: 2 }[c?.perfil.plano_ativo ?? "produtor"];
    const precisa = caminho.startsWith("analista/") ? 2 : 1;
    if (!c || nivel < precisa) return { erro: "Seu plano não inclui estes dados." };
    const r = await fetch(`${import.meta.env.BASE_URL}dados-pagos/${caminho}`); // served by the dev server only, never built
    return r.ok ? { dados: await r.json() } : { erro: "Rode coleta/exportar_web.py para gerar os dados pagos." };
  },
  async ativar(id, plano, ate) {
    const s = atual(); const contas = ler();
    if (!contas.find((c) => c.perfil.id === s?.id)?.admin) return { erro: "not allowed" };
    const c = contas.find((x) => x.perfil.id === id);
    if (c) Object.assign(c.perfil, { plano_ativo: plano, plano_pedido: plano, pago_ate: plano === "produtor" ? null : ate });
    gravar(contas); avisar();
    return {};
  },
};
