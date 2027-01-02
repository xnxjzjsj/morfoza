// Zrzut wszystkich póz do pliku: obroty kości
import fs from 'node:fs'
const R=new URL('../src/figures/',import.meta.url).href,{MOVES}=await import(R+'moves.js'),P=await import(R+'pose.js'),{BONES}=await import(R+'rig.js')
const out=[],names=[];for(const n in MOVES)for(let i=0;i<12;i++){const u=MOVES[n].loop?i/12:i/22;out.push(P.jointsAt(MOVES[n],u).M);names.push(n+'|'+u.toFixed(3))}
const f=new Float32Array(out.length*out[0].length);out.forEach((m,i)=>f.set(m,i*m.length));fs.writeFileSync('pozy.bin',Buffer.from(f.buffer));fs.writeFileSync('pozy.json',JSON.stringify({names,BONES}))
