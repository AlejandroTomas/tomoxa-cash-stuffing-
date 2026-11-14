import type { Envelope } from "./types";

/**
 * Colores de los sobres: una paleta viva y coherente (estilo Stripe: blanco con
 * colores intensos). Cada color tiene la pareja de su degradado y el tono del
 * texto que va encima. Son datos del sobre: iguales en tema claro y oscuro.
 */
export interface EnvelopeColor {
  hex: string;
  name: string;
  /** Final del degradado (un tono vecino en el círculo cromático). */
  to: string;
  /** Texto encima: claro (blanco) u oscuro. */
  ink: "light" | "dark";
}

export const ENVELOPE_COLORS: readonly EnvelopeColor[] = [
  { hex: "#635bff", name: "Índigo", to: "#a26bfa", ink: "light" },
  { hex: "#2f6bff", name: "Azul", to: "#22b8f0", ink: "light" },
  { hex: "#0a96b4", name: "Turquesa", to: "#2ec9b0", ink: "light" },
  { hex: "#0e9f6e", name: "Verde", to: "#62c454", ink: "light" },
  { hex: "#ffb21e", name: "Ámbar", to: "#ffd84d", ink: "dark" },
  { hex: "#f2591d", name: "Naranja", to: "#ffa040", ink: "light" },
  { hex: "#f03e6e", name: "Rosa", to: "#ff82a9", ink: "light" },
  { hex: "#b42fd3", name: "Magenta", to: "#f06ac0", ink: "light" },
  { hex: "#1a1f36", name: "Grafito", to: "#465a78", ink: "light" },
];

export const ENVELOPE_PALETTE: readonly string[] = ENVELOPE_COLORS.map((color) => color.hex);

/** Colores de las reservas de tarjetas nuevas (en orden). */
export const CARD_RESERVE_COLORS = ["#f03e6e", "#b42fd3", "#635bff", "#0a96b4", "#f2591d", "#0e9f6e"] as const;

/** Paleta anterior (pastel) → su equivalente vivo. Los sobres guardados con esos colores se leen con el nuevo. */
const LEGACY_COLORS: Readonly<Record<string, string>> = {
  "#7f9fe6": "#2f6bff",
  "#ee8586": "#f03e6e",
  "#7cc3a3": "#0e9f6e",
  "#ecb46c": "#ffb21e",
  "#ad94db": "#635bff",
  "#949eae": "#1a1f36",
  "#e48fb6": "#b42fd3",
  "#6fbcc6": "#0a96b4",
  "#e49ac0": "#b42fd3",
  "#9a8de0": "#635bff",
  "#6fb7d6": "#0a96b4",
  "#e6a06c": "#f2591d",
  "#88b97a": "#0e9f6e",
};

/** El color vigente de un sobre (traduce los de la paleta anterior). */
export const normalizeEnvelopeColor = (hex: string): string => LEGACY_COLORS[hex.toLowerCase()] ?? hex.toLowerCase();

export const normalizeEnvelopes = (envelopes: readonly Envelope[]): Envelope[] =>
  envelopes.map((envelope) => {
    const color = normalizeEnvelopeColor(envelope.color);
    return color === envelope.color ? envelope : { ...envelope, color };
  });

/** Color del texto o icono encima de un color de sobre (azul marino en los claros, blanco en los demás). */
export const inkFor = (hex: string): string => (envelopeColor(hex).ink === "dark" ? "#1a1f36" : "#ffffff");

/** Fondo en degradado de un color de sobre (para muestras, iconos y tarjetas). */
export const gradientFor = (hex: string): string => {
  const color = envelopeColor(hex);
  return `linear-gradient(135deg, ${color.hex} 0%, ${color.to} 100%)`;
};

/** Degradado y tinta de un color; uno fuera de la paleta degrada hacia sí mismo con texto claro. */
export function envelopeColor(hex: string): EnvelopeColor {
  const color = normalizeEnvelopeColor(hex);
  return ENVELOPE_COLORS.find((candidate) => candidate.hex === color) ?? { hex: color, name: "", to: color, ink: "light" };
}
