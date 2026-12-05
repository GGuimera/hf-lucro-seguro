import type { Plano } from "./conta";

export const PLANOS: { id: Plano; nome: string; preco: number; para: string; inclui: string[] }[] = [
  { id: "produtor", nome: "Produtor", preco: 0, para: "Para quem planta e vende",
    inclui: ["Resumo da sua cultura e região", "Preços das Ceasas", "Alertas de clima", "Notícias que mexem no preço"] },
  { id: "agronomo", nome: "Agrônomo", preco: 100, para: "Para quem orienta produtores",
    inclui: ["Tudo do Produtor", "O que plantar agora", "Dá para confiar? (provas)", "Forragem hidropônica", "Commodities e artigos científicos"] },
  { id: "analista", nome: "Analista", preco: 250, para: "Para quem estuda o mercado",
    inclui: ["Tudo do Agrônomo", "Modelo preditivo por cultura", "Análises avançadas", "Fatores de mercado e clima × preço", "Todas as ferramentas futuras"] },
];

const NIVEL: Record<Plano, number> = { produtor: 0, agronomo: 1, analista: 2 };
export const podeVer = (tem: Plano, precisa: Plano) => NIVEL[tem] >= NIVEL[precisa];
