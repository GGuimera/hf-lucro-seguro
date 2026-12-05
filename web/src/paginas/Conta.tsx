import { useState, type FormEvent } from "react";
import { Link, Navigate } from "react-router";
import { Barra } from "../componentes/Barra";
import { Pix } from "../componentes/Pix";
import { supabase, useConta, type Plano } from "../conta";
import { PLANOS } from "../planos";
import "./formulario.css";

const data = (d: string) => d.split("-").reverse().join("/");

export default function Conta() {
  const { pronto, sessao, perfil, plano, admin, recarregar } = useConta();
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  const [senhaOk, setSenhaOk] = useState(false);
  if (pronto && !sessao) return <Navigate to="/entrar" replace />;
  if (!pronto || !perfil) return (<><Barra /><main className="pagina formulario"><section className="folha" aria-busy="true"><p>Carregando sua conta…</p></section></main></>);

  const ativo = PLANOS.find((p) => p.id === plano)!;
  const pedido = PLANOS.find((p) => p.id === perfil.plano_pedido)!;
  const pendente = perfil.plano_pedido !== plano && pedido.preco > 0;

  async function pedir(id: Plano) {
    setSalvando(true); setErro("");
    const { error } = await supabase!.from("perfis").update({ plano_pedido: id }).eq("id", perfil!.id);
    setSalvando(false);
    if (error) return setErro("Não deu para salvar. Tente de novo.");
    await recarregar();
  }

  async function novaSenha(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const senha = String(new FormData(e.currentTarget).get("senha"));
    const { error } = await supabase!.auth.updateUser({ password: senha });
    setErro(error ? "A senha precisa de pelo menos 8 caracteres." : ""); setSenhaOk(!error);
  }

  return (<>
    <Barra />
    <main className="pagina formulario">
      <section className="folha" aria-labelledby="titulo">
        <h1 id="titulo">{perfil.nome || "Sua conta"}</h1>
        <dl className="ficha">
          <div><dt>E-mail</dt><dd>{sessao!.user.email}</dd></div>
          <div><dt>Plano</dt><dd><b>{ativo.nome}</b>{plano !== "produtor" && perfil.pago_ate && <span>pago até {data(perfil.pago_ate)}</span>}</dd></div>
        </dl>

        {pendente && (<div className="pilha">
          <p className="destaque">Você pediu o plano {pedido.nome}. Ele é liberado quando o Pix for confirmado.</p>
          <Pix valor={pedido.preco} plano={pedido.nome} />
        </div>)}

        <div className="pilha">
          <h2>Trocar de plano</h2>
          <div className="acoes-planos">
            {PLANOS.filter((p) => p.id !== perfil.plano_pedido).map((p) => (
              <button key={p.id} className="botao claro borda" disabled={salvando} onClick={() => pedir(p.id)}>
                {p.preco ? `Pedir ${p.nome} (R$ ${p.preco}/mês)` : "Voltar para Produtor"}
              </button>
            ))}
          </div>
        </div>

        <form className="pilha" onSubmit={novaSenha}>
          <h2>Senha nova</h2>
          <div className="campo-form">
            <label htmlFor="senha">Senha nova</label>
            <input id="senha" name="senha" type="password" autoComplete="new-password" minLength={8} required />
          </div>
          {senhaOk && <p className="destaque" role="status">Senha trocada.</p>}
          <button className="botao claro borda">Salvar senha</button>
        </form>

        {erro && <p className="erro" role="alert">{erro}</p>}
        <div className="acoes-planos">
          {admin && <Link to="/admin" className="botao">Liberar planos</Link>}
          <button className="link-botao" onClick={() => supabase!.auth.signOut()}>Sair da conta</button>
        </div>
      </section>
    </main>
  </>);
}
