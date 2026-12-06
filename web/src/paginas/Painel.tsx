import { Link, Navigate } from "react-router";
import { Barra } from "../componentes/Barra";
import { useConta, type Plano } from "../conta";
import { PLANOS, podeVer } from "../planos";
import "./formulario.css";

// Every tool and the plan that unlocks it. `rota` = rebuilt on the new site; `pagina` = still served by the Streamlit app.
const FERRAMENTAS: { nome: string; pergunta: string; plano: Plano; rota?: string; pagina?: string }[] = [
  { nome: "Resumo da sua cultura", pergunta: "Preço, época e calendário de plantio", plano: "produtor", rota: "/" },
  { nome: "Preços das Ceasas", pergunta: "Quanto está pagando em cada Ceasa?", plano: "produtor", rota: "/precos" },
  { nome: "Alertas de clima", pergunta: "Vem chuva, geada ou calor no meu polo?", plano: "produtor", rota: "/clima" },
  { nome: "Notícias × preços", pergunta: "O que mexeu no preço?", plano: "produtor", rota: "/noticias" },
  { nome: "O que plantar agora", pergunta: "Qual cultura dá mais lucro por hectare?", plano: "agronomo", rota: "/plantar" },
  { nome: "Dá para confiar?", pergunta: "Quanto as previsões acertaram no passado?", plano: "agronomo", rota: "/confiabilidade" },
  { nome: "Forragem hidropônica", pergunta: "Vale a pena produzir forragem?", plano: "agronomo", rota: "/forragem" },
  { nome: "Commodities", pergunta: "Grãos, café, boi e adubo", plano: "agronomo", rota: "/agro" },
  { nome: "Artigos científicos", pergunta: "O que a pesquisa diz de cada cultura", plano: "agronomo", rota: "/artigos" },
  { nome: "Análise por cultura", pergunta: "O modelo preditivo completo", plano: "analista", rota: "/analise" },
  { nome: "Análises avançadas", pergunta: "Comparações e probabilidade de preço", plano: "analista", rota: "/analises" },
  { nome: "Fatores de mercado", pergunta: "Câmbio, inflação e El Niño explicam o preço?", plano: "analista", rota: "/fatores" },
  { nome: "Clima × preço", pergunta: "O clima explica o preço?", plano: "analista", rota: "/clima-preco" },
];
// Local test: Streamlit runs on this PC with PRECO_SEGURO_TESTE=1 and trusts ?plano=. The live app ignores it.
const TESTE = import.meta.env.MODE === "teste";
const STREAMLIT = TESTE ? "http://localhost:8501" : "https://hf-lucro-seguro.streamlit.app";
const nomePlano = (id: Plano) => PLANOS.find((p) => p.id === id)!.nome;

export default function Painel() {
  const { pronto, sessao, perfil, plano } = useConta();
  if (pronto && !sessao) return <Navigate to="/entrar" replace />;
  if (!pronto || !perfil) return (<><Barra /><main className="pagina formulario"><section className="folha" aria-busy="true"><p>Carregando seu painel…</p></section></main></>);
  const liberadas = FERRAMENTAS.filter((f) => podeVer(plano, f.plano)).length;

  return (<>
    <Barra />
    <main className="pagina formulario">
      <section className="folha larga" aria-labelledby="titulo">
        <h1 id="titulo">Olá, {perfil.nome.split(" ")[0] || "produtor"}</h1>
        <p>Plano <b>{nomePlano(plano)}</b>: {liberadas} de {FERRAMENTAS.length} ferramentas liberadas.</p>
        <table className="ferramentas">
          <tbody>{FERRAMENTAS.map((f) => {
            const ok = podeVer(plano, f.plano);
            return (
              <tr key={f.nome} className={ok ? undefined : "bloqueada"}>
                <th scope="row">{f.nome}<span>{f.pergunta}</span></th>
                <td>
                  {!ok ? <Link to="/conta">Plano {nomePlano(f.plano)}</Link>
                    : f.rota ? <Link to={f.rota}>Abrir</Link>
                    : f.pagina ? <a href={`${STREAMLIT}/${f.pagina}${TESTE ? `?plano=${plano}` : ""}`} target="_blank" rel="noopener">Abrir</a>
                    : <span className="em-breve">Liberado; chega na próxima etapa</span>}
                </td>
              </tr>);
          })}</tbody>
        </table>
      </section>
    </main>
  </>);
}
