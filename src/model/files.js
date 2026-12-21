export const DEFAULT_SKIP_DIRS = [
  "node_modules",
  ".git",
  "dist",
  "build",
  "coverage",
  ".next",
  "out",
  ".turbo",
  ".cache",
  "storybook-static",
];

export const DEFAULT_EXTENSIONS = [".jsx", ".tsx", ".js", ".ts"];

export const DEFAULT_REACT_PACKAGES = ["react", "react-dom", "preact"];

export const TEST_IGNORE = [
  "**/*.test.js",
  "**/*.test.jsx",
  "**/*.test.ts",
  "**/*.test.tsx",
  "**/*.spec.js",
  "**/*.spec.jsx",
  "**/*.spec.ts",
  "**/*.spec.tsx",
  "**/__tests__/**",
  "**/__mocks__/**",
];

export const STORY_IGNORE = [
  "**/*.stories.js",
  "**/*.stories.jsx",
  "**/*.stories.ts",
  "**/*.stories.tsx",
  "**/*.story.js",
  "**/*.story.jsx",
  "**/*.story.ts",
  "**/*.story.tsx",
];

export const ALWAYS_IGNORE = ["**/*.min.js"];
