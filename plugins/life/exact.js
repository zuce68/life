'use strict';
// A single flat dictionary. The receiver can read the legend directly.
const LifeExact = (() => {
  const size = s => new TextEncoder().encode(s).length;
  const header = 'Expand @n literally:\n';
  function expand(packet) {
    if (!packet.startsWith(header)) return packet;
    const stop = packet.indexOf('\n\n');
    if (stop < 0 || size(packet)>16384) throw Error('Invalid LIFE dictionary.');
    const entries = packet.slice(header.length,stop).split('\n').map((line,i)=>{
      const key = '@'+(i+1)+'=';
      if (!line.startsWith(key) || i>=6) throw Error('Invalid LIFE entry.');
      return line.slice(key.length);
    });
    let total = size(packet);
    return packet.slice(stop+2).replace(/@(\d+)/g,(_,n)=>{
      const value = entries[Number(n)-1];
      if (!value || (total+=size(value))>65536) throw Error('Invalid LIFE reference.');
      return value;
    });
  }
  function pack(input) {
    if (input.startsWith(header)) throw Error('Reserved LIFE dictionary header.');
    if (size(input)>16384 || /@\d/.test(input)) return input;
    const entries=[];
    let body=input, best=input;
    for (let id=1; id<=6; id++) {
      const counts=new Map();
      for (const line of body.split(/[\r\n]/)) {
        const words=[...line.matchAll(/\S+/gu)];
        for (let i=0;i<words.length;i++) {
          const start=words[i].index;
          for (let j=i;j<Math.min(i+32,words.length);j++) {
            const end=words[j].index+words[j][0].length;
            if (end-start>300) break;
            const phrase=line.slice(start,end);
            if (/@\d/.test(phrase)) break;
            if (phrase.length>=16 && j-i>=3) counts.set(phrase,(counts.get(phrase)||0)+1);
          }
        }
      }
      const top=[...counts].filter(([,n])=>n>1)
        .map(([s,n])=>[s,(n-1)*(s.length-2)-5]).sort((a,b)=>b[1]-a[1]).slice(0,40);
      let winner;
      for (const [phrase] of top) {
        const next=body.split(phrase).join('@'+id);
        const row='@'+id+'='+phrase;
        const packet=header+[...entries,row].join('\n')+'\n\n'+next;
        if (size(packet)+12<size(best) && expand(packet)===input) {
          best=packet;
          winner={next,row};
        }
      }
      if (!winner) break;
      entries.push(winner.row);
      body=winner.next;
    }
    return best;
  }
  return {pack,expand};
})();
if (typeof module!=='undefined') module.exports=LifeExact;
