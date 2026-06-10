import { reactRouter } from "@react-router/dev/vite";
import { defineConfig } from "vite";
import tsconfigPaths from "vite-tsconfig-paths";

export default defineConfig({
  // Non-default port (5173 is used by another local project). Keep in sync with the
  // backend CORS origins and GOTRUE_SITE_URL.
  server: { port: 5273, strictPort: true },
  plugins: [reactRouter(), tsconfigPaths()],
});
