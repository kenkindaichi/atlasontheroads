// Atlas on the Roads: tiny page runtime.
// Each page keeps its markup in <template id="dc-template"> and its logic in
// <script id="dc-logic">. This file turns the two into a live page with Preact.
import { h, Component, render, Fragment } from './preact.js';

const HOLE = /\{\{\s*([^}]+?)\s*\}\}/g;
const WHOLE = /^\s*\{\{\s*([^}]+?)\s*\}\}\s*$/;

function look(path, scope) {
  path = path.trim();
  if (path === 'true') return true;
  if (path === 'false') return false;
  if (path === 'null') return null;
  if (/^-?\d+(\.\d+)?$/.test(path)) return Number(path);
  if (/^(['"]).*\1$/.test(path)) return path.slice(1, -1);
  let v = scope;
  for (const k of path.split('.')) {
    if (v == null) return undefined;
    v = v[k];
  }
  return v;
}

function fill(str, scope) {
  const m = str.match(WHOLE);
  if (m) return look(m[1], scope);
  return str.replace(HOLE, (_, p) => {
    const v = look(p, scope);
    return v == null ? '' : String(v);
  });
}

function build(parent, scope, out) {
  for (const n of parent.childNodes) {
    if (n.nodeType === 3) {
      const t = n.nodeValue;
      const v = t.indexOf('{{') >= 0 ? fill(t, scope) : t;
      if (v == null || v === false) continue;
      const s = String(v);
      if (typeof out[out.length - 1] === 'string') out[out.length - 1] += s;
      else out.push(s);
      continue;
    }
    if (n.nodeType !== 1) continue;
    const tag = n.localName;
    if (tag === 'sc-for') {
      const list = fill(n.getAttribute('list') || '', scope) || [];
      const as = n.getAttribute('as') || 'item';
      list.forEach((it, i) => {
        const s = Object.create(scope);
        s[as] = it;
        s.$index = i;
        build(n, s, out);
      });
      continue;
    }
    if (tag === 'sc-if') {
      if (fill(n.getAttribute('value') || '', scope)) build(n, scope, out);
      continue;
    }
    const props = {};
    for (const a of n.attributes) {
      const name = a.name;
      if (name.startsWith('hint-')) continue;
      const val = a.value.indexOf('{{') >= 0 ? fill(a.value, scope) : a.value;
      if (name.startsWith('on') && name.length > 2) {
        if (typeof val === 'function') props[name] = val;
        continue;
      }
      if (name === 'ref') {
        if (typeof val === 'function' || (val && typeof val === 'object')) props.ref = val;
        continue;
      }
      if (val == null || val === false) continue;
      props[name] = val;
    }
    const kids = [];
    build(n, scope, kids);
    out.push(h(tag, props, ...kids));
  }
  return out;
}

export class DCLogic extends Component {
  render() {
    const vals = this.renderVals ? this.renderVals() : {};
    return h(Fragment, null, ...build(DCLogic.template, vals, []));
  }
}

// Render straight into the root, replacing the pre-rendered static copy.
function startSimple() {
  const tplEl = document.getElementById('dc-template');
  const logicEl = document.getElementById('dc-logic');
  const root = document.getElementById('app');
  if (!tplEl || !logicEl || !root) return;
  DCLogic.template = tplEl.content;
  const Comp = new Function('DCLogic', logicEl.textContent + '\nreturn Component;')(DCLogic);
  const props = {};
  try {
    const decl = JSON.parse(logicEl.getAttribute('data-props') || '{}');
    for (const k in decl) if (k[0] !== '$' && decl[k] && 'default' in decl[k]) props[k] = decl[k].default;
  } catch (e) { /* no props */ }
  try { Object.assign(props, JSON.parse(logicEl.getAttribute('data-values') || '{}')); } catch (e) { /* none */ }
  const y = window.scrollY;
  root.textContent = '';
  render(h(Comp, props), root);
  if (y) window.scrollTo(0, y);
  if (location.hash) {
    const t = document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (t && !y) t.scrollIntoView();
  }
  document.documentElement.classList.add('js-ready');
}

startSimple();
