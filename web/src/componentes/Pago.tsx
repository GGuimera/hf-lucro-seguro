import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router";
import { useConta, type Plano } from "../conta";
import { PLANOS, podeVer } from "../planos";

/** Loads a paid-plan file once the account allows it; shows why not otherwise. caminho null = nothing to load yet. */
export function usePago<T>(caminho: string | null, plano: Plano) {
  const { pronto, sessao, plano: tem, api } = useConta();
  const [dados, setDados] = useState<T | null>(null);
  const [erro, setErro] = useState("");
  const libera = !!sessao && podeVer(tem, plano);
  useEffect(() => {
    setDados(null); setErro("");
    if (!libera || !api || !caminho) return;
    let vivo = true;
    api.baixarPago(caminho).then((r) => vivo && (r.erro ? setErro(r.erro) : setDados(r.dados as T)));
    return () => { vivo = false; };
  }, [libera, api, caminho]);
  const estado = !pronto ? "carregando" : !sessao ? "sem-conta" : !libera ? "sem-plano" : erro ? "erro" : dados ? "ok" : "carregando";
  return { estado, dados, erro } as const;
}

/** The message a page shows when the visitor cannot see it yet. */
export function Bloqueio({ estado, erro, plano }: { estado: string; erro?: string; plano: Plano }): ReactNode {
  const p = PLANOS.find((x) => x.id === plano)!;
  if (estado === "carregando") return <div className="precos-espera" aria-busy="true" aria-label="Carregando" />;
  if (estado === "erro") return <p className="erro" role="alert">{erro}</p>;
  return (
    <div className="bloqueio">
      <p><b>Ferramenta do plano {p.nome}</b> (R$ {p.preco}/mês).</p>
      {estado === "sem-conta"
        ? <p><Link to="/entrar">Entre</Link> ou <Link to={`/cadastro?plano=${plano}`}>crie sua conta</Link> para usar.</p>
        : <p>Seu plano ainda não inclui esta ferramenta. <Link to="/conta">Ver como mudar de plano</Link>.</p>}
    </div>
  );
}
