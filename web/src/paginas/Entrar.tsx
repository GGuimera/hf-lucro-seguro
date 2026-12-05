import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { Barra } from "../componentes/Barra";
import { supabase } from "../conta";
import "./formulario.css";

export default function Entrar() {
  const ir = useNavigate();
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");

  async function entrar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!supabase) return;
    const f = new FormData(e.currentTarget);
    setEnviando(true); setErro(""); setAviso("");
    const { error } = await supabase.auth.signInWithPassword({ email: String(f.get("email")).trim(), password: String(f.get("senha")) });
    setEnviando(false);
    if (error) return setErro(/confirm/i.test(error.message) ? "Confirme o e-mail antes de entrar: abra o link que enviamos." : "E-mail ou senha não conferem.");
    ir("/conta");
  }

  async function esqueci() {
    const email = (document.getElementById("email") as HTMLInputElement).value.trim();
    if (!supabase) return;
    if (!email) return setErro("Escreva seu e-mail acima e toque de novo em “Esqueci a senha”.");
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}${import.meta.env.BASE_URL}#/conta` });
    setErro(error ? "Não deu para enviar agora. Tente de novo em alguns minutos." : "");
    if (!error) setAviso("Se este e-mail tiver conta, chega um link para criar uma senha nova.");
  }

  return (<>
    <Barra />
    <main className="pagina formulario">
      <section className="folha" aria-labelledby="titulo">
        <h1 id="titulo">Entrar</h1>
        {!supabase && <p className="aviso" role="note">O acesso por conta ainda não está ligado. Volte em breve.</p>}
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
          <button className="botao largo" disabled={!supabase || enviando}>{enviando ? "Entrando…" : "Entrar"}</button>
          <button type="button" className="link-botao" onClick={esqueci} disabled={!supabase}>Esqueci a senha</button>
          <p>Ainda não tem conta? <Link to="/cadastro">Criar conta grátis</Link></p>
        </form>
      </section>
    </main>
  </>);
}
