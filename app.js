const VIDEOS=Array.from(document.querySelectorAll("#vidList .vid-card")).map(c=>({id:c.dataset.vid,era:c.dataset.era}));
const FIGURES=Array.from(document.querySelectorAll("#figList .fig-card")).map(c=>{const q=s=>c.querySelector(s);return{no:+c.dataset.no,country:c.dataset.country,period:c.dataset.period||"",era:(q(".fig-era")||{}).textContent||c.dataset.country,title:q(".fig-name").textContent,dur:q(".fig-dur").textContent.replace("⏱ ",""),summary:q(".fig-sum").textContent,url:q("a").getAttribute("href")}});
function getSaved(qid) {
try {
const raw = localStorage.getItem(qid);
return raw ? JSON.parse(raw) : null;
} catch { return null; }
}
function setSaved(qid, picked, correct) {
try {
localStorage.setItem(qid, JSON.stringify({ picked, correct }));
} catch {}
}
let activeMap = "gojoseon";
let activePinId = null;
const MAP_GROUPS = [
{ id: "all", label: "전체", keys: null },
{ id: "gojoseon", label: "고조선", keys: ["gojoseon"] },
{ id: "goguryeo", label: "고구려", keys: ["goguryeo_early", "goguryeo_peak", "goguryeo_sui", "goguryeo_tang"] },
{ id: "baekje", label: "백제", keys: ["baekje_growth", "baekje_peak", "baekje_muryeong", "baekje_seong", "baekje_mu_uija", "baekje_fall"] },
{ id: "silla", label: "신라", keys: ["silla_founding", "silla_naemul", "silla_jijeung_beopheung", "silla_peak", "silla_crisis_alliance"] },
{ id: "gaya", label: "가야", keys: ["gaya_early", "gaya_late"] },
{ id: "nambukguk", label: "남북국·통일신라", keys: ["unified_sinmun", "nambukguk", "balhae_fall", "unified_jangbogo", "unified_late"] },
{ id: "husamguk", label: "후삼국", keys: ["husamguk_early", "husamguk_war"] },
{ id: "goryeo", label: "고려", keys: ["goryeo_khitan", "goryeo_admin", "goryeo_yeojin_eastasia", "goryeo_ijagyeom_myocheong", "goryeo_musin", "goryeo_mongol", "goryeo_late", "goryeo_wihwado"] },
{ id: "joseon", label: "조선", keys: ["joseon_8provinces", "joseon_4gun_6jin", "joseon_sarim_sahwa", "joseon_imjin", "joseon_naval", "joseon_jeongyu", "joseon_horan", "joseon_economy_daedong", "joseon_yeongjo_jeongjo", "joseon_sedo_uprising"] }
];
let activeMapEra = "all";
const SVGNS = "http://www.w3.org/2000/svg";
function mapKeysInEra(eraId) {
const g = MAP_GROUPS.find(x => x.id === eraId);
return (g && g.keys) ? g.keys : Object.keys(MAPS);
}
function mapEraOfKey(key) {
const g = MAP_GROUPS.find(x => x.keys && x.keys.indexOf(key) >= 0);
return g ? g.id : "all";
}
function renderMapFilterUI() {
const keys = mapKeysInEra(activeMapEra);
const shown = {};
keys.forEach(k => { shown[k] = true; });
const mf = document.getElementById("mapFilters");
if (mf) mf.classList.toggle("filtered", activeMapEra !== "all");
document.querySelectorAll("#mapEraFilters .pill").forEach(p => {
const on = p.dataset.mapEra === activeMapEra;
p.classList.toggle("active", on);
p.setAttribute("aria-pressed", on ? "true" : "false");
});
document.querySelectorAll("#mapFilters .pill").forEach(p => {
const on = p.dataset.map === activeMap;
p.classList.toggle("hidden", !(activeMapEra === "all" || !!shown[p.dataset.map]));
p.classList.toggle("active", on);
p.setAttribute("aria-pressed", on ? "true" : "false");
});
}
function revealMapInFilters(mapKey) {
if (activeMapEra !== "all" && mapKeysInEra(activeMapEra).indexOf(mapKey) < 0) {
activeMapEra = mapEraOfKey(mapKey);
}
renderMapFilterUI();
}
function selectMapEra(eraId) {
if (!MAP_GROUPS.some(g => g.id === eraId)) return;
activeMapEra = eraId;
if (eraId !== "all") {
const keys = mapKeysInEra(eraId);
if (keys.indexOf(activeMap) < 0) {
activeMap = keys[0];
activePinId = null;
}
}
renderMap();
}
function hexA(hex, a) {
const h = hex.replace("#", "");
const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
return `rgba(${r},${g},${b},${a})`;
}
function svgEl(tag, attrs) {
const n = document.createElementNS(SVGNS, tag);
for (const k in attrs) n.setAttribute(k, attrs[k]);
return n;
}
function arrowHead(x1, y1, x2, y2, color, size) {
const ang = Math.atan2(y2 - y1, x2 - x1);
const p = [[x2, y2]];
[0.42, -0.42].forEach(o => p.push([x2 - size * Math.cos(ang + o), y2 - size * Math.sin(ang + o)]));
return svgEl("path", { d: `M${p[0][0]} ${p[0][1]} L${p[1][0]} ${p[1][1]} L${p[2][0]} ${p[2][1]} Z`, fill: color });
}
let mapLandBaseD = null;
const MAP_SOURCE_DEFAULT = "백지도 위에 시대별 영토 경계를 얹은 지도예요. 국경선은 백지도의 실제 해안선·강줄기와 사료로 확인한 범위를 따라 그렸어요.";
const MAP_SOURCE_STATIC = "시대별 인포그래픽 역사 지도예요. 「🔍 크게 보기 · 확대」로 확대해 글씨를 자세히 보고, 지도 위 표시를 눌러 장소 설명을 확인할 수 있어요.";
const MAP_SOURCE_STATIC_NOPIN = "시대별 인포그래픽 역사 지도예요. 「🔍 크게 보기 · 확대」로 확대해 글씨를 자세히 볼 수 있어요.";
function renderMap(mapKey) {
if (mapKey && MAPS[mapKey]) {
activeMap = mapKey;
activePinId = null;
}
revealMapInFilters(activeMap);
const data = MAPS[activeMap];
const isStatic = !!data.static;
const pins = data.pins || [];
document.getElementById("mapTitle").textContent = data.title;
document.getElementById("mapNote").textContent = data.note;
const svg = document.getElementById("historyMapSvg");
const vb = data.vb || [0, 0, 575, 715];
svg.setAttribute("viewBox", vb.join(" "));
const wrap = document.getElementById("mapWrap");
if (wrap) wrap.style.aspectRatio = vb[2] + " / " + vb[3];
const mimg = document.getElementById("mapImg");
if (mimg && mimg.getAttribute("src") !== data.img) mimg.setAttribute("src", data.img);
if (mimg) mimg.setAttribute("alt", (data.title || "역사 지도") + " 지도");
const toolsEl = document.getElementById("mapTools");
if (toolsEl) toolsEl.classList.toggle("hidden", !isStatic);
const zoomBtn = document.getElementById("mapZoomOpen");
if (zoomBtn) zoomBtn.onclick = () => openMapZoom(data.img, (data.title || "역사 지도") + " 지도 확대 보기");
const srcEl = document.getElementById("mapSource");
if (srcEl) srcEl.textContent = isStatic ? (pins.length ? MAP_SOURCE_STATIC : MAP_SOURCE_STATIC_NOPIN) : MAP_SOURCE_DEFAULT;
const layer = document.getElementById("mapDynamicLayer");
layer.innerHTML = "";
const clipEl = document.getElementById("mapLandClipPath");
if (clipEl) {
if (isStatic || !data.view) {
clipEl.setAttribute("d", "");
} else {
if (mapLandBaseD === null) mapLandBaseD = clipEl.getAttribute("d") || "";
clipEl.setAttribute("d", data.clipD || mapLandBaseD);
const ck = 575 / data.view[2];
clipEl.setAttribute("transform", data.clipTf || ("matrix(" + ck + " 0 0 " + ck + " " + (-data.view[0] * ck) + " " + (-data.view[1] * ck) + ")"));
}
}
const areaLayer = (!isStatic && data.areas && data.areas.length) ? svgEl("g", { "clip-path": "url(#mapLandClip)" }) : layer;
if (areaLayer !== layer) layer.appendChild(areaLayer);
(!isStatic ? (data.areas || []) : []).forEach(a => {
const attrs = {
d: a.d, fill: hexA(a.c, a.low ? 0.09 : 0.17), stroke: a.c, "stroke-width": a.w || 2,
"stroke-linejoin": "round", "stroke-linecap": "round"
};
if (a.dash) attrs["stroke-dasharray"] = a.dash;
areaLayer.appendChild(svgEl("path", attrs));
});
(isStatic ? [] : (data.labels || [])).forEach(l => {
const t = svgEl("text", { x: l.x, y: l.y, "text-anchor": "middle", class: "area-lbl" + (l.small ? " sm" : ""), fill: l.c });
t.textContent = l.t;
layer.appendChild(t);
});
(isStatic ? [] : (data.lines || [])).forEach(ln => {
const attrs = { d: ln.d, fill: "none", stroke: ln.c, "stroke-width": ln.w || 2.2, "stroke-linecap": "round", "stroke-linejoin": "round" };
if (ln.dash) attrs["stroke-dasharray"] = ln.dash;
layer.appendChild(svgEl("path", attrs));
if (ln.t) {
const t = svgEl("text", { x: ln.lx, y: ln.ly, "text-anchor": ln.an || "middle", class: "arrow-lbl", fill: ln.c });
t.textContent = ln.t;
layer.appendChild(t);
}
});
(isStatic ? [] : (data.arrows || [])).forEach(ar => {
const attrs = { d: ar.d, fill: "none", stroke: ar.c, "stroke-width": ar.w || 2.2, "stroke-linecap": "round", "stroke-linejoin": "round" };
if (!ar.solid) attrs["stroke-dasharray"] = "8 6";
layer.appendChild(svgEl("path", attrs));
const nums = ar.d.match(/-?\d+(\.\d+)?/g).map(Number);
const n = nums.length;
layer.appendChild(arrowHead(nums[n-4], nums[n-3], nums[n-2], nums[n-1], ar.c, 9));
if (ar.t) {
const t = svgEl("text", { x: ar.lx, y: ar.ly, "text-anchor": ar.an || "middle", class: "arrow-lbl", fill: ar.c });
t.textContent = ar.t;
layer.appendChild(t);
}
});
if (isStatic) {
if (pins.length) {
if (!activePinId || !pins.some(p => p.id === activePinId)) activePinId = pins[0].id;
pins.forEach(p => {
const on = p.id === activePinId;
const g = svgEl("g", { class: "pin-g pin-hot", "data-pin": p.id });
const r = p.r || 13;
if (on) {
g.appendChild(svgEl("circle", { cx: p.x, cy: p.y, r: r + 5, fill: "none", stroke: "#FFFFFF", "stroke-width": 4.5, "pointer-events": "none" }));
g.appendChild(svgEl("circle", { cx: p.x, cy: p.y, r: r + 5, fill: "none", stroke: p.c || "#C0392B", "stroke-width": 2.6, "pointer-events": "none" }));
}
g.appendChild(svgEl("circle", { cx: p.x, cy: p.y, r: Math.max(r + 2, 13), fill: "none", "pointer-events": "all" }));
g.addEventListener("click", () => { activePinId = p.id; renderMap(); });
layer.appendChild(g);
});
}
} else {
if (!activePinId || !pins.some(p => p.id === activePinId)) activePinId = pins[0].id;
pins.forEach(p => {
const on = p.id === activePinId;
const g = svgEl("g", { class: "pin-g" });
const t = svgEl("text", {
x: p.x + p.dx, y: p.y + p.dy, "text-anchor": p.an,
class: "pin-lbl" + (on ? " on" : ""), fill: on ? "#100D0A" : "#2A2521"
});
t.textContent = p.label;
g.appendChild(t);
g.appendChild(svgEl("circle", { cx: p.x, cy: p.y, r: on ? 15 : 9.5, fill: hexA(p.c, on ? 0.24 : 0.16) }));
g.appendChild(svgEl("circle", { cx: p.x, cy: p.y, r: on ? 7 : 5.6, fill: p.c, stroke: "#FFFFFF", "stroke-width": 2 }));
g.addEventListener("click", () => { activePinId = p.id; renderMap(); });
layer.appendChild(g);
});
}
const leg = document.getElementById("mapLegend");
const ORDER = ["고구려","백제","신라","가야","부여","고조선(초기)","위만조선","진국·삼한","발해","통일신라"];
const legendAreas = (isStatic ? [] : (data.areas || [])).slice().sort((a, b) => {
const ia = ORDER.indexOf(a.n), ib = ORDER.indexOf(b.n);
return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
});
leg.innerHTML = legendAreas.map(a => `<span><i class="legend-dot" style="background:${a.c}"></i>${a.n}</span>`).join("");
leg.classList.toggle("hidden", !legendAreas.length);
const leg2 = document.getElementById("mapRoutes");
if (leg2) {
leg2.innerHTML = (data.routes || []).map(r =>
`<span><i class="legend-line${r.solid ? " solid" : ""}${r.thin ? " thin" : ""}${r.dash ? " dashed" : ""}" style="border-color:${r.c}"></i>${r.t}</span>`
).join("");
leg2.classList.toggle("hidden", !(data.routes && data.routes.length));
}
const infoBox = document.getElementById("mapInfoBox");
if (isStatic && !pins.length) {
infoBox.innerHTML = `<div class="map-info-desc" style="margin-bottom:0">🗺️ 한 장짜리 인포그래픽 역사 지도예요. 글씨가 작으면 위의 <b>🔍 크게 보기 · 확대</b> 버튼을 눌러 전체 화면으로 확대해 보세요.</div>`;
return;
}
const pin = pins.find(p => p.id === activePinId) || pins[0];
if (!pin) { infoBox.innerHTML = ""; return; }
const ep = pin.ep ? EPISODES.find(e => e.id === pin.ep) : null;
const infoTail = ep
? `<div class="map-info-actions">
<button class="back-btn" id="mapGoVideoBtn" type="button">🎬 ${ep.id}편 영상 보기</button>
<button class="back-btn" id="mapGoQuizBtn" type="button">📝 ${ep.id}편 퀴즈 풀기</button>
</div>`
: (isStatic ? `<div class="map-info-soon">지도 위 다른 표시를 눌러 장소 설명도 확인해 보세요.</div>` : `<div class="map-info-soon">🎬 이 지역의 영상·퀴즈는 준비 중이에요</div>`);
infoBox.innerHTML = `
<div class="map-info-top">
<div class="map-info-title">📍 ${pin.name}</div>
<div class="map-info-year">${pin.year}</div>
</div>
<div class="map-info-desc">${pin.desc}</div>
${infoTail}
`;
const goBtn = document.getElementById("mapGoQuizBtn");
if (goBtn && ep) goBtn.onclick = () => startEpisodeQuiz(ep, "middle");
const vidBtn = document.getElementById("mapGoVideoBtn");
if (vidBtn && ep) vidBtn.onclick = () => { const v = VIDEOS.find(x => x.id === ep.id); if (v) showVideo(v); };
}
const ZOOM = { open: false, scale: 1, tx: 0, ty: 0, fit: 1, nw: 0, nh: 0, pointers: new Map(), drag: null, pinch: null, lastTap: 0, lastTapX: 0, lastTapY: 0, moved: 0 };
function zoomEls() {
return {
ov: document.getElementById("mapZoomOverlay"),
stage: document.getElementById("mapZoomStage"),
img: document.getElementById("mapZoomImg"),
pct: document.getElementById("mapZoomPct")
};
}
function zoomClamp() {
const stage = zoomEls().stage;
if (!stage) return;
const sw = stage.clientWidth, sh = stage.clientHeight;
const w = ZOOM.nw * ZOOM.scale, h = ZOOM.nh * ZOOM.scale;
if (w <= sw) ZOOM.tx = (sw - w) / 2; else ZOOM.tx = Math.min(0, Math.max(sw - w, ZOOM.tx));
if (h <= sh) ZOOM.ty = (sh - h) / 2; else ZOOM.ty = Math.min(0, Math.max(sh - h, ZOOM.ty));
}
function zoomApply() {
const img = zoomEls().img, pct = zoomEls().pct;
if (!img) return;
img.style.transform = "translate(" + ZOOM.tx.toFixed(2) + "px," + ZOOM.ty.toFixed(2) + "px) scale(" + ZOOM.scale.toFixed(4) + ")";
if (pct) pct.textContent = Math.round((ZOOM.fit ? ZOOM.scale / ZOOM.fit : 1) * 100) + "%";
}
function zoomFit() {
const stage = zoomEls().stage;
if (!stage || !ZOOM.nw) return;
const sw = stage.clientWidth, sh = stage.clientHeight;
ZOOM.fit = Math.min(sw / ZOOM.nw, sh / ZOOM.nh);
ZOOM.scale = ZOOM.fit;
ZOOM.tx = (sw - ZOOM.nw * ZOOM.scale) / 2;
ZOOM.ty = (sh - ZOOM.nh * ZOOM.scale) / 2;
zoomApply();
}
function zoomTo(next, cx, cy) {
const stage = zoomEls().stage;
if (!stage || !ZOOM.fit) return;
const minS = ZOOM.fit, maxS = ZOOM.fit * 8;
next = Math.max(minS, Math.min(maxS, next));
const wx = (cx - ZOOM.tx) / ZOOM.scale, wy = (cy - ZOOM.ty) / ZOOM.scale;
ZOOM.scale = next;
ZOOM.tx = cx - wx * next;
ZOOM.ty = cy - wy * next;
zoomClamp();
zoomApply();
}
function openMapZoom(src, alt) {
const e = zoomEls();
if (!e.ov || !e.img || !e.stage || !src) return;
ZOOM.open = true;
e.ov.classList.remove("hidden");
document.body.classList.add("map-zoom-lock");
e.img.alt = alt || "역사 지도 확대 보기";
const prep = () => {
ZOOM.nw = e.img.naturalWidth || 0;
ZOOM.nh = e.img.naturalHeight || 0;
if (!ZOOM.nw || !ZOOM.nh) return;
e.img.style.width = ZOOM.nw + "px";
e.img.style.height = ZOOM.nh + "px";
zoomFit();
};
if (e.img.getAttribute("src") === src && e.img.complete && e.img.naturalWidth > 0) { prep(); return; }
e.img.onload = prep;
e.img.setAttribute("src", src);
if (e.img.complete && e.img.naturalWidth > 0) { e.img.onload = null; prep(); }
}
function closeMapZoom() {
const e = zoomEls();
if (!e.ov) return;
ZOOM.open = false;
e.ov.classList.add("hidden");
document.body.classList.remove("map-zoom-lock");
ZOOM.pointers.clear();
ZOOM.drag = null;
ZOOM.pinch = null;
if (e.stage) e.stage.classList.remove("dragging");
}
(function initMapZoom() {
const e = zoomEls();
if (!e.ov || !e.stage || !e.img) return;
const stage = e.stage;
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const local = (ev) => { const r = stage.getBoundingClientRect(); return { x: ev.clientX - r.left, y: ev.clientY - r.top }; };
stage.addEventListener("pointerdown", (ev) => {
if (!ZOOM.open) return;
if (ev.pointerType === "mouse" && ev.button !== 0) return;
try { stage.setPointerCapture(ev.pointerId); } catch (err) {}
const pt = local(ev);
ZOOM.pointers.set(ev.pointerId, pt);
ZOOM.moved = 0;
if (ZOOM.pointers.size === 1) {
ZOOM.drag = { id: ev.pointerId, x: pt.x, y: pt.y, tx: ZOOM.tx, ty: ZOOM.ty };
ZOOM.pinch = null;
stage.classList.add("dragging");
} else if (ZOOM.pointers.size === 2) {
const pts = [...ZOOM.pointers.values()];
ZOOM.pinch = { d: dist(pts[0], pts[1]), c: mid(pts[0], pts[1]), scale: ZOOM.scale, tx: ZOOM.tx, ty: ZOOM.ty };
ZOOM.drag = null;
}
ev.preventDefault();
});
stage.addEventListener("pointermove", (ev) => {
if (!ZOOM.open || !ZOOM.pointers.has(ev.pointerId)) return;
const pt = local(ev);
ZOOM.pointers.set(ev.pointerId, pt);
if (ZOOM.pointers.size >= 2 && ZOOM.pinch) {
const pts = [...ZOOM.pointers.values()].slice(0, 2);
const d = dist(pts[0], pts[1]);
const c = mid(pts[0], pts[1]);
const minS = ZOOM.fit, maxS = ZOOM.fit * 8;
let ns = ZOOM.pinch.scale * (d / Math.max(ZOOM.pinch.d, 1));
ns = Math.max(minS, Math.min(maxS, ns));
const k = ns / ZOOM.pinch.scale;
ZOOM.scale = ns;
ZOOM.tx = c.x - (ZOOM.pinch.c.x - ZOOM.pinch.tx) * k;
ZOOM.ty = c.y - (ZOOM.pinch.c.y - ZOOM.pinch.ty) * k;
zoomClamp();
zoomApply();
ZOOM.moved += 1;
} else if (ZOOM.drag && ZOOM.drag.id === ev.pointerId) {
const dx = pt.x - ZOOM.drag.x, dy = pt.y - ZOOM.drag.y;
if (Math.abs(dx) + Math.abs(dy) > 4) ZOOM.moved += 1;
ZOOM.tx = ZOOM.drag.tx + dx;
ZOOM.ty = ZOOM.drag.ty + dy;
zoomClamp();
zoomApply();
}
ev.preventDefault();
});
const endPtr = (ev) => {
if (!ZOOM.pointers.has(ev.pointerId)) return;
ZOOM.pointers.delete(ev.pointerId);
if (ZOOM.pointers.size === 1) {
const rest = [...ZOOM.pointers.entries()][0];
ZOOM.pinch = null;
ZOOM.drag = { id: rest[0], x: rest[1].x, y: rest[1].y, tx: ZOOM.tx, ty: ZOOM.ty };
} else if (ZOOM.pointers.size === 0) {
stage.classList.remove("dragging");
const wasTap = ZOOM.moved < 6;
ZOOM.drag = null;
ZOOM.pinch = null;
if (wasTap && ev.type === "pointerup") {
const now = Date.now();
if (now - ZOOM.lastTap < 320 && Math.abs(ev.clientX - ZOOM.lastTapX) < 30 && Math.abs(ev.clientY - ZOOM.lastTapY) < 30) {
ZOOM.lastTap = 0;
const p = local(ev);
if (ZOOM.scale > ZOOM.fit * 1.6) zoomFit(); else zoomTo(ZOOM.fit * 2.6, p.x, p.y);
} else {
ZOOM.lastTap = now;
ZOOM.lastTapX = ev.clientX;
ZOOM.lastTapY = ev.clientY;
}
}
}
};
stage.addEventListener("pointerup", endPtr);
stage.addEventListener("pointercancel", endPtr);
stage.addEventListener("wheel", (ev) => {
if (!ZOOM.open) return;
ev.preventDefault();
const p = local(ev);
zoomTo(ZOOM.scale * Math.exp(-ev.deltaY * 0.0015), p.x, p.y);
}, { passive: false });
const zin = document.getElementById("mapZoomIn"), zout = document.getElementById("mapZoomOut"), zfit = document.getElementById("mapZoomFit"), zclose = document.getElementById("mapZoomClose");
if (zin) zin.onclick = () => zoomTo(ZOOM.scale * 1.45, stage.clientWidth / 2, stage.clientHeight / 2);
if (zout) zout.onclick = () => zoomTo(ZOOM.scale / 1.45, stage.clientWidth / 2, stage.clientHeight / 2);
if (zfit) zfit.onclick = zoomFit;
if (zclose) zclose.onclick = closeMapZoom;
document.addEventListener("keydown", (ev) => { if (ev.key === "Escape" && ZOOM.open) closeMapZoom(); });
window.addEventListener("resize", () => {
if (!ZOOM.open || !ZOOM.fit) return;
const ratio = ZOOM.scale / ZOOM.fit;
zoomFit();
if (ratio > 1.01) zoomTo(ZOOM.fit * ratio, stage.clientWidth / 2, stage.clientHeight / 2);
});
})();
let activeTab = "episodes";
let activeEra = "all";
let activeTlEra = "all";
let activeVidEra = "all";
let activeFigFilter = "all";
let figQuery = "";
let quizQueue = [];
let quizIdx = 0;
let quizTitle = "";
let resetArmed = false;
let quizMode = "middle";
let khistoryLevel = "beginner";
let quizEpId = null;
let examEra = "all";
let noticeTimer = null;
const ERA_LABELS = {
all: "전체", gojoseon: "고조선·부여", goguryeo: "고구려", baekje: "백제",
silla: "신라", gaya: "가야", nambukguk: "남북국시대", husamguk: "후삼국시대", goryeo: "고려", joseon: "조선", modern: "개화기·대한제국", colonial: "일제강점기"
};
function epByNo(no) { return EPISODES.find(e => e.id === no) || null; }
function elemOf(no) { return (ELEM_DATA && ELEM_DATA.episodes) ? (ELEM_DATA.episodes.find(e => e.ep_no === no) || null) : null; }
function khOf(no) { return (KHISTORY_DATA && KHISTORY_DATA.episodes) ? (KHISTORY_DATA.episodes.find(e => e.ep_no === no) || null) : null; }
function middleItems(ep) {
return ep.questions.map(q => ({
id: q.id, kind: "mc", bank: "middle", epId: ep.id, epName: `${ep.id}. ${ep.eraName}`, era: ep.era,
q: q.q, quote: q.quote || "", source: "", sourceLabel: "",
choices: q.choices.slice(), answer: q.answer, explain: q.explain
}));
}
function elemOxItems(ep) {
const ed = elemOf(ep.id);
if (!ed) return [];
return (ed.ox || []).map(o => ({
id: o.ox_id, kind: "ox", bank: "elem", epId: ep.id, epName: `${ep.id}. ${ep.eraName}`, era: ep.era,
q: o.statement, quote: "", source: "", sourceLabel: "",
choices: ["O", "X"], answer: o.is_o ? 0 : 1, explain: o.explanation
}));
}
function khItems(ep, level) {
const kh = khOf(ep.id);
if (!kh) return [];
const arr = kh[level] || [];
return arr.map(q => ({
id: q.qid, kind: "mc", bank: level === "beginner" ? "kbeg" : "kint",
epId: ep.id, epName: `${ep.id}. ${ep.eraName}`, era: ep.era,
q: q.question, quote: "", source: q.source_box || "", sourceLabel: q.exam_source || "",
choices: q.choices.slice(), answer: q.answer_index, explain: q.explanation
}));
}
function allQuestionItems() {
const out = [];
EPISODES.forEach(ep => {
out.push(...middleItems(ep));
out.push(...elemOxItems(ep));
out.push(...khItems(ep, "beginner"));
out.push(...khItems(ep, "intermediate"));
});
return out;
}
function shuffleArr(arr) {
for (let i = arr.length - 1; i > 0; i--) {
const j = Math.floor(Math.random() * (i + 1));
[arr[i], arr[j]] = [arr[j], arr[i]];
}
return arr;
}
function getWrongItems() {
return allQuestionItems().filter(it => { const s = getSaved(it.id); return s && !s.correct; });
}
function epModeProgress(ep) {
const count = ids => ids.reduce((s, id) => { const st = getSaved(id); return s + (st && st.correct ? 1 : 0); }, 0);
const ed = elemOf(ep.id) || { ox: [], keywords: [] };
const kh = khOf(ep.id) || { beginner: [], intermediate: [] };
return {
elem: [count((ed.ox || []).map(o => o.ox_id)), (ed.ox || []).length],
middle: [count(ep.questions.map(q => q.id)), ep.questions.length],
kbeg: [count((kh.beginner || []).map(q => q.qid)), (kh.beginner || []).length],
kint: [count((kh.intermediate || []).map(q => q.qid)), (kh.intermediate || []).length]
};
}
function updateHeaderStats() {
let correctCount = 0;
let stampedCount = 0;
const totalQ = EPISODES.reduce((s, e) => s + e.questions.length, 0);
EPISODES.forEach(ep => {
let epCorrect = 0;
ep.questions.forEach(q => {
const st = getSaved(q.id);
if (st && st.correct) {
correctCount++;
epCorrect++;
}
});
if (epCorrect === ep.questions.length) stampedCount++;
});
document.getElementById("totalScoreNum").textContent = `${correctCount} / ${totalQ}`;
document.getElementById("stampCountLbl").textContent = `도장 ${stampedCount} / ${EPISODES.length}개`;
const pct = Math.round((correctCount / totalQ) * 100);
document.getElementById("progressFill").style.width = `${pct}%`;
document.getElementById("progressPct").textContent = `${pct}%`;
const wb = document.getElementById("wrongNoteBtn");
if (wb) {
const wn = getWrongItems().length;
wb.textContent = `📌 오답 노트 (${wn})`;
wb.classList.toggle("empty", wn === 0);
}
}
function renderEpisodes() {
const grid = document.getElementById("epGrid");
grid.innerHTML = "";
const list = EPISODES.filter(ep => {
if (activeEra === "all") return true;
if (activeEra === "gojoseon") return ep.era === "gojoseon" || ep.era === "buyeo";
return ep.era === activeEra;
});
list.forEach(ep => {
let done = 0;
ep.questions.forEach(q => {
const st = getSaved(q.id);
if (st && st.correct) done++;
});
const isCleared = done === ep.questions.length;
const mp = epModeProgress(ep);
const pill = (label, pair) =>
`<span class="ep-mode${pair[0] === pair[1] && pair[1] > 0 ? " done" : ""}">${label} ${pair[0]}/${pair[1]}</span>`;
const btn = document.createElement("button");
btn.className = `ep-card ${isCleared ? "cleared" : ""}`;
btn.innerHTML = `
<div class="ep-num era-${ep.era}">${ep.id}</div>
<div class="ep-body">
<div class="ep-meta"><span>${ep.eraName}</span>·<span>${ep.period}</span></div>
<div class="ep-title">${ep.title}</div>
<div class="ep-desc">${ep.summary}</div>
<div class="ep-modes">
${pill("초등", mp.elem)}
${pill("중·고등", mp.middle)}
${pill("한능검 초급", mp.kbeg)}
${pill("한능검 중급", mp.kint)}
</div>
</div>
<div class="ep-status ${isCleared ? "done" : done > 0 ? "partial" : ""}">
${isCleared ? "★ 완료" : `${done}/${ep.questions.length}`}
</div>
`;
btn.onclick = () => startEpisodeQuiz(ep, "middle");
grid.appendChild(btn);
});
}
function timelineActionsHtml(item, ep) {
const btns = [];
if (ep) {
btns.push(`<button class="tl-act vid" type="button" data-act="video">🎬 영상 보기</button>`);
btns.push(`<button class="tl-act quiz" type="button" data-act="quiz">📝 퀴즈 풀기</button>`);
}
if (item && item.fig) btns.push(`<button class="tl-act fig" type="button" data-act="fig" data-fig="${item.fig}">👤 인물 열전</button>`);
if (item && item.map) btns.push(`<button class="tl-act map" type="button" data-act="map" data-map="${item.map}" data-pin="${item.pin || ""}">🗺️ 지도 보기</button>`);
if (!btns.length) return "";
return `<div class="tl-actions">${btns.join("")}</div>`;
}
function openFigure(no) {
const f = FIGURES.find(x => x.no === Number(no));
if (!f) return;
const ff = FIG_COUNTRY_FILTER[f.country] || "all";
activeFigFilter = ff;
figQuery = "";
const searchEl = document.getElementById("figSearch");
if (searchEl) searchEl.value = "";
document.querySelectorAll("#figFilters .pill").forEach(p => p.classList.toggle("active", p.dataset.fig === ff));
showTab("figures");
const el = document.getElementById("figCard-" + f.no);
if (el) {
if (el.scrollIntoView) el.scrollIntoView({ behavior: "smooth", block: "center" });
el.classList.remove("flash");
void el.offsetWidth;
el.classList.add("flash");
setTimeout(() => el.classList.remove("flash"), 2400);
}
}
function openMap(mapKey, pinId) {
if (!MAPS[mapKey]) return;
activeMap = mapKey;
activePinId = pinId || (MAPS[mapKey].pins && MAPS[mapKey].pins[0] ? MAPS[mapKey].pins[0].id : null);
revealMapInFilters(mapKey);
showTab("map");
const card = document.getElementById("mapCard");
if (card) {
if (card.scrollIntoView) card.scrollIntoView({ behavior: "smooth", block: "start" });
card.classList.remove("flash");
void card.offsetWidth;
card.classList.add("flash");
setTimeout(() => card.classList.remove("flash"), 2400);
}
}
function renderTimeline() {
const box = document.getElementById("timelineList");
box.innerHTML = "";
const list = TIMELINE.filter(item => {
if (activeTlEra === "all") return true;
if (activeTlEra === "gojoseon") return item.era === "gojoseon" || item.era === "buyeo";
return item.era === activeTlEra;
});
list.forEach(item => {
const ep = item.ep ? EPISODES.find(e => e.id === item.ep) : null;
const epBadge = item.ep ? `<span class="tl-ep">본편 ${item.ep}</span>` : "";
const el = document.createElement("div");
el.className = "tl-item era-" + item.era;
if (item.ep) el.dataset.ep = item.ep;
if (item.fig) el.dataset.fig = String(item.fig);
if (item.map) el.dataset.map = item.map;
const hasSide = !!(item.fig || item.map);
const hint = ep ? "탭해서 영상·퀴즈로 이어 보기 ▾" : (hasSide ? "탭해서 인물 열전·지도로 이어 보기 ▾" : (item.ep ? `본편 ${item.ep} — 영상·퀴즈는 업로드 뒤 이어져요` : ""));
el.innerHTML = `
<span class="tl-dot ${item.era}"></span>
<div class="tl-year">${item.year}${epBadge}</div>
<div class="tl-title">${item.title}</div>
<div class="tl-desc">${item.desc}</div>
${hint ? `<div class="tl-hint">${hint}</div>` : ""}
${timelineActionsHtml(item, ep)}
`;
el.onclick = (ev) => {
const t = ev && ev.target && ev.target.closest ? ev.target.closest("[data-act]") : null;
if (t) {
const act = t.dataset.act;
if (act === "video" && ep) {
const v = VIDEOS.find(x => x.id === ep.id);
if (v) showVideo(v);
} else if (act === "quiz" && ep) {
startEpisodeQuiz(ep, "middle");
} else if (act === "fig") {
openFigure(t.dataset.fig || item.fig);
} else if (act === "map") {
openMap(t.dataset.map || item.map, t.dataset.pin || item.pin);
}
return;
}
el.classList.toggle("open");
};
box.appendChild(el);
});
}
function renderStamps() {
const grid = document.getElementById("stampGrid");
grid.innerHTML = "";
EPISODES.forEach(ep => {
let done = 0;
ep.questions.forEach(q => {
const st = getSaved(q.id);
if (st && st.correct) done++;
});
const stamped = done === ep.questions.length;
const card = document.createElement("div");
card.className = `stamp-card ${stamped ? "stamped" : ""}`;
card.innerHTML = `
<div class="stamp-circle">${stamped ? "합격" : ep.id}</div>
<div class="stamp-name">${ep.eraName}</div>
<div class="stamp-score">${done} / ${ep.questions.length} 정답</div>
`;
card.onclick = () => startEpisodeQuiz(ep, "middle");
grid.appendChild(card);
});
}
function videoWatched(id) {
try { return localStorage.getItem("vid_" + id) === "1"; } catch { return false; }
}
function markVideoWatched(id) {
try { localStorage.setItem("vid_" + id, "1"); } catch {}
}
function setVideoWatched(id, on) {
if (!id) return;
try {
if (on) localStorage.setItem("vid_" + id, "1");
else localStorage.removeItem("vid_" + id);
} catch {}
}
function updateVideoCard(id) {
const watched = videoWatched(id);
const card = document.getElementById("vidCard-" + id);
if (card) card.classList.toggle("watched", watched);
const badge = document.getElementById("vidSeen-" + id);
if (badge) badge.textContent = watched ? "✓ 봤어요" : "";
const btn = document.getElementById("vidSeenBtn-" + id);
if (btn) {
btn.classList.toggle("on", watched);
btn.setAttribute("aria-pressed", watched ? "true" : "false");
btn.textContent = watched ? "✓ 봤어요" : "봤어요";
}
}
function vidMatches(v) {
if (activeVidEra === "all") return true;
if (activeVidEra === "gojoseon") return v.era === "gojoseon" || v.era === "buyeo";
return v.era === activeVidEra;
}
function renderVideos() {
let shown = 0;
VIDEOS.forEach(v => {
const ok = vidMatches(v);
const card = document.getElementById("vidCard-" + v.id);
if (card) card.classList.toggle("hidden", !ok);
if (ok) shown++;
updateVideoCard(v.id);
});
const empty = document.getElementById("vidEmpty");
if (empty) empty.classList.toggle("hidden", shown > 0);
}
function showVideo(v) {
if (!v) return;
if (activeTab !== "video") showTab("video");
if (!vidMatches(v)) {
activeVidEra = "all";
document.querySelectorAll("#vidFilters .pill").forEach(p => p.classList.toggle("active", p.dataset.era === "all"));
renderVideos();
}
const el = document.getElementById("vidCard-" + v.id);
if (el) {
if (el.scrollIntoView) el.scrollIntoView({ behavior: "smooth", block: "center" });
el.classList.remove("flash");
void el.offsetWidth;
el.classList.add("flash");
setTimeout(() => el.classList.remove("flash"), 2400);
}
}
const FIG_FILTER_COUNTRY = { goguryeo: "고구려", baekje: "백제", gaya: "가야", silla: "신라", unifiedsilla: "통일신라", balhae: "발해", husamguk: "후삼국", goryeo: "고려", joseon: "조선", modern: "개화기", colonial: "일제강점기" };
const FIG_FILTER_PERIOD = { goryeo_early: "고려 전기", goryeo_mid: "고려 중기·무신정권", goryeo_invasion: "대몽항쟁·원 간섭기", goryeo_late: "고려 말", joseon_early: "조선 전기", joseon_mid: "조선 중기", joseon_late: "조선 후기", joseon_sedae: "세도 정치기", modern_1: "개화기 1부", modern_2: "개화기 2부", modern_3: "개화기 3부", colonial_1: "일제강점기 1부", colonial_2: "일제강점기 2부", colonial_3: "일제강점기 3부", colonial_4: "일제강점기 4부" };
const FIG_COUNTRY_FILTER = { "고조선": "gojoseon", "부여": "gojoseon", "고구려": "goguryeo", "백제": "baekje", "가야": "gaya", "신라": "silla", "통일신라": "unifiedsilla", "발해": "balhae", "후삼국": "husamguk", "고려": "goryeo", "조선": "joseon", "개화기": "modern", "일제강점기": "colonial" };
function figMatches(f) {
let filterOk = false;
if (activeFigFilter === "all") filterOk = true;
else if (activeFigFilter === "gojoseon") filterOk = (f.country === "고조선" || f.country === "부여");
else if (FIG_FILTER_PERIOD[activeFigFilter]) filterOk = f.period === FIG_FILTER_PERIOD[activeFigFilter];
else filterOk = f.country === FIG_FILTER_COUNTRY[activeFigFilter];
if (!filterOk) return false;
const q = String(figQuery || "").trim().toLowerCase();
if (!q) return true;
const hay = (f.title + " " + f.country + " " + f.era + " " + (f.period || "") + " " + f.summary + " " + f.dur).toLowerCase();
return hay.indexOf(q) >= 0;
}
function renderFigures() {
let shown = 0;
FIGURES.forEach(f => {
const ok = figMatches(f);
const el = document.getElementById("figCard-" + f.no);
if (el) el.classList.toggle("hidden", !ok);
if (ok) shown++;
});
const cnt = document.getElementById("figCount");
if (cnt) cnt.textContent = (shown === FIGURES.length ? ("전체 " + FIGURES.length + "편") : (shown + "편 표시 (전체 " + FIGURES.length + "편)"));
const empty = document.getElementById("figEmpty");
if (empty) empty.classList.toggle("hidden", shown > 0);
}
function showTab(tab) {
activeTab = tab;
document.querySelectorAll(".nav-tab").forEach(b => {
b.classList.toggle("active", b.dataset.tab === tab);
});
document.getElementById("tab-episodes").classList.toggle("hidden", tab !== "episodes");
document.getElementById("tab-video").classList.toggle("hidden", tab !== "video");
document.getElementById("tab-figures").classList.toggle("hidden", tab !== "figures");
document.getElementById("tab-timeline").classList.toggle("hidden", tab !== "timeline");
document.getElementById("tab-map").classList.toggle("hidden", tab !== "map");
document.getElementById("tab-stamps").classList.toggle("hidden", tab !== "stamps");
document.getElementById("tab-quiz").classList.add("hidden");
document.getElementById("navTabs").classList.remove("hidden");
if (tab === "episodes") { updateHeaderStats(); renderEpisodes(); }
if (tab === "video") renderVideos();
if (tab === "figures") renderFigures();
if (tab === "timeline") renderTimeline();
if (tab === "map") renderMap();
if (tab === "stamps") renderStamps();
}
function startEpisodeQuiz(ep, mode) {
quizEpId = ep.id;
quizMode = (mode === "elem" || mode === "khistory" || mode === "middle") ? mode : "middle";
let items = [];
let label = `${ep.id}편 · ${ep.eraName}`;
if (quizMode === "elem") {
items = elemOxItems(ep);
label += " · 초등 입문";
} else if (quizMode === "khistory") {
items = khItems(ep, khistoryLevel);
label += " · 한능검 " + (khistoryLevel === "beginner" ? "초급" : "중급");
} else {
quizMode = "middle";
items = middleItems(ep);
label += " · 중·고등 5지선다";
}
let missingMode = null;
if (!items.length) {
if (quizMode === "elem" || quizMode === "khistory") missingMode = quizMode;
quizMode = "middle";
items = middleItems(ep);
label = `${ep.id}편 · ${ep.eraName} · 중·고등 5지선다`;
}
quizQueue = items;
quizIdx = 0;
quizTitle = label;
openQuizScreen();
if (missingMode) showQuizNotice("이 편은 초등·한능검 문제가 아직 없어요", 6000);
}
function setQuizMode(mode) {
if (!quizEpId) return;
const ep = epByNo(quizEpId);
if (!ep) return;
if (mode !== "elem" && mode !== "middle" && mode !== "khistory") return;
startEpisodeQuiz(ep, mode);
}
function setKhistoryLevel(level) {
if (level !== "beginner" && level !== "intermediate") return;
khistoryLevel = level;
if (quizEpId) {
const ep = epByNo(quizEpId);
if (ep) startEpisodeQuiz(ep, "khistory");
}
}
function startWrongNoteQuiz() {
const wrong = getWrongItems();
if (!wrong.length) {
showQuizNotice("🎉 아직 틀린 문제가 없어요! 문제를 풀다 틀리면 그 문제들이 여기에 모여요.");
return false;
}
shuffleArr(wrong);
quizEpId = null;
quizMode = "wrong";
quizQueue = wrong;
quizIdx = 0;
quizTitle = "📌 오답 노트 · 틀린 문제 다시 풀기";
openQuizScreen();
return true;
}
function examPool(era) {
const all = allQuestionItems().filter(it => it.bank !== "elem");
if (!era || era === "all") return all;
if (era === "gojoseon") return all.filter(it => it.era === "gojoseon" || it.era === "buyeo");
return all.filter(it => it.era === era);
}
function startRandomExam(era) {
const key = ERA_LABELS[era] ? era : "all";
const pool = shuffleArr(examPool(key).slice());
quizEpId = null;
quizMode = "exam";
quizQueue = pool.slice(0, Math.min(10, pool.length));
quizIdx = 0;
quizTitle = `🎲 랜덤 모의고사 · ${ERA_LABELS[key]}`;
openQuizScreen();
return quizQueue.length;
}
function quizNoticeTarget() {
const qSec = document.getElementById("tab-quiz");
if (qSec && !qSec.classList.contains("hidden")) {
let qn = document.getElementById("quizNoticeQuiz");
if (!qn) {
const wrap = qSec.querySelector(".quiz-wrap");
if (!wrap) return null;
qn = document.createElement("div");
qn.id = "quizNoticeQuiz";
qn.className = "quiz-notice hidden";
qn.setAttribute("role", "status");
const bar = document.getElementById("quizModeBar");
wrap.insertBefore(qn, bar && bar.parentNode === wrap ? bar.nextSibling : wrap.firstChild);
}
return qn;
}
return document.getElementById("quizNotice");
}
function showQuizNotice(msg, ms) {
const n = quizNoticeTarget();
if (!n) return;
["quizNotice", "quizNoticeQuiz"].forEach(id => {
const el = document.getElementById(id);
if (el && el !== n) el.classList.add("hidden");
});
n.textContent = msg;
n.classList.remove("hidden");
if (noticeTimer) clearTimeout(noticeTimer);
noticeTimer = setTimeout(() => n.classList.add("hidden"), ms || 4000);
}
let examConfigOpen = false;
function toggleExamConfig(force) {
examConfigOpen = force === undefined ? !examConfigOpen : !!force;
const box = document.getElementById("examConfig");
if (box) box.classList.toggle("hidden", !examConfigOpen);
}
function openQuizScreen() {
document.getElementById("tab-episodes").classList.add("hidden");
document.getElementById("tab-video").classList.add("hidden");
document.getElementById("tab-figures").classList.add("hidden");
document.getElementById("tab-timeline").classList.add("hidden");
document.getElementById("tab-map").classList.add("hidden");
document.getElementById("tab-stamps").classList.add("hidden");
document.getElementById("navTabs").classList.add("hidden");
document.getElementById("tab-quiz").classList.remove("hidden");
const qnPrev = document.getElementById("quizNoticeQuiz");
if (qnPrev) qnPrev.classList.add("hidden");
renderQuestion();
}
function renderQuizModeBar() {
const bar = document.getElementById("quizModeBar");
if (!bar) return;
const epMode = !!quizEpId && (quizMode === "elem" || quizMode === "middle" || quizMode === "khistory");
bar.classList.toggle("hidden", !epMode);
document.querySelectorAll("#quizModeTabs .mode-tab").forEach(b => {
b.classList.toggle("active", b.dataset.mode === quizMode);
});
const sub = document.getElementById("khSubTabs");
if (sub) sub.classList.toggle("hidden", quizMode !== "khistory");
document.querySelectorAll("#khSubTabs .kh-subtab").forEach(b => {
b.classList.toggle("active", b.dataset.level === khistoryLevel);
});
const vl = document.getElementById("quizVideoLink");
if (vl) vl.classList.toggle("hidden", !quizEpId || !VIDEOS.some(v => v.id === quizEpId));
}
function quizLabelFor(item) {
if (quizMode === "wrong") return `${quizTitle} · ${item.epName}`;
if (quizMode === "exam") return `${quizTitle} (${item.epName})`;
return quizTitle;
}
function renderQuestion() {
const item = quizQueue[quizIdx];
if (!item) return;
renderQuizModeBar();
document.getElementById("quizEpLabel").textContent = quizLabelFor(item);
document.getElementById("quizCounter").textContent = `${quizIdx + 1} / ${quizQueue.length}`;
document.getElementById("qText").textContent = item.q;
const qQuote = document.getElementById("qQuote");
if (item.quote) {
qQuote.textContent = item.quote;
qQuote.classList.remove("hidden");
} else {
qQuote.classList.add("hidden");
}
const sBox = document.getElementById("qSourceBox");
if (sBox) {
if (item.source) {
document.getElementById("qSourceLabel").textContent = item.sourceLabel || "제시문";
document.getElementById("qSourceText").textContent = item.source;
sBox.classList.remove("hidden");
} else {
sBox.classList.add("hidden");
}
}
const kBox = document.getElementById("keywordBox");
if (kBox) {
if (quizEpId && quizMode === "elem") {
const ed = elemOf(quizEpId);
if (ed && ed.keywords && ed.keywords.length) {
kBox.innerHTML = `<div class="keyword-head">📚 핵심 키워드</div><div class="keyword-grid">` +
ed.keywords.map(k => `<div class="keyword-card"><div class="keyword-term">${k.term}</div><div class="keyword-desc">${k.desc}</div></div>`).join("") +
`</div>`;
kBox.classList.remove("hidden");
} else {
kBox.classList.add("hidden");
}
} else {
kBox.classList.add("hidden");
}
}
const saved = getSaved(item.id);
const labels = item.kind === "ox" ? ["O", "X"] : NUM_LABELS;
const choicesBox = document.getElementById("choicesBox");
choicesBox.innerHTML = "";
item.choices.forEach((text, i) => {
const btn = document.createElement("button");
btn.className = "choice-btn" + (item.kind === "ox" ? " ox-btn" : "");
if (saved) {
if (i === item.answer) btn.classList.add("correct");
else if (i === saved.picked) btn.classList.add("wrong");
}
if (item.kind === "ox") {
btn.innerHTML = `<span class="c-num">${labels[i]}</span><span>${i === 0 ? "맞다 (O)" : "아니다 (X)"}</span>`;
} else {
btn.innerHTML = `<span class="c-num">${NUM_LABELS[i]}</span><span>${text}</span>`;
}
btn.onclick = () => pickAnswer(i);
choicesBox.appendChild(btn);
});
const explainBox = document.getElementById("explainBox");
const nextBtn = document.getElementById("nextQBtn");
if (saved) {
explainBox.className = `explain-box ${saved.correct ? "ok" : "no"}`;
document.getElementById("explainTitle").textContent = saved.correct
? `🎉 정답이에요! (${labels[item.answer]})`
: `💡 정답은 ${labels[item.answer]}이에요`;
document.getElementById("explainBody").textContent = item.explain;
nextBtn.textContent = quizIdx < quizQueue.length - 1 ? "다음 문제 →" : "완료 · 목록으로";
nextBtn.classList.remove("hidden");
} else {
explainBox.classList.add("hidden");
nextBtn.classList.add("hidden");
}
}
function pickAnswer(idx) {
const item = quizQueue[quizIdx];
if (!item) return;
const isCorrect = idx === item.answer;
setSaved(item.id, idx, isCorrect);
updateHeaderStats();
renderQuestion();
}
document.getElementById("quizBackBtn").onclick = () => showTab(activeTab);
document.getElementById("nextQBtn").onclick = () => {
if (quizIdx < quizQueue.length - 1) {
quizIdx++;
renderQuestion();
} else {
showTab(activeTab);
}
};
document.getElementById("wrongNoteBtn").onclick = () => { toggleExamConfig(false); startWrongNoteQuiz(); };
document.getElementById("openExamBtn").onclick = () => toggleExamConfig();
document.getElementById("examCancelBtn").onclick = () => toggleExamConfig(false);
document.getElementById("startExamBtn").onclick = () => { toggleExamConfig(false); startRandomExam(examEra); };
document.querySelectorAll("#examEraFilters .pill").forEach(btn => {
btn.onclick = () => {
examEra = btn.dataset.examEra;
document.querySelectorAll("#examEraFilters .pill").forEach(p => p.classList.toggle("active", p === btn));
};
});
document.querySelectorAll("#quizModeTabs .mode-tab").forEach(btn => {
btn.onclick = () => setQuizMode(btn.dataset.mode);
});
document.querySelectorAll("#khSubTabs .kh-subtab").forEach(btn => {
btn.onclick = () => setKhistoryLevel(btn.dataset.level);
});
document.getElementById("quizVideoLink").onclick = () => {
if (!quizEpId) return;
const v = VIDEOS.find(x => x.id === quizEpId);
if (v) showVideo(v);
};
document.querySelectorAll("#navTabs .nav-tab").forEach(btn => {
btn.onclick = () => showTab(btn.dataset.tab);
});
document.querySelectorAll("#eraFilters .pill").forEach(btn => {
btn.onclick = () => {
activeEra = btn.dataset.era;
document.querySelectorAll("#eraFilters .pill").forEach(p => p.classList.toggle("active", p === btn));
renderEpisodes();
};
});
document.querySelectorAll("#tlFilters .pill").forEach(btn => {
btn.onclick = () => {
activeTlEra = btn.dataset.era;
document.querySelectorAll("#tlFilters .pill").forEach(p => p.classList.toggle("active", p === btn));
renderTimeline();
};
});
document.querySelectorAll("#mapEraFilters .pill").forEach(btn => {
btn.onclick = () => selectMapEra(btn.dataset.mapEra);
});
document.querySelectorAll("#mapFilters .pill").forEach(btn => {
btn.onclick = () => {
activeMap = btn.dataset.map;
activePinId = null;
renderMap();
};
});
document.querySelectorAll("#vidFilters .pill").forEach(btn => {
btn.onclick = () => {
activeVidEra = btn.dataset.era;
document.querySelectorAll("#vidFilters .pill").forEach(p => p.classList.toggle("active", p === btn));
renderVideos();
};
});
document.querySelectorAll("#figFilters .pill").forEach(btn => {
btn.onclick = () => {
activeFigFilter = btn.dataset.fig;
document.querySelectorAll("#figFilters .pill").forEach(p => p.classList.toggle("active", p === btn));
renderFigures();
};
});
const figSearchEl = document.getElementById("figSearch");
if (figSearchEl && figSearchEl.addEventListener) {
figSearchEl.addEventListener("input", () => {
figQuery = figSearchEl.value || "";
renderFigures();
});
}
const vidListEl = document.getElementById("vidList");
if (vidListEl) {
vidListEl.onclick = (ev) => {
const t = ev && ev.target && ev.target.closest ? ev.target.closest("[data-vid-link]") : null;
if (t) { setVideoWatched(t.dataset.vidLink, true); updateVideoCard(t.dataset.vidLink); }
const b = ev && ev.target && ev.target.closest ? ev.target.closest("[data-vid-seen]") : null;
if (b) {
const id = b.dataset.vidSeen;
setVideoWatched(id, !videoWatched(id));
updateVideoCard(id);
}
};
}
document.getElementById("resetBtn").onclick = function() {
if (!resetArmed) {
resetArmed = true;
this.textContent = "한 번 더 누르면 초기화됩니다";
this.classList.add("confirm");
setTimeout(() => {
resetArmed = false;
this.textContent = "풀이 기록 초기화";
this.classList.remove("confirm");
}, 3500);
return;
}
try{allQuestionItems().forEach(q => localStorage.removeItem(q.id));}catch(e){}
resetArmed = false;
this.textContent = "초기화 완료!";
this.classList.remove("confirm");
updateHeaderStats();
renderStamps();
};

updateHeaderStats();
renderEpisodes();
renderVideos();
renderFigures();
