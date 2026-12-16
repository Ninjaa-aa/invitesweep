import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';

// Page-origin storage and messaging APIs are shared with linkedin.com's own scripts
// when used from a content script, so they are banned everywhere in src/.
const pageOriginBans = [
  { name: 'localStorage', message: 'Visible to linkedin.com. Use chrome.storage via src/storage.' },
  {
    name: 'sessionStorage',
    message: 'Visible to linkedin.com. Use chrome.storage via src/storage.',
  },
  { name: 'indexedDB', message: 'Visible to linkedin.com. Use chrome.storage via src/storage.' },
  { name: 'BroadcastChannel', message: 'Visible to linkedin.com. Use runtime messaging.' },
];

export default tseslint.config(
  {
    ignores: [
      '.output/',
      '.wxt/',
      'node_modules/',
      'coverage/',
      'playwright-report/',
      'test-results/',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'no-restricted-globals': ['error', ...pageOriginBans],
      'no-restricted-properties': [
        'error',
        { object: 'window', property: 'localStorage', message: 'Visible to linkedin.com.' },
        { object: 'window', property: 'sessionStorage', message: 'Visible to linkedin.com.' },
        { object: 'window', property: 'postMessage', message: 'Visible to linkedin.com.' },
        {
          object: 'navigator',
          property: 'locks',
          message: 'Visible to linkedin.com. Use the background lease.',
        },
      ],
      '@typescript-eslint/consistent-type-imports': 'error',
    },
  },
);
