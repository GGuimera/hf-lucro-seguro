import { useEffect, useState } from "react";
import { Navigate } from "react-router";
import { Barra } from "../componentes/Barra";
import { supabase, useConta, type Perfil, type Plano } from "../conta";
import { PLANOS } from "../planos";
import "./formulario.css";

const em30dias = () => new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10);
const nomePlano = (id: Plano) => PLANOS.find((p) => p.id === id)!.nome;

export default function Admin() {
  const { pronto, admin } = useConta();
  const [perfis, setPerfis] = useState<Perfil[] | null>(null);
  const [erro, setErro] = useState("");
  const [so, setSo] = useState(true);

  async function carregar() {
    const { data, error } = await supabase!.from("perfis").select("*").order("criado_em", { ascending: false });
    if (error) setErro("Não deu para ler as contas."); else setPerfis(data as Perfil[]);
  }
  useEffect(() => { if (admin) void carregar(); }, [admin]);
  if (pronto && !admin) return <Navigate to="/conta" replace />;

  async function ativar(p: Perfil, plano: Plano) {
    setErro("");
    const { error } = await supabase!.rpc("ativar_plano", { uid: p.id, plano, ate: em30dias() });
    if (error) setErro(`Não deu para ativar ${p.nome}: ${error.message}`); else await carregar();
  }

  const lista = (perfis ?? []).filter((p) => !so || p.plano_pedido !== p.plano_ativo);
  return (<>
    <Barra />
    <main className="pagina formulario">
      <section className="folha larga" aria-labelledby="titulo">
        <h1 id="titulo">Liberar planos</h1>
        <label className="consentimento"><input type="checkbox" checked={so} onChange={(e) => setSo(e.target.checked)} /><span>Só pedidos pendentes</span></label>
        {erro && <p className="erro" role="alert">{erro}</p>}
        {!perfis ? <p aria-busy="true">Carregando contas…</p> : !lista.length ? <p>Nenhum pedido pendente.</p> : (
          <table className="lista-admin">
            <thead><tr><th>Nome</th><th>Pediu</th><th>Tem</th><th>Pago até</th><th>Ação</th></tr></thead>
            <tbody>{lista.map((p) => (
              <tr key={p.id}>
                <td>{p.nome || "Sem nome"}<br /><small>{p.uf ?? ""} desde {p.criado_em.slice(0, 10).split("-").reverse().join("/")}</small></td>
                <td>{nomePlano(p.plano_pedido)}</td>
                <td>{nomePlano(p.plano_ativo)}</td>
                <td>{p.pago_ate ? p.pago_ate.split("-").reverse().join("/") : "Sem data"}</td>
                <td className="acoes">
                  {p.plano_pedido !== "produtor" && <button className="botao" onClick={() => ativar(p, p.plano_pedido)}>Ativar {nomePlano(p.plano_pedido)} por 30 dias</button>}
                  {p.plano_ativo !== "produtor" && <button className="botao claro borda" onClick={() => ativar(p, "produtor")}>Voltar a Produtor</button>}
                </td>
              </tr>))}
            </tbody>
          </table>
        )}
        <p className="nota">Confira o Pix no banco antes de ativar. O e-mail de cada pessoa fica no painel do Supabase (Authentication).</p>
      </section>
    </main>
  </>);
}
