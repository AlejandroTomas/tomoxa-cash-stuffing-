/**
 * Teclado en el iPhone: Safari solo abre el teclado si un campo se enfoca
 * DENTRO del toque (en el mismo manejador del clic). Una hoja que se abre con un
 * toque monta su campo después, y ese `focus()` ya no abre el teclado.
 *
 * Truco: en el toque se enfoca un campo invisible (abre el teclado) y, cuando la
 * hoja aparece, el foco pasa a su campo real; pasar el foco de un campo a otro
 * deja el teclado abierto. Solo en pantallas táctiles. Si nadie toma el foco en
 * un momento, el campo invisible se quita (y el teclado se cierra).
 */
export function primeKeyboard(inputMode: "decimal" | "text" = "decimal"): void {
  if (typeof window === "undefined" || !window.matchMedia("(pointer: coarse)").matches) return;
  const input = document.createElement("input");
  input.setAttribute("inputmode", inputMode);
  input.setAttribute("aria-hidden", "true");
  input.tabIndex = -1;
  // 16 px: con menos, Safari hace zoom al enfocar. Arriba y fijo: Safari no mueve la página para mostrarlo.
  Object.assign(input.style, { position: "fixed", top: "0", left: "0", width: "1px", height: "1px", opacity: "0", fontSize: "16px", pointerEvents: "none", border: "0", padding: "0" });
  document.body.appendChild(input);
  input.focus({ preventScroll: true });
  const remove = () => input.remove();
  input.addEventListener("blur", remove, { once: true });
  window.setTimeout(() => {
    if (document.activeElement === input) input.blur();
    remove();
  }, 1500);
}
