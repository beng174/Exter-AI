import {CleanEmpty} from "./PageTemplate";
import {Help,Panel} from '../visual/DetailPanel';
import {useState} from 'react';
import {useSecondarySection} from "../decision/Presentation";
import {BasisSection} from "./BasisLegend";
import { BrandText } from "./BrandIdentity";
import type { ReactNode } from "react";
import { MetaLine, hasCompleteMeta, type MetaLineProps } from "./MetaLine";
import { Unavailable, type UnavailableProps } from "./Unavailable";
import "./SectionCard.css";
export function SectionCard({title,help,children,meta,actions,empty,keepEmptyHelp=false,primary=false,basisLegend=true}:{title:string;help?:string;children?:ReactNode;meta?:MetaLineProps;actions?:ReactNode;empty?:UnavailableProps|false;keepEmptyHelp?:boolean;primary?:boolean;basisLegend?:boolean}) {
  const secondary=false,[expanded,setExpanded]=useState(false);
  if(empty)return <section className="ui-section-card ui-section-empty" aria-label={title}><header><div><h2><BrandText size={32}>{title}</BrandText></h2>{keepEmptyHelp&&help&&<Help text={help}/>}</div>{actions}</header><CleanEmpty hint={(empty.reason||" ").split(/(?<=[.!?])\s/).slice(1).join(" ")||undefined} sentence={(empty.reason||"No data is available yet.").split(/(?<=[.!?])\s/)[0]} action={empty.action?.onClick||empty.href} label={empty.action?.label||empty.linkLabel||"Review data status"}/></section>;
  return <section className={`ui-section-card ${primary?"vf-primary":""}`} aria-label={title}><header><div><h2><BrandText size={32}>{title}</BrandText></h2>{help&&<Help text={help}/>}</div>{actions}</header><BasisSection showLegend={basisLegend}>{secondary?<><button className="text-button" onClick={()=>setExpanded(true)}>Show details</button>{expanded&&<Panel title={title} onClose={()=>setExpanded(false)}><BrandText>{children}</BrandText></Panel>}</>:<div><BrandText>{children}</BrandText></div>}</BasisSection>{hasCompleteMeta(meta)&&<footer><MetaLine {...meta}/></footer>}</section>;
}
