import { brl } from "../../dados";
import { useMargem } from "./base";

/** The one slider of a page: share kept by middlemen between the farm and the Ceasa. Moves every green line. */
/** texto/nota/origem replace the Ceasa wording where the cut is something else (e.g. freight from a port price). */
export function ControleMargem({ preco, quando, unidade, texto = "Quanto fica com o atravessador até a Ceasa", origem = "Ceasa",
  nota = "Estimativa: o preço da Ceasa menos a porcentagem escolhida. Não é um preço coletado." }:
  { preco?: number | null; quando?: string; unidade: string; texto?: string; origem?: string; nota?: string }) {
  const [margem, setMargem] = useMargem();
  return (
    <div className="margem">
      <label htmlFor="margem">{texto}: <b>{margem}%</b></label>
      <input id="margem" type="range" min={5} max={30} step={1} value={margem}
        onChange={(e) => setMargem(Number(e.target.value))} aria-valuetext={`${margem} por cento`} />
      <div className="margem-escala" aria-hidden="true"><span>5%</span><span>30%</span></div>
      {preco != null && <p className="margem-conta" aria-live="polite">
        {origem}{quando ? ` em ${quando}` : ""}: <b>{brl(preco)}</b>/{unidade}. Você recebe cerca de <b>{brl(preco * (1 - margem / 100))}</b>/{unidade}.</p>}
      <p className="margem-nota">{nota}</p>
    </div>
  );
}
