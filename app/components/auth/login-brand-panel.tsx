import Image from "next/image";
import { LOGIN_BRAND_IMAGE } from "./login-data";

/** Panel institucional: color plano de marca, escudo y una línea de contexto. */
export function LoginBrandPanel() {
  return (
    <section className="relative hidden min-h-dvh flex-col justify-between bg-brand-secondary px-10 py-10 text-white lg:flex xl:px-16 xl:py-14">
      <Image
        src={LOGIN_BRAND_IMAGE}
        alt="Cocha, Alcaldía de Cochabamba"
        width={4246}
        height={1026}
        priority
        unoptimized
        className="-ml-10 h-14 w-auto self-start"
      />

      <div className="max-w-md">
        <p className="text-xs font-medium tracking-widest text-white/60 uppercase">Gobierno Autónomo Municipal</p>
        <h1 className="mt-3 text-3xl leading-tight font-semibold text-white xl:text-4xl">
          Administrador de contenidos del portal municipal
        </h1>
        <p className="mt-4 text-sm leading-relaxed text-white/75">
          Edita las páginas, revisa los cambios y publica el sitio desde un solo lugar.
        </p>
      </div>

      <div className="h-1 w-16 bg-brand-primary" />
    </section>
  );
}
