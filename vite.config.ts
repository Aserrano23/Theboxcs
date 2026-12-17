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

// La pagina /cuestionario/ se construye en una pasada aparte, al terminar la de la
// web: asi no comparte chunks con ella y la salida de la web no cambia.
function paginaCuestionario(): Plugin {
  let raiz = "";
  let salida = "";
  return {
    name: "theboxcs:pagina-cuestionario",
    apply: "build",
    configResolved(config) {
      raiz = config.root;
      salida = config.build.outDir;
    },
    async closeBundle() {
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
            input: {
              cuestionario: fileURLToPath(new URL("./cuestionario/index.html", import.meta.url)),
            },
          },
        },
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), paginaCuestionario()],
  define: definiciones,
})
