/** Stable database keys shared by task creation, analytics and official exports.
 * English labels retain historical archive compatibility. */
export const workCategories=[
 ["design","تصميم جرافيك سوشيال ميديا","Social Media Graphic Design"],
 ["print_design","تصميم جرافيك (مطبوعات)","Print Graphic Design"],
 ["ai_image","صور ذكاء اصطناعي","AI Images"],
 ["ai_video","فيديوهات ذكاء اصطناعي","AI Videos"],
 ["video","فيديوهات","Videos"],
 ["caption","كابشن","Captions"],
 ["content","كونتنت","Content"],
 ["datasheet","نشرات فنية","Datasheets"],
 ["photo","تصوير","Photography"],
 ["software_development","تطوير وتعديل الأنظمة","Software Development & Maintenance"],
 ["other","أخرى","Other"],
 ["urgent","عاجل","Urgent"],
] as const;
export type WorkCategory=typeof workCategories[number][0];
export const workCategoryEnglish:Record<string,string>=Object.fromEntries(workCategories.map(([key,,en])=>[key,en]));
export const workCategoryArabic:Record<string,string>=Object.fromEntries(workCategories.map(([key,ar])=>[key,ar]));
export const isWorkCategory=(key:unknown):key is WorkCategory=>typeof key==="string"&&Object.prototype.hasOwnProperty.call(workCategoryEnglish,key);
export const workCategoryKey=(label:unknown)=>workCategories.find(([key,ar,en])=>label===key||label===ar||label===en||key==="design"&&(label==="Graphic Design"||label==="تصميم جرافيك")||key==="caption"&&label==="نصوص المنشورات"||key==="content"&&label==="المحتوى")?.[0];
