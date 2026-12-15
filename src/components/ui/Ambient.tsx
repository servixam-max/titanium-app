/**
 * Capa de luz ambiental compartida por todas las pantallas.
 *
 * Tres focos muy suaves (esmeralda, azul y violeta) que se mueven lentamente
 * por detrás del contenido. No captura toques y se apaga con
 * `prefers-reduced-motion`. Las páginas deben llevarla como primer hijo y
 * dejar su contenido en `relative z-10`.
 */
import AuroraShader from "./AuroraShader";

export default function Ambient() {
  return (
    <div className="fx-ambient" aria-hidden="true" data-fx-ambient="">
      <AuroraShader />
      <div className="fx-scrim" />
      <div className="fx-grid" />
    </div>
  );
}
