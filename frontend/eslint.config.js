import js from "@eslint/js";
import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
  // src/lib/api-types.ts is generated from the backend OpenAPI (make types) — don't lint it.
  // e2e/ is Playwright (Node env, own tsconfig) — linted via its tsconfig, not the app's eslint.
  { ignores: ["build/", ".react-router/", "node_modules/", "dist/", "src/lib/api-types.ts", "e2e/"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: {
      globals: { ...globals.browser },
    },
  },
);
