import {useState} from 'react';
import {Panel} from '../visual/Visual';
import {CreatorCommerce} from "../decision/Commerce";
import {CreatorPortfolio} from "../decision/Portfolio";
import {OrganicCreatorEvidence} from './OrganicPage';
import { CreatorsReadModel } from "./ActionReadModels";
import { Disabled, type ActionProps } from "./ActionWorkspace";
import { CreatorDiscoveryPage } from "./CreatorDiscoveryPage";
export function CreatorsPage(props:ActionProps){const [find,setFind]=useState(false),{data,header}=props,id=data.base.library.brand.id,sample=Boolean(data.base.library.presentation);return <><CreatorPortfolio key={id} workspaceId={id} sample={sample} actions={<button className="button primary" data-find-creators onClick={()=>setFind(true)}>Find creators</button>}/>{find&&<Panel title="Find creators and review results" onClose={()=>setFind(false)}>{sample?<CreatorsReadModel library={data.base.library} model={data.base.library.presentation!}/>:<><CreatorDiscoveryPage {...props}/><CreatorCommerce workspaceId={id}/><OrganicCreatorEvidence workspaceId={id}/></>}</Panel>}</>;}
