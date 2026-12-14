"use strict";

/**
 * Mini-DOM déterministe pour le harness D1.
 *
 * Objectif : exécuter le VRAI app.js dans une VM Node.js sans dépendance
 * externe (pas de jsdom). Le DOM reconstruit provient d'index.html, source
 * canonique des identifiants et de la structure.
 *
 * Ce module n'est PAS une réimplémentation de la logique métier : il fournit
 * uniquement les primitives DOM/API que app.js consomme.
 */

const VOID_TAGS = new Set([
  "area",
  "base",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "meta",
  "param",
  "source",
  "track",
  "wbr",
]);

const RAW_TEXT_TAGS = new Set(["script", "style"]);

// ---------------------------------------------------------------------------
// Gestionnaire d'erreurs des écouteurs (les exceptions ne doivent pas être
// perdues silencieusement : le harness les collecte pour les assertiner).
// ---------------------------------------------------------------------------
let listenerErrorHandler = null;

function setListenerErrorHandler(fn) {
  listenerErrorHandler = typeof fn === "function" ? fn : null;
}

function reportListenerError(error) {
  if (listenerErrorHandler) {
    try {
      listenerErrorHandler(error);
      return;
    } catch {
      // On retombe sur la console.
    }
  }
  // eslint-disable-next-line no-console
  console.error("[harness] exception dans un écouteur :", error);
}

// ---------------------------------------------------------------------------
// Événements
// ---------------------------------------------------------------------------
class Event {
  constructor(type, init = {}) {
    this.type = String(type);
    this.bubbles = Boolean(init.bubbles);
    this.cancelable = Boolean(init.cancelable);
    this.composed = Boolean(init.composed);
    this.target = null;
    this.currentTarget = null;
    this.eventPhase = 0;
    this.defaultPrevented = false;
    this.isTrusted = true;
    this.timeStamp = Date.now();
    this._stop = false;
    this._immediateStop = false;
    for (const key of Object.keys(init)) {
      if (key === "bubbles" || key === "cancelable" || key === "composed") continue;
      this[key] = init[key];
    }
  }

  preventDefault() {
    this.defaultPrevented = true;
  }

  stopPropagation() {
    this._stop = true;
  }

  stopImmediatePropagation() {
    this._stop = true;
    this._immediateStop = true;
  }
}

function invoke(node, event, capture) {
  if (!node || !node._listeners) return;
  const list = node._listeners.get(event.type);
  if (!list || list.length === 0) return;
  event.currentTarget = node;
  for (const listener of list.slice()) {
    if (Boolean(listener.capture) !== Boolean(capture)) continue;
    if (event._immediateStop) break;
    try {
      listener.handler.call(node, event);
    } catch (error) {
      reportListenerError(error);
    }
  }
}

function fire(target, event) {
  event.target = target;

  const path = [];
  let cursor = target;
  while (cursor) {
    path.push(cursor);
    cursor = cursor.parentNode;
  }

  const doc = target.nodeType === 9 ? target : target.ownerDocument;
  if (doc) {
    if (!path.includes(doc)) path.push(doc);
    const win = doc.defaultView;
    if (win && !path.includes(win)) path.push(win);
  }

  // Phase de capture : de la racine vers la cible (exclusive).
  for (let index = path.length - 1; index >= 1; index -= 1) {
    if (event._stop) break;
    invoke(path[index], event, true);
  }

  if (!event._stop) invoke(target, event, false);

  if (event.bubbles) {
    for (let index = 1; index < path.length; index += 1) {
      if (event._stop) break;
      invoke(path[index], event, false);
    }
  }

  return !event.defaultPrevented;
}

// ---------------------------------------------------------------------------
// EventTarget / Node
// ---------------------------------------------------------------------------
class EventTarget {
  constructor() {
    this._listeners = new Map();
  }

  addEventListener(type, handler, options) {
    if (typeof handler !== "function") return;
    const capture = Boolean(
      options && typeof options === "object" ? options.capture : options
    );
    const key = String(type);
    if (!this._listeners.has(key)) this._listeners.set(key, []);
    const list = this._listeners.get(key);
    if (list.some((item) => item.handler === handler && item.capture === capture)) return;
    list.push({ handler, capture });
  }

  removeEventListener(type, handler, options) {
    const key = String(type);
    const list = this._listeners.get(key);
    if (!list) return;
    const capture = Boolean(
      options && typeof options === "object" ? options.capture : options
    );
    const index = list.findIndex(
      (item) => item.handler === handler && item.capture === capture
    );
    if (index !== -1) list.splice(index, 1);
  }

  dispatchEvent(event) {
    return fire(this, event);
  }
}

function isConnectedNode(node) {
  let cursor = node;
  while (cursor) {
    if (cursor.nodeType === 9) return true;
    cursor = cursor.parentNode;
  }
  return false;
}

class Node extends EventTarget {
  constructor(ownerDocument) {
    super();
    this.nodeType = 0;
    this.parentNode = null;
    this.childNodes = [];
    this.ownerDocument = ownerDocument || null;
  }

  get parentElement() {
    return this.parentNode && this.parentNode.nodeType === 1 ? this.parentNode : null;
  }

  get children() {
    return this.childNodes.filter((child) => child.nodeType === 1);
  }

  get firstChild() {
    return this.childNodes[0] || null;
  }

  get nextSibling() {
    if (!this.parentNode) return null;
    const index = this.parentNode.childNodes.indexOf(this);
    return this.parentNode.childNodes[index + 1] || null;
  }

  appendChild(node) {
    if (!node) return node;
    if (node.parentNode) node.parentNode.removeChild(node);
    node.parentNode = this;
    node.ownerDocument = this.ownerDocument || this;
    this.childNodes.push(node);
    return node;
  }

  insertBefore(node, reference) {
    if (!reference) return this.appendChild(node);
    if (node.parentNode) node.parentNode.removeChild(node);
    const index = this.childNodes.indexOf(reference);
    node.parentNode = this;
    node.ownerDocument = this.ownerDocument || this;
    if (index === -1) this.childNodes.push(node);
    else this.childNodes.splice(index, 0, node);
    return node;
  }

  removeChild(node) {
    const index = this.childNodes.indexOf(node);
    if (index === -1) throw new Error("NotFoundError : enfant absent");
    this.childNodes.splice(index, 1);
    node.parentNode = null;
    const doc = this.ownerDocument;
    if (doc && doc.activeElement && !isConnectedNode(doc.activeElement)) {
      doc.activeElement = doc.body || null;
    }
    return node;
  }

  remove() {
    if (this.parentNode) this.parentNode.removeChild(this);
  }

  contains(node) {
    let cursor = node;
    while (cursor) {
      if (cursor === this) return true;
      cursor = cursor.parentNode;
    }
    return false;
  }

  matches(selector) {
    const chains = parseSelectorList(String(selector));
    return chains.some((chain) => matchChain(this, chain));
  }

  closest(selector) {
    const chains = parseSelectorList(String(selector));
    let cursor = this;
    while (cursor) {
      if (cursor.nodeType === 1 && chains.some((chain) => matchChain(cursor, chain))) {
        return cursor;
      }
      cursor = cursor.parentNode;
    }
    return null;
  }

  get isConnected() {
    return isConnectedNode(this);
  }

  append(...nodes) {
    for (const node of nodes) {
      if (node === null || node === undefined) continue;
      if (typeof node === "string" || typeof node === "number") {
        this.appendChild(this.ownerDocument.createTextNode(String(node)));
      } else {
        this.appendChild(node);
      }
    }
  }

  replaceChildren(...nodes) {
    while (this.childNodes.length > 0) this.removeChild(this.childNodes[0]);
    for (const node of nodes) {
      if (node === null || node === undefined) continue;
      this.appendChild(node);
    }
  }

  get textContent() {
    let out = "";
    for (const child of this.childNodes) {
      out += child.nodeType === 3 ? child.nodeValue : child.textContent;
    }
    return out;
  }

  set textContent(value) {
    const text = value === null || value === undefined ? "" : String(value);
    this.replaceChildren();
    if (text !== "") this.appendChild(this.ownerDocument.createTextNode(text));
  }

  querySelectorAll(selector) {
    return queryAll(this, selector);
  }

  querySelector(selector) {
    return queryAll(this, selector)[0] || null;
  }
}

class TextNode extends Node {
  constructor(data, ownerDocument) {
    super(ownerDocument);
    this.nodeType = 3;
    this.nodeValue = data === null || data === undefined ? "" : String(data);
  }

  get textContent() {
    return this.nodeValue;
  }

  set textContent(value) {
    this.nodeValue = value === null || value === undefined ? "" : String(value);
  }
}

// ---------------------------------------------------------------------------
// ClassList / dataset / style
// ---------------------------------------------------------------------------
class ClassList {
  constructor(element) {
    this._element = element;
  }

  _read() {
    const raw = this._element.getAttribute("class");
    return raw ? raw.split(/\s+/).filter(Boolean) : [];
  }

  _write(list) {
    if (list.length > 0) this._element.setAttribute("class", list.join(" "));
    else this._element.removeAttribute("class");
  }

  contains(name) {
    return this._read().includes(name);
  }

  add(...names) {
    const list = this._read();
    for (const name of names) if (!list.includes(name)) list.push(name);
    this._write(list);
  }

  remove(...names) {
    this._write(this._read().filter((name) => !names.includes(name)));
  }

  toggle(name, force) {
    const has = this.contains(name);
    const want = force === undefined ? !has : Boolean(force);
    if (want) this.add(name);
    else this.remove(name);
    return want;
  }

  get length() {
    return this._read().length;
  }

  toString() {
    return this._element.getAttribute("class") || "";
  }
}

function attributeToKey(attribute) {
  return attribute.slice(5).replace(/-([a-z])/g, (match, letter) => letter.toUpperCase());
}

function keyToAttribute(key) {
  return "data-" + String(key).replace(/[A-Z]/g, (letter) => "-" + letter.toLowerCase());
}

function makeDataset(element) {
  return new Proxy(
    {},
    {
      get(target, key) {
        if (typeof key !== "string") return undefined;
        const value = element.getAttribute(keyToAttribute(key));
        return value === null ? undefined : value;
      },
      set(target, key, value) {
        if (typeof key !== "string") return false;
        element.setAttribute(keyToAttribute(key), String(value));
        return true;
      },
      has(target, key) {
        return typeof key === "string" && element.hasAttribute(keyToAttribute(key));
      },
      deleteProperty(target, key) {
        if (typeof key === "string") element.removeAttribute(keyToAttribute(key));
        return true;
      },
      ownKeys() {
        return Array.from(element._attributes.keys())
          .filter((name) => name.startsWith("data-"))
          .map(attributeToKey);
      },
      getOwnPropertyDescriptor(target, key) {
        if (typeof key !== "string") return undefined;
        const attribute = keyToAttribute(key);
        if (!element.hasAttribute(attribute)) return undefined;
        return { configurable: true, enumerable: true, value: element.getAttribute(attribute) };
      },
    }
  );
}

// ---------------------------------------------------------------------------
// HTMLElement
// ---------------------------------------------------------------------------
class HTMLElement extends Node {
  constructor(tagName, ownerDocument) {
    super(ownerDocument);
    this.nodeType = 1;
    this.tagName = String(tagName).toUpperCase();
    this.localName = String(tagName).toLowerCase();
    this._attributes = new Map();
    this._value = "";
    this._checked = false;
    this._innerHTML = "";
    this._files = null;
    this._classList = null;
    this._dataset = null;
    this._style = null;
    this.open = false;
    this.returnValue = "";
  }

  // --- attributs ---
  getAttribute(name) {
    const key = String(name);
    return this._attributes.has(key) ? this._attributes.get(key) : null;
  }

  setAttribute(name, value) {
    this._attributes.set(String(name), String(value));
  }

  removeAttribute(name) {
    this._attributes.delete(String(name));
  }

  hasAttribute(name) {
    return this._attributes.has(String(name));
  }

  toggleAttribute(name, force) {
    const has = this.hasAttribute(name);
    const want = force === undefined ? !has : Boolean(force);
    if (want) this.setAttribute(name, "");
    else this.removeAttribute(name);
    return want;
  }

  getAttributeNames() {
    return Array.from(this._attributes.keys());
  }

  // --- reflets d'attributs ---
  get id() {
    return this.getAttribute("id") || "";
  }

  set id(value) {
    this.setAttribute("id", value);
  }

  get className() {
    return this.getAttribute("class") || "";
  }

  set className(value) {
    this.setAttribute("class", value);
  }

  get hidden() {
    return this.hasAttribute("hidden");
  }

  set hidden(value) {
    if (value) this.setAttribute("hidden", "");
    else this.removeAttribute("hidden");
  }

  get disabled() {
    return this.hasAttribute("disabled");
  }

  set disabled(value) {
    if (value) this.setAttribute("disabled", "");
    else this.removeAttribute("disabled");
  }

  get draggable() {
    return this.hasAttribute("draggable");
  }

  set draggable(value) {
    if (value) this.setAttribute("draggable", "");
    else this.removeAttribute("draggable");
  }

  get title() {
    return this.getAttribute("title") || "";
  }

  set title(value) {
    this.setAttribute("title", value);
  }

  get name() {
    return this.getAttribute("name") || "";
  }

  set name(value) {
    this.setAttribute("name", value);
  }

  get tabIndex() {
    const raw = this.getAttribute("tabindex");
    return raw === null ? 0 : Number(raw);
  }

  set tabIndex(value) {
    this.setAttribute("tabindex", String(value));
  }

  get maxLength() {
    const raw = this.getAttribute("maxlength");
    return raw === null ? -1 : Number(raw);
  }

  set maxLength(value) {
    this.setAttribute("maxlength", String(value));
  }

  get href() {
    return this.getAttribute("href") || "";
  }

  set href(value) {
    this.setAttribute("href", String(value));
  }

  get download() {
    return this.getAttribute("download") || "";
  }

  set download(value) {
    this.setAttribute("download", String(value));
  }

  get accept() {
    return this.getAttribute("accept") || "";
  }

  set accept(value) {
    this.setAttribute("accept", String(value));
  }

  // --- propriétés non refletées ---
  get value() {
    return this._value;
  }

  set value(v) {
    this._value = v === null || v === undefined ? "" : String(v);
  }

  get checked() {
    return this._checked;
  }

  set checked(v) {
    this._checked = Boolean(v);
  }

  get files() {
    return this._files;
  }

  set files(v) {
    this._files = v;
  }

  get innerHTML() {
    return this._innerHTML;
  }

  set innerHTML(v) {
    this._innerHTML = String(v);
  }

  get isContentEditable() {
    return false;
  }

  get classList() {
    if (!this._classList) this._classList = new ClassList(this);
    return this._classList;
  }

  get dataset() {
    if (!this._dataset) this._dataset = makeDataset(this);
    return this._dataset;
  }

  get style() {
    if (!this._style) {
      this._style = {
        colorScheme: "",
        setProperty() {},
        removeProperty() {},
        getPropertyValue() {
          return "";
        },
      };
    }
    return this._style;
  }

  // --- métriques (inertes) ---
  get offsetWidth() {
    return 0;
  }

  get offsetHeight() {
    return 0;
  }

  getBoundingClientRect() {
    return { x: 0, y: 0, top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0 };
  }

  scrollIntoView() {}

  scrollTo() {}

  // --- sélection / focus ---
  focus() {
    const doc = this.ownerDocument;
    if (!doc || !isConnectedNode(this)) return;
    doc.activeElement = this;
  }

  blur() {
    const doc = this.ownerDocument;
    if (doc && doc.activeElement === this) doc.activeElement = doc.body || null;
  }

  select() {
    this._selectionStart = 0;
    this._selectionEnd = this._value.length;
  }

  // --- clic natif (prise en charge des <form method="dialog">) ---
  click() {
    const event = new Event("click", { bubbles: true, cancelable: true });
    const notPrevented = fire(this, event);
    if (!notPrevented) return;

    const isButton = this.tagName === "BUTTON";
    const type = (this.getAttribute("type") || (isButton ? "submit" : "")).toLowerCase();
    if (!isButton || type !== "submit" || this.disabled) return;

    const form = findForm(this);
    if (!form) return;
    if ((form.getAttribute("method") || "").toLowerCase() !== "dialog") return;

    const dialog = form.closest("dialog");
    if (dialog && dialog.open) dialog.close(this.getAttribute("value") || "");
  }

  // --- <dialog> ---
  showModal() {
    if (this.open) return;
    this.open = true;
  }

  close(value) {
    if (!this.open) return;
    if (value !== undefined && value !== null) this.returnValue = String(value);
    this.open = false;
    fire(this, new Event("close"));
  }
}

function findForm(element) {
  let cursor = element.parentNode;
  while (cursor) {
    if (cursor.nodeType === 1 && cursor.tagName === "FORM") return cursor;
    cursor = cursor.parentNode;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Document
// ---------------------------------------------------------------------------
class Document extends Node {
  constructor() {
    super(null);
    this.nodeType = 9;
    this.ownerDocument = this;
    this.documentElement = null;
    this.head = null;
    this.body = null;
    this.title = "";
    this.hidden = false;
    this.readyState = "complete";
    this.activeElement = null;
    this.defaultView = null;
    this.URL = "https://localhost/";
  }

  createElement(tagName) {
    return new HTMLElement(tagName, this);
  }

  createTextNode(data) {
    return new TextNode(data, this);
  }

  getElementById(id) {
    if (!this.documentElement) return null;
    const wanted = String(id);
    let found = null;
    const walk = (node) => {
      if (found) return;
      for (const child of node.childNodes) {
        if (child.nodeType !== 1) continue;
        if (child.id === wanted) {
          found = child;
          return;
        }
        walk(child);
        if (found) return;
      }
    };
    walk(this.documentElement);
    return found;
  }

  get documentURI() {
    return this.URL;
  }
}

// ---------------------------------------------------------------------------
// Moteur de sélecteurs (sous-ensemble utilisé par app.js et les tests)
// ---------------------------------------------------------------------------
function parseAttribute(source) {
  const equals = source.indexOf("=");
  if (equals === -1) return { name: source.trim(), value: undefined };
  return {
    name: source.slice(0, equals).trim(),
    value: source.slice(equals + 1).trim().replace(/^["']|["']$/g, ""),
  };
}

function parseCompound(source) {
  const selector = { tag: null, id: null, classes: [], attributes: [], nots: [] };
  let index = 0;
  while (index < source.length) {
    const char = source[index];
    if (char === "#") {
      const match = /^#([\w-]+)/.exec(source.slice(index));
      if (!match) throw new Error(`Sélecteur invalide : ${source}`);
      selector.id = match[1];
      index += match[0].length;
    } else if (char === ".") {
      const match = /^\.([\w-]+)/.exec(source.slice(index));
      if (!match) throw new Error(`Sélecteur invalide : ${source}`);
      selector.classes.push(match[1]);
      index += match[0].length;
    } else if (char === "[") {
      const end = source.indexOf("]", index);
      if (end === -1) throw new Error(`Sélecteur invalide : ${source}`);
      selector.attributes.push(parseAttribute(source.slice(index + 1, end)));
      index = end + 1;
    } else if (char === ":") {
      const match = /^:not\(/.exec(source.slice(index));
      if (!match) throw new Error(`Pseudo-classe non supportée : ${source}`);
      let depth = 1;
      let cursor = index + match[0].length;
      while (cursor < source.length && depth > 0) {
        if (source[cursor] === "(") depth += 1;
        else if (source[cursor] === ")") depth -= 1;
        cursor += 1;
      }
      const inner = source.slice(index + match[0].length, cursor - 1);
      selector.nots.push(parseCompound(inner));
      index = cursor;
    } else {
      const match = /^[a-zA-Z][\w-]*/.exec(source.slice(index));
      if (!match) throw new Error(`Sélecteur invalide : ${source}`);
      if (selector.tag) throw new Error(`Deux tags dans un sélecteur : ${source}`);
      selector.tag = match[0].toUpperCase();
      index += match[0].length;
    }
  }
  return selector;
}

function parseSelectorList(selector) {
  const groups = [];
  let depth = 0;
  let start = 0;
  const source = String(selector);
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (char === "[" || char === "(") depth += 1;
    else if (char === "]" || char === ")") depth -= 1;
    else if (char === "," && depth === 0) {
      groups.push(source.slice(start, index));
      start = index + 1;
    }
  }
  groups.push(source.slice(start));

  return groups
    .map((group) => group.trim())
    .filter(Boolean)
    .map((group) =>
      group
        .split(/\s+/)
        .filter(Boolean)
        .map(parseCompound)
    );
}

function matchCompound(element, selector) {
  if (selector.tag && element.tagName !== selector.tag) return false;
  if (selector.id && element.id !== selector.id) return false;
  for (const name of selector.classes) {
    if (!element.classList.contains(name)) return false;
  }
  for (const attribute of selector.attributes) {
    if (!element.hasAttribute(attribute.name)) return false;
    if (attribute.value !== undefined && element.getAttribute(attribute.name) !== attribute.value) {
      return false;
    }
  }
  for (const negation of selector.nots) {
    if (matchCompound(element, negation)) return false;
  }
  return true;
}

function matchChain(element, chain) {
  let position = chain.length - 1;
  if (!matchCompound(element, chain[position])) return false;
  position -= 1;
  let cursor = element;
  while (position >= 0) {
    cursor = cursor.parentNode;
    while (cursor && cursor.nodeType === 1 && !matchCompound(cursor, chain[position])) {
      cursor = cursor.parentNode;
    }
    if (!cursor || cursor.nodeType !== 1) return false;
    position -= 1;
  }
  return true;
}

function queryAll(root, selector) {
  const chains = parseSelectorList(selector);
  const results = [];
  const walk = (node) => {
    for (const child of node.childNodes) {
      if (child.nodeType !== 1) continue;
      if (chains.some((chain) => matchChain(child, chain))) results.push(child);
      walk(child);
    }
  };
  walk(root);
  return results;
}

// ---------------------------------------------------------------------------
// Analyseur HTML (suffisant pour index.html)
// ---------------------------------------------------------------------------
function parseTag(html, start) {
  let index = start + 1;
  const nameMatch = /^[a-zA-Z][^\s/>]*/.exec(html.slice(index));
  if (!nameMatch) return null;
  const name = nameMatch[0];
  index += name.length;

  const attributes = [];
  let selfClosing = false;

  while (index < html.length) {
    while (index < html.length && /\s/.test(html[index])) index += 1;
    if (index >= html.length) break;
    if (html[index] === ">") {
      index += 1;
      break;
    }
    if (html[index] === "/") {
      selfClosing = true;
      index += 1;
      continue;
    }
    const nameMatchInner = /^[^\s=/>]+/.exec(html.slice(index));
    if (!nameMatchInner) {
      index += 1;
      continue;
    }
    const attributeName = nameMatchInner[0];
    index += attributeName.length;
    while (index < html.length && /\s/.test(html[index])) index += 1;

    let attributeValue = "";
    if (html[index] === "=") {
      index += 1;
      while (index < html.length && /\s/.test(html[index])) index += 1;
      const quote = html[index];
      if (quote === '"' || quote === "'") {
        const end = html.indexOf(quote, index + 1);
        attributeValue = html.slice(index + 1, end === -1 ? html.length : end);
        index = end === -1 ? html.length : end + 1;
      } else {
        const valueMatch = /^[^\s>]*/.exec(html.slice(index));
        attributeValue = valueMatch[0];
        index += attributeValue.length;
      }
    }
    attributes.push([attributeName, attributeValue]);
  }

  return { name, attributes, selfClosing, end: index };
}

function parseHTML(html, document) {
  const root = new Node(document);
  const stack = [root];
  let index = 0;

  const appendText = (text) => {
    if (!text) return;
    stack[stack.length - 1].appendChild(document.createTextNode(text));
  };

  while (index < html.length) {
    const lessThan = html.indexOf("<", index);
    if (lessThan === -1) {
      appendText(html.slice(index));
      break;
    }
    if (lessThan > index) appendText(html.slice(index, lessThan));

    if (html.startsWith("<!--", lessThan)) {
      const end = html.indexOf("-->", lessThan + 4);
      index = end === -1 ? html.length : end + 3;
      continue;
    }
    if (html.startsWith("<!", lessThan)) {
      const end = html.indexOf(">", lessThan);
      index = end === -1 ? html.length : end + 1;
      continue;
    }
    if (html.startsWith("</", lessThan)) {
      const end = html.indexOf(">", lessThan);
      const name = html.slice(lessThan + 2, end === -1 ? html.length : end).trim().toLowerCase();
      for (let level = stack.length - 1; level > 0; level -= 1) {
        if (stack[level].localName === name) {
          stack.length = level;
          break;
        }
      }
      index = end === -1 ? html.length : end + 1;
      continue;
    }

    const tag = parseTag(html, lessThan);
    if (!tag) {
      appendText("<");
      index = lessThan + 1;
      continue;
    }

    const localName = tag.name.toLowerCase();
    const element = document.createElement(localName);
    for (const [name, value] of tag.attributes) element.setAttribute(name, value);
    stack[stack.length - 1].appendChild(element);

    index = tag.end;

    if (RAW_TEXT_TAGS.has(localName) && !tag.selfClosing) {
      const closeTag = `</${localName}`;
      const closeIndex = html.toLowerCase().indexOf(closeTag, index);
      const contentEnd = closeIndex === -1 ? html.length : closeIndex;
      const raw = html.slice(index, contentEnd);
      if (raw) element.appendChild(document.createTextNode(raw));
      if (closeIndex === -1) {
        index = html.length;
      } else {
        const afterClose = html.indexOf(">", contentEnd);
        index = afterClose === -1 ? html.length : afterClose + 1;
      }
      continue;
    }

    const isVoid = VOID_TAGS.has(localName) || tag.selfClosing;
    if (!isVoid) stack.push(element);
  }

  return root;
}

function buildDocument(html) {
  const document = new Document();
  const root = parseHTML(html, document);
  for (const child of root.childNodes.slice()) {
    document.appendChild(child);
  }

  const find = (tagName) => queryAll(document, tagName)[0] || null;
  document.documentElement = find("html");
  document.head = find("head");
  document.body = find("body");
  document.activeElement = document.body;
  return document;
}

module.exports = {
  Event,
  EventTarget,
  Node,
  TextNode,
  HTMLElement,
  Document,
  ClassList,
  fire,
  setListenerErrorHandler,
  parseHTML,
  buildDocument,
  queryAll,
  parseSelectorList,
  matchChain,
  isConnectedNode,
};
