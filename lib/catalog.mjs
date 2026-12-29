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
