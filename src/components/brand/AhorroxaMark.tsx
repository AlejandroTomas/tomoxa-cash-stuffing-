import { useId } from "react";

/**
 * Marca de Ahorroxa (la misma que `app/icon.svg`): billetes que asoman de
 * un sobre cerrado con el sello de Tomoxa (la T). Fondo arcoíris de la marca,
 * billete amarillo eléctrico; igual en ambos temas.
 */
export function AhorroxaMark({ className }: { className?: string }) {
  // Ids propios: puede haber más de una marca en la página.
  const id = useId();
  const bg = `${id}-bg`;
  const pocket = `${id}-pocket`;
  return (
    <svg viewBox="0 0 512 512" aria-hidden="true" className={className}>
      <defs>
        <linearGradient id={bg} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#635BFF" />
          <stop offset="0.5" stopColor="#FF5996" />
          <stop offset="1" stopColor="#FFA53D" />
        </linearGradient>
        <linearGradient id={pocket} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#F1EEFF" />
        </linearGradient>
      </defs>
      <rect width="512" height="512" rx="116" fill={`url(#${bg})`} />
      <g transform="rotate(-10 256 196)">
        <rect x="134" y="98" width="244" height="150" rx="24" fill="#FFE94A" />
      </g>
      <g transform="rotate(7 256 196)">
        <rect x="140" y="120" width="236" height="140" rx="24" fill="#FFFBEA" />
        <path d="M176 160h52M176 186h34" stroke="#F2D25C" strokeWidth={12} strokeLinecap="round" />
      </g>
      <path d="M92 240a32 32 0 0 1 32-32h264a32 32 0 0 1 32 32v132a44 44 0 0 1-44 44H136a44 44 0 0 1-44-44z" fill={`url(#${pocket})`} />
      <path d="M108 226l148 92 148-92" fill="none" stroke="#C9C2FF" strokeWidth={18} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="256" cy="318" r="50" fill="#0A2540" />
      <path d="M232 302h48M256 302v40" stroke="#FFFFFF" strokeWidth={15} strokeLinecap="round" />
    </svg>
  );
}
