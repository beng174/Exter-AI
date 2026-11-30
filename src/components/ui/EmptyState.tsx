import {useContext} from "react";
import {PresentationContext} from "../decision/Presentation";
import "./EmptyState.css";
export function EmptyState({title,description,action}:{title:string;description:string;action?:{label:string;onClick:()=>void}}) {
  const context=useContext(PresentationContext);
  if(context)return <div className="ui-empty-line"><p>{title}. {description}</p>{action?<button onClick={action.onClick}>{action.label}</button>:<a href={`/?view=data&brandId=${encodeURIComponent(context.workspace)}#source-watchlist`}>Review sources</a>}</div>;
  return <div className="ui-empty-state"><h3>{title}</h3><p>{description}</p>{action&&<button onClick={action.onClick}>{action.label}</button>}</div>;
}
