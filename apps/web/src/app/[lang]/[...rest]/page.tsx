import { notFound } from "next/navigation";

/** Cualquier ruta que no existe cae acá y muestra el not-found del idioma (app/[lang]/not-found.tsx). */
export default function CatchAll() {
  notFound();
}
