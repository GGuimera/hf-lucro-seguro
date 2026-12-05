"""Export the data the new website (web/) reads, as small JSON files.

Free data goes to web/public/dados/ (published with the site). Only real prices are exported here;
months without data stay out, so the site shows them empty and fills them when data arrives.

Usage (inside the project folder):
    .venv\\Scripts\\python.exe coleta\\exportar_web.py
"""
import json
import math
import sys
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


def main():
    SAIDA.mkdir(parents=True, exist_ok=True)
    df, mensal, cult, pl, _, _ = M.carregar()
    dados = resumo(df, mensal, cult, pl)
    arq = SAIDA / "resumo.json"
    arq.write_text(json.dumps(dados, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"resumo.json: {len(dados['culturas'])} culturas, último mês {dados['ultimo_mes']}, "
          f"{arq.stat().st_size / 1024:.0f} KB")


if __name__ == "__main__":
    main()
