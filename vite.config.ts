import { fileURLToPath } from "node:url";
import { build, defineConfig } from 'vite'
import type { Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from "@tailwindcss/vite";

// Estado cerrado del cuestionario, fijado al construir con la misma variable que
// lee la funcion de envio. Si la variable no existe, el cuestionario queda abierto.
const definiciones = {
  __CUESTIONARIO_CERRADO__: JSON.stringify(process.env.CUESTIONARIO_CERRADO === "true"),
};

// Paginas que se construyen aparte, al terminar la pasada de la web. Cada una en su
// propia pasada: no comparten chunks ni con la web ni entre si, asi que anadir una
// no cambia la salida de las demas.
const PAGINAS_APARTE: Readonly<Record<string, string>> = {
  cuestionario: "./cuestionario/index.html",
  resultados: "./cuestionario/resultados/index.html",
};

function paginasAparte(): Plugin {
  let raiz = "";
  let salida = "";
  return {
    name: "theboxcs:paginas-aparte",
    apply: "build",
    configResolved(config) {
      raiz = config.root;
      salida = config.build.outDir;
    },
    async closeBundle() {
      for (const [nombre, ruta] of Object.entries(PAGINAS_APARTE)) {
        await build({
          configFile: false,
          root: raiz,
          publicDir: false,
          logLevel: "warn",
          plugins: [tailwindcss()],
          define: definiciones,
          build: {
            outDir: salida,
            emptyOutDir: false,
            copyPublicDir: false,
            rollupOptions: {
              input: { [nombre]: fileURLToPath(new URL(ruta, import.meta.url)) },
            },
          },
        });
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), paginasAparte()],
  define: definiciones,
})
