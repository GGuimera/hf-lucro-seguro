import { lazy, StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { createHashRouter, RouterProvider } from "react-router";
import { AvisoTeste } from "./componentes/AvisoTeste";
import { ProvedorConta } from "./conta";
import Inicio from "./paginas/Inicio";
const Admin = lazy(() => import("./paginas/Admin"));
const Cadastro = lazy(() => import("./paginas/Cadastro"));
const Conta = lazy(() => import("./paginas/Conta"));
const Entrar = lazy(() => import("./paginas/Entrar"));
const Privacidade = lazy(() => import("./paginas/Privacidade"));
const Painel = lazy(() => import("./paginas/Painel"));
const Precos = lazy(() => import("./paginas/Precos"));
const Clima = lazy(() => import("./paginas/Clima"));
const Noticias = lazy(() => import("./paginas/Noticias"));
const Plantar = lazy(() => import("./paginas/Plantar"));
const Confiabilidade = lazy(() => import("./paginas/Confiabilidade"));
const Artigos = lazy(() => import("./paginas/Artigos"));
const Agro = lazy(() => import("./paginas/Agro"));
const Forragem = lazy(() => import("./paginas/Forragem"));
const ClimaPreco = lazy(() => import("./paginas/ClimaPreco"));
const Fatores = lazy(() => import("./paginas/Fatores"));
const Analises = lazy(() => import("./paginas/Analises"));
const Analise = lazy(() => import("./paginas/Analise"));
import "./estilo.css";
import "./paginas/formulario.css";

// Hash routes (#/cadastro) work on GitHub Pages without server rewrites.
const rotas = createHashRouter([
  { path: "/", element: <Inicio /> },
  { path: "/cadastro", element: <Cadastro /> },
  { path: "/entrar", element: <Entrar /> },
  { path: "/painel", element: <Painel /> },
  { path: "/precos", element: <Precos /> },
  { path: "/clima", element: <Clima /> },
  { path: "/noticias", element: <Noticias /> },
  { path: "/plantar", element: <Plantar /> },
  { path: "/confiabilidade", element: <Confiabilidade /> },
  { path: "/artigos", element: <Artigos /> },
  { path: "/agro", element: <Agro /> },
  { path: "/forragem", element: <Forragem /> },
  { path: "/clima-preco", element: <ClimaPreco /> },
  { path: "/fatores", element: <Fatores /> },
  { path: "/analises", element: <Analises /> },
  { path: "/analise", element: <Analise /> },
  { path: "/conta", element: <Conta /> },
  { path: "/admin", element: <Admin /> },
  { path: "/privacidade", element: <Privacidade /> },
  { path: "*", element: <Inicio /> },
]);

createRoot(document.getElementById("raiz")!).render(
  <StrictMode>
    <ProvedorConta><AvisoTeste /><Suspense fallback={null}><RouterProvider router={rotas} /></Suspense></ProvedorConta>
  </StrictMode>,
);
