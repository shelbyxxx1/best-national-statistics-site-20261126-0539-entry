import { render, wireMobileMenu } from './router.js';

wireMobileMenu();
window.addEventListener('hashchange', render);
render();
