import { defineConfig } from 'wxt';

// The production manifest is checked by scripts/manifest-guard.mjs in CI.
// Keep it minimal: no web_accessible_resources, no extra permissions.
export default defineConfig({
  srcDir: 'src',
  modules: ['@wxt-dev/module-react'],
  imports: false,
  manifest: {
    name: 'InviteSweep',
    description:
      'Bulk-manage your own LinkedIn invitations: accept, ignore and withdraw with search and filters, at a human pace.',
    permissions: ['storage', 'sidePanel'],
    host_permissions: ['https://www.linkedin.com/*'],
    action: { default_title: 'InviteSweep' },
  },
});
