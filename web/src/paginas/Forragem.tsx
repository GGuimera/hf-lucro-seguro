import { lazy, Suspense, useState, type ReactNode } from "react";
import { Barra } from "../componentes/Barra";
import { Bloqueio, usePago } from "../componentes/Pago";
import { Rodape } from "../componentes/Rodape";
import { brl, MESES, mesCurto } from "../dados";
import * as F from "../forragem";
import "./precos.css";
import "./formulario.css"; // .consentimento
import "./noticias.css"; // .aviso-causa
import "./confiabilidade.css"; // .secao
import "./agro.css"; // .tabela-rolavel
import "./forragem.css";
import "../componentes/pacote.css"; // .chip
import "../componentes/grafico.css";

const graficos = () => import("../componentes/GraficosForragem");
const SaldoAcumulado = lazy(() => graficos().then((m) => ({ default: m.SaldoAcumulado })));
const LequeSemente = lazy(() => graficos().then((m) => ({ default: m.LequeSemente })));
const ClimaMes = lazy(() => graficos().then((m) => ({ default: m.ClimaMes })));
const PrecoSemente = lazy(() => graficos().then((m) => ({ default: m.PrecoSemente })));

// Shape of agronomo/forragem.json (coleta/exportar_web.py, exportar_forragem)
type Regiao = { polo: string; nome: string; uf: string; hot: number[] | null; cold: number[] | null; quente: number | null; frio: number | null;
  alertas: { data: string; titulo: string; url: string }[] };
type Proxy = { nome: string; inicio: string; valores: number[]; vol: number; melhores: number[]; idx: Record<string, number> };
type Dados = { ipca_ate: string; regiao_padrao: string; leite: { preco: number; mes: string }; oni: [string, number] | null;
  graos: F.Grao[]; animais: F.Animal[]; alimentos: F.Alimento[]; pecas: F.Peca[]; qualidade: { check: string; name: string; loss_pct: number; tip: string }[];
  regioes: Regiao[]; proxies: Record<string, Proxy>; noticias: Record<string, { data: string; titulo: string; tipo: string; alta: boolean; url: string }[]>;
  const: { HOT_C: number; COLD_C: number } };
type Extra = { material: string; qtd: number; preco: number; vida: number };

const ABAS = ["Grãos e nutrição", "Simulação", "Sistema (peças)", "Custos e retorno", "Riscos", "Relatório"];
const MODELOS = { fazenda: "Só na minha fazenda", vender: "Vender o sistema", alugar: "Alugar o sistema" };
const NOMES_CUSTO: Record<string, string> = { seed: "Semente", energy: "Energia", water: "Água", labor: "Mão de obra", nutrients: "Solução nutritiva" };
const NOMES_RISCO: Record<string, string> = { price: "Variação do preço do grão", season: "Época do ano (preço agora)", news: "Notícias de risco",
  enso: "El Niño / La Niña", climate: "Clima da região", quality: "Boas práticas faltando", finance: "Tempo para se pagar" };
const TIPO_TXT: Record<string, string> = { frio: "Frio", chuva: "Chuva", calor: "Calor e seca", geopolitica: "Mercado externo", logistica: "Logística", mercado: "Mercado" };
const GUARDADAS = "ps.forragem.simulacoes";
const num = (v: number | null | undefined, c = 1) => (v == null || !isFinite(v) ? "Sem dado" : v.toLocaleString("pt-BR", { maximumFractionDigits: c, minimumFractionDigits: c }));
const r0 = (v: number) => brl(Math.round(v)).replace(/,00$/, "");
const meses = (n: number | null) => (n == null ? "não se paga no período" : `${n} meses`);
const lerGuardadas = (): Record<string, string>[] => { try { return JSON.parse(localStorage.getItem(GUARDADAS) ?? "[]"); } catch { return []; } };

function Numero({ rotulo, valor, detalhe, tom }: { rotulo: string; valor: ReactNode; detalhe?: ReactNode; tom?: "bom" | "ruim" }) {
  return <div><dt>{rotulo}</dt><dd className={tom === "bom" ? "bom" : tom === "ruim" ? "ruim" : ""}>{valor}</dd>{detalhe && <span>{detalhe}</span>}</div>;
}
function Campo({ rotulo, valor, muda, min = 0, max, passo = 1, dica, desligado }: { rotulo: string; valor: number; muda: (v: number) => void;
  min?: number; max?: number; passo?: number; dica?: string; desligado?: boolean }) {
  return <label>{rotulo}<input type="number" inputMode="decimal" value={valor} min={min} max={max} step={passo} disabled={desligado}
    onChange={(e) => muda(Math.min(max ?? Infinity, Math.max(min, Number(e.target.value) || 0)))} />{dica && <small>{dica}</small>}</label>;
}
function Barras({ linhas, fmt, destaque }: { linhas: { nome: string; v: number }[]; fmt: (v: number) => string; destaque?: string }) {
  const max = Math.max(...linhas.map((l) => Math.abs(l.v)), 1e-9);
  return <ol className="barras">{linhas.map((l) => (
    <li key={l.nome}><div className={`barra-linha${l.nome === destaque ? " destaque" : ""}`}>
      <span className="barra-nome">{l.nome}</span>
      <span className="barra-trilho"><span className="barra-cheia" style={{ width: `${(Math.max(0, l.v) / max) * 100}%` }} /></span>
      <span className="barra-valor">{fmt(l.v)}</span></div></li>))}</ol>;
}

export default function Forragem() {
  const { estado, dados: D, erro } = usePago<Dados>("agronomo/forragem.json", "agronomo");
  const [aba, setAba] = useState(1);
  const [grao, setGrao] = useState("MILHO");
  const [animal, setAnimal] = useState("VACA_LEITE");
  const [cabecas, setCabecas] = useState(20);
  const [dieta, setDieta] = useState(20);
  const [polo, setPolo] = useState<string | null>(null);
  const [nivel, setNivel] = useState(1);
  const [sobra, setSobra] = useState(0);
  const [precoVenda, setPrecoVenda] = useState(0.7);
  const [desc, setDesc] = useState(20);
  const [sementeManual, setSementeManual] = useState<number | null>(null);
  const [tarifa, setTarifa] = useState(0.85);
  const [aguaM3, setAguaM3] = useState(0);
  const [nutrientes, setNutrientes] = useState(0);
  const [taxa, setTaxa] = useState(12);
  const [horizonte, setHorizonte] = useState(36);
  const [alimRef, setAlimRef] = useState<string | null>(null);
  const [salario, setSalario] = useState(12);
  const [benf, setBenf] = useState(0);
  const [leiteOn, setLeiteOn] = useState(true);
  const [ganho, setGanho] = useState(3);
  const [precoLeite, setPrecoLeite] = useState<number | null>(null);
  const [modelo, setModelo] = useState<keyof typeof MODELOS>("fazenda");
  const [clientes, setClientes] = useState(0);
  const [valorNeg, setValorNeg] = useState(0);
  const [marcadas, setMarcadas] = useState<Record<number, string[]>>({});
  const [precosPeca, setPrecosPeca] = useState<Record<string, number>>({});
  const [extras, setExtras] = useState<Extra[]>([]);
  const [faltam, setFaltam] = useState<string[]>([]);
  const [nomeSim, setNomeSim] = useState("");
  const [guardadas, setGuardadas] = useState(lerGuardadas);
  const [compara, setCompara] = useState<string[]>([]);

  if (estado !== "ok" || !D) return (<><Barra /><main className="pagina precos forragem"><section className="folha larga" aria-labelledby="titulo">
    <h1 id="titulo">Forragem hidropônica: vale a pena?</h1><Bloqueio estado={estado} erro={erro} plano="agronomo" /></section></main><Rodape /></>);

  // ---------- calculation (same order as painel/forragem.py) ----------
  const g = D.graos.find((x) => x.grain === grao)!, an = D.animais.find((x) => x.animal === animal)!;
  const lim = an.max_fodder_pct_dm, dietaOk = Math.min(dieta, lim);
  const reg = D.regioes.find((x) => x.polo === (polo ?? D.regiao_padrao)) ?? D.regioes[0];
  const alim = D.alimentos.find((x) => x.feed === (alimRef ?? D.alimentos[0].feed))!;
  const semente = sementeManual ?? Math.round(g.preco_kg * (1 - desc / 100) * 100) / 100;
  const leiteP = precoLeite ?? D.leite.preco;
  const pecas = D.pecas.map((p) => ({ ...p, price: precosPeca[p.item] ?? p.price }));
  const escolhidas = marcadas[nivel] ?? F.preset(D.pecas, nivel);
  const extrasTotal = extras.reduce((s, e) => s + e.qtd * e.preco, 0);
  const extrasDepr = extras.reduce((s, e) => s + (e.qtd * e.preco) / (e.vida || 5), 0) / 12;
  const perdaQ = D.qualidade.filter((q) => faltam.includes(q.check)).reduce((s, q) => s + q.loss_pct, 0);
  const exp = reg.quente != null ? F.exposicao(reg.quente, reg.frio ?? 0, escolhidas) : { q: 0, f: 0, perda: 0 };
  const perda = F.perdaTotal(perdaQ, exp.perda);
  const tam = F.tamanho(g, an, cabecas, dietaOk, sobra, perda);
  const conta = F.conta(pecas, escolhidas, tam, benf);
  const capex = conta.reduce((s, p) => s + p.total, 0) + extrasTotal;
  const rec = F.recursos(tam, conta.reduce((s, p) => s + p.kwh_total, 0));
  const custos = F.custosMes(tam, rec, semente, tarifa, aguaM3, salario, nutrientes);
  const opex = Object.values(custos).reduce((a, b) => a + b, 0);
  const deprMes = conta.reduce((s, p) => s + p.depr_ano, 0) / 12 + extrasDepr;
  const custoMs = alim.price_kg / (alim.dm_pct / 100);
  const economia = 30 * tam.fed_dm * custoMs;
  const vendas = 30 * sobra * precoVenda;
  const leiteMes = leiteOn ? F.leiteMes(cabecas, ganho, leiteP) : 0;
  const vendasMes = vendas + leiteMes;
  const receita = F.negocio(modelo, clientes, valorNeg, capex, horizonte).map((v) => v + vendasMes);
  const fl = F.fluxo(capex, opex, economia, receita, horizonte, taxa / 100, g.cycle_days + 1);
  const empate = F.sementeEmpate(custos, economia, vendasMes, tam.seed);
  const custoKg = (opex + deprMes) / (30 * tam.produced);
  const proxy = D.proxies[g.risk_proxy];
  const segue = alim.price_code === g.risk_proxy;
  const mc = F.cenarios(proxy.valores, custos, economia, receita, capex, segue, horizonte, taxa / 100, g.cycle_days + 1);
  const idx = Object.values(proxy.idx), hoje = new Date().getMonth() + 1;
  const posEpoca = ((proxy.idx[hoje] ?? idx.reduce((a, b) => a + b, 0) / idx.length) - Math.min(...idx)) / (Math.max(...idx) - Math.min(...idx));
  const nt = D.noticias[g.name] ?? [];
  const nRisco = nt.filter((n) => n.tipo !== "mercado" || n.alta).length;
  const rs = F.risco(proxy.vol, posEpoca, nRisco, D.oni ? D.oni[1] : null, exp.perda, perdaQ, fl.payback);
  const negocioMes = receita.reduce((a, b) => a + b, 0) / receita.length - vendasMes;
  const lucro = economia + vendasMes + negocioMes - opex;
  const comp = F.comparacao(D.alimentos, `Forragem de ${g.name.toLowerCase()} (sua)`, custoKg, g.dm_pct, g.cp_pct).sort((a, b) => a.ms - b.ms);
  const tg = F.tabelaGraos(D.graos);
  const nomeAuto = `${g.name} + ${an.name} (${cabecas})`;
  const resumo: Record<string, string> = {
    "Grão": g.name, "Animal": an.name, "Animais": String(cabecas), "Dieta em forragem": `${dietaOk}%`, "Região": reg.nome, "Nível": F.TIERS[nivel],
    "Modelo de negócio": MODELOS[modelo], "Forragem por dia": `${num(tam.produced, 0)} kg`, "Semente por dia": `${num(tam.seed)} kg`,
    "Área": `${num(tam.area, 0)} m²`, "Investimento": r0(capex), "Custo por mês": r0(opex), "Economia por mês": r0(economia),
    "Vendas e leite por mês": r0(vendasMes), "Se paga em": meses(fl.payback), "Valor presente": r0(fl.vpl), "Valor presente, cenário ruim": r0(mc.vpl.p10),
    "Chance de prejuízo": `${num(mc.prejuizo, 0)}%`, "Risco (0 a 100)": num(rs.total, 0), "Perda prevista": `${num(perda, 0)}%`, "Custo da forragem": `${brl(custoKg)}/kg`,
  };
  const guardar = () => { const lista = [...guardadas.filter((x) => x.Nome !== (nomeSim || nomeAuto)), { Nome: nomeSim || nomeAuto, ...resumo }];
    setGuardadas(lista); try { localStorage.setItem(GUARDADAS, JSON.stringify(lista)); } catch { /* private mode: kept for this visit only */ } };
  const escolhidasComp = compara.length ? compara : guardadas.slice(-3).map((x) => x.Nome);

  const vendasCards = <>
    <Numero rotulo="Forragem por dia" valor={`${num(tam.produced, 0)} kg`} detalhe={`${num(tam.fed_fresh, 0)} kg para os animais${sobra ? ` + ${num(sobra, 0)} kg para vender` : ""}`} />
    <Numero rotulo="Semente por dia" valor={`${num(tam.seed)} kg`} detalhe={`${num(tam.seed * 30 / 60)} sacas de 60 kg por mês`} />
    <Numero rotulo="Bandejas" valor={`${tam.trays_day} por dia`} detalhe={`${tam.trays} em produção (${g.cycle_days} dias de ciclo)`} />
    <Numero rotulo="Espaço" valor={`${num(tam.area, 0)} m²`} detalhe={`${tam.racks} estantes de 5 prateleiras`} />
  </>;

  return (<>
    <Barra />
    <main className="pagina precos confiabilidade forragem">
      <section className="folha larga" aria-labelledby="titulo">
        <h1 id="titulo">Forragem hidropônica: vale a pena?</h1>
        <p className="precos-tese">Simule um negócio de forragem verde hidropônica (grão que brota em bandejas e vira alimento verde em 8 a 14 dias): quanto rende cada grão, quanto custa montar e manter, em quanto tempo se paga e quais os riscos.</p>
        <p className="aviso-causa"><b>Estimativa para estudo.</b> Rendimento e nutrição são referências técnicas e variam com a semente e o manejo. Preços de peças são estimativas: confirme orçamentos antes de investir e ajuste a dieta com um nutricionista.</p>

        <h2 className="secao">Seu cenário</h2>
        <div className="precos-escolha cenario">
          <label>Grão<select value={grao} onChange={(e) => { setGrao(e.target.value); setSementeManual(null); }}>{D.graos.map((x) => <option key={x.grain} value={x.grain}>{x.name}</option>)}</select></label>
          <label>Animal<select value={animal} onChange={(e) => setAnimal(e.target.value)}>{D.animais.map((x) => <option key={x.animal} value={x.animal}>{x.name}</option>)}</select></label>
          <Campo rotulo="Número de animais" valor={cabecas} muda={setCabecas} min={1} max={5000} />
          <label>Parte da dieta (matéria seca) em forragem: <b>{dietaOk}%</b>
            <input type="range" min={5} max={lim} value={dietaOk} onChange={(e) => setDieta(Number(e.target.value))} />
            <small>Máximo recomendado para {an.name.toLowerCase()}: {lim}%.</small></label>
          <label>Região (clima)<select value={reg.polo} onChange={(e) => setPolo(e.target.value)}>{D.regioes.map((x) => <option key={x.polo} value={x.polo}>{x.nome} ({x.uf})</option>)}</select></label>
          <Campo rotulo="Forragem extra para vender (kg/dia)" valor={sobra} muda={setSobra} max={10000} passo={10} />
          <Campo rotulo="Preço de venda da forragem (R$/kg)" valor={precoVenda} muda={setPrecoVenda} max={5} passo={0.05} dica="Referência: forragem de milho anunciada a R$ 0,70/kg (nov/2026)." />
        </div>
        <div className="pacote-chips" role="group" aria-label="Nível do sistema">
          {Object.entries(F.TIERS).map(([k, v]) => <button key={k} type="button" className="chip" aria-pressed={nivel === Number(k)} onClick={() => setNivel(Number(k))}>Nível {v.toLowerCase()}</button>)}
        </div>

        <details className="grafico-tabela premissas">
          <summary>Custos e premissas (pode mudar)</summary>
          <div className="precos-escolha cenario">
            <Campo rotulo="Desconto na semente (%)" valor={desc} muda={(v) => { setDesc(v); setSementeManual(null); }} max={60} passo={5} dica="Quanto abaixo do preço da cooperativa você compra." />
            <Campo rotulo={`Semente de ${g.name.toLowerCase()} (R$/kg)`} valor={semente} muda={setSementeManual} max={20} passo={0.05} dica={`Referência ${brl(g.preco_kg)}/kg (${g.fonte_preco}), já com o desconto.`} />
            <Campo rotulo="Energia (R$/kWh)" valor={tarifa} muda={setTarifa} max={3} passo={0.05} dica="Média residencial prevista para dez/2026: R$ 0,851/kWh." />
            <Campo rotulo="Água (R$/m³)" valor={aguaM3} muda={setAguaM3} max={50} dica="0 se a água é de poço próprio." />
            <Campo rotulo="Solução nutritiva (R$/mês)" valor={nutrientes} muda={setNutrientes} max={5000} passo={10} dica="Opcional. Kit para 1.000 L: R$ 66,40 (nov/2026)." />
            <Campo rotulo="Juros de comparação (% ao ano)" valor={taxa} muda={setTaxa} max={40} passo={0.5} />
            <label>Horizonte<select value={horizonte} onChange={(e) => setHorizonte(Number(e.target.value))}>{[12, 24, 36, 48, 60].map((m) => <option key={m} value={m}>{m} meses</option>)}</select></label>
            <label>A forragem substitui<select value={alim.feed} onChange={(e) => setAlimRef(e.target.value)}>{D.alimentos.map((x) => <option key={x.feed} value={x.feed}>{x.name}</option>)}</select>
              <small>A economia é calculada pela matéria seca.</small></label>
            <Campo rotulo="Mão de obra (R$/hora)" valor={salario} muda={setSalario} max={100} dica="0 se o trabalho é da família e você não quer contar." />
            <Campo rotulo="Benfeitorias já existentes (%)" valor={benf} muda={setBenf} max={100} passo={10} dica="Quanto da sala, caixa d'água e molho já existe." />
            <Campo rotulo="Ganho de leite por vaca (L/dia)" valor={ganho} muda={setGanho} max={10} passo={0.5} desligado={!leiteOn} />
            <Campo rotulo="Preço do leite (R$/L)" valor={leiteP} muda={setPrecoLeite} max={10} passo={0.05} desligado={!leiteOn} dica={`Média Brasil, ${mesCurto(D.leite.mes)}: ${brl(D.leite.preco)}/L.`} />
            <label>Modelo de negócio<select value={modelo} onChange={(e) => setModelo(e.target.value as keyof typeof MODELOS)}>{Object.entries(MODELOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
            <Campo rotulo="Clientes por ano" valor={clientes} muda={setClientes} max={500} desligado={modelo === "fazenda"} />
            <Campo rotulo="Preço de venda (R$) ou aluguel (R$/mês)" valor={valorNeg} muda={setValorNeg} max={10000000} passo={500} desligado={modelo === "fazenda"} dica="Cada sistema custa o mesmo que o seu." />
          </div>
          <label className="consentimento"><input type="checkbox" checked={leiteOn} onChange={(e) => setLeiteOn(e.target.checked)} /><span>Contar ganho de leite (teste com vacas)</span></label>
        </details>

        <div className="abas" role="tablist" aria-label="Partes da simulação">
          {ABAS.map((a, i) => <button key={a} type="button" role="tab" id={`aba-${i}`} aria-selected={aba === i} aria-controls="painel-aba" className="chip" onClick={() => setAba(i)}>{a}</button>)}
        </div>
        <div id="painel-aba" role="tabpanel" aria-labelledby={`aba-${aba}`}>
          <Suspense fallback={<div className="precos-espera" aria-busy="true" />}>
          {aba === 0 && (<>
            <h2 className="secao">Quanto rende cada grão</h2>
            <div className="tabela-rolavel"><table className="panorama">
              <thead><tr><th scope="col">Grão</th><th scope="col">Ciclo</th><th scope="col">kg verde por kg de semente</th><th scope="col">kg de MS por kg de semente</th>
                <th scope="col">Perda de MS no broto</th><th scope="col">kg verde por m² por ano</th><th scope="col">Semente (R$/kg)</th><th scope="col">Só a semente: R$ por kg de MS</th></tr></thead>
              <tbody>{tg.map((t) => <tr key={t.grain}><th scope="row">{t.name}</th><td>{t.cycle_days} dias</td><td>{num(t.fresh_kg_per_kg_seed)}</td><td>{num(t.dm_kg, 2)}</td>
                <td>{num(t.dm_loss, 0)}%</td><td>{num(t.fresco_m2_ano, 0)}</td><td>{brl(t.preco_kg)}</td><td>{brl(t.por_kg_ms)}</td></tr>)}</tbody>
            </table></div>
            <p>O broto ganha água e peso verde, mas perde matéria seca (gasta energia do grão para crescer). Por isso o kg de matéria seca da forragem sai mais caro que o do próprio grão: o ganho está na digestibilidade, no alimento verde na seca e no pouco espaço usado.</p>
            <figure className="grafico"><figcaption><h3 className="grafico-titulo">R$ por kg de matéria seca, só a semente</h3></figcaption>
              <Barras linhas={tg.map((t) => ({ nome: t.name, v: t.por_kg_ms }))} fmt={brl} destaque={g.name} /></figure>
            <h2 className="secao">Nutrição</h2>
            <div className="tabela-rolavel"><table className="panorama">
              <thead><tr><th scope="col">Grão</th><th scope="col">Matéria seca</th><th scope="col">Proteína (na MS)</th><th scope="col">Energia (NDT)</th><th scope="col">Fibra (FDN)</th><th scope="col">Benefícios</th><th scope="col">Cuidados</th></tr></thead>
              <tbody>{D.graos.map((x) => <tr key={x.grain}><th scope="row">{x.name}</th><td>{x.dm_pct}%</td><td>{x.cp_pct}%</td><td>{x.tdn_pct}%</td><td>{x.ndf_pct}%</td><td>{x.benefits}</td><td>{x.cautions}</td></tr>)}</tbody>
            </table></div>
            <div className="conferencias">
              <div><h3>Para {an.name.toLowerCase()}: benefícios</h3><p>{an.benefits}</p></div>
              <div><h3>Para {an.name.toLowerCase()}: cuidados</h3><p>{an.cautions}</p></div>
            </div>
            <p className="grafico-nota">{g.name} tem {num(g.cp_pct)}% de proteína na matéria seca; {an.name.toLowerCase()} precisa de cerca de {num(an.cp_need_pct, 0)}% na dieta total.</p>
          </>)}

          {aba === 1 && (<>
            <h2 className="secao">{cabecas} × {an.name.toLowerCase()} com {dietaOk}% da dieta em forragem de {g.name.toLowerCase()}</h2>
            <dl className="numeros">{vendasCards}</dl>
            <dl className="numeros">
              <Numero rotulo="Água" valor={`${num(rec.agua, 0)} L/dia`} detalhe="rega + molho da semente" />
              <Numero rotulo="Energia" valor={`${num(rec.kwh)} kWh/dia`} detalhe="pelas peças escolhidas" />
              <Numero rotulo="Trabalho" valor={`${num(rec.trabalho)} h/dia`} detalhe="molho, plantio, colheita e limpeza" />
              <Numero rotulo="Perda prevista" valor={`${num(perda, 0)}%`} detalhe={`boas práticas ${num(perdaQ, 0)}%, clima ${num(exp.perda, 0)}%`} tom={perda > 15 ? "ruim" : undefined} />
            </dl>
            <p>Matéria seca entregue aos animais: <b>{num(tam.fed_dm)} kg/dia</b>. A semente já foi aumentada para cobrir a perda prevista.</p>
            <h2 className="secao">Calendário de início</h2>
            <div className="tabela-rolavel calendario"><table className="panorama">
              <thead><tr><th scope="col">Dia</th><th scope="col">Molho (kg de semente)</th><th scope="col">Plantio (bandejas)</th><th scope="col">Colheita (bandejas)</th><th scope="col">Colheita (kg)</th></tr></thead>
              <tbody>{F.calendario(g.cycle_days, tam).map((d) => <tr key={d.dia}><th scope="row">{d.dia}</th><td>{num(d.molho)}</td><td>{d.planta}</td><td>{d.colhe_bandejas}</td><td>{num(d.colhe_kg)}</td></tr>)}</tbody>
            </table></div>
            <p className="grafico-nota">A primeira colheita sai no dia {g.cycle_days + 2}. Depois, todo dia se repete: um lote vai para o molho, o do dia anterior vai para a bandeja e o mais antigo é colhido.</p>
          </>)}

          {aba === 2 && (<>
            <h2 className="secao">Lista de compras para o seu tamanho</h2>
            <dl className="numeros">
              <Numero rotulo="Investimento" valor={r0(capex)} detalhe={`${conta.length} itens; preços antigos corrigidos pela inflação até ${mesCurto(D.ipca_ate)}`} />
              <Numero rotulo="Energia das peças" valor={`${num(rec.kwh)} kWh/dia`} detalhe={`${r0(custos.energy)} por mês`} />
              <Numero rotulo="Desgaste (depreciação)" valor={`${r0(deprMes)}/mês`} detalhe="para trocar as peças no fim da vida útil" />
            </dl>
            <p className="grafico-nota">Marque as peças que vai usar. O nível escolhido em cima já traz uma seleção pronta; os preços podem ser mudados.</p>
            <ul className="pecas">
              {pecas.map((p) => { const usa = escolhidas.includes(p.item), c = conta.find((x) => x.item === p.item); return (
                <li key={p.item}>
                  <label className="consentimento"><input type="checkbox" checked={usa} onChange={() => setMarcadas((m) => ({ ...m, [nivel]: usa ? escolhidas.filter((x) => x !== p.item) : [...escolhidas, p.item] }))} />
                    <span><b>{p.name}</b><small>Nível {F.TIERS[p.tier].toLowerCase()}, vida útil {p.life_years} anos{c ? `, ${num(c.qty, 0)} × ${brl(c.price)} = ${r0(c.total)}` : ""}</small></span></label>
                  <label className="peca-preco">Preço (R$)<input type="number" inputMode="decimal" min={0} step={0.01} value={Math.round(p.price * 100) / 100}
                    onChange={(e) => setPrecosPeca((x) => ({ ...x, [p.item]: Math.max(0, Number(e.target.value) || 0) }))} /></label>
                </li>); })}
            </ul>
            <h3>Outros materiais (você digita)</h3>
            {extras.map((e, i) => (
              <div key={i} className="precos-escolha extra">
                <label>Material<input value={e.material} onChange={(ev) => setExtras((xs) => xs.map((x, j) => (j === i ? { ...x, material: ev.target.value } : x)))} /></label>
                {(["qtd", "preco", "vida"] as const).map((k) => <Campo key={k} rotulo={{ qtd: "Quantidade", preco: "Preço unitário (R$)", vida: "Vida útil (anos)" }[k]} valor={e[k]}
                  muda={(v) => setExtras((xs) => xs.map((x, j) => (j === i ? { ...x, [k]: v } : x)))} passo={k === "preco" ? 0.01 : 1} />)}
                <button type="button" className="link-botao" onClick={() => setExtras((xs) => xs.filter((_, j) => j !== i))}>Tirar este material</button>
              </div>))}
            <button type="button" className="botao claro borda" onClick={() => setExtras((xs) => [...xs, { material: "", qtd: 1, preco: 0, vida: 5 }])}>Acrescentar material</button>
            {extras.length > 0 && <p>Total dos materiais digitados: <b>{r0(extrasTotal)}</b>.</p>}
          </>)}

          {aba === 3 && (<>
            <dl className="numeros">
              <Numero rotulo="Custo por mês" valor={r0(opex)} detalhe={Object.entries(custos).filter(([, v]) => v).map(([k, v]) => `${NOMES_CUSTO[k]} ${r0(v)}`).join(", ")} />
              <Numero rotulo="Economia por mês" valor={r0(economia)} detalhe={`deixa de comprar ${num(tam.fed_dm * 30, 0)} kg de MS de ${alim.name.toLowerCase()}${vendas ? `, + vendas ${r0(vendas)}` : ""}${leiteMes ? `, + leite ${r0(leiteMes)}` : ""}`} />
              <Numero rotulo="Resultado por mês" valor={r0(lucro)} detalhe="economia + vendas − custos" tom={lucro > 0 ? "bom" : "ruim"} />
              <Numero rotulo="Tempo para se pagar" valor={meses(fl.payback)} detalhe={`investimento de ${r0(capex)}`} tom={fl.payback != null ? "bom" : "ruim"} />
              <Numero rotulo={`Valor presente (${horizonte} meses)`} valor={r0(fl.vpl)} detalhe={`descontado a ${num(taxa)}% ao ano`} tom={fl.vpl > 0 ? "bom" : "ruim"} />
              <Numero rotulo="Retorno ao ano (TIR)" valor={fl.tir == null ? "Sem dado" : `${num(fl.tir * 100, 0)}%`} detalhe="compare com os juros de comparação" />
              {empate > 0 ? <Numero rotulo="Preço da semente de empate" valor={brl(empate)} detalhe={`hoje: ${brl(semente)}/kg`} tom={empate > semente ? "bom" : "ruim"} />
                : <Numero rotulo="Preço da semente de empate" valor="não existe" detalhe="os outros custos já passam da economia, mesmo com semente de graça" tom="ruim" />}
              <Numero rotulo="Custo da forragem" valor={`${brl(custoKg)}/kg`} detalhe="verde, com desgaste das peças" />
            </dl>
            <figure className="grafico"><figcaption><h3 className="grafico-titulo">Saldo acumulado</h3>
              <p className="grafico-nota">Onde a linha passa do zero, o sistema se pagou.</p></figcaption><SaldoAcumulado acum={fl.acum} /></figure>
            <h2 className="secao">Comparação com outros alimentos</h2>
            <figure className="grafico"><figcaption><h3 className="grafico-titulo">R$ por kg de matéria seca</h3><p className="grafico-nota">A sua forragem aparece em laranja.</p></figcaption>
              <Barras linhas={comp.map((c) => ({ nome: c.name, v: c.ms }))} fmt={brl} destaque={comp.find((c) => c.sua)!.name} /></figure>
            <div className="tabela-rolavel"><table className="panorama">
              <thead><tr><th scope="col">Alimento</th><th scope="col">Preço (R$/kg como compra)</th><th scope="col">Matéria seca</th><th scope="col">R$ por kg de MS</th><th scope="col">R$ por kg de proteína</th></tr></thead>
              <tbody>{comp.map((c) => <tr key={c.feed}><th scope="row">{c.name}</th><td>{brl(c.price_kg)}</td><td>{num(c.dm_pct, 0)}%</td><td>{brl(c.ms)}</td><td>{brl(c.pb)}</td></tr>)}</tbody>
            </table></div>
            <h2 className="secao">Cenários de preço da semente</h2>
            <p>2.000 simulações sorteando as variações mensais reais do preço de {proxy.nome.toLowerCase()} nos últimos 10 anos (corrigido pela inflação).{segue ? " O alimento substituído segue o mesmo preço, então a economia sobe e desce junto." : ""}</p>
            <dl className="numeros">
              <Numero rotulo="Valor presente, cenário ruim" valor={r0(mc.vpl.p10)} detalhe="1 em cada 10 simulações fica abaixo" />
              <Numero rotulo="Valor presente, cenário médio" valor={r0(mc.vpl.p50)} />
              <Numero rotulo="Valor presente, cenário bom" valor={r0(mc.vpl.p90)} detalhe="1 em cada 10 simulações fica acima" />
              <Numero rotulo="Chance de prejuízo" valor={`${num(mc.prejuizo, 0)}%`} detalhe={`não se paga em ${num(mc.nunca, 0)}% dos casos`} tom={mc.prejuizo > 30 ? "ruim" : "bom"} />
            </dl>
            <figure className="grafico"><figcaption><h3 className="grafico-titulo">Gasto com semente por mês</h3>
              <ul className="grafico-legenda"><li><i className="caixa-cor faixa-2" />80% das simulações</li><li><i className="traco traco-2 cheio" />Simulação do meio</li></ul></figcaption>
              <LequeSemente leque={mc.leque} /></figure>
          </>)}

          {aba === 4 && (<>
            <h2 className="secao">Nota de risco</h2>
            <dl className="numeros"><Numero rotulo="Risco geral (0 a 100)" valor={num(rs.total, 0)} detalhe="quanto maior, mais arriscado" tom={rs.total < 35 ? "bom" : "ruim"} /></dl>
            <Barras linhas={Object.entries(rs.partes).map(([k, v]) => ({ nome: NOMES_RISCO[k], v }))} fmt={(v) => num(v, 0)} />
            <h2 className="secao">Boas práticas contra mofo e perdas</h2>
            <p className="grafico-nota">Desmarque o que você não vai conseguir seguir: cada item desmarcado reduz o rendimento.</p>
            <div className="conferencias">{D.qualidade.map((q) => (
              <label key={q.check} className="consentimento"><input type="checkbox" checked={!faltam.includes(q.check)} onChange={() => setFaltam((fs) => (fs.includes(q.check) ? fs.filter((x) => x !== q.check) : [...fs, q.check]))} />
                <span>{q.name} (−{q.loss_pct}% se faltar)<small>{q.tip}</small></span></label>))}</div>
            <h2 className="secao">Preço da semente</h2>
            <figure className="grafico"><figcaption><h3 className="grafico-titulo">{proxy.nome}, R$ por kg (corrigido pela inflação)</h3></figcaption>
              <PrecoSemente inicio={proxy.inicio} valores={proxy.valores} nome={proxy.nome} /></figure>
            <p>Variação típica do preço: <b>{num(proxy.vol * 100, 0)}% ao ano</b>. Meses em que o grão costuma estar mais barato: <b>{proxy.melhores.map((m) => MESES[m - 1]).join(", ")}</b>, uma boa época para fazer estoque de semente.</p>
            {!g.price_code && <p className="grafico-nota">Não há série pública atualizada de {g.name.toLowerCase()}: o risco usa o preço de {proxy.nome.toLowerCase()} como referência.</p>}
            <h2 className="secao">Clima da região</h2>
            {!reg.hot || !reg.cold ? <p className="grafico-vazio">Sem dados de clima para esta região.</p> : (<>
              <figure className="grafico"><figcaption><h3 className="grafico-titulo">% dos dias em cada mês (últimos 5 anos)</h3>
                <ul className="grafico-legenda"><li><i className="caixa-cor serie-1" />Dias acima de {D.const.HOT_C} °C</li><li><i className="caixa-cor serie-2" />Noites abaixo de {D.const.COLD_C} °C</li></ul></figcaption>
                <ClimaMes hot={reg.hot} cold={reg.cold} quenteC={D.const.HOT_C} frioC={D.const.COLD_C} /></figure>
              <p>{num((reg.quente ?? 0) * 100, 0)}% dos dias passam de {D.const.HOT_C} °C e {num((reg.frio ?? 0) * 100, 0)}% das noites ficam abaixo de {D.const.COLD_C} °C. Perda estimada pelo clima: <b>{num(exp.perda, 0)}%</b>. {escolhidas.includes("AR_COND") ? "O ar-condicionado escolhido protege a sala." : exp.perda > 3 ? "Considere o nível avançado (ar-condicionado) ou ao menos exaustor e isolamento." : "O clima da região dá pouca perda com as peças escolhidas."} (Os dados não têm umidade do ar.)</p>
            </>)}
            {D.oni && <p>Oceano Pacífico (índice ONI) em {mesCurto(D.oni[0])}: <b>{num(D.oni[1])}</b>, {D.oni[1] >= 0.5 ? "El Niño" : D.oni[1] <= -0.5 ? "La Niña" : "neutro"}. Fases fortes mexem com chuva, safra e preço dos grãos.</p>}
            {reg.alertas.length > 0 && <><h3>Alertas de clima recentes para a região</h3><ul className="noticias-lista">{reg.alertas.map((a) => <li key={a.url}>{a.data.split("-").reverse().join("/")}: <a href={a.url} target="_blank" rel="noopener noreferrer">{a.titulo}</a></li>)}</ul></>}
            <h2 className="secao">Notícias recentes</h2>
            {!nt.length ? <p className="grafico-vazio">Nenhuma notícia guardada na última atualização.</p> : (<>
              <ul className="noticias-lista">{nt.slice(0, 15).map((n) => <li key={n.url}>{n.data.split("-").reverse().join("/")}, {TIPO_TXT[n.tipo] ?? n.tipo}{n.alta ? ", alta de preço" : ""}: <a href={n.url} target="_blank" rel="noopener noreferrer">{n.titulo}</a></li>)}</ul>
              <p className="grafico-nota">{nRisco} notícias de risco (clima, mercado externo, logística ou alta de preço) entram na nota.</p>
            </>)}
          </>)}

          {aba === 5 && (<>
            <h2 className="secao">Guardar esta simulação</h2>
            <div className="precos-escolha">
              <label>Nome<input value={nomeSim} placeholder={nomeAuto} onChange={(e) => setNomeSim(e.target.value)} /></label>
              <div className="guardar"><button type="button" className="botao" onClick={guardar}>Guardar neste aparelho</button></div>
            </div>
            {guardadas.length > 0 && (<>
              <h2 className="secao">Comparar simulações guardadas</h2>
              <div className="pacote-chips" role="group" aria-label="Simulações para comparar">
                {guardadas.map((x) => <button key={x.Nome} type="button" className="chip" aria-pressed={escolhidasComp.includes(x.Nome)}
                  onClick={() => setCompara(escolhidasComp.includes(x.Nome) ? escolhidasComp.filter((n) => n !== x.Nome) : [...escolhidasComp, x.Nome])}>{x.Nome}</button>)}
              </div>
              {escolhidasComp.length > 0 && <div className="tabela-rolavel"><table className="panorama">
                <thead><tr><th scope="col">Item</th>{escolhidasComp.map((n) => <th key={n} scope="col">{n}</th>)}</tr></thead>
                <tbody>{Object.keys(resumo).map((k) => <tr key={k}><th scope="row">{k}</th>{escolhidasComp.map((n) => <td key={n}>{guardadas.find((x) => x.Nome === n)?.[k] ?? ""}</td>)}</tr>)}</tbody>
              </table></div>}
            </>)}
            <h2 className="secao">Relatório</h2>
            <div className="relatorio">
              <h3>Viabilidade de forragem hidropônica: {nomeSim || nomeAuto}</h3>
              <dl className="relatorio-lista">{Object.entries(resumo).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
              <h4>Investimento</h4>
              <dl className="relatorio-lista">{conta.map((p) => <div key={p.item}><dt>{p.name}</dt><dd>{num(p.qty, 0)} × {brl(p.price)} = {brl(p.total)}</dd></div>)}
                {extras.map((e, i) => <div key={i}><dt>{e.material || "Material"}</dt><dd>{num(e.qtd, 0)} × {brl(e.preco)}</dd></div>)}</dl>
              <p className="grafico-nota">Estimativa para estudo. Confirme orçamentos e ajuste a dieta com um nutricionista. Gerado pelo Preço Seguro.</p>
            </div>
            <button type="button" className="botao" onClick={() => window.print()}>Imprimir ou salvar em PDF</button>
          </>)}
          </Suspense>
        </div>
      </section>
    </main>
    <Rodape />
  </>);
}
