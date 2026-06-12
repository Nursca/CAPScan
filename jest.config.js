/** @type {import('jest').Config} */
module.exports = {
  preset: "ts-jest",
  testEnvironment: "node",
  roots: ["<rootDir>/packages", "<rootDir>/services"],
  testMatch: ["**/*.test.ts"],
  collectCoverageFrom: [
    "packages/*/src/**/*.ts",
    "services/*/src/**/*.ts",
    "!**/index.ts",
    "!**/setup.ts"
  ],
  moduleNameMapper: {
    "@capscan/types": "<rootDir>/packages/types/src",
    "@capscan/rpc": "<rootDir>/packages/rpc/src",
    "@capscan/cache": "<rootDir>/packages/cache/src"
  }
};