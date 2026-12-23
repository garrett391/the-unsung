// `npm run lint`. The recommended rules, with what is only untidy (a name never used, an escape not needed) as a
// warning; a name that is not defined anywhere in src/ is an error. The test scripts run much of their code inside the
// page, where they keep their own globals, so undefined names are not checked there.
import js from '@eslint/js';
import globals from 'globals';

const untidy = {
  'no-unused-vars': ['warn', { args: 'none', caughtErrors: 'none' }],
  'no-useless-assignment': 'warn',
  'no-useless-escape': 'warn',
  'no-empty': ['warn', { allowEmptyCatch: true }],
};
export default [
  { ignores: ['dist/**', 'public/**', 'test/shots/**'] },
  js.configs.recommended,
  {
    files: ['src/**/*.js'],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module', globals: { ...globals.browser } },
    rules: untidy,
  },
  {
    files: ['{test,tools}/**/*.mjs', 'test/**/*.js', '*.js'],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module', globals: { ...globals.node, ...globals.browser } },
    rules: { ...untidy, 'no-undef': 'off' },
  },
];
