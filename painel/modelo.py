"""Modelo Preditivo Sazonal (MPS) — versão 2. As contas usadas por todas as páginas do painel.

Como funciona, em linguagem simples:
1. Para cada produto montamos uma série MÊS A MÊS contínua (mediana dos preços diários do mês).
   - Alho, cenoura e cebola: sua planilha de BH (2017+), emendada com a Conab BH quando falta mês.
   - Outras culturas: cada Ceasa do país com pelo menos 3 anos de dados (índice combinado).
2. ÉPOCA (índice sazonal): preço do mês ÷ média móvel de 12 meses ao redor dele. Usamos a mediana
   entre anos e Ceasas, o que tira a inflação e os choques isolados.
3. CENÁRIOS: para cada ano do histórico, quanto o preço real nos meses de venda ficou acima ou abaixo
   da TENDÊNCIA de longo prazo. Isso junta a época e o nível do ano (anos bons e ruins), sem contar nada duas vezes.
4. PREÇO NORMAL na Ceasa escolhida: média dos últimos 24 meses sem o efeito da época, corrigida pela
   inflação até a data da venda. Preço esperado = preço normal × cenário.
5. Preço ao produtor = preço na Ceasa × (1 − diferença). Lucro = preço ao produtor × produção vendável − custo.
"""
import math
import os
import sqlite3
import tempfile
from datetime import date, timedelta
from pathlib import Path

import numpy as np
import pandas as pd
import streamlit as st

NOME_MODELO = "Modelo Preditivo Sazonal"
VERSAO = "2"
PASTA = Path(__file__).resolve().parent.parent
BANCO_LOCAL = PASTA / "dados" / "precos.db"
PASTA_ONLINE = PASTA / "online"


def _banco_online():
    """Versão online: monta um banco temporário a partir dos .parquet públicos (sem a planilha própria)."""
    destino = Path(tempfile.gettempdir()) / "precoseguro_online.db"
    pqs = sorted(PASTA_ONLINE.glob("*.parquet"))
    if destino.exists() and all(p.stat().st_mtime <= destino.stat().st_mtime for p in pqs):
        return destino
    provisorio = destino.with_suffix(f".{os.getpid()}.tmp")
    con = sqlite3.connect(provisorio)
    try:
        for p in pqs:
            pd.read_parquet(p).to_sql(p.stem, con, index=False, if_exists="replace")
        if any(p.stem == "precos" for p in pqs):
            con.execute("CREATE INDEX IF NOT EXISTS idx_prod ON precos (produto, ceasa, data)")
        con.commit()
    finally:
        con.close()  # no Windows, "with" não fecha o arquivo
    os.replace(provisorio, destino)
    return destino


# Modo online: quando não há banco local (servidor na internet) ou quando PRECO_SEGURO_ONLINE=1 (teste).
ONLINE = os.environ.get("PRECO_SEGURO_ONLINE") == "1" or not BANCO_LOCAL.exists()
BANCO = _banco_online() if ONLINE and PASTA_ONLINE.exists() else BANCO_LOCAL
CULTURAS = PASTA / "dados" / "culturas.csv"
CUSTOS = PASTA / "dados" / "custos.csv"
PERDAS = PASTA / "dados" / "perdas.csv"

MESES = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"]
MESES_LONGO = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto",
               "setembro", "outubro", "novembro", "dezembro"]
UNIDADES = {"KG": "kg", "DZ": "dúzia", "UN": "unidade"}
REGIOES = {
    "Alto Paranaíba — São Gotardo / PADAP (MG)": ("cal_altitude_cerrado", "CEASAMINAS - BELO HORIZONTE"),
    "Sul de Minas / Mantiqueira (MG)": ("cal_altitude_fria", "CEASAMINAS - BELO HORIZONTE"),
    "Região Serrana (RJ)": ("cal_altitude_fria", "CEASA/RJ - RIO DE JANEIRO"),
    "Cinturão Verde / Interior (SP)": ("cal_planalto", "CEAGESP - SAO PAULO"),
    "Outra região do Sudeste (calendário geral)": ("cal_planalto", "CEASA/RJ - RIO DE JANEIRO"),
}
DESCONTO_PADRAO = 15      # % que o produtor recebe a menos que a Ceasa (usuário: 10 a 20%, às vezes mais)
INFLACAO_PADRAO = 4.5     # % ao ano, para levar o preço de hoje até a data da venda (estimativa)
QUEDA_FORA_EPOCA = 20     # % de produtividade a menos quando se planta fora da época (estimativa)
BRASIL = "BRASIL - MÉDIA DE TODAS AS CEASAS"
MIN_CEASAS_BRASIL = 5
MIN_MESES_SERIE = 36      # mínimo de meses para uma Ceasa entrar no índice combinado
METODOS = ["Preço normal dos últimos 24 meses (recomendado)", "Tendência de longo prazo", "Último ano completo"]

# Boletins da Ceagesp (São Paulo): um TIPO representativo de cada produto, sempre em R$/kg.
# Na Ceagesp o "1A" é o tipo mais barato e "3A"/"Especial" os mais caros; usamos o tipo do meio.
CEAGESP_BOL = "CEAGESP - SAO PAULO (BOLETINS)"
MAPA_CEAGESP = {
    "ABOBORA": ("ABÓBORA JAPONESA", "-"), "ABOBRINHA": ("ABOBRINHA ITALIANA", "2A"),
    "ALHO": ("ALHO NACIONAL", "TIPO 6"), "BATATA": ("BATATA LAVADA", "ESPECIAL"),
    "BATATA DOCE": ("BATATA-DOCE ROSADA", "1A"), "BERINJELA": ("BERINJELA COMUM", "2A"),
    "BETERRABA": ("BETERRABA", "2A"), "CARA": ("CARÁ", "2A"), "CEBOLA": ("CEBOLA NACIONAL", "CAIXA 3"),
    "CENOURA": ("CENOURA", "2A"), "CHUCHU": ("CHUCHU", "2A"), "INHAME": ("INHAME", "2A"),
    "JILO": ("JILÓ", "2A"), "MANDIOCA": ("MANDIOCA", "MÉDIA"), "MANDIOQUINHA": ("MANDIOQUINHA", "2A"),
    "MELANCIA": ("MELANCIA", "MÉDIA ( DE 7 A 10 KG)"), "MELAO AMARELO": ("MELÃO AMARELO", "08 A 09 FRUTOS"),
    "MILHO VERDE": ("MILHO VERDE", "A"), "MORANGO": ("MORANGO COMUM", "4 CUMB/2 CAM"),
    "PEPINO": ("PEPINO COMUM", "2A"), "PIMENTAO VERDE": ("PIMENTÃO VERDE", "2A"), "QUIABO": ("QUIABO", "2A"),
    "TOMATE": ("TOMATE CARMEM", "2A"), "VAGEM": ("VAGEM MACARRÃO", "2A"),
}


def ceagesp_diario(con):
    """Preço 'mais comum' dos boletins da Ceagesp no tipo representativo de cada produto."""
    if not con.execute("SELECT name FROM sqlite_master WHERE name='ceagesp'").fetchone():
        return pd.DataFrame()
    cg = pd.read_sql("SELECT data, produto, classificacao, unidade, preco_comum FROM ceagesp", con)
    partes = []
    for prod, (nome, tipo) in MAPA_CEAGESP.items():
        g = cg[(cg["produto"] == nome) & (cg["classificacao"] == tipo) & (cg["unidade"] == "KG")]
        if len(g):
            partes.append(pd.DataFrame({"uf": "SP", "ceasa": CEAGESP_BOL, "produto": prod, "unidade": "KG",
                                        "data": g["data"].values, "preco": g["preco_comum"].values}))
    return pd.concat(partes, ignore_index=True) if partes else pd.DataFrame()


# ----------------------------------------------------------------- carregamento
def media_brasil(con):
    """Preço médio do dia de todas as Ceasas do país (só a unidade principal; dias com 5+ Ceasas)."""
    b = pd.read_sql(
        "SELECT 'BR' AS uf, ? AS ceasa, produto, unidade, data, AVG(preco) AS preco, COUNT(DISTINCT ceasa) AS n_ceasas "
        "FROM precos GROUP BY produto, unidade, data", con, params=(BRASIL,))
    principal = (b.groupby(["produto", "unidade"]).size().reset_index(name="n")
                 .sort_values("n", ascending=False).drop_duplicates("produto")[["produto", "unidade"]])
    b = b.merge(principal, on=["produto", "unidade"])
    return b[b["n_ceasas"] >= MIN_CEASAS_BRASIL]


@st.cache_data(ttl=6 * 3600, show_spinner="Carregando preços…")
def carregar():
    """df: preços diários de MG/RJ/SP + média Brasil (para mostrar). mensal: mediana mensal de TODAS as Ceasas."""
    with sqlite3.connect(BANCO) as con:
        todas = pd.read_sql("SELECT uf, ceasa, produto, unidade, data, preco FROM precos", con)
        br = media_brasil(con).drop(columns="n_ceasas")
        bol = ceagesp_diario(con)
        if len(bol):
            br = pd.concat([br, bol], ignore_index=True)
        tem = con.execute("SELECT name FROM sqlite_master WHERE name='planilha_bh'").fetchone()
        pl = pd.read_sql("SELECT * FROM planilha_bh", con) if tem else pd.DataFrame()
        tem = con.execute("SELECT name FROM sqlite_master WHERE name='precos_mensal'").fetchone()
        novos = (pd.read_sql("SELECT produto, ceasa, mes, preco FROM precos_mensal "
                             "WHERE fonte LIKE 'CeasaMinas%' OR fonte LIKE 'Ceasa-RJ%'", con) if tem else pd.DataFrame())
    if len(pl) and "ceasa" not in pl.columns:
        pl["ceasa"] = "CEASAMINAS - BELO HORIZONTE"
    todas = pd.concat([todas, br], ignore_index=True)
    todas["data"] = pd.to_datetime(todas["data"])
    todas["ano"], todas["mes"] = todas["data"].dt.year, todas["data"].dt.month
    todas["periodo"] = todas["data"].dt.to_period("M")
    mensal = todas.groupby(["ceasa", "produto", "unidade", "periodo"], as_index=False)["preco"].median()
    if len(novos):
        mensal = emendar(mensal, novos.assign(periodo=pd.PeriodIndex(novos["mes"], freq="M")))
    df = todas[todas["uf"].isin(["MG", "RJ", "SP", "BR"])].drop(columns="periodo").reset_index(drop=True)
    cult = pd.read_csv(CULTURAS, sep=";", dtype=str)
    for col in ("ciclo_verao", "ciclo_inverno", "janela_verao", "janela_inverno"):
        cult[col] = cult[col].astype(int)
    custos = pd.read_csv(CUSTOS, sep=";") if CUSTOS.exists() else pd.DataFrame()
    perdas = pd.read_csv(PERDAS, sep=";") if PERDAS.exists() else pd.DataFrame()
    return df, mensal, cult, pl, custos, perdas


def emendar(mensal, novos):
    """Continue each Conab R$/kg series after its last month with a newer monthly source of the same Ceasa
    (CeasaMinas, Ceasa-RJ), rescaled to Conab's level by the median ratio over 6+ months both have.
    The ratio also converts R$/kg to Conab's unit (lettuce per dozen, cauliflower per unit)."""
    partes = [mensal]
    for (prod, ce), g in novos.groupby(["produto", "ceasa"]):
        base = mensal[(mensal["produto"] == prod) & (mensal["ceasa"] == ce)]
        if base.empty:
            continue
        un = base["unidade"].mode().iloc[0]
        base, s = base[base["unidade"] == un].set_index("periodo")["preco"], g.set_index("periodo")["preco"]
        comum = base.index.intersection(s.index)
        if len(comum) < 6:
            continue
        depois = s[s.index > base.index.max()] * float((base[comum] / s[comum]).median())
        partes.append(pd.DataFrame({"ceasa": ce, "produto": prod, "unidade": un,
                                    "periodo": depois.index, "preco": depois.values}))
    return pd.concat(partes, ignore_index=True)


# ----------------------------------------------------------------- séries
def _continua(s):
    """Série mensal com índice de períodos contínuo (meses sem dado ficam vazios)."""
    s = s.sort_index()
    return s.reindex(pd.period_range(s.index.min(), s.index.max(), freq="M"))


def _media_movel_12(s):
    """Média móvel centrada de 12 meses (2x12). Precisa dos 13 meses ao redor; senão fica vazio."""
    pesos = np.r_[0.5, np.ones(11), 0.5] / 12
    v = s.values.astype(float)
    out = np.full(len(v), np.nan)
    for i in range(6, len(v) - 6):
        janela = v[i - 6:i + 7]
        if not np.isnan(janela).any():
            out[i] = (janela * pesos).sum()
    return pd.Series(out, index=s.index)


def _tendencia(s):
    """Tendência de longo prazo em escala log (crescimento % constante)."""
    ok = s.dropna()
    if len(ok) < 12:
        return pd.Series(ok.mean(), index=s.index)
    t = np.array([p.ordinal for p in ok.index], dtype=float)
    a, b = np.polyfit(t, np.log(ok.values), 1)
    tt = np.array([p.ordinal for p in s.index], dtype=float)
    return pd.Series(np.exp(a * tt + b), index=s.index)


def serie_local(mensal, produto, ceasa):
    d = mensal[(mensal["produto"] == produto) & (mensal["ceasa"] == ceasa)]
    if d.empty:
        return pd.Series(dtype=float), None
    un = d["unidade"].mode().iloc[0]
    return _continua(d[d["unidade"] == un].set_index("periodo")["preco"]), un


@st.cache_data(ttl=6 * 3600, show_spinner=False)
def modelo_produto(_mensal, _pl, produto):
    """Monta a base, o índice sazonal, os cenários (Q = preço ÷ tendência) e a confiança de um produto.
    (O _ na frente faz o Streamlit guardar o resultado só pelo produto, sem reler as tabelas inteiras a cada vez.)"""
    mensal, pl = _mensal, _pl
    series, fonte = {}, ""
    if len(pl) and produto in set(pl["produto"]):
        p = pl[pl["produto"] == produto].copy()
        ce_pl = p["ceasa"].mode().iloc[0] if "ceasa" in p.columns else "CEASAMINAS - BELO HORIZONTE"
        p = p[p["ceasa"] == ce_pl] if "ceasa" in p.columns else p
        sigla = "BH" if "BELO HORIZONTE" in ce_pl else ce_pl.title()
        p["periodo"] = pd.PeriodIndex(p["mes"], freq="M")
        base = _continua(p.set_index("periodo")["preco"])
        bh, _ = serie_local(mensal, produto, ce_pl)
        if len(bh):
            comum = base.dropna().index.intersection(bh.dropna().index)
            k = float((bh[comum] / base[comum]).median()) if len(comum) >= 6 else 1.0
            novos = bh.dropna().index.difference(base.dropna().index)
            if len(novos):
                juntos = pd.concat([base.dropna(), bh[novos] / k]).sort_index()
                base = _continua(juntos)
        ok = base.dropna()
        quem = "Planilha de produtor (só o desenho, sem R$)" if "relativo" in p.columns else "Sua planilha"
        fonte = f"{quem} de {sigla} ({ok.index.min().year}–{ok.index.max().year})"
        if ok.index.max().year > p["periodo"].max().year:
            fonte = (f"{quem} de {sigla} ({ok.index.min().year}–{p['periodo'].max().year}) "
                     f"+ Conab {sigla} até {ok.index.max().year}")
        series[fonte] = base
    else:
        d = mensal[(mensal["produto"] == produto) & (mensal["ceasa"] != BRASIL)]
        if len(d):
            un = d["unidade"].mode().iloc[0]
            for ce, g in d[d["unidade"] == un].groupby("ceasa"):
                s = _continua(g.set_index("periodo")["preco"])
                if s.notna().sum() >= MIN_MESES_SERIE:
                    series[ce] = s
        org = "Conab + boletins Ceagesp" if CEAGESP_BOL in series else "Conab"
        org += " + CeasaMinas mensal" if "CEASAMINAS - BELO HORIZONTE" in series else ""  # spliced in by emendar()
        fonte = f"Índice combinado de {len(series)} Ceasas ({org}, {_anos_txt(series)})"
    if not series:
        return None

    razoes, Q = [], {}
    for nome, s in series.items():
        r = s / _media_movel_12(s)
        razoes.append(r.rename(nome))
        q = s / _tendencia(s)
        Q[nome] = q / q.mean()  # nivelado: em média, cenário = 1 (preço normal)
    R = pd.concat(razoes, axis=1)
    R["ano"], R["mes"] = [p.year for p in R.index], [p.month for p in R.index]
    longa = R.melt(id_vars=["ano", "mes"], var_name="serie", value_name="r").dropna()
    indice = longa.groupby("mes")["r"].median().reindex(range(1, 13))
    indice = indice / indice.mean()
    perfil = longa.groupby(["ano", "mes"])["r"].median().unstack().reindex(columns=range(1, 13))
    perfil = perfil / perfil.mean(axis=1).values[:, None]
    estab, n_comp = _estabilidade(perfil)
    Qdf = pd.concat(Q, axis=1)
    anos = sorted({p.year for p in Qdf.dropna(how="all").index})
    # Confiabilidade da época MÉDIA (Spearman-Brown): quanto mais anos, mais confiável a média
    if pd.notna(estab) and n_comp >= 2:
        r = max(estab, 0.0)
        confiab = n_comp * r / (1 + (n_comp - 1) * r) if r > 0 else 0.0
    else:
        confiab = float("nan")
    return {"fonte": fonte, "indice": indice, "perfil": perfil, "Q": Qdf, "estabilidade": estab,
            "confiabilidade": confiab, "anos_completos": n_comp,
            "anos": anos, "n_series": len(series), "series": series}


def _anos_txt(series):
    if not series:
        return "—"
    ini = min(s.dropna().index.min().year for s in series.values())
    fim = max(s.dropna().index.max().year for s in series.values())
    return f"{ini}–{fim}"


def _estabilidade(perfil):
    """Quanto o desenho da época se repete entre anos (correlação média entre anos completos)."""
    ok = perfil[perfil.notna().sum(axis=1) >= 10]
    if len(ok) < 2:
        return float("nan"), len(ok)
    c = ok.T.corr().values
    return float(np.nanmean(c[np.triu_indices(len(ok), 1)])), len(ok)


def confianca(mod):
    """Alta / Média / Baixa pela confiabilidade da época média (Spearman-Brown)."""
    c = mod["confiabilidade"]
    if pd.isna(c) or mod["anos_completos"] < 3:
        return "Baixa"
    return "Alta" if c >= 0.75 else "Média" if c >= 0.5 else "Baixa"


def esperado(R):
    """Valor esperado do cenário: média aparada (tira o maior e o menor ano quando há 5+ anos)."""
    v = np.sort(np.asarray(R, dtype=float))
    if len(v) >= 5:
        v = v[1:-1]
    return float(v.mean()) if len(v) else float("nan")


# ----------------------------------------------------------------- janela de venda e cenários
def pesos_venda(inicio, dias):
    """Quantos dias de venda caem em cada (ano, mês)."""
    pesos = {}
    for i in range(max(dias, 1)):
        d = inicio + timedelta(days=i)
        pesos[(d.year, d.month)] = pesos.get((d.year, d.month), 0) + 1
    return pesos


def meses_da_venda(inicio, dias):
    return [m for (_, m) in pesos_venda(inicio, dias)]


def _desloca(d, anos):
    try:
        return d.replace(year=d.year + anos)
    except ValueError:  # 29 de fevereiro
        return d.replace(year=d.year + anos, day=28)


def cenarios(mod, inicio, dias):
    """Para cada ano do histórico: preço real nos dias de venda ÷ tendência (mediana entre as séries).
    O ano do cenário é o ano em que a venda começa; a janela segue a sequência real de meses."""
    Q = mod["Q"]
    out = {}
    for ano in mod["anos"]:
        ini = _desloca(inicio, ano - inicio.year)
        w = pesos_venda(ini, dias)
        per = [pd.Period(year=y, month=m, freq="M") for (y, m) in w]
        if any(p not in Q.index for p in per):
            continue
        sub = Q.loc[per]
        if sub.isna().all(axis=0).all():
            continue
        pesos = np.array(list(w.values()), dtype=float)
        vals = []
        for col in sub.columns:
            v = sub[col].values
            if not np.isnan(v).any():
                vals.append(float((v * pesos).sum() / pesos.sum()))
        if vals:
            out[ano] = float(np.median(vals))
    return pd.Series(out, dtype=float)


def fator_epoca(mod, inicio, dias):
    """Índice sazonal médio dos dias de venda (só a época, sem o nível do ano)."""
    w = pesos_venda(inicio, dias)
    tot = sum(w.values())
    return sum(mod["indice"][m] * n for (_, m), n in w.items()) / tot


# ----------------------------------------------------------------- preço normal na Ceasa escolhida
def preco_normal(mensal, mod, produto, ceasa, data_venda, metodo, inflacao):
    """Preço 'normal' (sem época) na Ceasa escolhida, levado até a data da venda.
    Devolve (valor, explicação, {método: valor} para mostrar a faixa)."""
    s, _ = serie_local(mensal, produto, ceasa)
    s = s.dropna()
    if s.empty:
        return float("nan"), "sem dados nesta Ceasa", {}
    meses_ate = lambda p: (data_venda.year - p.year) * 12 + (data_venda.month - p.month)
    corr = lambda p: (1 + inflacao) ** (meses_ate(p) / 12)
    saz = mod["indice"]
    res = {}
    ult = s.iloc[-24:]
    des = ult / [saz[p.month] for p in ult.index]
    centro = ult.index[len(ult) // 2]
    res[METODOS[0]] = (float(des.mean()) * corr(centro),
                       f"média sem época de {ult.index[0].strftime('%m/%Y')} a {ult.index[-1].strftime('%m/%Y')}, "
                       f"corrigida por {num(inflacao * 100)}% ao ano até {data_venda:%m/%Y}")
    anos_ok = s.groupby([p.year for p in s.index]).size()
    anos_ok = anos_ok[anos_ok >= 10]
    if len(anos_ok):
        a = int(anos_ok.index.max())
        res[METODOS[2]] = (float(s[[p.year == a for p in s.index]].mean()) * corr(pd.Period(year=a, month=7, freq="M")),
                           f"média de {a}, corrigida pela inflação até {data_venda:%m/%Y}")
    base = list(mod["series"].values())[0]
    if mod["n_series"] == 1 and base.notna().sum() >= 72:  # só com série longa (6+ anos)
        comum = base.dropna().index.intersection(s.index)
        if len(comum) >= 6:
            k = float((s[comum] / base[comum]).median())
            tend = _tendencia(base)
            ult_p = tend.index[-1]
            cres = (tend.iloc[-1] / tend.iloc[-13]) if len(tend) > 13 else 1.0
            val = tend.iloc[-1] * k * cres ** (meses_ate(ult_p) / 12)
            res[METODOS[1]] = (float(val), f"tendência de {base.dropna().index.min().year}–{ult_p.year} "
                                           f"({cres - 1:+.1%} ao ano), no nível desta Ceasa")
    if metodo in res:
        v, txt = res[metodo]
    else:
        v, txt = res[METODOS[0]]
        motivo = ("precisa de pelo menos 6 anos de série" if metodo == METODOS[1]
                  else "precisa de um ano com pelo menos 10 meses de preço nesta Ceasa")
        txt += f" (o método escolhido {motivo}; usei o recomendado)"
    return v, txt, {k: v_ for k, (v_, _) in res.items()}


# ----------------------------------------------------------------- eventos (notícias)
EVENTOS = PASTA / "dados" / "eventos.csv"


def carregar_eventos():
    if not EVENTOS.exists():
        return pd.DataFrame()
    ev = pd.read_csv(EVENTOS, sep=";", dtype=str).dropna(subset=["mes", "titulo", "url"])
    if "conferida" not in ev.columns:
        ev["conferida"] = "sim"
    ev["conferida"] = ev["conferida"].fillna("sim").str.strip().str.lower()
    ev["produtos"] = ev["produtos"].fillna("").str.split("|")
    ev["ceasa_medida"] = ev["ceasa_medida"].fillna(CEAGESP_BOL)
    return ev


def _desvios(adj, antes, depois):
    """Para cada mês t: maior variação nos 'depois' meses a partir de t, vs média dos 'antes' meses anteriores."""
    out = {}
    idx = adj.index
    for t in idx:
        ant = adj[(idx >= t - antes) & (idx < t)].dropna()
        dep = adj[(idx >= t) & (idx < t + depois)].dropna()
        if len(ant) >= 2 and len(dep) >= 1:
            d = dep / ant.mean() - 1
            out[t] = float(d.iloc[int(np.argmax(np.abs(d.values)))])
    return pd.Series(out, dtype=float)


def efeito_evento(mensal, mod, produto, ceasa, mes, antes=3, depois=2):
    """Variação do preço depois do evento, já sem o efeito da época, e o quanto isso é raro no histórico."""
    if mod is None:
        return None
    if ceasa == "BASE":
        s = list(mod["series"].values())[0] if mod["n_series"] == 1 else serie_local(mensal, produto, "CEASAMINAS - BELO HORIZONTE")[0]
        onde = mod["fonte"] if mod["n_series"] == 1 else "Conab BH"
    else:
        s, _ = serie_local(mensal, produto, ceasa)
        onde = ceasa.title()
    s = s.dropna()
    if s.empty:
        return None
    s = _continua(s)
    adj = s / np.array([mod["indice"][p.month] for p in s.index])
    desv = _desvios(adj, antes, depois)
    t = pd.Period(mes, freq="M")
    if t not in desv.index:
        return None
    v = desv[t]
    raro = float((desv.abs() >= abs(v)).mean())
    return {"efeito": v, "raridade": raro, "n_meses": len(desv), "onde": onde, "serie": s}


# ----------------------------------------------------------------- dinheiro e estatística
def lucro_ha(preco_ceasa, desconto, prod_t_ha, perda, custo_ha):
    return preco_ceasa * (1 - desconto) * prod_t_ha * 1000 * (1 - perda) - custo_ha


def preco_empate(desconto, prod_t_ha, perda, custo_ha):
    vendavel = prod_t_ha * 1000 * (1 - perda) * (1 - desconto)
    return custo_ha / vendavel if vendavel > 0 else float("nan")


def perdas_de(perdas, produto):
    if perdas is None or perdas.empty:
        return 0.10, 0.30
    linha = perdas[perdas["produto"] == produto]
    if linha.empty:
        linha = perdas[perdas["produto"] == "PADRAO"]
    if linha.empty:
        return 0.10, 0.30
    return float(linha.iloc[0]["perda_tipica_pct"]) / 100, float(linha.iloc[0]["perda_ano_ruim_pct"]) / 100


def chance_acaso(k, n):
    """Teste do sinal: chance de 'ganhar' k ou mais de n anos por puro acaso (moeda 50/50)."""
    if n == 0:
        return float("nan")
    return sum(math.comb(n, i) for i in range(k, n + 1)) / 2 ** n


def wilson_inferior(k, n, z=1.2816):
    """Limite inferior (80%) da proporção — penaliza amostras pequenas (3 de 3 < 9 de 9)."""
    if n == 0:
        return float("nan")
    p = k / n
    den = 1 + z * z / n
    centro = p + z * z / (2 * n)
    raio = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n))
    return (centro - raio) / den


def intervalo_bootstrap(x, vezes=2000, nivel=0.90, semente=42):
    x = np.asarray(x, dtype=float)
    if len(x) < 3:
        return float("nan"), float("nan")
    rng = np.random.default_rng(semente)
    medias = rng.choice(x, size=(vezes, len(x)), replace=True).mean(axis=1)
    a = (1 - nivel) / 2
    return float(np.quantile(medias, a)), float(np.quantile(medias, 1 - a))


def resumo_teste(dif):
    """Veredito do teste justo (A × B) a partir da diferença ano a ano (positivo = B melhor). Usado no HF e no agro."""
    n, k = len(dif), int((dif > 0).sum())
    lo, hi = intervalo_bootstrap(dif.values)
    # teste dos dois lados: chance de QUALQUER uma das estratégias ganhar tantos anos por acaso
    p = min(1.0, 2 * chance_acaso(max(k, n - k), n)) if n else float("nan")
    if n < 5:
        v = "Inconclusivo: poucos anos de histórico"
    elif lo > 0:
        v = "B é melhor — diferença consistente"
    elif hi < 0:
        v = "A é melhor — diferença consistente"
    else:
        v = "Sem diferença clara entre A e B"
    return {"n": n, "k": k, "lo": lo, "hi": hi, "p": p, "veredito": v,
            "sem_ext": dif.drop(index=dif.abs().idxmax()).mean() if n > 2 else float("nan"),
            "ano_ext": dif.abs().idxmax() if n else None}


# Quanto o plantio de cada mês é "de inverno" (0 = verão pleno, 1 = inverno pleno). Transição gradual:
# nov-jan = verão; abr-jun = inverno; fev-mar e jul-out ficam no meio do caminho.
PESO_INVERNO = {1: 0, 2: 1 / 3, 3: 2 / 3, 4: 1, 5: 1, 6: 1, 7: 0.8, 8: 0.6, 9: 0.4, 10: 0.2, 11: 0, 12: 0}


def ciclo_janela(linha, plantio):
    """Dias até começar a colher e dias de colheita/venda para um plantio nesta data (verão → inverno, gradual)."""
    w = PESO_INVERNO[plantio.month]
    ciclo = round(linha["ciclo_verao"] + (linha["ciclo_inverno"] - linha["ciclo_verao"]) * w)
    janela = round(linha["janela_verao"] + (linha["janela_inverno"] - linha["janela_verao"]) * w)
    return int(ciclo), int(janela)


def texto_ciclo(linha):
    """Ex.: 'ciclo de 120 (verão) a 135 dias (inverno) e colheita por 20 a 30 dias'."""
    cv, ci, jv, ji = (int(linha[k]) for k in ("ciclo_verao", "ciclo_inverno", "janela_verao", "janela_inverno"))
    c = f"ciclo de {cv} dias" if cv == ci else f"ciclo de {cv} (verão) a {ci} dias (inverno)"
    j = f"colheita/venda por cerca de {jv} dias" if jv == ji else f"colheita/venda por {jv} a {ji} dias"
    return f"{c} e {j}"


def data_plantio(mes, hoje=None):
    """Dia 15 do próximo mês 'mes' que ainda não passou."""
    hoje = hoje or date.today()
    d = date(hoje.year, mes, 15)
    return d if d >= hoje else date(hoje.year + 1, mes, 15)


def brl(v, casas=2):
    if v is None or pd.isna(v):
        return "—"
    txt = f"R$ {v:,.{casas}f}".replace(",", "X").replace(".", ",").replace("X", ".")
    return txt.replace("R$ -", "−R$ ")


def pct(v):
    return "—" if pd.isna(v) else f"{v:+.0f}%".replace("+", "▲ ").replace("-", "▼ ")


def num(v, casas=1):
    return f"{v:.{casas}f}".replace(".", ",")


def prova_passado(mod, n_top=3, min_treino=3):
    """Para cada ano Y: escolhe os n_top meses mais caros usando SÓ os anos antes de Y; mede o ganho real em Y."""
    razoes = []
    for nome_s, serie in mod["series"].items():
        r = serie / _media_movel_12(serie)
        d = pd.DataFrame({"serie": nome_s, "ano": [p.year for p in r.index], "mes": [p.month for p in r.index],
                          "r": r.values, "preco": serie.values}).dropna(subset=["preco"])
        # preço de cada mês ÷ média DA MESMA série naquele ano (só anos completos): assim a troca de Ceasas
        # que informam no meio do ano não vira "época" falsa
        cheio = d.groupby("ano")["mes"].transform("nunique") == 12
        d["rel"] = np.where(cheio, d["preco"] / d.groupby("ano")["preco"].transform("mean"), np.nan)
        razoes.append(d)
    tudo = pd.concat(razoes)
    linhas = []
    for ano in sorted(tudo["ano"].unique()):
        treino = tudo[(tudo["ano"] < ano)].dropna(subset=["r"])
        if treino["ano"].nunique() < min_treino:
            continue
        idx = treino.groupby("mes")["r"].median()
        if len(idx) < 12:
            continue
        top = list(idx.sort_values(ascending=False).head(n_top).index)
        real = tudo[tudo["ano"] == ano].dropna(subset=["rel"]).groupby("mes")["rel"].median()
        if len(real) < 12:
            continue
        linhas.append({"ano": ano, "anos_treino": treino["ano"].nunique(), "previstos": top,
                       "mais_caros": list(real.sort_values(ascending=False).head(n_top).index),
                       "ganho": real[top].mean() / real.mean() - 1,
                       "acertos_top6": len(set(top) & set(real.sort_values(ascending=False).head(6).index))})
    return pd.DataFrame(linhas)
