"use strict";
(() => {
const letter = (new URLSearchParams(location.search).get("c") || "").toUpperCase();
const set = SCORING.sets.find(s => s.coders.includes(letter));
if (!set) {
  document.getElementById("toolbar").hidden = true;
  document.getElementById("nav").hidden = true;
  const box = document.getElementById("main");
  const note = document.createElement("p");
  note.textContent = "Open the link you were sent, or choose your coder letter.";
  box.append(note);
  for (const s of SCORING.sets) {
    if (s.label) {
      const h = document.createElement("h3");
      h.className = "set-label";
      h.textContent = s.label;
      box.append(h);
    }
    const row = document.createElement("div");
    row.className = "row";
    for (const c of s.coders) {
      const a = document.createElement("a");
      a.className = "project-cta";
      a.href = "?c=" + c;
      a.textContent = "Coder " + c;
      row.append(a);
    }
    box.append(row);
  }
  return;
}
const D = Object.assign({coder: letter}, set.data);
const ITEMS = D.axes.flatMap(a => a.items.map(i => ({...i, axis: a})));
const KEY = "em-scores-" + D.version + "-" + D.coder;
const FORMAT = "experience-matrix-scores/2";
const OLD_FORMAT = "experience-matrix-scores/1";
const SEED = 20261202;
const AXIS = Object.fromEntries(D.axes.map(a => [a.name, a]));
const MATRICES = [
  {title: "Frame and Agency", x: "Frame", y: "Agency", topIsHigh: true},
  {title: "Participation and Connection", x: "Participation", y: "Connection", topIsHigh: false}
].filter(d => AXIS[d.x] && AXIS[d.y]);  // a codebook without an axis (v0.5 has only Frame and Agency) drops its matrix
const ONE = MATRICES.length === 1;
const blank = () => ({scores: {}, item_notes: {}, evidence: "", notes: "", reopened: ""});
const fresh = () => ({units: {}, pilot_hours: "", u: 0, i: 0, view: "item", session: 0, placements: {}, queue: [], queue_total: 0, draft: {}});
let state = fresh();
let storageWorks = true;
try { const s = localStorage.getItem(KEY); if (s) state = Object.assign(state, JSON.parse(s)); } catch (e) { storageWorks = false; }

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { storageWorks = false; }
  meta();
}
const rec = id => state.units[id] || (state.units[id] = blank());
const answered = id => ITEMS.filter(it => rec(id).scores[it.code] !== undefined).length;
const editable = id => !state.queue.includes(id) && (!state.placements[id] || !!rec(id).reopened);
const readyToPlace = () => D.units.filter(u => answered(u.id) === ITEMS.length && !state.placements[u.id]);

function el(tag, props, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
    else if (k === "text") n.textContent = v;
    else if (v !== null && v !== undefined && v !== false) n.setAttribute(k, v);
  }
  n.append(...kids.filter(k => k !== null && k !== undefined));
  return n;
}

function meta() {
  const done = D.units.filter(u => answered(u.id) === ITEMS.length).length;
  document.getElementById("meta").textContent =
    "Coder " + D.coder + " · codebook " + D.version + " · " + done + " of " + D.units.length + " complete" +
    (storageWorks ? "" : " · autosave is off in this browser, download a backup before closing");
}

function nav() {
  const box = document.getElementById("nav");
  box.replaceChildren();
  if (state.queue.length) {
    box.append(el("h2", {text: "Session " + state.session}),
      el("p", {class: "hint", text: "Placing dot " + (state.queue_total - state.queue.length + 1) + " of " + state.queue_total + ". The list returns when you finish."}));
    return;
  }
  const titles = {anchor: "Examples, scored together", pilot: "Pilot, scored on your own"};
  let last = "";
  D.units.forEach((u, n) => {
    if (u.set !== last) { box.append(el("h2", {text: titles[u.set]})); last = u.set; }
    const c = answered(u.id), placed = !!state.placements[u.id];
    const mark = placed ? "placed ✓" : c === ITEMS.length ? "scored" : c + "/" + ITEMS.length;
    box.append(el("button", {class: c === ITEMS.length ? "done" : "", "aria-current": n === state.u && (state.view === "item" || state.view === "unit") ? "true" : null,
      onclick: () => go(n, firstOpen(u.id), "item")},
      el("span", {text: u.name}), el("span", {class: "count", text: mark})));
  });
}

const firstOpen = id => Math.max(0, ITEMS.findIndex(it => rec(id).scores[it.code] === undefined));

function go(u, i, view) {
  state.u = u; state.i = i; state.view = view;
  save(); render(); window.scrollTo(0, 0);
}

function head(u) {
  return el("div", {class: "unit-head"}, el("h2", {text: u.name}),
    el("p", {}, el("span", {class: "badge", text: u.unit}), u.park + " · " + u.land));
}

function field(labelText, value, onInput, rows, readOnly) {
  const t = el("textarea", {rows: rows || 2, readonly: readOnly ? "" : null});
  t.value = value || "";
  t.addEventListener("input", () => { onInput(t.value); save(); });
  return el("label", {text: labelText}, t);
}

function choose(value) {
  const u = D.units[state.u], it = ITEMS[state.i];
  if (!editable(u.id)) return;
  rec(u.id).scores[it.code] = value;
  save();
  if (value === "?") { render(); const t = document.querySelector("#why"); if (t) t.focus(); }
  else step(1);
}

function step(d) {
  const i = state.i + d;
  if (i >= ITEMS.length) go(state.u, ITEMS.length - 1, "unit");
  else go(state.u, Math.max(0, i), "item");
}

function itemView(m) {
  const u = D.units[state.u], it = ITEMS[state.i], r = rec(u.id);
  const dots = el("div", {class: "dots"});
  ITEMS.forEach((x, n) => {
    const s = r.scores[x.code];
    dots.append(el("button", {class: s === "?" ? "unsure" : s !== undefined ? "set" : "", "aria-current": n === state.i ? "true" : null,
      title: x.check, text: x.code, onclick: () => go(state.u, n, "item")}));
  });
  const choices = el("div", {class: "choices"});
  [[1, "1", it.levels[0]], [0.5, "0.5", it.levels[1]], [0, "0", it.levels[2]], ["?", "?", "Can't tell from what I have (say why below)"]]
    .forEach(([v, label, text]) => choices.append(el("button", {"aria-pressed": r.scores[it.code] === v ? "true" : "false",
      disabled: editable(u.id) ? null : "",
      onclick: () => choose(v)}, el("b", {text: label}), el("span", {text}))));
  m.append(head(u), dots,
    el("p", {class: "axis", text: it.axis.name + " (" + it.axis.range + ") · " + it.code + " · " + (state.i + 1) + " of " + ITEMS.length}),
    el("h3", {class: "check", text: it.check}));
  if (it.note) m.append(el("p", {class: "rule", text: it.note}));
  if (!editable(u.id)) m.append(lockedNotice(u));
  m.append(choices);
  const note = field("Note on this check (needed for ?)", r.item_notes[it.code], v => { r.item_notes[it.code] = v; }, 2, !editable(u.id));
  note.querySelector("textarea").id = "why";
  m.append(note);
  const about = el("details", {}, el("summary", {text: "What " + it.axis.name + " asks, with examples"}), el("p", {text: it.axis.about}),
    el("ul", {}, ...it.axis.examples.map(t => el("li", {text: t}))));
  m.append(about);
  if (u.unit !== "attraction") m.append(el("details", {open: ""}, el("summary", {text: "Scoring a whole " + u.unit}),
    el("ul", {}, ...D.places.map(t => el("li", {text: t})))));
  m.append(el("div", {class: "row"},
    el("button", {text: "Back", disabled: state.i === 0 ? "" : null, onclick: () => step(-1)}),
    el("button", {class: "push", text: "Evidence and notes", onclick: () => go(state.u, state.i, "unit")}),
    el("button", {text: "Next", onclick: () => step(1)})),
    el("p", {class: "hint", text: "Keys: 1 for 1, 5 for 0.5, 0 for 0, ? for can't tell, arrows to move."}));
}

function unitView(m) {
  const u = D.units[state.u], r = rec(u.id), left = ITEMS.length - answered(u.id);
  m.append(head(u),
    el("p", {class: left ? "warn" : "", text: left ? left + " checks still open." : "All checks answered."}),
    field("Evidence used (video link, Disney page, visit date)", r.evidence, v => { r.evidence = v; }, 3),
    field("Notes on this one", r.notes, v => { r.notes = v; }, 3));
  const row = el("div", {class: "row"}, el("button", {text: "Back to checks", onclick: () => go(state.u, left ? firstOpen(u.id) : state.i, "item")}));
  if (state.u + 1 < D.units.length) row.append(el("button", {class: "primary push", text: "Next: " + D.units[state.u + 1].name,
    onclick: () => go(state.u + 1, firstOpen(D.units[state.u + 1].id), "item")}));
  else row.append(el("button", {class: "primary push", text: "Review and download", onclick: () => go(state.u, 0, "finish")}));
  m.append(row);
}

function lockedNotice(u) {
  const why = el("textarea", {rows: 2});
  const open = el("button", {text: "Reopen these checks", disabled: "", onclick: () => {
    rec(u.id).reopened = why.value.trim(); save(); render();
  }});
  why.addEventListener("input", () => { open.disabled = !why.value.trim(); });
  return el("div", {class: "locked"}, el("div", {text: "These checks locked when you finished the session. Your dots are saved."}),
    el("details", {}, el("summary", {text: "I made a real mistake"}),
      el("label", {text: "What was wrong? This is saved with your scores, and the dots are not redone."}, why),
      el("div", {class: "row"}, open)));
}

function sessionView(m) {
  const ready = readyToPlace();
  const part = D.units.filter(u => answered(u.id) > 0 && answered(u.id) < ITEMS.length).length;
  m.append(el("div", {class: "unit-head"}, el("h2", {text: "Finish this session"}),
    el("p", {text: "Next you place a dot for each fully scored item on " + (ONE ? "a blank matrix." : "two blank matrices.")})));
  if (ready.length) m.append(el("p", {text: ready.length + (ready.length === 1 ? " item is" : " items are") + " ready. Their checks lock when you start."}),
    el("ul", {}, ...ready.map(u => el("li", {text: u.name}))));
  else m.append(el("p", {text: "Nothing new to place yet. An item is ready once every check has a score or a ?."}));
  if (part) m.append(el("p", {class: "hint", text: part + " partly scored item(s) will wait for a later session."}));
  m.append(el("div", {class: "row"},
    el("button", {text: "Not yet", onclick: () => go(state.u, state.i, "item")}),
    el("button", {class: "primary push", text: "Lock checks and place dots", disabled: ready.length ? null : "", onclick: startPlacing})));
}

function shuffled(list, text) {
  let h = SEED;
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 2654435761) >>> 0;
  const random = () => {
    h = (h + 0x6D2B79F5) >>> 0;
    let x = Math.imul(h ^ (h >>> 15), h | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function startPlacing() {
  const ids = readyToPlace().map(u => u.id);
  if (!ids.length) return;
  state.session += 1;
  state.queue = shuffled(ids, D.coder + "-" + state.session);
  state.queue_total = ids.length;
  state.draft = {};
  go(state.u, state.i, "place");
}

function matrix(def, onChange) {
  const NS = "http://www.w3.org/2000/svg";
  const svgEl = (tag, attrs) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); return n; };
  const [xLow, xHigh] = AXIS[def.x].range.split(" to ");
  const [yLow, yHigh] = AXIS[def.y].range.split(" to ");
  const svg = svgEl("svg", {viewBox: "0 0 100 100", tabindex: "0", role: "application"});
  svg.append(svgEl("line", {x1: 50, y1: 0, x2: 50, y2: 100}), svgEl("line", {x1: 0, y1: 50, x2: 100, y2: 50}));
  const dot = svgEl("circle", {r: 3.2});
  svg.append(dot);
  const clamp = v => Math.round(Math.min(1, Math.max(0, v)) * 100) / 100;
  // Stored values are always the axis score. Height on screen runs the other way when the low end is on top.
  const down = () => def.topIsHigh ? 1 - state.draft[def.y] : state.draft[def.y];
  function show() {
    const set = state.draft[def.x] !== undefined;
    dot.style.display = set ? "" : "none";
    if (set) { dot.setAttribute("cx", state.draft[def.x] * 100); dot.setAttribute("cy", down() * 100); }
    svg.setAttribute("aria-label", def.title + " matrix. " + (set ? def.x + " " + state.draft[def.x] + ", " + def.y + " " + state.draft[def.y] : "No dot yet") + ". Use arrow keys to move.");
  }
  function put(across, fromTop) {
    state.draft[def.x] = clamp(across);
    state.draft[def.y] = clamp(def.topIsHigh ? 1 - fromTop : fromTop);
    show(); save(); onChange();
  }
  const point = e => { const b = svg.getBoundingClientRect(); put((e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height); };
  let held = false;
  svg.addEventListener("pointerdown", e => { held = true; try { svg.setPointerCapture(e.pointerId); } catch (x) {} svg.focus(); point(e); });
  svg.addEventListener("pointermove", e => { if (held) point(e); });
  svg.addEventListener("pointerup", () => { held = false; });
  svg.addEventListener("pointercancel", () => { held = false; });
  svg.addEventListener("keydown", e => {
    const d = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]}[e.key];
    if (!d) return;
    e.preventDefault(); e.stopPropagation();
    if (state.draft[def.x] === undefined) { put(0.5, 0.5); return; }
    const by = e.shiftKey ? 0.05 : 0.01;
    put(state.draft[def.x] + d[0] * by, down() + d[1] * by);
  });
  show();
  const meaning = name => AXIS[name].about.split(". ")[0].replace(/\.$/, "") + ".";
  return el("section", {class: "matrix"}, el("h3", {text: def.title}),
    el("p", {class: "means", text: meaning(def.x) + " " + meaning(def.y)}),
    el("div", {class: "end", text: def.topIsHigh ? yHigh : yLow}), svg,
    el("div", {class: "sides"}, el("span", {text: "← " + xLow}), el("span", {text: xHigh + " →"})),
    el("div", {class: "end", text: def.topIsHigh ? yLow : yHigh}));
}

const NAMES = ["Frame", "Agency", "Participation", "Connection"].filter(n => AXIS[n]);
const dotsSet = () => NAMES.every(n => state.draft[n] !== undefined);

function placeView(m) {
  const u = D.units.find(x => x.id === state.queue[0]);
  const confirmButton = el("button", {class: "primary push", text: "Confirm dots", onclick: confirmDots});
  const ready = () => { confirmButton.disabled = state.draft.cant ? !(state.draft.reason || "").trim() : !dotsSet(); };
  m.append(head(u), el("p", {text: "Where does it live? Place " + (ONE ? "a dot on the matrix" : "one dot on each matrix") + ", from your sense of the whole experience."}),
    el("div", {class: "matrices"}, ...MATRICES.map(d => matrix(d, ready))));
  const box = el("input", {type: "checkbox"});
  box.checked = !!state.draft.cant;
  const reason = el("textarea", {rows: 2});
  reason.value = state.draft.reason || "";
  const reasonLabel = el("label", {text: "Why not?"}, reason);
  reasonLabel.hidden = !state.draft.cant;
  box.addEventListener("change", () => { state.draft.cant = box.checked; reasonLabel.hidden = !box.checked; save(); ready(); });
  reason.addEventListener("input", () => { state.draft.reason = reason.value; save(); ready(); });
  m.append(el("label", {}, box, "I can't place this one"), reasonLabel,
    el("div", {class: "row"}, el("button", {text: "Download backup", onclick: () => download(false)}), confirmButton),
    el("p", {class: "hint", text: "Click or drag to place. With " + (ONE ? "the" : "a") + " matrix selected, arrow keys move the dot (hold Shift for bigger steps)."}));
  ready();
}

function confirmDots() {
  const d = state.draft, skip = !!d.cant;
  if (skip ? !(d.reason || "").trim() : !dotsSet()) return;
  const at = n => skip || !AXIS[n] ? null : d[n];
  state.placements[state.queue[0]] = {session: state.session, order: state.queue_total - state.queue.length + 1,
    at: new Date().toISOString(), frame: at("Frame"), agency: at("Agency"), participation: at("Participation"),
    connection: at("Connection"), cant_place: skip ? d.reason.trim() : ""};
  state.queue.shift();
  state.draft = {};
  go(state.u, state.i, state.queue.length ? "place" : "finish");
}

function problems() {
  const out = [];
  D.units.forEach((u, n) => {
    const r = rec(u.id), p = [];
    const left = ITEMS.length - answered(u.id);
    if (left) p.push(left + " checks open");
    else if (!state.placements[u.id]) p.push("dots not placed, use Finish session");
    if (!r.evidence.trim()) p.push("no evidence listed");
    D.axes.forEach(a => { if (a.items.filter(i => r.scores[i.code] === "?").length > 2) p.push(a.name + " has more than two ?, find another source"); });
    const silent = ITEMS.filter(i => r.scores[i.code] === "?" && !(r.item_notes[i.code] || "").trim()).map(i => i.code);
    if (silent.length) p.push("say why for " + silent.join(", "));
    if (p.length) out.push({n, u, text: p.join("; ")});
  });
  return out;
}

function download(final) {
  const units = {};
  D.units.forEach(u => { units[u.id] = Object.assign({}, rec(u.id), {placement: state.placements[u.id] || null}); });
  const body = {format: FORMAT, version: D.version, coder: D.coder, final, exported_at: new Date().toISOString(),
    pilot_hours: state.pilot_hours, sessions: state.session, queue: state.queue, queue_total: state.queue_total, units};
  const url = URL.createObjectURL(new Blob([JSON.stringify(body, null, 1)], {type: "application/json"}));
  const a = el("a", {href: url, download: "scores_" + D.version + "_coder_" + D.coder + (final ? "_final" : "_backup") + ".json"});
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function finishView(m) {
  const list = problems();
  const open = D.units.some(u => answered(u.id) < ITEMS.length || !state.placements[u.id]);
  m.append(el("div", {class: "unit-head"}, el("h2", {text: "Review and download"}),
    el("p", {text: "Nothing is sent from this page. Download the file and send it back yourself."})));
  if (list.length) m.append(el("p", {class: "warn", text: "Worth a look:"}), el("ul", {}, ...list.map(p =>
    el("li", {}, el("button", {text: p.u.name, onclick: () => go(p.n, firstOpen(p.u.id), "item")}), " " + p.text))));
  else m.append(el("p", {text: "Everything is answered and placed."}));
  const waiting = readyToPlace().length;
  if (waiting) m.append(el("div", {class: "row"}, el("button", {text: "Finish session and place " + waiting + " item(s)", onclick: () => go(state.u, state.i, "session")})));
  const hours = el("input", {type: "text", inputmode: "decimal"});
  hours.value = state.pilot_hours;
  hours.addEventListener("input", () => { state.pilot_hours = hours.value; save(); });
  m.append(el("label", {text: "Roughly how many hours did the pilot take you?"}, hours),
    el("div", {class: "row"},
      el("button", {text: "Download backup", onclick: () => download(false)}),
      el("button", {class: "primary push", text: "Download final scores", disabled: open ? "" : null, onclick: () => download(true)})));
  if (open) m.append(el("p", {class: "hint", text: "Final download unlocks when every check has a score or a ? and every item has its dots."}));
}

function render() {
  if (state.queue.length) state.view = "place";
  else if (state.view === "place") state.view = "finish";
  nav(); meta();
  document.getElementById("session").disabled = state.queue.length > 0;
  document.getElementById("finish").disabled = state.queue.length > 0;
  const m = document.getElementById("main");
  m.replaceChildren();
  ({item: itemView, unit: unitView, session: sessionView, place: placeView, finish: finishView})[state.view](m);
}

document.getElementById("finish").addEventListener("click", () => go(state.u, state.i, "finish"));
document.getElementById("session").addEventListener("click", () => go(state.u, state.i, "session"));
const file = document.getElementById("file");
document.getElementById("load").addEventListener("click", () => file.click());
file.addEventListener("change", async () => {
  try {
    const b = JSON.parse(await file.files[0].text());
    if (![FORMAT, OLD_FORMAT].includes(b.format) || b.coder !== D.coder || b.version !== D.version) throw new Error("This backup is for a different coder or codebook version.");
    if (!confirm("Replace the answers in this browser with the backup?")) return;
    const next = fresh();
    for (const u of D.units) {
      if (!b.units[u.id]) continue;
      const {placement, ...answers} = b.units[u.id];
      next.units[u.id] = Object.assign(blank(), answers);
      if (placement) next.placements[u.id] = placement;
    }
    next.pilot_hours = b.pilot_hours || "";
    next.session = b.sessions || 0;
    next.queue = (b.queue || []).filter(id => D.units.some(u => u.id === id));
    next.queue_total = Math.max(b.queue_total || 0, next.queue.length);
    state = next;
    go(0, 0, "item");
  } catch (e) { alert("Could not load that file. " + e.message); }
  finally { file.value = ""; }
});
document.addEventListener("keydown", e => {
  if (state.view !== "item" || e.metaKey || e.ctrlKey || e.altKey || /TEXTAREA|INPUT/.test(e.target.tagName)) return;
  const map = {"1": 1, "5": 0.5, "0": 0, "?": "?"};
  if (e.key in map) { e.preventDefault(); choose(map[e.key]); }
  else if (e.key === "ArrowRight") step(1);
  else if (e.key === "ArrowLeft") step(-1);
});
state.queue = state.queue.filter(id => D.units.some(u => u.id === id));
if (!D.units[state.u] || !ITEMS[state.i]) { state.u = 0; state.i = 0; state.view = "item"; }
render();
})();
