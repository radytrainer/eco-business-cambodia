// A few dependencies of sanitize-html are ESM-only; let ts-jest transpile them to CommonJS.
const ESM_DEPS = ['htmlparser2', 'domhandler', 'domutils', 'entities', 'dom-serializer', 'domelementtype'].join('|');
module.exports = {
  moduleFileExtensions: ['js', 'mjs', 'json', 'ts'],
  rootDir: '.',
  testRegex: '.e2e-spec.ts$',
  transform: { '^.+\\.(t|j|mj)s$': ['ts-jest', { tsconfig: '<rootDir>/tsconfig.e2e.json' }] },
  transformIgnorePatterns: [`/node_modules/(?!(\\.pnpm/)?(${ESM_DEPS})[@/])`],
  testEnvironment: 'node',
  setupFiles: ['<rootDir>/setup-env.js'],
  testTimeout: 30000,
};
