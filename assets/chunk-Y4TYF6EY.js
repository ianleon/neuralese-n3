var v={P:"Peer coordination",L:"Lead assignment",R:"Worker result to lead",X:"Worker escalation to lead"},y={V:"Verified",C:"Claimed",M:"Missing",S:"Stale",U:"Unknown"},l=[["a","Action requested or reported"],["o","Object or exact target"],["d","Decision or outcome"],["c","Constraints"],["p","Permission ceiling"],["f","Evidence reference and revision"],["i","Condition and resulting action"],["x","Escalation and owner"],["n","Next owner"],["w","Rationale"]],k=l.slice(0,5);function x(e){let n=e.replace(/\r\n/g,`
`).replace(/\n$/,"").split(`
`),t=/^N3 ([PLRX])([VCMSU])$/.exec(n[0]);if(!t)throw new Error("Line 1 must be N3 followed by one route code and one evidence code.");let i=new Map,a=-1;for(let[r,d]of n.slice(1).entries()){let o=r+2,s=/^([a-z]) ([^\r\n\u0000-\u001f\u007f\u0085\u2028\u2029]+)$/.exec(d);if(!s||!s[2].trim())throw new Error(`Line ${o} must be a lowercase tag and a nonblank single-line value.`);let c=l.findIndex(([w])=>w===s[1]);if(c===-1)throw new Error(`Line ${o} has an unknown tag: ${s[1]}.`);let[p]=l[c];if(i.has(p))throw new Error(`Line ${o} repeats field ${p}.`);if(c<=a)throw new Error(`Line ${o} puts field ${p} out of order.`);i.set(p,s[2]),a=c}for(let[r]of k)if(!i.has(r))throw new Error(`Missing required field ${r}.`);return{route:{code:t[1],label:v[t[1]]},evidence:{code:t[2],label:y[t[2]]},fields:Array.from(i,([r,d])=>({tag:r,label:l.find(([o])=>o===r)[1],value:d}))}}function E(e){if(!e||typeof e!="object"||Array.isArray(e))throw new Error("A separate event envelope is required.");let n=e,{id:t,sender:i,receiver:a,timestamp:r}=n;if(!f(t)||!f(i)||!f(a))throw new Error("The event envelope needs an ID, sender, and receiver using lowercase trace identifiers.");if(typeof r!="string"||!b(r))throw new Error("The event envelope needs a valid UTC timestamp (YYYY-MM-DDTHH:mm:ssZ).");return{id:t,sender:i,receiver:a,timestamp:r}}function f(e){return typeof e=="string"&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(e)}function b(e){if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(e))return!1;let n=new Date(e);return!Number.isNaN(n.valueOf())&&n.toISOString().replace(".000Z","Z")===e}function T(e,n){let t=E(e);if(typeof n!="string")throw new Error("The N3 payload must be plain text.");return{envelope:t,wire:n,...x(n)}}function u(e,n){let t=new Set(e);if(t.size!==e.length)throw new Error("The trace has duplicate agent IDs.");let i=new Set;return n.map(({envelope:a,wire:r})=>{let d=T(a,r),{id:o,sender:s,receiver:c}=d.envelope;if(i.has(o))throw new Error(`Duplicate event ID: ${o}.`);if(!t.has(s)||!t.has(c))throw new Error(`Event ${o} refers to an unknown agent.`);return i.add(o),d})}var g=[{id:"bench",name:"Bench",role:"Lead",mark:"B",x:-51,y:-105},{id:"fold",name:"Fold",role:"Pattern worker",mark:"F",x:91,y:-20},{id:"gauge",name:"Gauge",role:"Fit reviewer",mark:"G",x:30,y:111},{id:"spool",name:"Spool",role:"Materials peer",mark:"S",x:-104,y:14}],$=[{envelope:{id:"01",sender:"bench",receiver:"fold",timestamp:"2042-06-07T09:10:00Z"},wire:`N3 LV
a draft
o paper lantern pattern
d make a dry-fit template
c keep the original pattern unchanged
p may mark the paper copy only
f pattern@2
n Fold`},{envelope:{id:"02",sender:"fold",receiver:"gauge",timestamp:"2042-06-07T09:14:00Z"},wire:`N3 PC
a compare
o paper lantern seam
d check the claimed overlap
c do not glue or trim the template
p may inspect the dry fit only
f template@1
i if the seam slips, report the gap`},{envelope:{id:"03",sender:"gauge",receiver:"bench",timestamp:"2042-06-07T09:18:00Z"},wire:`N3 RV
a report
o paper lantern seam
d dry fit holds at the witness marks
c result applies to the paper copy only
p no approval to glue
f fit-note@1
w Both witness marks stayed aligned.`},{envelope:{id:"04",sender:"spool",receiver:"bench",timestamp:"2042-06-07T09:21:00Z"},wire:`N3 XM
a pause
o lantern hanging loop
d request the missing cord rating
c keep the lantern on the bench
p may ask the lead only
i resume only when the rating is confirmed
x Bench to supply the rating
n Bench`}],m=u(g.map(({id:e})=>e),$),h=e=>g.find(n=>n.id===e).name,L=({sender:e,receiver:n})=>`${h(e)} \u2192 ${h(n)}`;function R(e){return m.find(({envelope:n})=>n.sender===e)??m.find(({envelope:n})=>n.receiver===e)}export{g as a,m as b,h as c,L as d,R as e};
