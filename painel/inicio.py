"""Entrada do painel "Preço Seguro": landing page, depois as páginas por categoria.

Como abrir (dentro da pasta do projeto):
    .venv\\Scripts\\streamlit.exe run painel\\inicio.py
"""
import os
import sys
from pathlib import Path

import streamlit as st

sys.path.append(str(Path(__file__).resolve().parent))
import membros
import pagina_inicial

st.set_page_config(page_title="Preço Seguro", page_icon="🌱", layout="wide")
st.logo(str(Path(__file__).resolve().parent / "logo.svg"))

CATEGORIAS = {  # mais simples primeiro, dentro de cada categoria
    "Consulta de preços": [("app.py", "Preços", "📊"), ("agro.py", "Commodities: grãos, café, boi, adubo", "🚜"),
                           ("artigos.py", "Artigos científicos", "📚")],
    "Radar de commodities": [("clima.py", "Clima e alertas nos polos", "🌦️"), ("noticias.py", "Notícias × preços", "📰"),
                             ("fatores.py", "Fatores de mercado explicam o preço? (prova)", "🧮")],
    "Ferramentas de decisão": [("plantar.py", "O que plantar agora", "🌱"),
                               ("confiabilidade.py", "Dá para confiar? (provas)", "✅"),
                               ("analise.py", "Análise por cultura (modelo preditivo)", "🔬"),
                               ("analises.py", "Análises avançadas", "📐"),
                               ("clima_preco.py", "O clima explica o preço? (prova)", "🧪"),
                               ("forragem.py", "Viabilidade de forragem hidropônica", "🌾")],
}
PUBLICAS = {"app.py", "noticias.py", "clima.py", "agro.py", "artigos.py"}  # o que o acesso gratuito vê

# Pages per plan of the new site (web/src/paginas/Painel.tsx). Analista = everything.
_PRODUTOR = {"app.py", "clima.py", "noticias.py"}
_AGRONOMO = _PRODUTOR | {"plantar.py", "confiabilidade.py", "forragem.py", "agro.py", "artigos.py"}
PLANOS = {"produtor": _PRODUTOR, "agronomo": _AGRONOMO,
          "analista": {arq for itens in CATEGORIAS.values() for arq, _, _ in itens}}
# shortcut: in local test mode the plan comes from the link (?plano=); production must verify the Supabase login instead.
if os.environ.get("PRECO_SEGURO_TESTE") == "1" and st.query_params.get("plano") in PLANOS:
    st.session_state["plano"] = st.query_params["plano"]
plano = st.session_state.get("plano")

acesso = membros.logado() or st.session_state.get("gratuito") or plano
visiveis = {arq for itens in CATEGORIAS.values() for arq, _, _ in itens
            if acesso and (arq in PLANOS[plano] if plano else (arq in PUBLICAS or membros.logado()))}

if not acesso:  # primeira entrada na sessão: só a landing, sem menu
    pagina = st.navigation([st.Page(pagina_inicial.renderizar, title="Início", icon="🏠", default=True)], position="hidden")
else:
    grupos = {"Conta": [st.Page(pagina_inicial.renderizar, title="Início", icon="🏠")]}
    for categoria, itens in CATEGORIAS.items():
        paginas = [st.Page(arq, title=t, icon=i) for arq, t, i in itens if arq in visiveis]
        if paginas:
            grupos[categoria] = paginas
    pagina = st.navigation(grupos, position="top")
    ir_para = st.session_state.pop("ir_para", None)
    if ir_para:
        st.switch_page(ir_para)
    if pagina.title != "Início":
        st.session_state["ultima"] = f"{pagina.url_path}.py"
pagina.run()
