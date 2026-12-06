// Fictitious test accounts for `npm run teste` only (browser-only backend, never in a production build).
// They exist only in the browser that runs the test mode. Change them here; "Reiniciar contas de teste" reloads them.
import type { Plano } from "../conta";

export const CONTAS_TESTE: { email: string; senha: string; nome: string; papel: Plano; ativo: Plano; admin?: boolean }[] = [
  { email: "produtor@teste.local", senha: "semente-produtor-26", nome: "Paulo Produtor (teste)", papel: "produtor", ativo: "produtor" },
  { email: "agronomo@teste.local", senha: "semente-agronomo-26", nome: "Ana Agrônoma (teste)", papel: "agronomo", ativo: "agronomo" },
  { email: "analista@teste.local", senha: "semente-analista-26", nome: "Lia Analista (teste)", papel: "analista", ativo: "analista" },
  { email: "admin@teste.local", senha: "semente-admin-26", nome: "Admin (teste)", papel: "produtor", ativo: "produtor", admin: true },
];
