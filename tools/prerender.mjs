/* Pre-renders the case and Design Notes pages into their HTML, so the full text and headings
   are in the page source for search engines, link previews and readers without JavaScript.
   The live React app still renders on top of it in the browser (it replaces #root's content).

   Runs as part of `npm run build` in tools/, after the JSX is compiled.
   The markup goes between <!-- prerender:start --> and <!-- prerender:end --> inside #root,
   wrapped in <div data-ssr>, which loading.js and the head script use to tell it apart. */
import vm from 'vm';
import { readFileSync, writeFileSync, readdirSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
/* effects never run here, so React's note about useLayoutEffect on the server is expected noise */
const consoleError = console.error;
console.error = (...a) => { if (!/useLayoutEffect does nothing on the server/.test(String(a[0]))) consoleError(...a); };
const React = require('react');
const ReactDOMServer = require('react-dom/server');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function sandbox(globals) {
  const noop = () => {};
  const el = { setAttribute: noop, getAttribute: () => null, classList: { add: noop, remove: noop, toggle: noop, contains: () => false }, style: {} };
  const win = {
    React,
    ReactDOM: { createRoot: () => ({ render: (node) => { win.__node = node; } }) },
    document: { documentElement: el, body: el, getElementById: () => el, querySelector: () => null, querySelectorAll: () => [], addEventListener: noop, createElement: () => el, title: '' },
    location: { pathname: '/', hash: '', search: '', href: 'https://felixbenito.com/' },
    navigator: { userAgent: 'prerender' },
    localStorage: { getItem: () => null, setItem: noop, removeItem: noop },
    sessionStorage: { getItem: () => null, setItem: noop, removeItem: noop },
    matchMedia: () => ({ matches: false, addEventListener: noop, removeEventListener: noop, addListener: noop, removeListener: noop }),
    addEventListener: noop, removeEventListener: noop, requestAnimationFrame: noop, cancelAnimationFrame: noop,
    setTimeout: noop, clearTimeout: noop, setInterval: noop, clearInterval: noop,
    IntersectionObserver: function () { return { observe: noop, unobserve: noop, disconnect: noop }; },
    ResizeObserver: function () { return { observe: noop, disconnect: noop }; },
    innerWidth: 1366, innerHeight: 768, pageYOffset: 0, scrollY: 0,
    console: { ...console, error: (...a) => { if (!/useLayoutEffect does nothing on the server/.test(String(a[0]))) console.error(...a); } },
    ...globals,
  };
  win.window = win; win.self = win; win.globalThis = win;
  return vm.createContext(win);
}

function render(scripts, globals) {
  const ctx = sandbox(globals);
  for (const f of scripts) vm.runInContext(readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f });
  if (!ctx.__node) throw new Error('nothing rendered for ' + JSON.stringify(globals));
  return ReactDOMServer.renderToStaticMarkup(ctx.__node);
}

function inject(file, html) {
  const p = path.join(root, file);
  let s = readFileSync(p, 'utf8');
  const block = '<!-- prerender:start --><div data-ssr>' + html + '</div><!-- prerender:end -->';
  if (s.includes('<!-- prerender:start -->')) s = s.replace(/<!-- prerender:start -->[\s\S]*?<!-- prerender:end -->/, () => block);
  else if (s.includes('<div id="root"></div>')) s = s.replace('<div id="root"></div>', () => '<div id="root">' + block + '</div>');
  else throw new Error('no #root in ' + file);
  writeFileSync(p, s);
  console.log('prerendered', file, Math.round(html.length / 1024) + ' KB');
}

const CASE_SCRIPTS = ['tweaks-panel.js', 'cases/case-data.js', 'cases/case-app.js'];
for (const f of readdirSync(path.join(root, 'cases')).filter((f) => f.endsWith('.html'))) {
  const slug = f.replace(/\.html$/, '');
  inject('cases/' + f, render(CASE_SCRIPTS, { CURRENT_CASE_SLUG: slug }));
}
const NOTE_SCRIPTS = ['design-notes/design-notes-data.js', 'design-notes/design-notes-app.js'];
for (const f of readdirSync(path.join(root, 'design-notes')).filter((f) => f.endsWith('.html'))) {
  const slug = f === 'index.html' ? undefined : f.replace(/\.html$/, '');
  inject('design-notes/' + f, render(NOTE_SCRIPTS, slug ? { CURRENT_NOTE_SLUG: slug } : {}));
}
