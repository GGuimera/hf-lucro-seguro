import { Link } from "react-router";
import { supabase, useConta } from "../conta";

export function Marca() {
  return (
    <Link to="/" className="marca" aria-label="Preço Seguro, início">
      <svg viewBox="0 0 32 32" aria-hidden="true">
        <path d="M6 4h20l-2 3 2 3-2 3 2 3v12H6V16l2-3-2-3 2-3z" fill="#fff" stroke="#13201a" strokeWidth="2" strokeLinejoin="round" />
        <path d="M16 26V15m0 4c-4 0-6-2-6-5 3 0 6 1 6 5zm0-2c3 0 5-2 5-5-3 0-5 1-5 5z" fill="#1e7a3c" stroke="#13201a" strokeWidth="1.6" strokeLinejoin="round" />
      </svg>
      Preço Seguro
    </Link>
  );
}

export function Barra() {
  const { sessao } = useConta();
  return (
    <header className="barra">
      <Marca />
      <nav aria-label="Conta">
        {sessao ? (<>
          <Link to="/conta">Minha conta</Link>
        </>) : (<>
          <Link to="/entrar">Entrar</Link>
          {supabase && <Link to="/cadastro" className="so-largo">Criar conta</Link>}
        </>)}
      </nav>
    </header>
  );
}
