import { Link } from "react-router";

function quando(texto?: string) {
  if (!texto) return null;
  const [dia, hora] = texto.split(" ");
  const hoje = new Date().toISOString().slice(0, 10);
  const [a, m, d] = dia.split("-");
  return dia === hoje ? `hoje às ${hora}` : `em ${d}/${m}/${a}`;
}

export function Rodape({ atualizado }: { atualizado?: string }) {
  const q = quando(atualizado);
  return (
    <footer className="rodape">
      {q && <p className="atualizado">Preços atualizados {q}.</p>}
      <p>Fontes: Conab (Prohort), CeasaMinas, Ceagesp, Ceasa-RJ e IPH CeasaMinas-UFV. Preços de atacado; o produtor costuma receber menos.</p>
      <p><Link to="/privacidade">Privacidade</Link></p>
    </footer>
  );
}
