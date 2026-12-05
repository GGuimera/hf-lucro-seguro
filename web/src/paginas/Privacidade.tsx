import { Barra } from "../componentes/Barra";
import "./formulario.css";

export default function Privacidade() {
  return (<>
    <Barra />
    <main className="pagina formulario">
      <article className="folha texto" aria-labelledby="titulo">
        <h1 id="titulo">Privacidade</h1>
        <p>Guardamos só o que a conta precisa: nome, e-mail, o plano escolhido e, se você quiser, o estado. A senha fica com o serviço de contas (Supabase) e nós não a vemos.</p>
        <p>Usamos esses dados para dar acesso ao plano e para falar com você sobre o pagamento. Não vendemos nem passamos seus dados para ninguém.</p>
        <p>A cultura e a região que você escolhe na página inicial ficam só no seu aparelho.</p>
        <p>Para apagar sua conta e seus dados, peça pelo e-mail que você usou no cadastro. Isso é um direito seu pela LGPD (Lei 13.709/2018).</p>
      </article>
    </main>
  </>);
}
