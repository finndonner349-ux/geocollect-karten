export type Bounds=[number,number,number,number];
export const boundsOverlap=(a:Bounds,b:Bounds)=>a[0]<=b[2]&&a[2]>=b[0]&&a[1]<=b[3]&&a[3]>=b[1];
export function idsInBounds([s,w,n,e]:Bounds,buckets:Record<string,number[]>):number[]{
 const result=new Set<number>();const step=.01;
 for(let y=Math.floor(s/step);y<=Math.floor(n/step);y++)for(let x=Math.floor(w/step);x<=Math.floor(e/step);x++)for(const id of buckets[`${y}:${x}`]??[])result.add(id);
 return [...result];
}
