import next from "eslint-config-next/core-web-vitals";
import ts from "eslint-config-next/typescript";

const windowNumbers = [90, 91, 179, 180, 181].map((n) => ({
  selector: `Literal[value=${n}]`,
  message: "Window arithmetic belongs in src/lib/rules. Import what you need from the engine.",
}));

const config = [
  { ignores: [".next/**", "node_modules/**", "data/**", "drizzle/**", "next-env.d.ts", "test-results/**", "playwright-report/**"] },
  ...next,
  ...ts,
  {
    rules: {
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
    },
  },
  {
    // The rule engine is pure: it may only import from its own folder and never reads the clock.
    files: ["src/lib/rules/**"],
    rules: {
      "no-restricted-imports": ["error", { patterns: [{ regex: "^(?!\\./)", message: "rules/ may only import from rules/." }] }],
      "no-restricted-globals": ["error", "process", "window", "document", "fetch", "localStorage", "performance"],
      "no-restricted-syntax": [
        "error",
        { selector: "CallExpression[callee.object.name='Date'][callee.property.name='now']", message: "The engine never reads the clock." },
        { selector: "NewExpression[callee.name='Date'][arguments.length=0]", message: "The engine never reads the clock." },
      ],
    },
  },
  {
    files: ["src/**"],
    ignores: ["src/lib/rules/**"],
    rules: { "no-restricted-syntax": ["error", ...windowNumbers] },
  },
];
export default config;
