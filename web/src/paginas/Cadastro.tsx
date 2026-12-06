import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router";
import { Barra } from "../componentes/Barra";
import { Pix } from "../componentes/Pix";
import { useConta, type Plano } from "../conta";
import { PLANOS } from "../planos";
import "./formulario.css";

const UFS = "AC AL AM AP BA CE DF ES GO MA MG MS MT PA PB PE PI PR RJ RN RO RR RS SC SE SP TO".split(" ");

export default function Cadastro() {
  const { api } = useConta();
  const ligado = !!api && api.modo !== "desligado";
  const [busca] = useSearchParams();
  const inicial = (PLANOS.some((p) => p.id === busca.get("plano")) ? busca.get("plano") : "produtor") as Plano;
  const [papel, setPapel] = useState<Plano>(inicial);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");
  const [feito, setFeito] = useState<{ confirmar: boolean } | null>(null);
  const plano = PLANOS.find((p) => p.id === papel)!;

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!api) return;
    const f = new FormData(e.currentTarget);
    setEnviando(true); setErro("");
    const r = await api.cadastrar({ email: String(f.get("email")).trim(), senha: String(f.get("senha")),
      nome: String(f.get("nome")).trim(), papel, uf: String(f.get("uf") ?? "") });
    setEnviando(false);
    if (r.erro) return setErro(r.erro);
    setFeito({ confirmar: !!r.confirmar });
  }

  return (<>
    <Barra />
    <main className="pagina formulario">
      <section className="folha" aria-labelledby="titulo">
        {feito ? (
          <div className="pilha" role="status">
            <h1 id="titulo">Conta criada</h1>
            {feito.confirmar && <p className="destaque">Enviamos um link para o seu e-mail. Abra o link para ativar a conta.</p>}
            {plano.preco > 0 ? (<>
              <p>Sua conta já funciona como <b>Produtor</b>. O plano <b>{plano.nome}</b> é liberado quando o Pix for confirmado.</p>
              <Pix valor={plano.preco} plano={plano.nome} />
            </>) : <p>Pronto. Você já pode ver o resumo da sua cultura.</p>}
            <Link to="/painel" className="botao">Ir para meu painel</Link>
          </div>
        ) : (<>
          <h1 id="titulo">Criar conta</h1>
          {!ligado && <p className="aviso" role="note">O cadastro ainda não está ligado. Volte em breve.</p>}
          <form className="pilha" onSubmit={enviar} noValidate={false}>
            <fieldset className="papeis">
              <legend>Você é</legend>
              {PLANOS.map((p) => (
                <label key={p.id} className="papel">
                  <input type="radio" name="papel" value={p.id} checked={papel === p.id} onChange={() => setPapel(p.id)} />
                  <span className="papel-nome">{p.nome}</span>
                  <span className="papel-preco">{p.preco ? `R$ ${p.preco}/mês` : "Grátis"}</span>
                  <span className="papel-para">{p.para}</span>
                </label>
              ))}
            </fieldset>

            <div className="campo-form">
              <label htmlFor="nome">Nome</label>
              <input id="nome" name="nome" autoComplete="name" required minLength={2} />
            </div>
            <div className="campo-form">
              <label htmlFor="email">E-mail</label>
              <input id="email" name="email" type="email" autoComplete="email" inputMode="email" required />
            </div>
            <div className="campo-form">
              <label htmlFor="senha">Senha</label>
              <input id="senha" name="senha" type="password" autoComplete="new-password" required minLength={8} aria-describedby="senha-dica" />
              <small id="senha-dica">Pelo menos 8 caracteres.</small>
            </div>
            <div className="campo-form">
              <label htmlFor="uf">Estado (opcional)</label>
              <select id="uf" name="uf" defaultValue="">
                <option value="">Prefiro não dizer</option>
                {UFS.map((u) => <option key={u}>{u}</option>)}
              </select>
            </div>
            <label className="consentimento">
              <input type="checkbox" name="consentimento" required />
              <span>Concordo com o uso dos meus dados para criar a conta, como explicado na <Link to="/privacidade">política de privacidade</Link>.</span>
            </label>

            {erro && <p className="erro" role="alert">{erro}</p>}
            <button className="botao largo" disabled={!ligado || enviando}>
              {enviando ? "Criando conta…" : plano.preco ? `Criar conta e assinar ${plano.nome}` : "Criar conta grátis"}
            </button>
            {plano.preco > 0 && <p className="nota">Pagamento por Pix depois do cadastro. Até lá a conta funciona como Produtor.</p>}
            <p>Já tem conta? <Link to="/entrar">Entrar</Link></p>
          </form>
        </>)}
      </section>
    </main>
  </>);
}
