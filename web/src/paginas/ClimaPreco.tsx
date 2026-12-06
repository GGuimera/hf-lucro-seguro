import { lazy, Suspense, useState } from "react";
import { Barra } from "../componentes/Barra";
import { Bloqueio, usePago } from "../componentes/Pago";
import { Rodape } from "../componentes/Rodape";
import { acaso, n2, pct, type Teste } from "../analista";
import { mesCurto, mesesDe } from "../dados";
import "./precos.css";
import "./noticias.css"; // .aviso-causa
import "./confiabilidade.css"; // .secao, .conferencias
import "./agro.css"; // .tabela-rolavel, .panorama
import "./analista.css";
import "../componentes/grafico.css";

const graficos = () => import("../componentes/GraficosAnalista");
const BarrasTempo = lazy(() => graficos().then((m) => ({ default: m.BarrasTempo })));
const Dispersao = lazy(() => graficos().then((m) => ({ default: m.Dispersao })));

// Shape of analista/clima_preco.json (coleta/exportar_web.py, exportar_clima_preco)
type TesteClima = Teste & { produto: string; variavel: string };
type Serie = { inicio: string; valores: (number | null)[] } | null;
type Dados = { variaveis: Record<string, string>; defasagens: Record<string, string>; testes: TesteClima[];
  culturas: Record<string, { nome: string; onde: string; pesos: string; clima: Record<string, Serie>; preco: Record<string, Serie> }> };

const mapa = (s: Serie) => new Map(s ? mesesDe(s.inicio, s.valores).filter((p) => p.v != null).map((p) => [p.mes, p.v as number]) : []);
const QUANDO: Record<string, string> = { chuva: "chove acima do normal", geada: "há mais dias de geada que o normal", calor: "há mais dias de calor forte que o normal" };

export default function ClimaPreco() {
  const { estado, dados: D, erro } = usePago<Dados>("analista/clima_preco.json", "analista");
  const [prod, setProd] = useState("CENOURA");
  const [vari, setVari] = useState<string | null>(null);
  const [k, setK] = useState(1);

  const T = D?.testes ?? [];
  const fortes = T.filter((t) => t.p < 0.05).length, aprovados = T.filter((t) => t.q != null && t.q < 0.1);
  const nome = (p: string) => D?.culturas[p]?.nome ?? p;
  const grupos = new Map<string, TesteClima[]>();
  for (const t of T) grupos.set(`${t.produto}|${t.variavel}`, [...(grupos.get(`${t.produto}|${t.variavel}`) ?? []), t]);
  const sinais = [...grupos.values()].filter((g) => g.length === 3 && new Set(g.map((t) => Math.sign(t.rho))).size === 1 && g.some((t) => t.p < 0.05))
    .map((g) => g.reduce((a, b) => (b.p < a.p ? b : a)));
  const prods = [...new Set(T.map((t) => t.produto))].sort((a, b) => nome(a).localeCompare(nome(b)));
  const p = prods.includes(prod) ? prod : prods[0];
  const varsOk = D ? Object.keys(D.variaveis).filter((v) => T.some((t) => t.produto === p && t.variavel === v)) : [];
  const v = vari && varsOk.includes(vari) ? vari : varsOk[0];
  const C = D?.culturas[p];
  const linha = T.find((t) => t.produto === p && t.variavel === v && t.k === k);
  const xs = C ? mapa(C.clima[v]) : new Map(), ys = C ? mapa(C.preco[String(k)]) : new Map();
  const comum = [...xs.keys()].filter((m) => ys.has(m)).sort();
  const unid = v === "chuva" ? "desvios" : "dias";

  return (<>
    <Barra />
    <main className="pagina precos confiabilidade analista">
      <section className="folha larga" aria-labelledby="titulo">
        <h1 id="titulo">O clima nos polos explica o preço?</h1>
        <p className="precos-tese">Todo mundo diz que chuva, geada e calor nas regiões produtoras mexem no preço da Ceasa. Aqui isso é testado com os números: o que os dados confirmam, o que é só sinal e o que pode ser acaso.</p>
        {estado !== "ok" || !D || !C ? <Bloqueio estado={estado} erro={erro} plano="analista" /> : (<>
          <details className="grafico-tabela">
            <summary>Como o teste funciona (em 4 passos)</summary>
            <ol className="fontes">
              <li>Clima de cada mês nos polos da cultura: chuva acima ou abaixo do normal daquele mês, dias de geada e de calor forte a mais ou a menos. Cada polo pesa pela parte que tem na produção do Brasil.</li>
              <li>Preço sem o efeito da época: quanto ficou acima ou abaixo da média dos 3 meses anteriores, no mesmo mês do clima, 1 mês depois e 2 meses depois.</li>
              <li>Prova contra o acaso: a correlação (de −1 a +1) é comparada com a que aparece quando o preço é ligado ao clima de outros meses, que não podem ter causado aquele preço.</li>
              <li>Correção para muitos testes: algumas combinações dão "forte" por sorte; a correção (Benjamini-Hochberg) só aprova o que continua forte mesmo assim.</li>
            </ol>
          </details>

          <h2 className="secao">1. O veredito, sem enfeite</h2>
          <dl className="numeros">
            <div><dt>Combinações testadas</dt><dd>{T.length}</dd><span>{prods.length} culturas × clima × 3 defasagens</span></div>
            <div><dt>Deram "forte"</dt><dd>{fortes}</dd><span>chance de acaso menor que 5%; por puro acaso seriam uns {Math.round(0.05 * T.length)}</span></div>
            <div><dt>Aprovados depois da correção</dt><dd>{aprovados.length}</dd><span>relações que se sustentam com segurança</span></div>
          </dl>
          {!aprovados.length ? <p className="aviso-causa"><b>Conclusão honesta:</b> com os dados de hoje, não dá para afirmar que o clima do mês nos polos antecipa o preço na Ceasa. Isso não quer dizer que o clima não importa: os dados ainda são curtos demais para separar o efeito do clima do sobe-e-desce normal (a maioria das culturas só tem uns 40 meses de preço). Use os alertas de clima como informação, não como previsão de preço.</p>
            : <p className="aviso-causa"><b>Aprovadas mesmo depois da correção:</b> {aprovados.map((t) => `${nome(t.produto)} × ${D.variaveis[t.variavel].toLowerCase()} (${D.defasagens[t.k]})`).join("; ")}.</p>}
          {sinais.length > 0 && (<>
            <h3>Sinais para acompanhar</h3>
            <p className="grafico-nota">Mesma direção nas 3 defasagens e pelo menos um teste forte. Ainda não é prova.</p>
            <ul className="fontes">{sinais.map((m) => (
              <li key={`${m.produto}${m.variavel}`}><b>{nome(m.produto)}</b>: quando {QUANDO[m.variavel]} nos polos, o preço {m.rho > 0 ? "sobe" : "cai"} {D.defasagens[m.k]}. Nos meses mais extremos (15% mais altos, {m.ext_n} meses) o preço variou <b>{pct(m.ext)}</b>, contra <b>{pct(m.resto)}</b> nos demais. Chance de acaso: {acaso(m.p)}; depois da correção: {acaso(m.q)}.</li>))}</ul>
          </>)}

          <h2 className="secao">2. Uma cultura em detalhe</h2>
          <div className="precos-escolha tres">
            <label>Cultura<select value={p} onChange={(e) => setProd(e.target.value)}>{prods.map((x) => <option key={x} value={x}>{nome(x)}</option>)}</select></label>
            <label>Clima<select value={v} onChange={(e) => setVari(e.target.value)}>{varsOk.map((x) => <option key={x} value={x}>{D.variaveis[x]}</option>)}</select></label>
            <label>Efeito no preço<select value={k} onChange={(e) => setK(Number(e.target.value))}>{Object.entries(D.defasagens).map(([x, t]) => <option key={x} value={x}>{t}</option>)}</select></label>
          </div>
          <p className="grafico-nota">Preço: {C.onde}. Clima: {C.pesos}.</p>
          {comum.length < 24 || !linha ? <p className="grafico-vazio">Poucos meses com clima e preço ao mesmo tempo para testar esta combinação.</p> : (<>
            <dl className="numeros">
              <div><dt>Meses comparados</dt><dd>{linha.n}</dd><span>{mesCurto(linha.ini)} a {mesCurto(linha.fim)}</span></div>
              <div><dt>Correlação</dt><dd>{n2(linha.rho)}</dd><span>de −1 a +1 (0 = nenhuma relação)</span></div>
              <div><dt>Chance de ser acaso</dt><dd>{acaso(linha.p)}</dd><span>depois da correção: {acaso(linha.q)}</span></div>
              <div><dt>Depois dos meses extremos</dt><dd>{pct(linha.ext)}</dd><span>{linha.ext_n} meses; nos demais: {pct(linha.resto)}</span></div>
            </dl>
            <Suspense fallback={<div className="precos-espera" aria-busy="true" />}>
              <figure className="grafico"><figcaption><h3 className="grafico-titulo">{D.variaveis[v]} nos polos, mês a mês</h3>
                <ul className="grafico-legenda"><li><i className="caixa-cor serie-2" />Acima do normal</li><li><i className="caixa-cor serie-1" />Abaixo do normal</li></ul></figcaption>
                <BarrasTempo pts={comum.map((m) => ({ mes: m, v: xs.get(m)! }))} unidade={unid} rotulo={`${D.variaveis[v]} nos polos de ${nome(p)}, mês a mês`} /></figure>
              <figure className="grafico"><figcaption><h3 className="grafico-titulo">Preço {D.defasagens[k]}, sem o efeito da época</h3>
                <p className="grafico-nota">Contra a média dos 3 meses anteriores. Cada barra fica no mês do clima, para comparar com o gráfico de cima.</p></figcaption>
                <BarrasTempo pts={comum.map((m) => ({ mes: m, v: ys.get(m)! * 100 }))} unidade="%" rotulo={`Preço de ${nome(p)} ${D.defasagens[k]}, mês a mês`} /></figure>
              <figure className="grafico"><figcaption><h3 className="grafico-titulo">Cada ponto é um mês</h3>
                <p className="grafico-nota">Se o clima mexesse muito no preço, os pontos formariam uma faixa inclinada; uma nuvem espalhada quer dizer relação fraca. A linha tracejada é a tendência.</p></figcaption>
                <Dispersao pts={comum.map((m) => ({ mes: m, x: xs.get(m)!, y: ys.get(m)! * 100 }))} rotuloX={D.variaveis[v]} unidadeX={unid} /></figure>
            </Suspense>
          </>)}

          <h2 className="secao">3. Todos os testes</h2>
          <div className="tabela-rolavel"><table className="panorama">
            <thead><tr><th scope="col">Cultura</th><th scope="col">Clima</th><th scope="col">Efeito no preço</th><th scope="col">Meses</th><th scope="col">Correlação</th>
              <th scope="col">Chance de acaso</th><th scope="col">Depois da correção</th><th scope="col">Meses extremos → preço</th><th scope="col">Demais meses → preço</th></tr></thead>
            <tbody>{[...T].sort((a, b) => a.p - b.p).map((t) => (
              <tr key={`${t.produto}${t.variavel}${t.k}`}><th scope="row">{nome(t.produto)}</th><td>{D.variaveis[t.variavel]}</td><td>{D.defasagens[t.k]}</td><td>{t.n}</td>
                <td>{n2(t.rho)}</td><td>{acaso(t.p)}</td><td>{acaso(t.q)}</td><td>{pct(t.ext)}</td><td>{pct(t.resto)}</td></tr>))}</tbody>
          </table></div>

          <h2 className="secao">4. Limites desta prova</h2>
          <ul className="fontes">
            <li>Preço curto: fora alho, cenoura e cebola (planilha de BH desde 2017), o preço vem da média do Brasil, com uns 40 meses. É pouco para separar clima do sobe-e-desce normal.</li>
            <li>Mês inteiro: uma chuva de granizo de um dia some no total do mês. A próxima melhoria é testar por semana.</li>
            <li>Irrigação e importação: quase todo hortifrúti é irrigado (a seca pesa menos) e o alho também depende da importação, que o clima daqui não explica.</li>
            <li>Um ponto por polo: o clima é do ponto de referência; dentro do polo há variação (altitude, baixadas).</li>
            <li>Correlação não é causa: mesmo uma relação aprovada mostra que as coisas andam juntas, não que uma causa a outra.</li>
          </ul>
        </>)}
      </section>
    </main>
    <Rodape />
  </>);
}
