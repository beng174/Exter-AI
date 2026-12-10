import {createContext,useContext,type ReactNode} from 'react';
import {PageTemplate,type PageKpi} from './PageTemplate';
export const PageHeaderContext=createContext<{eyebrow?:ReactNode;demo?:boolean;utility?:ReactNode;controls?:ReactNode;status?:ReactNode;title?:string;hide?:boolean}>({});
export function PageHeader({title,subtitle,actions,filters,metrics}:{title:string;decorateTitle?:boolean;titleBadges?:ReactNode;sampleWithTitle?:boolean;subtitle?:ReactNode;actions?:ReactNode;filters?:ReactNode;eyebrow?:ReactNode;metrics?:readonly PageKpi[]}) {
  const context=useContext(PageHeaderContext);
  if(context.hide)return null;
  return <PageTemplate title={context.title||title} subtitle={subtitle} controls={context.controls} status={context.status} sample={context.demo} metrics={metrics} actions={actions||filters?<>{actions}{filters}</>:null}/>;
}
