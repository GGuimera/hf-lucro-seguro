// Flat "printed packet" crop drawings, authored as SVG (ink outline + flat fills).
const T = "#13201a"; // ink
const W = 3;

function Cenoura() {
  return (<g strokeLinejoin="round" strokeLinecap="round" stroke={T} strokeWidth={W}>
    <path d="M60 30 C46 10 40 14 36 6 M60 30 C60 10 64 8 66 2 M60 30 C74 12 82 14 88 8" fill="none" stroke="#1e7a3c" strokeWidth={6} />
    <path d="M44 32 Q60 24 76 32 Q74 70 62 112 Q58 116 56 110 Q46 70 44 32Z" fill="#f28c28" />
    <path d="M50 50 h8 M64 62 h7 M52 76 h7 M62 90 h5" fill="none" />
  </g>);
}
function Tomate() {
  return (<g strokeLinejoin="round" stroke={T} strokeWidth={W}>
    <path d="M60 28 C92 26 108 46 106 70 C104 98 84 112 60 112 C36 112 16 98 14 70 C12 46 28 26 60 28Z" fill="#d7342a" />
    <path d="M40 46 C34 54 32 62 33 70" fill="none" stroke="#fff" strokeWidth={5} strokeLinecap="round" opacity=".7" />
    <path d="M60 34 L48 24 L58 26 L60 14 L64 26 L76 22 L66 32 L80 36 L64 38 L60 46 L56 38 L42 38Z" fill="#1e7a3c" />
  </g>);
}
function Batata() {
  return (<g strokeLinejoin="round" stroke={T} strokeWidth={W}>
    <path d="M22 62 C18 38 44 26 70 30 C98 34 108 52 102 74 C96 98 70 106 48 100 C30 96 24 80 22 62Z" fill="#c8995c" />
    <g fill={T} stroke="none"><circle cx="44" cy="52" r="3" /><circle cx="74" cy="46" r="3" /><circle cx="84" cy="74" r="3" /><circle cx="54" cy="82" r="3" /></g>
  </g>);
}
function Cebola() {
  return (<g strokeLinejoin="round" strokeLinecap="round" stroke={T} strokeWidth={W}>
    <path d="M60 10 C58 22 56 28 60 34 C64 28 62 22 60 10Z" fill="#1e7a3c" />
    <path d="M60 34 C40 46 18 62 22 84 C26 104 44 112 60 112 C76 112 94 104 98 84 C102 62 80 46 60 34Z" fill="#b5527a" />
    <path d="M60 36 C46 56 42 84 54 110 M60 36 C74 56 78 84 66 110" fill="none" />
    <path d="M50 112 l-4 6 M60 113 v6 M70 112 l4 6" fill="none" />
  </g>);
}
function Alho() {
  return (<g strokeLinejoin="round" strokeLinecap="round" stroke={T} strokeWidth={W}>
    <path d="M60 8 C58 20 56 26 58 34 M62 34 C64 26 62 20 60 8" fill="none" />
    <path d="M60 34 C34 44 18 66 24 88 C30 106 46 112 60 112 C74 112 90 106 96 88 C102 66 86 44 60 34Z" fill="#f4efe4" />
    <path d="M60 36 C50 58 50 90 58 112 M60 36 C72 58 72 90 64 112 M44 48 C34 66 34 90 42 108 M76 48 C86 66 86 90 78 108" fill="none" />
  </g>);
}
function Folha() {
  return (<g strokeLinejoin="round" strokeLinecap="round" stroke={T} strokeWidth={W}>
    <path d="M60 112 C60 80 60 60 60 40" fill="none" />
    <path d="M60 70 C30 72 16 50 18 22 C46 22 62 40 60 70Z" fill="#1e7a3c" />
    <path d="M60 56 C86 58 102 40 102 14 C76 14 58 30 60 56Z" fill="#5aa86b" />
  </g>);
}

const DESENHOS: Record<string, () => React.JSX.Element> = {
  CENOURA: Cenoura, TOMATE: Tomate, BATATA: Batata, CEBOLA: Cebola, ALHO: Alho,
};

export function Ilustracao({ produto, className }: { produto: string; className?: string }) {
  const D = DESENHOS[produto] ?? Folha;
  return (<svg viewBox="0 0 120 120" className={className} aria-hidden="true"><D /></svg>);
}
