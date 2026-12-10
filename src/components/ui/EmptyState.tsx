import {useContext} from 'react';
import {PresentationContext} from '../decision/Presentation';
import {CleanEmpty} from './PageTemplate';
export function EmptyState({title,description,action}:{title:string;description:string;action?:{label:string;onClick:()=>void}}) {
 const context=useContext(PresentationContext);
 return <CleanEmpty sentence={title+'.'} action={action?.onClick||`/?view=settings&section=data&brandId=${encodeURIComponent(context?.workspace||'')}`} label={action?.label||'Review data status'}/>;
}
