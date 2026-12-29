const labels = { invitation: "หนังสือเชิญประชุม", agenda: "ระเบียบวาระการประชุม", minutes: "รายงานการประชุม" };
const els = Object.fromEntries(["query", "committee", "type", "year", "number", "reset", "results", "status", "stats", "result-count"].map(id => [id, document.getElementById(id)]));
const normalize = value => String(value || "").toLocaleLowerCase("th").normalize("NFKC").replace(/\s+/g, " ").trim();
const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
// Derive a meeting number and two-digit Buddhist year only when the filename contains
// an explicit pair such as 5.68 or 2-69. Other files remain searchable by title.
function meetingRef(title) {
  const match = title.match(/(?:ครั้ง\s*ที่\s*)?(\d{1,2})\s*[.\-/]\s*(6[7-9]|7\d)(?!\d)/i);
  return match ? { number: Number(match[1]), year: 2500 + Number(match[2]) } : { number: null, year: null };
}
let documents = [];
let contentById = new Map();
function excerpt(text, query) {
  const plain = normalize(text);
  const at = plain.indexOf(query);
  if (at < 0) return "";
  const start = Math.max(0, at - 75);
  const end = Math.min(plain.length, at + query.length + 95);
  const before = escapeHtml(plain.slice(start, at));
  const match = escapeHtml(plain.slice(at, at + query.length));
  const after = escapeHtml(plain.slice(at + query.length, end));
  return `<p class="snippet">${start ? "…" : ""}${before}<mark>${match}</mark>${after}${end < plain.length ? "…" : ""}</p>`;
}
function render() {
  const query = normalize(els.query.value);
  const filtered = documents.filter(doc =>
    (!query || doc.searchText.includes(query)) &&
    (!els.committee.value || doc.committee === els.committee.value) &&
    (!els.type.value || doc.type === els.type.value) &&
    (!els.year.value || String(doc.year) === els.year.value) &&
    (!els.number.value || String(doc.number) === els.number.value)
  );
  filtered.sort((a,b) => (b.year || 0) - (a.year || 0) || (b.number || 0) - (a.number || 0) || a.committee.localeCompare(b.committee, "th") || a.title.localeCompare(b.title, "th"));
  els["result-count"].textContent = `พบ ${filtered.length} เอกสาร`;
  els.status.textContent = filtered.length ? "" : "ไม่พบเอกสารที่ตรงกับคำค้นหรือตัวกรอง ลองใช้คำอื่นหรือกดล้างตัวกรอง";
  els.results.innerHTML = filtered.map(doc => `<article class="card"><div class="card-top"><span class="badge ${doc.type}">${labels[doc.type]}</span></div><h3>${escapeHtml(doc.title)}</h3><div class="meta"><span>${escapeHtml(doc.committee)}</span>${doc.number ? `<span>· ครั้งที่ ${doc.number}</span>` : ""}${doc.year ? `<span>· พ.ศ. ${doc.year}</span>` : ""}${contentById.get(doc.id)?.status === "no_text" ? "<span>· ไฟล์สแกน: ค้นเนื้อหาไม่ได้</span>" : ""}</div>${query ? excerpt(contentById.get(doc.id)?.text || "", query) : ""}<a class="card-link" href="${escapeHtml(doc.url)}" target="_blank" rel="noopener noreferrer" aria-label="เปิด ${escapeHtml(doc.title)} ใน Google Drive">เปิดเอกสารต้นฉบับ ↗</a></article>`).join("");
}
async function init() {
  try {
    const [response, indexResponse] = await Promise.all([fetch("./documents.json"), fetch("./content-index.json")]);
    if (!response.ok || !indexResponse.ok) throw new Error("โหลดข้อมูลไม่สำเร็จ");
    const [raw, content] = await Promise.all([response.json(), indexResponse.json()]);
    try {
      const uploadedResponse = await fetch("/api/uploads", { cache: "no-store" });
      if (uploadedResponse.ok) {
        const uploaded = await uploadedResponse.json();
        for (const item of uploaded.documents || []) {
          if (item.id && item.title && item.url) {
            raw.push(item);
            content.push({ id: item.id, text: item.text || "", status: item.ocrStatus || "no_text" });
          }
        }
      }
    } catch {}
    contentById = new Map(content.map(item => [item.id, item]));
    documents = raw.map(doc => {
      const parsed = meetingRef(doc.title);
      const ref = { year: doc.year || parsed.year, number: doc.number || parsed.number };
      return {...doc, ...ref, searchText: normalize([doc.title, doc.previousTitle, doc.committee, labels[doc.type], ref.year, ref.number, contentById.get(doc.id)?.text].join(" "))};
    });
    const searchable = content.filter(item => item.status === "indexed").length;
    document.getElementById("coverage").textContent = searchable === documents.length
      ? `ค้นข้อความภายในได้ครบ ${documents.length} ไฟล์ รวม PDF สแกนที่แปลงด้วย OCR`
      : `ค้นข้อความภายในได้ ${searchable} จาก ${documents.length} ไฟล์ · ไฟล์ที่เหลือต้องผ่าน OCR ก่อน`;
    for (const committee of [...new Set(documents.map(doc => doc.committee))].sort((a,b) => a.localeCompare(b,"th"))) els.committee.add(new Option(committee, committee));
    for (const year of [...new Set(documents.map(doc => doc.year).filter(Boolean))].sort((a,b) => b-a)) els.year.add(new Option(`พ.ศ. ${year}`, String(year)));
    for (const number of [...new Set(documents.map(doc => doc.number).filter(Boolean))].sort((a,b) => a-b)) els.number.add(new Option(`ครั้งที่ ${number}`, String(number)));
    const counts = [ ["เอกสารทั้งหมด", documents.length], ["หนังสือเชิญประชุม", documents.filter(d => d.type === "invitation").length], ["ระเบียบวาระ", documents.filter(d => d.type === "agenda").length], ["รายงานการประชุม", documents.filter(d => d.type === "minutes").length] ];
    els.stats.innerHTML = counts.map(([label,count]) => `<div class="stat"><strong>${count}</strong><span>${label}</span></div>`).join("");
    render();
  } catch (error) {
    els.status.textContent = "ไม่สามารถโหลดรายการเอกสารได้ กรุณาลองใหม่ภายหลัง";
  }
}
for (const id of ["query","committee","type","year","number"]) els[id].addEventListener(id === "query" ? "input" : "change", render);
els.reset.addEventListener("click", () => { for (const id of ["query","committee","type","year","number"]) els[id].value = ""; render(); els.query.focus(); });
document.addEventListener("keydown", event => { if (event.key === "/" && !["INPUT","TEXTAREA","SELECT"].includes(document.activeElement.tagName)) { event.preventDefault(); els.query.focus(); } });
init();
