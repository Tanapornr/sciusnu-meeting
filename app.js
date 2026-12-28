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
function render() {
  const query = normalize(els.query.value);
  const filtered = documents.filter(doc =>
    (!query || normalize([doc.title, doc.committee, labels[doc.type], doc.year, doc.number].join(" ")).includes(query)) &&
    (!els.committee.value || doc.committee === els.committee.value) &&
    (!els.type.value || doc.type === els.type.value) &&
    (!els.year.value || String(doc.year) === els.year.value) &&
    (!els.number.value || String(doc.number) === els.number.value)
  );
  filtered.sort((a,b) => (b.year || 0) - (a.year || 0) || (b.number || 0) - (a.number || 0) || a.committee.localeCompare(b.committee, "th") || a.title.localeCompare(b.title, "th"));
  els["result-count"].textContent = `พบ ${filtered.length} เอกสาร`;
  els.status.textContent = filtered.length ? "" : "ไม่พบเอกสารที่ตรงกับตัวกรอง ลองเปลี่ยนคำค้นหรือกดล้างตัวกรอง";
  els.results.innerHTML = filtered.map(doc => `<article class="card"><div class="card-top"><span class="badge ${doc.type}">${labels[doc.type]}</span></div><h3>${escapeHtml(doc.title)}</h3><div class="meta"><span>${escapeHtml(doc.committee)}</span>${doc.number ? `<span>· ครั้งที่ ${doc.number}</span>` : ""}${doc.year ? `<span>· พ.ศ. ${doc.year}</span>` : ""}</div><a class="card-link" href="${escapeHtml(doc.url)}" target="_blank" rel="noopener noreferrer" aria-label="เปิด ${escapeHtml(doc.title)} ใน Google Drive">เปิดเอกสารต้นฉบับ ↗</a></article>`).join("");
}
async function init() {
  try {
    const response = await fetch("./documents.json");
    if (!response.ok) throw new Error("โหลดข้อมูลไม่สำเร็จ");
    const raw = await response.json();
    documents = raw.map(doc => ({...doc, ...meetingRef(doc.title)}));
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
