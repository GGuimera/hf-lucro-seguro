import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { Barra } from "../componentes/Barra";
import { useConta } from "../conta";
import "./formulario.css";

export default function Entrar() {
  const ir = useNavigate();
  const { api } = useConta();
  const ligado = !!api && api.modo !== "desligado";
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");

  async function entrar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!api) return;
    const f = new FormData(e.currentTarget);
    setEnviando(true); setErro(""); setAviso("");
    const r = await api.entrar(String(f.get("email")).trim(), String(f.get("senha")));
    setEnviando(false);
    if (r.erro) return setErro(r.erro);
    ir("/painel");
  }

  async function esqueci() {
    const email = (document.getElementById("email") as HTMLInputElement).value.trim();
    if (!api) return;
    if (!email) return setErro("Escreva seu e-mail acima e toque de novo em “Esqueci a senha”.");
    const r = await api.recuperar(email);
    setErro(r.erro ? "Não deu para enviar agora. Tente de novo em alguns minutos." : "");
    if (!r.erro) setAviso("Se este e-mail tiver conta, chega um link para criar uma senha nova.");
  }

  return (<>
    <Barra />
    <main className="pagina formulario">
      <section className="folha" aria-labelledby="titulo">
        <h1 id="titulo">Entrar</h1>
        {!ligado && <p className="aviso" role="note">O acesso por conta ainda não está ligado. Volte em breve.</p>}
        <form className="pilha" onSubmit={entrar}>
          <div className="campo-form">
            <label htmlFor="email">E-mail</label>
            <input id="email" name="email" type="email" autoComplete="email" inputMode="email" required />
          </div>
          <div className="campo-form">
            <label htmlFor="senha">Senha</label>
            <input id="senha" name="senha" type="password" autoComplete="current-password" required />
          </div>
          {erro && <p className="erro" role="alert">{erro}</p>}
          {aviso && <p className="destaque" role="status">{aviso}</p>}
          <button className="botao largo" disabled={!ligado || enviando}>{enviando ? "Entrando…" : "Entrar"}</button>
          <button type="button" className="link-botao" onClick={esqueci} disabled={!ligado}>Esqueci a senha</button>
          <p>Ainda não tem conta? <Link to="/cadastro">Criar conta grátis</Link></p>
        </form>
      </section>
    </main>
  </>);
}
