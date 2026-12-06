import { useConta } from "../conta";

/** Strip shown only in `npm run teste`: accounts are fictitious and live in this browser. */
export function AvisoTeste() {
  const { api } = useConta();
  if (api?.modo !== "teste") return null;
  function reiniciar() {
    api!.reiniciar?.();
    location.hash = "/";
  }
  return (
    <div className="aviso-teste" role="note">
      <span>Modo de teste: contas fictícias, guardadas só neste navegador.</span>
      <button type="button" className="link-botao" onClick={reiniciar}>Reiniciar contas de teste</button>
    </div>
  );
}
