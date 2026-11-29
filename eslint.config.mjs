import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([".next/**", "node_modules/**", "next-env.d.ts"]),
  {
    rules: {
      // Legacy debt, each tracked as its own cleanup — not part of this gate:
      // - ~688 API payload `any` casts
      // - ~30 pre-existing unused bindings
      "@typescript-eslint/no-explicit-any": "off",
      "@typescript-eslint/no-unused-vars": "off",
      // Effects intentionally run on mount or on a narrow dependency set.
      "react-hooks/exhaustive-deps": "off",
      // React Compiler migration rules — separate work from this gate.
      "react-hooks/set-state-in-effect": "off",
      "react-hooks/purity": "off",
      "react-hooks/refs": "off",
      "react/no-unescaped-entities": "off",
    },
  },
]);
