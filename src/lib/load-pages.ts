/** Fetch all authorized rows without PostgREST's silent default row cap. Use stable ordering. */
export async function loadPages<T>(query:(from:number,to:number)=>PromiseLike<{data:T[]|null;error:{message:string}|null}>,size=500):Promise<{data:T[];error:{message:string}|null}>{
 const rows:T[]=[];
 for(let from=0;;from+=size){const r=await query(from,from+size-1);if(r.error)return {data:[],error:r.error};const batch=r.data||[];rows.push(...batch);if(batch.length<size)return {data:rows,error:null};}
}
