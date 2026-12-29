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
export function slotKey(type, committee, number) {
  return `${type}|${committee}|${number}|${year}`;
}
export function usedSlot(document) {
  if (Number(document.year) !== year || !types[document.type]) return null;
  const committee = document.committeeKey ||
    Object.entries(committees).find(([, value]) => value.label === document.committee)?.[0];
  if (!committees[committee]) return null;
  const number = Number(document.number);
  return Number.isInteger(number) ? slotKey(document.type, committee, number) : null;
}
export function availableNumbers(type, committee, documents) {
  const max = committees[committee]?.max || 0;
  const used = new Set(documents.map(usedSlot).filter(Boolean));
  return Array.from({ length: max }, (_, index) => index + 1)
    .filter(number => !used.has(slotKey(type, committee, number)));
}
export function selection(type, committee, number) {
  if (!types[type] || !committees[committee] || !Number.isInteger(number) || number < 1 || number > committees[committee].max) return null;
  const title = `${types[type]}${committees[committee].filePart} ${number}/${year}`;
  return {
    title,
    fileName: `${types[type]}${committees[committee].filePart} ${number}-${year}.pdf`,
    committee: committees[committee].label,
    type,
    year,
    number,
  };
}
