import { render } from 'preact';
import { App } from './App.js';
import './styles/global.css';

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('./sw.js', { updateViaCache: 'none' })
      .catch(() => {});
  });
}

render(<App />, document.getElementById('app')!);
