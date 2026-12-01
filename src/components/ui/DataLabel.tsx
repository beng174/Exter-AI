import {useContext,useEffect} from "react";
import {BasisContext} from "./BasisLegend";
import type { DataBasis } from "./value";
import "./DataLabel.css";
export function DataLabel({basis}:{basis?:DataBasis|null}) {basis=basis||"Unavailable";const context=useContext(BasisContext);useEffect(()=>{context?.register(basis!);},[context,basis]);if(context&&basis!=="Unavailable")return <span className={`basis-dot basis-${basis.toLowerCase()}`} role="img" aria-label={basis} title={basis}/>;return <span className={`ui-data-label ui-data-label-${basis.toLowerCase()}`}>{basis}</span>;}
