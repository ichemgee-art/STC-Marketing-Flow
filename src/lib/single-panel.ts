/** A page-level panel should have one visible owner even if mounted twice.
 * A departing owner hands the panel to the next mounted instance.
 * No DOM mutation, polling or state shared between users' browsers. */
export function createSinglePanel(){
 const owners=new Set<symbol>(),listeners=new Set<()=>void>();
 const notify=()=>{for(const listener of [...listeners])listener();};
 return {
  getSnapshot:()=>owners.values().next().value as symbol|undefined,
  subscribe:(listener:()=>void)=>{listeners.add(listener);return ()=>{listeners.delete(listener);};},
  register:(owner:symbol)=>{owners.add(owner);notify();return ()=>{owners.delete(owner);notify();};}
 };
}
export function uniquePanelItems<T extends {id:string}>(items:readonly T[]):T[]{const seen=new Set<string>();return items.filter(item=>{if(seen.has(item.id))return false;seen.add(item.id);return true;});}
