import { App } from '@capacitor/app';

App.addListener('backButton', () => {
  const handled = window.WordFlowHandleBack?.() === true;
  if (!handled) App.exitApp();
});
