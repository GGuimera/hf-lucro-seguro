"""Export the data the new website (web/) reads, as small JSON files.

Free data goes to web/public/dados/ (published with the site). Only real prices are exported here;
months without data stay out, so the site shows them empty and fills them when data arrives.

Usage (inside the project folder):
    .venv\\Scripts\\python.exe coleta\\exportar_web.py
"""
import json
import math
import re
import sqlite3
import sys
import unicodedata
import warnings
from pathlib import Path

warnings.filterwarnings("ignore")  # st.cache_data warns when run outside Streamlit
PASTA = Path(__file__).resolve().parent.parent
sys.path.append(str(PASTA / "painel"))
import modelo as M  # noqa: E402

SAIDA = PASTA / "web" / "public" / "dados"
# Label -> sources of that market; the one with the newest month wins (Ceagesp bulletins run past Conab).
MERCADOS = {"Ceasa BH": ["CEASAMINAS - BELO HORIZONTE"], "Ceagesp SP": ["CEAGESP - SAO PAULO", M.CEAGESP_BOL],
            "Ceasa RJ": ["CEASA/RJ - RIO DE JANEIRO"], "Média Brasil": [M.BRASIL]}
CALENDARIOS = {"cal_altitude_cerrado": "Cerrado de altitude (MG)", "cal_altitude_fria": "Serra fria (MG/RJ)",
               "cal_planalto": "Planalto (SP e geral)"}


def _num(v, casas=2):
    return None if v is None or (isinstance(v, float) and math.isnan(v)) else round(float(v), casas)


def precos_recentes(mensal, produto):
    """Last 24 real monthly prices per main market (R$ per the market's unit)."""
    out = {}
    for rotulo, fontes in MERCADOS.items():
        opcoes = [(s.dropna(), un) for s, un in (M.serie_local(mensal, produto, ce) for ce in fontes)]
        opcoes = [(s, un) for s, un in opcoes if not s.empty]
        if not opcoes:
            continue
        s, un = max(opcoes, key=lambda o: o[0].index.max())
        s = s.iloc[-24:]
        out[rotulo] = {"unidade": M.UNIDADES.get(un, un), "meses": [str(p) for p in s.index],
                       "precos": [_num(v) for v in s.values]}
    return out


def resumo(df, mensal, cult, pl):
    culturas = []
    for _, c in cult.iterrows():
        prod = c["produto"]
        mod = M.modelo_produto(mensal, pl, prod)
        precos = precos_recentes(mensal, prod)
        if mod is None or not precos:
            continue  # no model or no price: the crop stays out until data exists
        culturas.append({
            "produto": prod, "nome": c["nome"],
            "indice": [_num(v, 3) for v in mod["indice"].values],  # >1 = month usually pricier than the year
            "confianca": M.confianca(mod), "fonte": mod["fonte"].replace("Sua planilha", "planilha de produtor"), "anos": len(mod["anos"]),
            "calendarios": {CALENDARIOS[k]: c[k] for k in CALENDARIOS if isinstance(c.get(k), str)},
            "ciclo_dias": {"verao": int(c["ciclo_verao"]), "inverno": int(c["ciclo_inverno"])},
            "precos": precos,
        })
    ultimo = max(m for c in culturas for p in c["precos"].values() for m in p["meses"])
    return {"atualizado_em": M.pd.Timestamp.now().strftime("%Y-%m-%d %H:%M"), "ultimo_mes": ultimo,
            "culturas": sorted(culturas, key=lambda c: c["nome"])}


ACENTOS = {"S J Dos Campos": "São José dos Campos", "Pres. Prudente": "Presidente Prudente", "Sao ": "São ",
           "Ribeirao": "Ribeirão", "Uberlandia": "Uberlândia", "Jose ": "José ", "Aracatuba": "Araçatuba",
           "Marilia": "Marília", "José Rio Preto": "José do Rio Preto", " De ": " de ", " Do ": " do ", " Dos ": " dos ", " Da ": " da "}


def nome_mercado(ceasa, uf):
    if ceasa == M.BRASIL:
        return "Média Brasil"
    if ceasa == M.CEAGESP_BOL:
        return "São Paulo, SP (boletins)"
    if not uf:  # markets outside MG/RJ/SP: the state is in the code, "CEASA/RS - CAXIAS DO SUL"
        m = re.search(r"/([A-Z]{2}) -", ceasa)
        uf = m.group(1) if m else ""
    cidade = ceasa.split(" - ", 1)[-1].title()
    for a, b in ACENTOS.items():
        cidade = cidade.replace(a, b)
    return f"{cidade}, {uf}"


def slug(texto):
    t = unicodedata.normalize("NFKD", texto).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", t).strip("-")


def precos_produto(df, mensal, produto):
    """Daily (MG/RJ/SP/Brasil) and monthly prices of one product, one entry per market, main unit only."""
    d = df[df["produto"] == produto]
    un = d["unidade"].mode().iloc[0]
    d = d[d["unidade"] == un]
    mercados = []
    for (ceasa, uf), g in d.groupby(["ceasa", "uf"]):
        g = g.groupby("data")["preco"].mean().sort_index()
        s, un_m = M.serie_local(mensal, produto, ceasa)
        s = s.dropna() if un_m == un else s.iloc[:0]
        inicio = g.index.min()
        mercados.append({
            "id": slug(ceasa), "nome": nome_mercado(ceasa, uf), "uf": uf,
            "diario": {"inicio": f"{inicio:%Y-%m-%d}", "dias": [int((x - inicio).days) for x in g.index],
                       "precos": [_num(v) for v in g.values]},
            "mensal": {"meses": [str(p) for p in s.index], "precos": [_num(v) for v in s.values]},
        })
    return {"produto": produto, "unidade": M.UNIDADES.get(un, un.lower()),
            "mercados": sorted(mercados, key=lambda m: (m["uf"] == "BR", m["uf"], m["nome"]))}


def exportar_precos(df, mensal, cult):
    """dados/precos/<slug>.json per product plus indice.json, so a phone downloads one product at a time."""
    pasta = SAIDA / "precos"
    pasta.mkdir(parents=True, exist_ok=True)
    nomes = dict(zip(cult["produto"], cult["nome"]))
    indice = []
    for produto in sorted(df["produto"].unique()):
        p = precos_produto(df, mensal, produto)
        if not p["mercados"]:
            continue
        p["nome"] = nomes.get(produto, produto.capitalize())
        p["slug"] = slug(produto)
        (pasta / f"{p['slug']}.json").write_text(json.dumps(p, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        indice.append({"slug": p["slug"], "nome": p["nome"], "unidade": p["unidade"]})
    (pasta / "indice.json").write_text(json.dumps(sorted(indice, key=lambda i: i["nome"]), ensure_ascii=False,
                                                  separators=(",", ":")), encoding="utf-8")
    kb = sum(f.stat().st_size for f in pasta.glob("*.json")) / 1024
    print(f"precos/: {len(indice)} produtos, {kb:.0f} KB no total")


DADOS = PASTA / "dados"


def exportar_clima(cult):
    """dados/clima/polos.json (regions, crops, alert limits, news) and dados/clima/<polo>.json
    (daily history since 2000 + last saved 3-model forecast). The live forecast is fetched by the browser."""
    import sqlite3
    pasta = SAIDA / "clima"
    pasta.mkdir(parents=True, exist_ok=True)
    pd = M.pd
    nomes = dict(zip(cult["produto"], cult["nome"]))
    polos = pd.read_csv(DADOS / "polos.csv", sep=";")
    pc = pd.read_csv(DADOS / "polos_culturas.csv", sep=";")
    lim = pd.read_csv(DADOS / "clima_limites.csv", sep=";")
    nc = pd.read_csv(DADOS / "noticias_clima.csv", sep=";", dtype=str) if (DADOS / "noticias_clima.csv").exists() else pd.DataFrame()
    saida = []
    with sqlite3.connect(M.BANCO) as con:
        for p in polos.itertuples():
            cp = pc[pc["polo"] == p.polo].sort_values("participacao", ascending=False, na_position="last")
            noticias = [] if nc.empty else [
                {"data": n.data, "titulo": n.titulo, "fonte": n.fonte, "url": n.url, "tipo": n.tipo,
                 "geral": "TODOS" in n.polos.split("|"), "conferida": n.conferida == "sim"}
                for n in nc[nc["polos"].fillna("").str.split("|").map(lambda ps: p.polo in ps or "TODOS" in ps)]
                .sort_values("data", ascending=False).head(10).itertuples()]
            saida.append({"polo": p.polo, "nome": p.nome, "municipio": p.municipio_ref, "uf": p.uf, "lat": p.lat, "lon": p.lon,
                          "altitude": int(p.altitude_m),
                          "culturas": [{"produto": r.produto, "nome": nomes.get(r.produto, r.produto.capitalize()),
                                        "participacao": _num(r.participacao, 4)} for r in cp.itertuples()],
                          "noticias": noticias})
            h = pd.read_sql("SELECT data, tmax, tmin, chuva FROM clima_diario WHERE polo = ? ORDER BY data", con, params=(p.polo,))
            h["data"] = pd.to_datetime(h["data"])
            h = h.set_index("data").asfreq("D")  # one slot per day; missing days stay null
            ult = con.execute("SELECT MAX(coletado_em) FROM previsao_log WHERE polo = ?", (p.polo,)).fetchone()[0]
            prev = pd.read_sql("SELECT modelo, data, tmax, tmin, chuva FROM previsao_log WHERE polo = ? AND coletado_em = ? ORDER BY data",
                               con, params=(p.polo, ult)) if ult else pd.DataFrame(columns=["modelo"])
            arq = {"inicio": f"{h.index.min():%Y-%m-%d}" if len(h) else None,
                   "tmax": [_num(v, 1) for v in h["tmax"]], "tmin": [_num(v, 1) for v in h["tmin"]],
                   "chuva": [_num(v, 1) for v in h["chuva"]],
                   "previsao": {"coletado_em": ult, "modelos": {m: {"datas": list(g["data"]), "tmax": [_num(v, 1) for v in g["tmax"]],
                                                                    "tmin": [_num(v, 1) for v in g["tmin"]], "chuva": [_num(v, 1) for v in g["chuva"]]}
                                                                for m, g in prev.groupby("modelo")}}}
            (pasta / f"{slug(p.polo)}.json").write_text(json.dumps(arq, separators=(",", ":")), encoding="utf-8")
    limites = {r.produto: {"nome": nomes.get(r.produto, r.produto.capitalize()), "geada": r.geada_tmin, "calor": r.calor_tmax,
                           "chuva": r.chuva_dia, "chuva3": r.chuva_3dias} for r in lim.itertuples()}
    (pasta / "polos.json").write_text(json.dumps({"polos": saida, "limites": limites}, ensure_ascii=False, separators=(",", ":")),
                                      encoding="utf-8")
    kb = sum(f.stat().st_size for f in pasta.glob("*.json")) / 1024
    print(f"clima/: {len(saida)} polos, {kb:.0f} KB no total")


def exportar_noticias(df, mensal, cult, pl):
    """dados/noticias.json: each event with the measured price change per crop (season removed, M.efeito_evento)
    and the monthly price 12 months before and after it, so the page needs no calculation."""
    ev = M.carregar_eventos()
    ufs = dict(zip(df["ceasa"], df["uf"]))
    nomes = dict(zip(cult["produto"], cult["nome"]))
    modelos = {}
    eventos = []
    for _, e in ev.sort_values("mes", ascending=False).iterrows():
        produtos = []
        for p in [x for x in e["produtos"] if x]:
            if p not in modelos:
                modelos[p] = M.modelo_produto(mensal, pl, p)
            r = M.efeito_evento(mensal, modelos[p], p, e["ceasa_medida"], e["mes"])
            item = {"produto": p, "nome": nomes.get(p, p.capitalize()), "efeito": None}
            if r:
                t = M.pd.Period(e["mes"], freq="M")
                s = r["serie"].dropna()
                s = s[(s.index >= t - 12) & (s.index <= t + 12)]
                item.update({"efeito": _num(r["efeito"], 3), "raridade": _num(r["raridade"], 3), "onde": (nome_mercado(e["ceasa_medida"], ufs.get(e["ceasa_medida"], "")) if e["ceasa_medida"] != "BASE"
                                          else r["onde"].replace("Sua planilha", "planilha de produtor")),
                             "meses": [str(x) for x in s.index], "precos": [_num(v) for v in s.values]})
            produtos.append(item)
        eventos.append({"id": e["id"], "mes": e["mes"], "tipo": e["tipo"], "titulo": e["titulo"], "url": e["url"],
                        "fonte": e.get("fonte") if isinstance(e.get("fonte"), str) else "",
                        "resumo": e["resumo"] if e["conferida"] == "sim" and isinstance(e["resumo"], str) else None,
                        "imagem": e.get("imagem") if isinstance(e.get("imagem"), str) and e.get("imagem").startswith("https://") else None,
                        "produtos": produtos})
    arq = SAIDA / "noticias.json"
    arq.write_text(json.dumps(eventos, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"noticias.json: {len(eventos)} eventos, {arq.stat().st_size / 1024:.0f} KB")


# Paid data: never inside web/public (that folder is published). Local tests read it from the dev server;
# the real site will download it from the private Supabase bucket "pago" (one folder per plan).
PAGO = PASTA / "web" / "dados-pagos"


def mercado_do_produto(mensal, produto, fontes):
    """Of a market's sources, the one whose monthly series of this product reaches the latest month."""
    ops = [(ce, M.serie_local(mensal, produto, ce)[0].dropna()) for ce in fontes]
    ops = [(ce, s) for ce, s in ops if not s.empty]
    return max(ops, key=lambda o: o[1].index.max())[0] if ops else None


def exportar_plantar(mensal, cult, pl, custos, perdas):
    """agronomo/plantar.json: for each crop and planting month (day 15 of its next occurrence), the same numbers as
    painel/plantar.py with the default settings (normal price of the last 24 months, default inflation)."""
    from datetime import timedelta
    pd = M.pd
    culturas = []
    for _, c in cult.iterrows():
        mod = M.modelo_produto(mensal, pl, c["produto"])
        if mod is None:
            continue
        mercados = {rot: ce for rot, fontes in MERCADOS.items() if (ce := mercado_do_produto(mensal, c["produto"], fontes))}
        meses = []
        for mes in range(1, 13):
            plantio = M.data_plantio(mes)
            ciclo, jan = M.ciclo_janela(c, plantio)
            colheita = plantio + timedelta(days=ciclo)
            R = M.cenarios(mod, colheita, jan)
            if R.empty:
                meses.append(None)
                continue
            k, n = int((R > 1).sum()), len(R)
            pn = {}
            for rot, ce in mercados.items():
                v, _, _ = M.preco_normal(mensal, mod, c["produto"], ce, colheita + timedelta(days=jan // 2), M.METODOS[0], M.INFLACAO_PADRAO / 100)
                _, un = M.serie_local(mensal, c["produto"], ce)
                if pd.notna(v):
                    pn[rot] = {"valor": _num(v), "unidade": M.UNIDADES.get(un, un.lower()) if un else ""}
            meses.append({"plantio": f"{plantio:%Y-%m-%d}", "colheita": f"{colheita:%Y-%m-%d}", "venda": M.meses_da_venda(colheita, jan),
                          "E": _num(M.esperado(R), 4), "k": k, "n": n, "seguro": _num(M.wilson_inferior(k, n), 3),
                          "acaso": _num(M.chance_acaso(k, n), 3), "normal": pn})
        cs = custos[custos["produto"] == c["produto"]] if len(custos) else pd.DataFrame()
        custo = None
        if len(cs):
            r = cs.iloc[0]
            custo = {"custo_ha": _num(r["custo_ha_2026"], 0), "min": _num(r["custo_ha_min"], 0), "max": _num(r["custo_ha_max"], 0),
                     "custo_2017": _num(r["custo_ha_2017"], 0), "prod_t_ha": _num(r["produtividade_t_ha"], 2),
                     "perda": _num(M.perdas_de(perdas, c["produto"])[0], 3), "qualidade": str(r.get("qualidade", ""))[:1]}
        culturas.append({"produto": c["produto"], "nome": c["nome"], "confianca": M.confianca(mod),
                         "fonte": mod["fonte"].replace("Sua planilha", "planilha de produtor"),
                         "indice": [_num(v, 3) for v in mod["indice"].values],
                         "calendarios": {CALENDARIOS[k]: c[k] for k in CALENDARIOS if isinstance(c.get(k), str)},
                         "custo": custo, "meses": meses})
    destino = PAGO / "agronomo"
    destino.mkdir(parents=True, exist_ok=True)
    dados = {"atualizado_em": pd.Timestamp.now().strftime("%Y-%m-%d %H:%M"), "modelo": f"{M.NOME_MODELO} v{M.VERSAO}",
             "inflacao": M.INFLACAO_PADRAO, "culturas": culturas}
    arq = destino / "plantar.json"
    arq.write_text(json.dumps(dados, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"dados-pagos/agronomo/plantar.json: {len(culturas)} culturas, {arq.stat().st_size / 1024:.0f} KB")


def exportar_confiabilidade(df, mensal, cult, pl):
    """Agrônomo: past-years test per crop (M.prova_passado) and the measured Ceasa -> producer gap (garlic, MG)."""
    pd = M.pd
    culturas = []
    for _, c in cult.iterrows():
        mod = M.modelo_produto(mensal, pl, c["produto"])
        bt = M.prova_passado(mod) if mod else pd.DataFrame()
        anos = [{"ano": int(r.ano), "treino": int(r.anos_treino), "previstos": [int(m) for m in r.previstos],
                 "caros": [int(m) for m in r.mais_caros], "ganho": _num(r.ganho, 4), "acertos": int(r.acertos_top6)}
                for r in bt.itertuples()]
        k = sum(a["ganho"] > 0 for a in anos)
        culturas.append({"produto": c["produto"], "nome": c["nome"], "fonte": mod["fonte"].replace("Sua planilha", "planilha de produtor") if mod else None,
                         "acaso": _num(M.chance_acaso(k, len(anos)), 3) if anos else None, "anos": anos})
    alho = None
    with sqlite3.connect(M.BANCO) as con:
        tem = con.execute("SELECT name FROM sqlite_master WHERE name='preco_produtor'").fetchone()
        pp = pd.read_sql("SELECT * FROM preco_produtor WHERE nivel LIKE 'PREÇO RECEBIDO%'", con) if tem else pd.DataFrame()
    if len(pp):
        al = pp[(pp["produto"] == "ALHO") & (pp["uf"] == "MG")].groupby("mes")["preco_kg"].mean()
        bh = df[(df["produto"] == "ALHO") & (df["ceasa"] == "CEASAMINAS - BELO HORIZONTE")]
        bh = bh.groupby(bh["data"].dt.strftime("%Y-%m"))["preco"].mean()
        comum = sorted(al.index.intersection(bh.index))
        alho = {"meses": comum, "ceasa": [_num(bh[m]) for m in comum], "produtor": [_num(al[m]) for m in comum],
                "ultimo": {"mes": al.index.max(), "preco": _num(al.sort_index().iloc[-1])}, "pico": _num(al.max())}
    destino = PAGO / "agronomo"
    destino.mkdir(parents=True, exist_ok=True)
    dados = {"atualizado_em": pd.Timestamp.now().strftime("%Y-%m-%d %H:%M"), "desconto_padrao": M.DESCONTO_PADRAO,
             "culturas": culturas, "alho": alho}
    arq = destino / "confiabilidade.json"
    arq.write_text(json.dumps(dados, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"dados-pagos/agronomo/confiabilidade.json: {len(culturas)} culturas, "
          f"{sum(1 for c in culturas if c['anos'])} testáveis, {arq.stat().st_size / 1024:.0f} KB")


def exportar_artigos():
    """Agrônomo: articles split so a phone never downloads 27 MB: an index (crops + top 400),
    one file per crop (no full abstracts) and the full abstracts in 200 small files, opened on demand."""
    pd = M.pd
    with sqlite3.connect(M.BANCO) as con:
        if not con.execute("SELECT 1 FROM sqlite_master WHERE name='artigos'").fetchone():
            print("artigos: tabela ausente, nada exportado")
            return
        a = pd.read_sql("SELECT * FROM artigos WHERE titulo != ''", con)
    a = a[a["fonte"].str.contains("Embrapa") | a["area"].fillna("").ne("")]  # agronomy only, same rule as painel/artigos.py
    cult = pd.read_csv(M.PASTA / "dados" / "artigos_culturas.csv", sep=";", dtype=str)
    nomes, grupos = dict(zip(cult["cultura"], cult["nome"])), dict(zip(cult["cultura"], cult["grupo"]))
    GRUPOS = 200

    def grupo(i):  # stable bucket for the abstract files
        h = 0
        for ch in i:
            h = (h * 31 + ord(ch)) % GRUPOS
        return h

    def autores(s):
        s = s or ""
        nomes_a = [x.strip() for x in s.split(";") if x.strip()]  # ";" separates authors; "," is inside "SURNAME, I."
        return "; ".join(nomes_a[:3]) + (" et al." if len(nomes_a) > 3 else "")

    def registro(r):
        cit = None if pd.isna(r.citacoes) or r.citacoes < 0 else int(r.citacoes)
        area = r.area if isinstance(r.area, str) and r.area not in ("", "Embrapa") else None
        return {k: v for k, v in {
            "id": r.id, "t": r.titulo, "a": autores(r.autores), "y": int(r.ano), "r": r.revista or None, "u": r.url or None,
            "c": cit, "cs": [c for c in (r.culturas or "").split("|") if c], "ts": [x for x in (r.temas or "").split("|") if x],
            "m": _num(r.impacto, 0) if pd.notna(r.impacto) else 0, "p": int(r.so_pratica == 1), "o": int(r.acesso_aberto == 1),
            "ar": area, "re": r.resultado or None, "ia": r.resumo_ia or None,
            "g": grupo(r.id) if isinstance(r.resumo, str) and r.resumo else None, "en": r.idioma in ("en", "eng"),
        }.items() if v not in (None, [], False)}

    regs = [registro(r) for r in a.itertuples()]
    destino = PAGO / "agronomo" / "artigos"
    (destino / "resumos").mkdir(parents=True, exist_ok=True)
    escreve = lambda arq, obj: arq.write_text(json.dumps(obj, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    por_cult = {}
    for g in regs:
        for c in g.get("cs", []):
            por_cult.setdefault(c, []).append(g)
    for c, lista in por_cult.items():
        escreve(destino / f"{slug(c)}.json", lista)
    resumos = {}
    for r in a.itertuples():
        if isinstance(r.resumo, str) and r.resumo:
            resumos.setdefault(grupo(r.id), {})[r.id] = r.resumo
    for k, v in resumos.items():
        escreve(destino / "resumos" / f"{k}.json", v)
    topo = sorted(regs, key=lambda g: g.get("m", 0), reverse=True)[:400]
    escreve(destino / "indice.json", {
        "atualizado_em": pd.Timestamp.now().strftime("%Y-%m-%d %H:%M"), "coletado_em": str(a["coletado_em"].max()),
        "total": len(regs), "anos": [int(a["ano"].min()), int(a["ano"].max())],
        "culturas": sorted(({"cultura": c, "slug": slug(c), "nome": nomes.get(c, c), "grupo": grupos.get(c, ""), "n": len(l)}
                            for c, l in por_cult.items()), key=lambda x: (x["grupo"] or "z", x["nome"])),
        "topo": topo})
    tam = sum(f.stat().st_size for f in destino.rglob("*.json")) / 1024 / 1024
    print(f"dados-pagos/agronomo/artigos/: {len(regs)} artigos, {len(por_cult)} culturas, {len(resumos)} arquivos de resumo, {tam:.1f} MB")


def exportar_agro():
    """Agrônomo: commodities. Monthly price (nominal and in today's R$), season index, latest daily price, fertilizer
    trade ratios and the saved 16-day forecast in the producing regions. Same rules as painel/agro.py (public-site view:
    strategy test and weather proof stay out)."""
    pd, np = M.pd, M.np
    import agro_calc as A
    lista, mensal, diario, _ = A.carregar()
    if mensal.empty:
        print("agro: sem dados, nada exportado")
        return
    _, ult_ipca = A.ipca_fator(mensal)
    lim = A.limites()
    polos_df = pd.read_csv(A.POLOS, sep=";").set_index("polo")

    def meses_cheios(s):
        s = s.reindex(pd.period_range(s.index.min(), s.index.max(), freq="M"))
        return f"{s.index[0]:%Y-%m}", [_num(v, 4) if pd.notna(v) else None for v in s.values]

    def epoca(s):
        pm, _ = A.indices(s)
        return [{"m": _num(r["mean"], 6), "acima": _num(r["vezes_acima"], 4), "n": int(r["count"])} if pd.notna(r["mean"]) else None
                for _, r in pm.iterrows()]

    produtos, previsao_em = [], None
    for _, it in lista.iterrows():
        s_nom, s = A.serie(mensal, it["produto"], real=False), A.serie(mensal, it["produto"])
        if len(s) < 24:
            continue
        inicio, nominal = meses_cheios(s_nom)
        d = diario[diario["produto"] == it["produto"]].sort_values("data") if not diario.empty else pd.DataFrame()
        regioes = None
        pol = [x for x in it["polos"].split("|") if x]
        prev = A.previsao_polos(pol) if pol else pd.DataFrame()
        if len(prev):
            previsao_em = str(prev["coletado_em"].iloc[0])
            lp = lim.loc[it["produto"]] if it["produto"] in lim.index else None
            regioes = []
            for polo, g in prev.groupby("polo"):
                pm_ = g.groupby("modelo").agg(tmin=("tmin", "min"), tmax=("tmax", "max"), chuva=("chuva", "sum"))
                alertas = []
                if lp is not None:
                    n_geada = int(pm_["tmin"].le(lp["geada_tmin"]).sum())
                    n_calor = int(pm_["tmax"].ge(lp["calor_tmax"]).sum())
                    n_chuva = int(g.groupby("modelo")["chuva"].max().ge(lp["chuva_dia"]).sum())
                    if n_geada:
                        alertas.append(f"Geada ({n_geada} de 3 modelos)")
                    if n_calor:
                        alertas.append(f"Calor de {lp['calor_tmax']:.0f} °C ou mais ({n_calor} de 3)")
                    if n_chuva:
                        alertas.append(f"Chuva de {lp['chuva_dia']:.0f} mm/dia ou mais ({n_chuva} de 3)")
                regioes.append({"nome": polos_df.loc[polo, "nome"] if polo in polos_df.index else polo,
                                "tmin": [_num(pm_["tmin"].min(), 0), _num(pm_["tmin"].max(), 0)],
                                "tmax": [_num(pm_["tmax"].min(), 0), _num(pm_["tmax"].max(), 0)],
                                "chuva": [_num(pm_["chuva"].min(), 0), _num(pm_["chuva"].max(), 0)], "alertas": alertas})
        produtos.append({"produto": it["produto"], "nome": it["nome"], "grupo": it["grupo"], "tipo": it["tipo"], "unidade": it["unidade"],
                         "inicio": inicio, "nominal": nominal, "real": meses_cheios(s)[1], "epoca": epoca(s),
                         "diario": {"data": str(d["data"].iloc[-1])[:10], "valor": _num(d["valor"].iloc[-1], 4)} if len(d) else None,
                         "polos": bool(pol), "regioes": regioes})
    ferts = [x for x in ["UREIA", "KCL", "DAP", "TSP"] if x in set(lista["produto"])]
    graos = [x for x in ["SOJA", "MILHO", "CAFE_ARABICA", "CAFE_ROBUSTA", "TRIGO", "ARROZ"] if x in set(lista["produto"])]
    trocas = {}
    for f in ferts:
        for g in graos:
            rel = (A.serie(mensal, f, real=False) / A.serie(mensal, g, real=False)).dropna()
            if len(rel) <= 24:
                continue
            pmr, _ = A.indices(rel)
            inicio, valores = meses_cheios(rel)
            trocas[f"{f}|{g}"] = {"inicio": inicio, "valores": valores, "media": _num(rel[rel.index > rel.index.max() - 120].mean(), 3),
                                   "melhor": int(pmr["mean"].idxmin()), "melhor_pct": _num(pmr["mean"].min() - 1, 4),
                                   "pior": int(pmr["mean"].idxmax())}
    destino = PAGO / "agronomo"
    destino.mkdir(parents=True, exist_ok=True)
    dados = {"atualizado_em": pd.Timestamp.now().strftime("%Y-%m-%d %H:%M"), "ipca_ate": ult_ipca, "previsao_em": previsao_em,
             "produtos": produtos, "ferts": ferts, "graos": graos, "trocas": trocas}
    arq = destino / "agro.json"
    arq.write_text(json.dumps(dados, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"dados-pagos/agronomo/agro.json: {len(produtos)} produtos, {len(trocas)} relações de troca, {arq.stat().st_size / 1024:.0f} KB")


def exportar_forragem():
    """Agrônomo: hydroponic fodder simulator inputs. The browser redoes painel/forragem_calc.py with these tables;
    prices, climate per region, the grain risk series, ONI, news and weather alerts are a daily snapshot."""
    pd, np = M.pd, M.np
    import agro_calc as A
    import forragem_calc as F
    import regiao as RG
    lista, mensal, _, _ = A.carregar()
    R = F.load_reference()
    G, AN, FE, PARTS, Q = R["grains"], R["animals"], R["feeds"], R["parts"], R["quality"]
    ipca, ult_ipca = A.ipca_fator(mensal)
    limpa = lambda df: json.loads(df.to_json(orient="records", force_ascii=False))
    graos = []
    for g, r in G.iterrows():
        preco, fonte, ref = F.grain_price(r, mensal, lista)
        graos.append(dict(limpa(r.to_frame().T)[0], grain=g, preco_kg=_num(preco, 8), fonte_preco=fonte, ref_preco=str(ref)))
    feeds = [dict(limpa(r.to_frame().T)[0], feed=f, price_kg=_num(F.feed_price(r, mensal, lista), 8)) for f, r in FE.iterrows()]
    pecas = PARTS.assign(price=PARTS["price"] * ipca(PARTS["price_date"].str[:7].tolist()))
    leite = mensal[mensal["produto"] == "LEITE"].sort_values("mes").iloc[-1]
    regioes = []
    for polo, r in F.regions().iterrows():
        por_mes, quente, frio = F.climate_fit(polo)
        regioes.append({"polo": polo, "nome": r["nome"], "uf": r["uf"],
                        "hot": None if por_mes.empty else [_num(v, 4) for v in por_mes["hot"]],
                        "cold": None if por_mes.empty else [_num(v, 4) for v in por_mes["cold"]],
                        "quente": _num(quente, 4) if pd.notna(quente) else None, "frio": _num(frio, 4) if pd.notna(frio) else None,
                        "alertas": limpa(F.weather_alerts(polo)[["data", "titulo", "url"]]) if len(F.weather_alerts(polo)) else []})
    proxies = {}
    for code in G["risk_proxy"].unique():
        s = F.series_brl_kg(mensal, lista, code)
        melhores, idx = F.best_buy_months(s)
        tail = s.tail(121)
        proxies[code] = {"nome": lista.set_index("produto").loc[code, "nome"], "inicio": f"{tail.index[0]:%Y-%m}",
                         "valores": [_num(v, 4) for v in tail.values], "vol": _num(F.volatility_year(s), 4),
                         "melhores": [int(m) for m in melhores], "idx": {int(k): _num(v, 4) for k, v in idx.items()}}
    noticias = {}
    for g in G["name"]:
        try:
            nt = F.news(g)
        except Exception:
            nt = pd.DataFrame()
        noticias[g] = [] if nt.empty else [{"data": str(x.date), "titulo": x.title, "tipo": x.type, "alta": bool(x.up), "url": x.url}
                                           for x in nt.itertuples()]
    oni = F.latest_oni()
    destino = PAGO / "agronomo"
    destino.mkdir(parents=True, exist_ok=True)
    dados = {"atualizado_em": pd.Timestamp.now().strftime("%Y-%m-%d %H:%M"), "ipca_ate": ult_ipca, "regiao_padrao": RG.atual(),
             "leite": {"preco": _num(leite["valor"], 2), "mes": leite["mes"]}, "oni": list(oni) if oni else None,
             "graos": graos, "animais": [dict(x, animal=a) for a, x in zip(AN.index, limpa(AN))], "alimentos": feeds,
             "pecas": limpa(pecas), "qualidade": limpa(Q), "regioes": regioes, "proxies": proxies, "noticias": noticias,
             "const": {"HOT_C": F.HOT_C, "COLD_C": F.COLD_C}}
    arq = destino / "forragem.json"
    arq.write_text(json.dumps(dados, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"dados-pagos/agronomo/forragem.json: {len(graos)} grãos, {len(regioes)} regiões, "
          f"{sum(len(v) for v in noticias.values())} notícias, {arq.stat().st_size / 1024:.0f} KB")


def _serie_mensal(s, casas=4):
    """Monthly series (PeriodIndex) -> start month + consecutive values; missing months stay null."""
    s = s.dropna()
    if s.empty:
        return None
    s = s.reindex(M.pd.period_range(s.index.min(), s.index.max(), freq="M"))
    return {"inicio": f"{s.index[0]:%Y-%m}", "valores": [_num(v, casas) if M.pd.notna(v) else None for v in s.values]}


def _testes(R, chaves):
    """Statistical test rows as plain JSON (same columns as the Streamlit tables)."""
    pd = M.pd
    return [{**{k: (r[k] if isinstance(r[k], str) else int(r[k])) for k in chaves}, "n": int(r["n"]), "rho": _num(r["rho"], 4), "p": _num(r["p"], 4),
             "q": _num(r["q"], 4) if pd.notna(r.get("q")) else None, "ext": _num(r["ext_media"], 4) if pd.notna(r["ext_media"]) else None,
             "ext_n": int(r["ext_n"]) if "ext_n" in r and pd.notna(r["ext_n"]) else None,
             "resto": _num(r["resto_media"], 4) if pd.notna(r["resto_media"]) else None, "ini": str(r["ini"]), "fim": str(r["fim"])}
            for _, r in R.iterrows() if pd.notna(r["p"])]


def exportar_clima_preco(mensal, cult, pl):
    """Analista: does the weather in the producing regions explain the Ceasa price? (painel/clima_preco.py)"""
    import clima_preco_calc as C
    R, info = C.testar_tudo(mensal, pl)
    nomes = dict(zip(cult["produto"], cult["nome"]))
    culturas = {}
    for prod, I in info.items():
        if I["clima"].empty or I["adj"].empty:
            continue
        culturas[prod] = {"nome": nomes.get(prod, prod.title()), "onde": I["onde"], "pesos": I["pesos"],
                          "clima": {v: _serie_mensal(I["clima"][v], 3) for v in C.VARIAVEIS if v in I["clima"]},
                          "preco": {str(k): _serie_mensal(C.resposta_preco(I["adj"], k).sort_index(), 4) for k in C.DEFASAGENS}}
    destino = PAGO / "analista"
    destino.mkdir(parents=True, exist_ok=True)
    dados = {"atualizado_em": M.pd.Timestamp.now().strftime("%Y-%m-%d %H:%M"), "variaveis": C.VARIAVEIS,
             "defasagens": {str(k): v for k, v in C.DEFASAGENS.items()}, "testes": _testes(R, ["produto", "variavel", "k"]), "culturas": culturas}
    arq = destino / "clima_preco.json"
    arq.write_text(json.dumps(dados, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"dados-pagos/analista/clima_preco.json: {len(dados['testes'])} testes, {len(culturas)} culturas, {arq.stat().st_size / 1024:.0f} KB")


def exportar_fatores():
    """Analista: do market and supply factors (El Niño, imports, dollar, diesel, crop estimate) explain the price?"""
    import fatores_calc as FC
    R, T = FC.testar_tudo(), FC.fatores()
    destino = PAGO / "analista"
    destino.mkdir(parents=True, exist_ok=True)
    dados = {"atualizado_em": M.pd.Timestamp.now().strftime("%Y-%m-%d %H:%M"), "testes": _testes(R, ["fator", "produto", "k"]),
             "series": {c: _serie_mensal(T[c], 4) for c in sorted(T.columns) if T[c].notna().any()}}
    arq = destino / "fatores.json"
    arq.write_text(json.dumps(dados, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"dados-pagos/analista/fatores.json: {len(dados['testes'])} testes, {len(dados['series'])} séries, {arq.stat().st_size / 1024:.0f} KB")


def exportar_analises(mensal, cult, custos, perdas):
    """Analista: exact monthly price per product and Ceasa (one file per product) for painel/analises.py tools,
    plus that product's default cost, yield and typical loss."""
    import regiao as RG
    destino = PAGO / "analista" / "analises"
    destino.mkdir(parents=True, exist_ok=True)
    nomes = dict(zip(cult["produto"], cult["nome"]))
    indice = []
    for prod, g in mensal.groupby("produto"):
        ceasas = {}
        for ceasa, h in g.groupby("ceasa"):
            h = h.sort_values("periodo")
            ceasas[ceasa] = {"meses": [str(x) for x in h["periodo"]], "precos": [_num(v, 4) for v in h["preco"]]}
        c = custos[custos["produto"] == prod] if len(custos) else custos
        dados = {"produto": prod, "ceasas": ceasas, "perda": _num(M.perdas_de(perdas, prod)[0], 3),
                 "custo_ha": _num(c["custo_ha_2026"].iloc[0], 0) if len(c) else None,
                 "prod_t_ha": _num(c["produtividade_t_ha"].iloc[0], 2) if len(c) else None}
        (destino / f"{slug(prod)}.json").write_text(json.dumps(dados, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        indice.append({"produto": prod, "slug": slug(prod), "nome": nomes.get(prod, prod.title())})
    (destino / "indice.json").write_text(json.dumps({"atualizado_em": M.pd.Timestamp.now().strftime("%Y-%m-%d %H:%M"),
        "ceasa_padrao": RG.ceasa(RG.atual()), "desconto_padrao": M.DESCONTO_PADRAO, "produtos": indice},
        ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    tam = sum(f.stat().st_size for f in destino.glob("*.json")) / 1024
    print(f"dados-pagos/analista/analises/: {len(indice)} produtos, {tam:.0f} KB no total")


def exportar_analise(mensal, cult, pl, custos, perdas):
    """Analista: painel/analise.py inputs that do not depend on the user's numbers, one file per crop.
    Per planting month: dates, sale months, yearly scenarios R and season factor. Per Ceasa: the 'normal price'
    of each method as value v at month ref, grown by (1+inflation) (methods 0, 2) or by the trend's own growth (method 1)."""
    from datetime import date, timedelta
    destino = PAGO / "analista" / "analise"
    destino.mkdir(parents=True, exist_ok=True)
    hoje, indice = date.today(), []
    ceasa_cal = {"cal_altitude_cerrado": "CEASAMINAS - BELO HORIZONTE", "cal_altitude_fria": "CEASAMINAS - BELO HORIZONTE",
                 "cal_planalto": "CEAGESP - SAO PAULO"}
    for _, linha in cult.iterrows():
        prod = linha["produto"]
        mod = M.modelo_produto(mensal, pl, prod)
        if mod is None:
            continue
        meses = []
        for mes in range(1, 13):
            plantio = M.data_plantio(mes, hoje)
            ciclo, janela = M.ciclo_janela(linha, plantio)
            colheita = plantio + timedelta(days=ciclo)
            R = M.cenarios(mod, colheita, janela)
            meses.append({"mes": mes, "plantio": str(plantio), "colheita": str(colheita), "ciclo": ciclo, "janela": janela,
                          "meio": (colheita + timedelta(days=janela // 2)).strftime("%Y-%m"),
                          "venda": M.meses_da_venda(colheita, janela), "R": {str(a): _num(v, 6) for a, v in R.items()},
                          "epoca": _num(M.fator_epoca(mod, colheita, janela), 6)})
        normal = {}
        for ce in sorted(mensal.loc[mensal["produto"] == prod, "ceasa"].unique()):
            s, un = M.serie_local(mensal, prod, ce)
            s = s.dropna()
            if s.empty:
                continue
            ult = s.iloc[-24:]
            des = ult / [mod["indice"][x.month] for x in ult.index]
            n = {"un": un, "m0": {"v": _num(des.mean(), 6), "ref": str(ult.index[len(ult) // 2]),
                                  "de": str(ult.index[0]), "ate": str(ult.index[-1])}}
            anos_ok = s.groupby([x.year for x in s.index]).size()
            anos_ok = anos_ok[anos_ok >= 10]
            if len(anos_ok):
                a = int(anos_ok.index.max())
                n["m2"] = {"v": _num(s[[x.year == a for x in s.index]].mean(), 6), "ref": f"{a}-07", "ano": a}
            base = list(mod["series"].values())[0]
            if mod["n_series"] == 1 and base.notna().sum() >= 72:
                ult_p = base.index[-1]
                v0 = M.preco_normal(mensal, mod, prod, ce, ult_p.to_timestamp().date(), M.METODOS[1], 0)[2].get(M.METODOS[1])
                if v0 is not None:
                    v1 = M.preco_normal(mensal, mod, prod, ce, (ult_p + 12).to_timestamp().date(), M.METODOS[1], 0)[2][M.METODOS[1]]
                    n["m1"] = {"v": _num(v0, 6), "ref": str(ult_p), "cres": _num(v1 / v0, 6),
                               "ini": int(base.dropna().index.min().year)}
            normal[ce] = n
        c = custos[custos["produto"] == prod] if len(custos) else custos
        pt, pr = M.perdas_de(perdas, prod)
        perfil = mod["perfil"]
        dados = {"produto": prod, "nome": linha["nome"], "ciclo_txt": M.texto_ciclo(linha), "hoje": str(hoje),
                 "calendarios": {CALENDARIOS[k]: linha[k] for k in CALENDARIOS if isinstance(linha.get(k), str)},
                 "ceasa_regiao": {CALENDARIOS[k]: v for k, v in ceasa_cal.items()},
                 "custo_ha": _num(c["custo_ha_2026"].iloc[0], 0) if len(c) else 0,
                 "prod_t_ha": _num(c["produtividade_t_ha"].iloc[0], 2) if len(c) else 0,
                 "perda_tip": _num(pt, 3), "perda_ruim": _num(pr, 3),
                 "modelo": {"fonte": mod["fonte"], "anos": [int(a) for a in mod["anos"]], "anos_completos": int(mod["anos_completos"]),
                            "estabilidade": _num(mod["estabilidade"], 4), "confiabilidade": _num(mod["confiabilidade"], 4),
                            "confianca": M.confianca(mod), "indice": [_num(v, 6) for v in mod["indice"]],
                            "perfil": {str(a): [_num(v, 6) for v in row] for a, row in zip(perfil.index, perfil.values)}},
                 "meses": meses, "normal": normal}
        (destino / f"{slug(prod)}.json").write_text(json.dumps(dados, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        indice.append({"produto": prod, "slug": slug(prod), "nome": linha["nome"]})
    (destino / "indice.json").write_text(json.dumps({"atualizado_em": M.pd.Timestamp.now().strftime("%Y-%m-%d %H:%M"),
        "desconto": M.DESCONTO_PADRAO, "queda": M.QUEDA_FORA_EPOCA, "inflacao": M.INFLACAO_PADRAO, "metodos": M.METODOS,
        "produtos": indice}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    tam = sum(f.stat().st_size for f in destino.glob("*.json")) / 1024
    print(f"dados-pagos/analista/analise/: {len(indice)} culturas, {tam:.0f} KB no total")


def exportar_ceagesp():
    """dados/precos/ceagesp/<slug>.json: São Paulo bulletin prices (min, most common, max) per grade, one file per product.
    Dates are shared by the product's grades; a grade without that day's price holds null."""
    import sqlite3
    pd = M.pd
    pasta = SAIDA / "precos" / "ceagesp"
    pasta.mkdir(parents=True, exist_ok=True)
    with sqlite3.connect(M.BANCO) as con:
        if not con.execute("SELECT name FROM sqlite_master WHERE name='ceagesp'").fetchone():
            return
        d = pd.read_sql("SELECT data, produto, classificacao, unidade, preco_min, preco_comum, preco_max FROM ceagesp", con)
    indice, vistos = [], set()
    for prod, g in d.groupby("produto"):
        s = slug(prod)
        assert s not in vistos, f"two Ceagesp products share the slug {s}"
        vistos.add(s)
        datas = sorted(g["data"].unique())
        pos = {x: i for i, x in enumerate(datas)}
        classes = {}
        for cl, h in g.groupby("classificacao"):
            h = h.drop_duplicates("data", keep="last")
            col = {k: [None] * len(datas) for k in ("min", "comum", "max")}
            for r in h.itertuples():
                i = pos[r.data]
                col["min"][i], col["comum"][i], col["max"][i] = _num(r.preco_min), _num(r.preco_comum), _num(r.preco_max)
            classes[cl] = {"un": h["unidade"].mode().iloc[0], **col}
        (pasta / f"{s}.json").write_text(json.dumps({"produto": prod, "datas": datas, "classes": classes},
                                                    ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        indice.append({"produto": prod, "slug": s})
    (pasta / "indice.json").write_text(json.dumps(indice, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    tam = sum(f.stat().st_size for f in pasta.glob("*.json")) / 1024
    print(f"precos/ceagesp/: {len(indice)} produtos, {d['data'].min()} a {d['data'].max()}, {tam:.0f} KB no total")


def exportar_relevo():
    """dados/clima/relevo.json: terrain numbers per region and scale (coleta/relevo.py) plus the altitude grid for the map."""
    pd = M.pd
    if not (DADOS / "relevo_polos.csv").exists():
        return
    rel = pd.read_csv(DADOS / "relevo_polos.csv", sep=";")
    g = pd.read_csv(DADOS / "relevo_grade.csv", sep=";") if (DADOS / "relevo_grade.csv").exists() else pd.DataFrame(columns=["polo", "escala"])
    campos = ["lado_km", "alt_min", "alt_p10", "alt_p90", "alt_max", "decl_media", "dif_temp_p10_p90"]
    saida = {}
    for r in rel.itertuples():
        h = g[(g["polo"] == r.polo) & (g["escala"] == r.escala)]
        saida.setdefault(r.polo, {})[r.escala] = {**{c: _num(getattr(r, c), 4) for c in campos},
            "grade": [[_num(a, 4), _num(b, 4), _num(c, 0)] for a, b, c in zip(h["lat"], h["lon"], h["alt"])]}
    arq = SAIDA / "clima" / "relevo.json"
    arq.write_text(json.dumps(saida, separators=(",", ":")), encoding="utf-8")
    print(f"clima/relevo.json: {len(saida)} polos, {arq.stat().st_size / 1024:.0f} KB")


def main():
    SAIDA.mkdir(parents=True, exist_ok=True)
    df, mensal, cult, pl, custos, perdas = M.carregar()
    dados = resumo(df, mensal, cult, pl)
    arq = SAIDA / "resumo.json"
    arq.write_text(json.dumps(dados, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"resumo.json: {len(dados['culturas'])} culturas, último mês {dados['ultimo_mes']}, "
          f"{arq.stat().st_size / 1024:.0f} KB")
    exportar_precos(df, mensal, cult)
    exportar_ceagesp()
    exportar_clima(cult)
    exportar_relevo()
    exportar_noticias(df, mensal, cult, pl)
    exportar_plantar(mensal, cult, pl, custos, perdas)
    exportar_confiabilidade(df, mensal, cult, pl)
    exportar_artigos()
    exportar_agro()
    exportar_forragem()
    exportar_clima_preco(mensal, cult, pl)
    exportar_fatores()
    exportar_analises(mensal, cult, custos, perdas)
    exportar_analise(mensal, cult, pl, custos, perdas)


if __name__ == "__main__":
    main()
