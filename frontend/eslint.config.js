import js from "@eslint/js";
import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
  // src/lib/api-types.ts is generated from the backend OpenAPI (make types) — don't lint it.
  { ignores: ["build/", ".react-router/", "node_modules/", "dist/", "src/lib/api-types.ts"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: {
      globals: { ...globals.browser },
    },
  },
);
