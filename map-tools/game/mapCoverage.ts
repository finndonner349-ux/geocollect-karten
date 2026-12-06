import {BREMEN_BOUNDS,within,type PackBounds} from './regionalPacks';
let bounds:PackBounds=BREMEN_BOUNDS;
export const getCoverage=()=>bounds;
export function setCoverage(value:PackBounds){bounds=value;}
export const inCoverage=(p:{latitude:number;longitude:number})=>within(p,bounds);
