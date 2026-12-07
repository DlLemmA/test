import { defineConfig } from "oxlint";

// Capability roots are use-case modules, not layers. Runtime composition is
// allowed only in *Deps.ts (local seam) or features/shared/wiring.ts (root seam).
const CAPABILITY_ROOTS = "(?:detail|receiving|add|list|export)";
const capabilityImports = {
  patterns: [
    {
      regex: `^@/features/parcels/${CAPABILITY_ROOTS}/`,
      message: "Compose capabilities through *Deps.ts or features/shared/wiring.ts.",
      allowTypeImports: true,
    },
    {
      regex: `(?:^|/)(?:\\.\\./)+${CAPABILITY_ROOTS}/`,
      message: "Compose capabilities through *Deps.ts or features/shared/wiring.ts.",
      allowTypeImports: true,
    },
  ],
};

export default defineConfig({
  // Vendored agent skills are not application code.
  ignorePatterns: [".opencode/**"],
  plugins: ["typescript", "unicorn", "oxc", "import", "vitest", "vue"],
  categories: {
    correctness: "error",
    suspicious: "warn",
    perf: "warn",
  },
  rules: {},
  overrides: [
    {
      files: ["src/features/parcels/kernel/**"],
      rules: { "no-restricted-imports": ["error", capabilityImports] },
    },
    {
      files: [
        "src/features/parcels/detail/**",
        "src/features/parcels/receiving/**",
        "src/features/parcels/add/**",
        "src/features/parcels/list/**",
        "src/features/parcels/export/**",
      ],
      excludeFiles: ["**/*Deps.ts"],
      rules: { "no-restricted-imports": ["error", capabilityImports] },
    },
    {
      files: ["src/features/**/model/**"],
      rules: {
        "no-restricted-imports": [
          "error",
          {
            patterns: [
              {
                regex: "^vue$",
                message: "A capability model is pure; keep Vue in ui/.",
              },
              {
                regex: "^@/features/parcels/kernel/(?:commands|services|infrastructure)",
                message: "A capability model is pure; adapters belong at a seam.",
              },
              {
                regex: "^@/features/customers/kernel/(?:services|infrastructure)",
                message: "A capability model is pure; adapters belong at a seam.",
              },
              {
                regex: "(?:^|/)(?:\\.\\./)+(?:commands|services|infrastructure)(?:/|$)",
                message: "A capability model is pure; adapters belong at a seam.",
              },
            ],
          },
        ],
      },
    },
  ],
  env: {
    builtin: true,
    browser: true,
    node: true,
    vue: true,
  },
});
