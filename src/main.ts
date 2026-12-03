import './styles/main.css';
import { getLocalStorage, isStandalone, requestPersistentStorage } from './platform/environment';
import { installKeyboardFix } from './platform/keyboardFix';
import { disablePageZoom } from './platform/noZoom';
import { installViewportFit } from './platform/viewportFit';
import { isServiceWorkerActive, registerServiceWorker } from './platform/serviceWorker';
import { Store } from './storage/Store';
import { App } from './ui/App';
import type { Environment } from './ui/types';

function element(id: string): HTMLElement {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing element #${id}`);
  return el;
}

const store = new Store(getLocalStorage());
store.load();

const env: Environment = {
  version: __APP_VERSION__,
  standalone: isStandalone(),
  persistentStorage: false,
  serviceWorkerActive: isServiceWorkerActive,
};

const app = new App(
  store,
  {
    main: element('main'),
    tabs: element('tabs'),
    sheet: element('sheet'),
    sheetPanel: element('sheet-panel'),
    sheetContent: element('sheet-content'),
    toast: element('toast'),
  },
  env,
);
app.start();

installKeyboardFix(element('app'), element('sheet'), () => [element('main'), element('sheet-panel')]);
installViewportFit(document.documentElement);
disablePageZoom();
registerServiceWorker(() => !app.sheets.isOpen);
void requestPersistentStorage().then((persisted) => {
  env.persistentStorage = persisted;
  if (app.state.view === 'settings') app.render();
});
