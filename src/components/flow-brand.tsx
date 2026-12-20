import Image from "next/image";
import "./flow-brand.css";

/** The application identity is independent of the original STC and iChem company marks. */
export default function FlowBrand({surface="light",iconOnly=false}:{surface?:"light"|"dark";iconOnly?:boolean}){
 return <div className={"flow-project-brand flow-project-brand--"+surface+(iconOnly?" flow-project-brand--icon":"")} dir="ltr" data-no-translate>
  <Image src="/stc-flow-mark.svg" alt={iconOnly?"STC Flow":""} width={44} height={44} className="flow-project-mark" unoptimized/>
  {!iconOnly&&<div className="flow-project-wordmark"><strong>STC <span>FLOW</span></strong><small>MARKETING WORKSPACE</small></div>}
 </div>;
}
