export type ReportBrand="stc"|"ichem";
export const REPORT_BRANDS:ReportBrand[]=["stc","ichem"];
export function reportBrands(values:readonly unknown[]):ReportBrand[]{
 if(!values.length||values.some(v=>!REPORT_BRANDS.includes(String(v).trim().toLowerCase() as ReportBrand)))return [...REPORT_BRANDS];
 return REPORT_BRANDS.filter(b=>values.some(v=>String(v).trim().toLowerCase()===b));
}
export const reportLogo=(brand:ReportBrand)=>brand==="stc"?"/stc-logo.png":"/ichem-logo.png";
export const reportBrandName=(brand:ReportBrand)=>brand==="stc"?"STC":"iChem";
export const reportBrandTitle=(brands:readonly ReportBrand[])=>brands.map(reportBrandName).join(" | ");
export type ReportLogo={brand:ReportBrand;bytes:Uint8Array};
