export const year = 2570;
export const types = {
  invitation: "หนังสือเชิญประชุม",
  agenda: "ระเบียบวาระการประชุม",
  minutes: "รายงานการประชุม",
};
export const committees = {
  operations: { label: "คณะกรรมการดำเนินงาน โครงการ วมว.", filePart: "คณะกรรมการดำเนินงานโครงการ วมว.", max: 12 },
  management: { label: "คณะกรรมการบริหารโครงการ วมว.", filePart: "คณะกรรมการบริหารโครงการ วมว.", max: 6 },
  steering: { label: "คณะกรรมการอำนวยการโครงการ วมว.", filePart: "คณะกรรมการอำนวยการโครงการ วมว.", max: 2 },
  academic: { label: "คณะอนุกรรมการวิชาการโครงการ วมว.", filePart: "คณะอนุกรรมการวิชาการโครงการ วมว.", max: 4 },
};
export function slotKey(type, committee, number, meetingYear = year) {
  return `${type}|${committee}|${number}|${meetingYear}`;
}
export function usedSlot(document) {
  const committee = document.committeeKey ||
    Object.entries(committees).find(([, value]) => value.label === document.committee)?.[0];
  const number = Number(document.number);
  const chosen = selection(document.type, committee, number, Number(document.year));
  return chosen ? slotKey(document.type, committee, number, chosen.year) : null;
}
export function availableSlots(type, committee, documents) {
  const used = new Set(documents.map(usedSlot).filter(Boolean));
  const special = type === "minutes" && committee === "operations" ? [{ number: 7, year: 2569 }]
    : type === "minutes" && committee === "management" ? [{ number: 6, year: 2569 }] : [];
  const regular = Array.from({ length: committees[committee]?.max || 0 }, (_, index) => ({ number: index + 1, year }));
  return [...special, ...regular].filter(slot => !used.has(slotKey(type, committee, slot.number, slot.year)));
}
export function selection(type, committee, number, meetingYear = year) {
  if (!types[type] || !committees[committee] || !Number.isInteger(number)) return null;
  const regular = meetingYear === year && number >= 1 && number <= committees[committee].max;
  const special = meetingYear === 2569 && type === "minutes" &&
    ((committee === "operations" && number === 7) || (committee === "management" && number === 6));
  if (!regular && !special) return null;
  const title = `${types[type]}${committees[committee].filePart} ${number}/${meetingYear}`;
  return {
    title,
    fileName: `${types[type]}${committees[committee].filePart} ${number}-${meetingYear}.pdf`,
    committee: committees[committee].label,
    type,
    year: meetingYear,
    number,
  };
}
