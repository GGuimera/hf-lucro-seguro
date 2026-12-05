import { brl, MESES, MESES_LONGO, mesCurto, mesesTexto, nivel, ultimoPreco, type Cultura, type Nivel } from "../dados";
import { lazy, Suspense } from "react";
import { Ilustracao } from "./Ilustracao";
import "./pacote.css";

// The chart library is the heaviest part of the site: load it after the packet is on screen.
const GraficoPreco = lazy(() => import("./GraficoPreco").then((m) => ({ default: m.GraficoPreco })));

const PRINCIPAIS = ["CENOURA", "TOMATE", "BATATA", "CEBOLA", "ALHO"];
const NOME_NIVEL: Record<Nivel, string> = { alto: "alto", normal: "normal", baixo: "baixo" };

type Props = {
  culturas: Cultura[]; cultura: Cultura; regiao: string; mercado: string; ultimoMes: string;
  aoEscolher: (produto: string) => void; aoMercado: (m: string) => void; aoRegiao: (r: string) => void;
};

export function Pacote({ culturas, cultura, regiao, mercado, ultimoMes, aoEscolher, aoMercado, aoRegiao }: Props) {
  const hoje = new Date().getMonth();
  const nv = nivel(cultura.indice[hoje]);
  const altos = cultura.indice.flatMap((v, i) => (nivel(v) === "alto" ? [i] : []));
  const cal = cultura.calendarios[regiao] ?? "";
  const plantio = [...cal].flatMap((c, i) => (c === "1" ? [i] : []));
  const preco = ultimoPreco(cultura.precos[mercado], ultimoMes);
  const outras = culturas.filter((c) => !PRINCIPAIS.includes(c.produto));

  return (
    <article className="pacote" aria-labelledby="nome-cultura">
      <div className="pacote-chips" role="group" aria-label="Escolha a cultura">
        {PRINCIPAIS.filter((p) => culturas.some((c) => c.produto === p)).map((p) => (
          <button key={p} type="button" className="chip" aria-pressed={cultura.produto === p} onClick={() => aoEscolher(p)}>
            {culturas.find((c) => c.produto === p)!.nome}
          </button>
        ))}
        <select className="chip chip-select" aria-label="Outras culturas"
          value={PRINCIPAIS.includes(cultura.produto) ? "" : cultura.produto} onChange={(e) => e.target.value && aoEscolher(e.target.value)}>
          <option value="">Outras…</option>
          {outras.map((c) => <option key={c.produto} value={c.produto}>{c.nome}</option>)}
        </select>
      </div>

      <div className="pacote-impressao" key={cultura.produto}>
        <div className="pacote-frente">
          <h1 id="nome-cultura">{cultura.nome}</h1>
          <Ilustracao produto={cultura.produto} className="pacote-desenho" />
        </div>

        {nv && (
          <p className={`veredito veredito-${nv}`}>
            <strong>{MESES_LONGO[hoje]}: época de preço {NOME_NIVEL[nv]}</strong>
            <span>{altos.length ? `Costuma pagar melhor de ${mesesTexto(altos)}.` : "O preço varia pouco ao longo do ano."}</span>
          </p>
        )}

        <dl className="ficha">
          <div>
            <dt>Último preço</dt>
            <dd>
              {preco ? (<>
                <b className="ficha-preco">{brl(preco.valor)}<small>/{preco.unidade}</small></b>
                <span className={preco.antigo ? "antigo" : undefined}>
                  {preco.antigo ? `Sem dado recente: último é de ${mesCurto(preco.mes)}` : `Média de ${mesCurto(preco.mes)}`}
                </span>
              </>) : <span>Sem preço neste mercado</span>}
            </dd>
          </div>
          <div className="ficha-escolha">
            <dt><label htmlFor="mercado">Mercado</label></dt>
            <dd><select id="mercado" className="seletor" value={mercado} onChange={(e) => aoMercado(e.target.value)}>
              {Object.keys(cultura.precos).map((m) => <option key={m}>{m}</option>)}
            </select></dd>
          </div>
          <div className="ficha-escolha">
            <dt><label htmlFor="regiao">Sua região</label></dt>
            <dd><select id="regiao" className="seletor" value={regiao} onChange={(e) => aoRegiao(e.target.value)}>
              {Object.keys(cultura.calendarios).map((r) => <option key={r}>{r}</option>)}
            </select></dd>
          </div>
          <div>
            <dt>Plantio</dt>
            <dd>{plantio.length === 12 ? "O ano todo" : plantio.length ? `De ${mesesTexto(plantio)}` : "Sem calendário para esta região"}</dd>
          </div>
          <div>
            <dt>Confiança</dt>
            <dd>{cultura.confianca}<span>({cultura.anos} anos de preços)</span></dd>
          </div>
        </dl>

        <div className="calendario" role="table" aria-label={`Calendário de ${cultura.nome}`}>
          {MESES.map((m, i) => {
            const n = nivel(cultura.indice[i]);
            return (
              <div role="cell" key={m} className={`mes ${n ? `mes-${n}` : "mes-vazio"}${i === hoje ? " mes-hoje" : ""}`}
                aria-label={`${MESES_LONGO[i]}: preço ${n ?? "sem dado"}${cal[i] === "1" ? ", época de plantio" : ""}${i === hoje ? " (este mês)" : ""}`}>
                {i === hoje && <span className="hoje">Hoje</span>}
                <span className="mes-nome">{m}</span>
                {cal[i] === "1" && <span className="mes-plantio" aria-hidden="true" />}
              </div>
            );
          })}
        </div>
        <ul className="legenda" aria-hidden="true">
          <li><i className="sw sw-alto" />Preço alto</li>
          <li><i className="sw sw-normal" />Normal</li>
          <li><i className="sw sw-baixo" />Baixo</li>
          <li><i className="sw sw-plantio" />Época de plantio</li>
        </ul>
        {cultura.precos[mercado] && <Suspense fallback={<div className="grafico-espera" aria-busy="true" />}><GraficoPreco serie={cultura.precos[mercado]} titulo={`Preço mês a mês: ${mercado}`} /></Suspense>}
        <p className="pacote-fonte">Época calculada com {cultura.fonte}. Preço de atacado (Ceasa), não o preço pago ao produtor.</p>
      </div>
    </article>
  );
}
