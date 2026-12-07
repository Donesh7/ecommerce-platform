import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: ['**/dist/**', '**/node_modules/**', '**/e2e/**'],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      globals: {
        ...globals.node,
        ...globals.browser,
      },
    },
    rules: {
      // TypeScript performs name resolution for these files.
      'no-undef': 'off',
      // Express uses namespace merging to extend its public Request interface.
      '@typescript-eslint/no-namespace': ['error', { allowDeclarations: true }],
      // Existing API contracts include flexible metadata and test doubles.
      '@typescript-eslint/no-explicit-any': 'off',
    },
  },
);
