"use client";

import { usePathname } from "next/navigation";

/**
 * Transición común a todas las rutas: el contenido entra con un desplazamiento
 * corto y un haz volt recorre la parte superior. El movimiento se apaga con
 * `prefers-reduced-motion` (ver globals.css). El dock vive fuera de la
 * plantilla, así que no se mueve con la página.
 */
export default function Template({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  return (
    <>
      <span key={pathname} className="fx-route-beam" aria-hidden="true" />
      <div className="fx-page-enter">{children}</div>
    </>
  );
}
