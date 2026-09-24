import 'bootstrap/dist/css/bootstrap.min.css';
import './styles/tokens.css';
import './styles/layout.css';
import './styles/animation.css';
import { api } from './api/api-client/api-client.js';
import { renderApplicationShell } from './app/application-shell/application-shell.js';
import { createRouter } from './app/router/router.js';
import { renderAbout } from './pages/about/about.js';
import { renderComparison } from './pages/comparison/comparison.js';
import { renderHome } from './pages/home/home.js';
import { renderLiveSimulation } from './pages/live-simulation/live-simulation.js';
import { renderMethodology } from './pages/methodology/methodology.js';
import { renderRunHistory } from './pages/run-history/run-history.js';
import { createRealtimeClient } from './realtime/socket-client/socket-client.js';

const root = document.querySelector('#app');
const outlet = renderApplicationShell(root);
const realtime = createRealtimeClient();

try {
  const [algorithmResponse, scenarioResponse, serverResponse] = await Promise.all([api.algorithms(), api.scenarios(), api.servers()]);
  const context = { algorithms: algorithmResponse.algorithms, scenarios: scenarioResponse.scenarios, servers: serverResponse.servers, realtime };
  createRouter({
    outlet,
    routes: {
      live: (element) => renderLiveSimulation(element, context),
      compare: (element) => renderComparison(element, context),
      history: (element) => renderRunHistory(element, context),
      learn: (element) => renderHome(element, context),
      about: (element) => renderAbout(element, context),
      methodology: (element) => renderMethodology(element, context),
    },
  });
} catch (error) {
  outlet.innerHTML = `<section class="startup-error"><span>Local service unavailable</span><h1>Start the LBS API and local database.</h1><p>${error.message}</p><code>npm run dev</code></section>`;
}
