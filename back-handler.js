import { App } from '@capacitor/app';

App.addListener('backButton', () => {
  // During startup, or if an unexpected handler error occurs, stay in WordFlow.
  try {
    if (window.WordFlowHandleBack?.() === true) return;
    if (window.WordFlowCanExit?.() === true) App.exitApp();
  } catch (error) { console.warn('WordFlow back navigation:', error); }
});
