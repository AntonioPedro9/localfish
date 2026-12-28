import js from "@eslint/js";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";
import tseslint from "typescript-eslint";

const RENDERER_FEATURES = ["board", "game", "import", "live-analysis", "review"];

const BASE_RENDERER_RESTRICTED_PATHS = [
  {
    name: "electron",
    message: "Renderer must not import 'electron' directly; use window.localfishApi.",
  },
];

const BASE_RENDERER_RESTRICTED_PATTERNS = [
  { group: ["node:*"], message: "Renderer must not import native Node.js modules." },
  {
    group: ["@main/*", "**/main/**", "**/preload/**"],
    message: "Renderer cannot import code from main or preload.",
  },
];

function createFeatureBoundaryConfigs() {
  return RENDERER_FEATURES.map((featureName) => {
    const otherFeatures = RENDERER_FEATURES.filter((candidate) => candidate !== featureName);
    const crossFeaturePatterns = otherFeatures.flatMap((otherFeature) => [
      `@/features/${otherFeature}`,
      `@/features/${otherFeature}/**`,
      `**/features/${otherFeature}`,
      `**/features/${otherFeature}/**`,
    ]);

    return {
      files: [`src/renderer/src/features/${featureName}/**/*.{ts,tsx}`],
      rules: {
        "no-restricted-imports": [
          "error",
          {
            paths: BASE_RENDERER_RESTRICTED_PATHS,
            patterns: [
              ...BASE_RENDERER_RESTRICTED_PATTERNS,
              {
                group: crossFeaturePatterns,
                message: `Feature '${featureName}' must not import directly from another feature; promote shared contracts to @shared, @/types, or @/components.`,
              },
              {
                group: ["@/app", "@/app/**", "**/app/**"],
                message: `Feature '${featureName}' must not import from the app/ composition layer.`,
              },
            ],
          },
        ],
      },
    };
  });
}

export default tseslint.config(
  {
    ignores: ["out/**", "dist/**", "stockfish/**", "node_modules/**", "coverage/**"],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      "no-empty": ["error", { allowEmptyCatch: true }],
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
    },
  },
  {
    files: [
      "src/main/**/*.{ts,tsx}",
      "src/preload/**/*.{ts,tsx}",
      "scripts/**/*.{js,mjs,cjs}",
      "tests/**/*.ts",
      "*.{cjs,mjs,ts}",
    ],
    languageOptions: {
      globals: globals.node,
    },
  },
  {
    files: ["src/renderer/**/*.{ts,tsx}"],
    languageOptions: {
      globals: globals.browser,
    },
    plugins: {
      "react-hooks": reactHooks,
    },
    rules: {
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "error",
      "react-hooks/refs": "error",
      "react-hooks/purity": "error",
      "react-hooks/immutability": "error",
      "react-hooks/static-components": "error",
      "react-hooks/error-boundaries": "error",
      "react-hooks/set-state-in-effect": "error",
      "no-restricted-imports": [
        "error",
        {
          paths: BASE_RENDERER_RESTRICTED_PATHS,
          patterns: BASE_RENDERER_RESTRICTED_PATTERNS,
        },
      ],
    },
  },
  ...createFeatureBoundaryConfigs(),
  {
    files: ["src/renderer/src/components/**/*.{ts,tsx}", "src/renderer/src/types/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: BASE_RENDERER_RESTRICTED_PATHS,
          patterns: [
            ...BASE_RENDERER_RESTRICTED_PATTERNS,
            {
              group: ["@/features/**", "@/app/**"],
              message: "Shared renderer modules must not depend on features or app.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["src/shared/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [{ name: "electron", message: "Shared modules must be independent of Electron." }],
          patterns: [
            { group: ["node:*"], message: "Shared modules must be agnostic of the Node.js runtime." },
            {
              group: ["@/*", "@main/*", "**/main/**", "**/preload/**", "**/renderer/**"],
              message: "Shared modules cannot depend on main, preload, or renderer.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["src/main/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@/*", "**/renderer/**", "**/preload/**"],
              message: "Main process cannot import code from renderer or preload.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["src/preload/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@/*", "@main/*", "**/main/**", "**/renderer/**"],
              message: "Preload must only import contracts from @shared and Electron APIs.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["**/*.cjs"],
    rules: {
      "@typescript-eslint/no-require-imports": "off",
    },
  }
);
