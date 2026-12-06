import { useState } from "react";
import { Barra } from "../componentes/Barra";
import { Bloqueio, usePago } from "../componentes/Pago";
import { Rodape } from "../componentes/Rodape";
import "./precos.css";
import "./formulario.css"; // .consentimento
import "./artigos.css";
import "../componentes/grafico.css";

// Shape of agronomo/artigos/*.json (coleta/exportar_web.py, exportar_artigos); optional keys are left out when empty
type Artigo = { id: string; t: string; a?: string; y: number; r?: string; u?: string; c?: number; cs?: string[]; ts?: string[];
  m?: number; p?: 1; o?: 1; ar?: string; re?: string; ia?: string; g?: number; en?: true };
type Indice = { coletado_em: string; total: number; anos: [number, number];
  culturas: { cultura: string; slug: string; nome: string; grupo: string; n: number }[]; topo: Artigo[] };

const O_QUE_MUDA: Record<string, string> = {
  "Pragas e doenças": "pode ajudar a controlar pragas e doenças (e a gastar menos com defensivos)",
  "Plantas daninhas": "pode ajudar no controle do mato",
  "Adubação e solo": "pode ajudar a acertar a adubação e cuidar do solo",
  "Água e irrigação": "pode ajudar a usar melhor a água e a irrigação",
  "Clima": "ajuda a entender o efeito do clima na lavoura",
  "Variedades e melhoramento": "mostra variedades ou materiais genéticos que podem render mais",
  "Pós-colheita e qualidade": "pode ajudar a perder menos depois da colheita e vender com mais qualidade",
  "Custo, preço e mercado": "traz números de custo, preço ou lucro",
  "Manejo e plantio": "pode ajudar no manejo e na época/forma de plantio",
  "Nutrição e manejo animal": "pode ajudar na alimentação e no manejo dos animais",
  "Sustentabilidade": "trata de sustentabilidade (carbono, emissões, integração)",
};
const ORDENS = { m: "Maior impacto", c: "Mais citados", y: "Mais recentes" } as const;
const POR_VEZ = 20;
const n = (v: number) => v.toLocaleString("pt-BR");

/** Full abstract, downloaded only when the reader opens it. */
function ResumoCompleto({ id, g }: { id: string; g: number }) {
  const { estado, dados } = usePago<Record<string, string>>(`agronomo/artigos/resumos/${g}.json`, "agronomo");
  return estado === "ok" ? <p className="artigo-resumo">{dados?.[id] ?? "Resumo não encontrado."}</p>
    : estado === "erro" ? <p className="erro">Não foi possível abrir o resumo.</p> : <p aria-busy="true">Carregando…</p>;
}

function Cartao({ a, nomes }: { a: Artigo; nomes: Record<string, string> }) {
  const [aberto, setAberto] = useState(false);
  const muda = (a.ts ?? []).slice(0, 2).map((t) => O_QUE_MUDA[t]).filter(Boolean).join("; ");
  const nota = a.m ?? 0;
  return (
    <li className="artigo">
      <div className="artigo-topo">
        <h2><a href={a.u ?? "#"} target="_blank" rel="noopener noreferrer">{a.t}</a></h2>
        <span className={`artigo-nota ${nota >= 60 ? "alta" : nota >= 35 ? "media" : ""}`}
          title={a.p ? "Só utilidade prática (sem citações)" : "60% citações + 40% utilidade prática"}>
          <b>{Math.round(nota)}</b> impacto</span>
      </div>
      <p className="artigo-meta">{a.a && <>{a.a}<br /></>}{a.y}{a.r ? `, ${a.r}` : ""}. {a.c == null ? "Citações não informadas" : `${n(a.c)} ${a.c === 1 ? "citação" : "citações"}`}.{a.ar ? ` ${a.ar}.` : ""}{a.o ? " Acesso aberto (grátis)." : ""}</p>
      <ul className="artigo-tags">
        {(a.cs ?? []).map((c) => <li key={c} className="cultura-tag">{nomes[c] ?? c}</li>)}
        {(a.ts ?? []).map((t) => <li key={t}>{t}</li>)}
      </ul>
      {a.ia ? <p className="artigo-resultado"><b>Em português simples (IA):</b> {a.ia}</p>
        : a.re && <p className="artigo-resultado"><b>Principal resultado</b> (frase do próprio resumo): {a.re}</p>}
      {muda && <p className="artigo-muda">O que isso pode mudar: {muda}.</p>}
      {a.g != null && <details className="grafico-tabela" onToggle={(e) => setAberto((e.target as HTMLDetailsElement).open)}>
        <summary>Ver o resumo completo{a.en ? " (em inglês)" : ""}</summary>
        {aberto && <ResumoCompleto id={a.id} g={a.g} />}
      </details>}
    </li>
  );
}

export default function Artigos() {
  const ind = usePago<Indice>("agronomo/artigos/indice.json", "agronomo");
  const [cultura, setCultura] = useState("");
  const slugC = ind.dados?.culturas.find((c) => c.cultura === cultura)?.slug;
  const daCult = usePago<Artigo[]>(slugC ? `agronomo/artigos/${slugC}.json` : null, "agronomo");
  const [temas, setTemas] = useState<string[]>([]);
  const [de, setDe] = useState(0);
  const [ate, setAte] = useState(9999);
  const [notaMin, setNotaMin] = useState(0);
  const [ordem, setOrdem] = useState<keyof typeof ORDENS>("m");
  const [busca, setBusca] = useState("");
  const [aberto, setAberto] = useState(false);
  const [mostra, setMostra] = useState(POR_VEZ);

  const I = ind.dados;
  const nomes = Object.fromEntries((I?.culturas ?? []).map((c) => [c.cultura, c.nome]));
  const base = cultura ? daCult.dados : I?.topo;
  const q = busca.trim().toLowerCase();
  const filtrados = (base ?? []).filter((a) => a.y >= de && a.y <= ate && (a.m ?? 0) >= notaMin && (!aberto || a.o)
    && (!temas.length || (a.ts ?? []).some((t) => temas.includes(t)))
    && (!q || a.t.toLowerCase().includes(q) || (a.re ?? "").toLowerCase().includes(q) || (a.ia ?? "").toLowerCase().includes(q)));
  const lista = [...filtrados].sort((a, b) => ((b[ordem] ?? -1) as number) - ((a[ordem] ?? -1) as number) || (b.m ?? 0) - (a.m ?? 0));
  const contagem = Object.entries((base ?? []).filter((a) => a.y >= de && a.y <= ate && (a.m ?? 0) >= notaMin)
    .flatMap((a) => a.ts ?? []).reduce<Record<string, number>>((s, t) => ({ ...s, [t]: (s[t] ?? 0) + 1 }), {})).sort((a, b) => b[1] - a[1]);
  const maxT = contagem[0]?.[1] ?? 1;
  const anos = I ? Array.from({ length: I.anos[1] - I.anos[0] + 1 }, (_, i) => I.anos[0] + i) : [];
  const muda = <T,>(f: (v: T) => void) => (v: T) => { f(v); setMostra(POR_VEZ); };

  return (<>
    <Barra />
    <main className="pagina precos artigos-pagina">
      <section className="folha larga" aria-labelledby="titulo">
        <h1 id="titulo">Artigos científicos</h1>
        <p className="precos-tese">Pesquisas publicadas de 2010 em diante sobre as culturas do sistema, do Brasil e do mundo. Escolha uma cultura e um tema; cada artigo tem o link para a fonte.</p>
        {ind.estado !== "ok" || !I ? <Bloqueio estado={ind.estado} erro={ind.erro} plano="agronomo" /> : (<>
          <div className="precos-escolha">
            <label>Cultura
              <select value={cultura} onChange={(e) => muda(setCultura)(e.target.value)}>
                <option value="">Todas (os {n(I.topo.length)} de maior impacto)</option>
                {I.culturas.map((c) => <option key={c.cultura} value={c.cultura}>{c.nome} ({c.grupo}), {n(c.n)}</option>)}
              </select>
            </label>
            <label>Ordenar
              <select value={ordem} onChange={(e) => muda(setOrdem)(e.target.value as keyof typeof ORDENS)}>
                {Object.entries(ORDENS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </label>
            <label>De
              <select value={Math.max(de, I.anos[0])} onChange={(e) => muda(setDe)(Number(e.target.value))}>
                {anos.map((a) => <option key={a}>{a}</option>)}
              </select>
            </label>
            <label>Até
              <select value={Math.min(ate, I.anos[1])} onChange={(e) => muda(setAte)(Number(e.target.value))}>
                {anos.map((a) => <option key={a}>{a}</option>)}
              </select>
            </label>
            <label className="busca">Procurar palavra no título ou no resultado
              <input type="search" value={busca} onChange={(e) => muda(setBusca)(e.target.value)} placeholder="ex.: nematoide, irrigação, potássio" />
            </label>
            <label>Impacto mínimo: <b>{notaMin}</b>
              <input type="range" min={0} max={100} step={5} value={notaMin} onChange={(e) => muda(setNotaMin)(Number(e.target.value))} />
            </label>
          </div>
          <label className="consentimento"><input type="checkbox" checked={aberto} onChange={(e) => muda(setAberto)(e.target.checked)} /><span>Só acesso aberto (grátis)</span></label>

          {cultura && daCult.estado !== "ok" ? <Bloqueio estado={daCult.estado} erro={daCult.erro} plano="agronomo" /> : (<>
            <dl className="numeros">
              <div><dt>Artigos encontrados</dt><dd>{n(lista.length)}</dd><span>{cultura ? `de ${n(base?.length ?? 0)} sobre ${nomes[cultura]}` : `entre os ${n(I.topo.length)} de maior impacto de ${n(I.total)}`}</span></div>
              <div><dt>Acesso aberto</dt><dd>{lista.length ? `${Math.round((lista.filter((a) => a.o).length / lista.length) * 100)}%` : "Sem dado"}</dd><span>grátis para ler</span></div>
              <div><dt>Última coleta</dt><dd>{I.coletado_em.split("-").reverse().join("/")}</dd><span>atualizado pela rotina diária</span></div>
            </dl>
            {!cultura && <p className="grafico-nota">Sem cultura escolhida, a busca olha só os {n(I.topo.length)} artigos de maior impacto. Escolha uma cultura para procurar em todos os artigos dela.</p>}

            {contagem.length > 0 && <figure className="grafico">
              <figcaption>
                <h2 className="grafico-titulo">Temas dos artigos</h2>
                <p className="grafico-nota">Número de artigos por tema. Toque num tema para ver só ele; toque de novo para tirar.</p>
              </figcaption>
              <ol className="barras">
                {contagem.map(([t, k]) => (
                  <li key={t}>
                    <button type="button" className="barra-linha" aria-pressed={temas.includes(t)}
                      onClick={() => muda(setTemas)(temas.includes(t) ? temas.filter((x) => x !== t) : [...temas, t])}>
                      <span className="barra-nome">{t}</span>
                      <span className="barra-trilho"><span className="barra-cheia" style={{ width: `${(k / maxT) * 100}%` }} /></span>
                      <span className="barra-valor">{n(k)}</span>
                    </button>
                  </li>
                ))}
              </ol>
            </figure>}

            {!lista.length && <p className="grafico-vazio">Nenhum artigo com esses filtros. Tire um filtro ou escolha outra cultura.</p>}
            <ol className="artigos">{lista.slice(0, mostra).map((a) => <Cartao key={a.id} a={a} nomes={nomes} />)}</ol>
            {lista.length > mostra && <button type="button" className="botao claro borda" onClick={() => setMostra((m) => m + POR_VEZ)}>
              Mostrar mais {Math.min(POR_VEZ, lista.length - mostra)} (de {n(lista.length - mostra)} restantes)</button>}
          </>)}

          <details className="grafico-tabela">
            <summary>Como a nota de impacto é feita</summary>
            <ul className="artigo-como">
              <li>Nota de 0 a 100 = 60% citações + 40% utilidade prática.</li>
              <li>Citações: quantas vezes outros cientistas citaram o artigo por ano desde que saiu, comparado com os outros da mesma cultura (um artigo de 2024 não perde para um de 2011 só por ser novo).</li>
              <li>Utilidade prática: o texto fala de experimento de campo, produtividade, custo ou lucro, resultado em %, recomendação, Brasil?</li>
              <li>Artigos sem número de citações recebem só a parte prática (no máximo 70).</li>
              <li>Temas e "o que isso pode mudar" vêm de uma classificação automática por palavras; pode errar em termos parecidos.</li>
              <li>Os direitos de cada artigo são da revista e dos autores; aqui ficam só a referência, o resumo e o link.</li>
            </ul>
          </details>
        </>)}
      </section>
    </main>
    <Rodape />
  </>);
}
