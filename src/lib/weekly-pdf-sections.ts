import type {WeeklyPayload,WeeklySection} from "./weekly-report";
export const pdfDepartmentKeys=["content","seo","media"] as const;
export type PdfDepartment=typeof pdfDepartmentKeys[number];
/** Old view data defaults to all departments. A deliberate empty selection stays empty. */
export function normalizePdfDepartments(value:unknown):PdfDepartment[]{
 return Array.isArray(value)?pdfDepartmentKeys.filter(key=>value.includes(key)):[...pdfDepartmentKeys];
}
function sectionDepartment(section:WeeklySection):PdfDepartment{
 if(section.layout==="media-results"||section.title.includes("Paid Campaigns"))return "media";
 if(section.title.includes("SEO"))return "seo";
 return "content";
}
/** Create a print-only copy of an archived combined report. Never modify its data or notes. */
export function selectArchivedPdfDepartments(report:WeeklyPayload,selected:readonly PdfDepartment[]):WeeklyPayload{
 if(report.department!=="all")return report;
 const {softwareTiming,...rest}=report;
 return {...rest,department:selected.length===1?selected[0]:"all",sections:report.sections.filter(s=>selected.includes(sectionDepartment(s))),...(selected.includes("content")&&softwareTiming?{softwareTiming}:{})};
}
