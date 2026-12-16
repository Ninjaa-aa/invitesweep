import { defineContentScript } from 'wxt/utils/define-content-script';
import { Controller } from '../content/controller';
import { watch } from '../storage/store';

export default defineContentScript({
  // All of linkedin.com: it is a single-page app, so a narrower match would
  // never load when the user clicks their way to Manage invitations.
  // Outside the invitations pages the script only answers pings.
  matches: ['https://www.linkedin.com/*'],
  runAt: 'document_idle',
  async main() {
    const controller = new Controller();
    await controller.refreshSettings();
    watch('settings', () => void controller.refreshSettings());
    await controller.init();
    controller.listen();
  },
});
