import { useEffect, useState } from "react";
import { Link } from "react-router";
import { Barra } from "../componentes/Barra";
import { Pacote } from "../componentes/Pacote";
import { Rodape } from "../componentes/Rodape";
import { carregarResumo, REGIOES, type Resumo } from "../dados";
import { PLANOS } from "../planos";
import "./inicio.css";

const guardado = (k: string, padrao: string) => localStorage.getItem(`ps.${k}`) ?? padrao;

export default function Inicio() {
  const [dados, setDados] = useState<Resumo | null>(null);
  const [erro, setErro] = useState(false);
  const [produto, setProduto] = useState(() => guardado("produto", "CENOURA"));
  const [regiao, setRegiao] = useState(() => guardado("regiao", Object.keys(REGIOES)[0]));
  const [mercado, setMercado] = useState(() => guardado("mercado", REGIOES[guardado("regiao", Object.keys(REGIOES)[0])]));

  useEffect(() => { carregarResumo().then(setDados).catch(() => setErro(true)); }, []);
  useEffect(() => {
    localStorage.setItem("ps.produto", produto); localStorage.setItem("ps.regiao", regiao); localStorage.setItem("ps.mercado", mercado);
  }, [produto, regiao, mercado]);

  const cultura = dados?.culturas.find((c) => c.produto === produto) ?? dados?.culturas[0];
  // keep the chosen market only if this crop has it
  const mercadoOk = cultura && (cultura.precos[mercado] ? mercado : cultura.precos[REGIOES[regiao]] ? REGIOES[regiao] : Object.keys(cultura.precos)[0]);
  const regiaoOk = cultura && (cultura.calendarios[regiao] ? regiao : Object.keys(cultura.calendarios)[0]);

  return (<>
    <Barra />
    <main className="pagina inicio">
      <section className="inicio-frente" aria-label="Sua cultura hoje">
        <p className="inicio-tese">Quando plantar e quando vender, com o preço real das Ceasas.</p>
        {erro ? (
          <div className="folha"><p className="erro">Não foi possível carregar os preços. Confira a internet e recarregue a página.</p></div>
        ) : !dados || !cultura ? (
          <div className="pacote pacote-carregando" aria-busy="true" aria-label="Carregando preços"><span /><span /><span /></div>
        ) : (
          <Pacote culturas={dados.culturas} cultura={cultura} regiao={regiaoOk!} mercado={mercadoOk!} ultimoMes={dados.ultimo_mes}
            aoEscolher={setProduto} aoMercado={setMercado}
            aoRegiao={(r) => { setRegiao(r); if (REGIOES[r]) setMercado(REGIOES[r]); }} />
        )}
      </section>
      <div className="inicio-acao">
        <Link to="/cadastro" className="botao claro largo">Criar conta grátis</Link>
        <p>Já tem conta? <Link to="/entrar">Entrar</Link></p>
      </div>

      <section className="verso" aria-labelledby="modo-de-usar">
        <h2 id="modo-de-usar">Modo de usar</h2>
        <ol className="passos">
          <li><b>Escolha a cultura e a região.</b> O pacote mostra o último preço e a época do ano.</li>
          <li><b>Veja o calendário.</b> Laranja forte é quando o preço costuma subir; a faixa verde é a época de plantio.</li>
          <li><b>Crie a conta grátis</b> para receber o resumo da sua cultura e os alertas de clima.</li>
        </ol>

        <h2 id="planos">Planos</h2>
        <table className="tabela-planos" aria-describedby="planos">
          <tbody>
            {PLANOS.map((p) => (
              <tr key={p.id}>
                <th scope="row">
                  <span className="plano-nome">{p.nome}</span>
                  <span className="plano-preco">{p.preco ? `R$ ${p.preco}/mês` : "Grátis"}</span>
                </th>
                <td>
                  <p className="plano-para">{p.para}</p>
                  <ul>{p.inclui.map((i) => <li key={i}>{i}</li>)}</ul>
                  <Link to={`/cadastro?plano=${p.id}`} className="plano-link">
                    {p.preco ? `Assinar ${p.nome}` : "Começar grátis"}
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="verso-nota">Planos pagos por Pix. A conta funciona como Produtor até o pagamento ser confirmado.</p>
      </section>
    </main>
    <Rodape atualizado={dados?.atualizado_em} />
  </>);
}
