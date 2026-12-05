import { useState } from "react";
import { brl } from "../dados";

// Pix key and receiver name are public payment info, set in segredos/.env as VITE_PIX_CHAVE / VITE_PIX_NOME.
const CHAVE = import.meta.env.VITE_PIX_CHAVE as string | undefined;
const NOME = import.meta.env.VITE_PIX_NOME as string | undefined;

export function Pix({ valor, plano }: { valor: number; plano: string }) {
  const [copiado, setCopiado] = useState(false);
  if (!CHAVE) return <p className="aviso">As instruções de pagamento aparecem aqui assim que a chave Pix for cadastrada.</p>;
  return (
    <div className="pix">
      <p><b>Pague {brl(valor)} por Pix</b> para liberar o plano {plano} por 30 dias.</p>
      <p className="pix-chave"><span>Chave Pix{NOME ? ` (${NOME})` : ""}</span><code>{CHAVE}</code></p>
      <button type="button" className="botao claro" onClick={() => navigator.clipboard.writeText(CHAVE).then(() => setCopiado(true))}>
        {copiado ? "Chave copiada" : "Copiar chave"}
      </button>
      <p className="nota">Use o mesmo e-mail da conta na mensagem do Pix. A liberação é feita em até 1 dia útil.</p>
    </div>
  );
}
