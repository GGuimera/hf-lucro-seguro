import { lazy, StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { createHashRouter, RouterProvider } from "react-router";
import { ProvedorConta } from "./conta";
import Inicio from "./paginas/Inicio";
const Admin = lazy(() => import("./paginas/Admin"));
const Cadastro = lazy(() => import("./paginas/Cadastro"));
const Conta = lazy(() => import("./paginas/Conta"));
const Entrar = lazy(() => import("./paginas/Entrar"));
const Privacidade = lazy(() => import("./paginas/Privacidade"));
import "./estilo.css";

// Hash routes (#/cadastro) work on GitHub Pages without server rewrites.
const rotas = createHashRouter([
  { path: "/", element: <Inicio /> },
  { path: "/cadastro", element: <Cadastro /> },
  { path: "/entrar", element: <Entrar /> },
  { path: "/conta", element: <Conta /> },
  { path: "/admin", element: <Admin /> },
  { path: "/privacidade", element: <Privacidade /> },
  { path: "*", element: <Inicio /> },
]);

createRoot(document.getElementById("raiz")!).render(
  <StrictMode>
    <ProvedorConta><Suspense fallback={null}><RouterProvider router={rotas} /></Suspense></ProvedorConta>
  </StrictMode>,
);
