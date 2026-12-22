// Controlla che ogni file usi a caricamento solo nomi già dichiarati (file in ordine)
import * as acorn from '/tmp/ac/node_modules/acorn/dist/acorn.mjs';
import * as walk from '/tmp/ac/node_modules/acorn-walk/dist/walk.mjs';
import fs from 'fs';
const files=process.argv.slice(2);
const declared=new Set(),problems=[];
const decls=f=>{const ast=acorn.parse(fs.readFileSync(f,'utf8'),{ecmaVersion:'latest'});return ast};
// pass 1: names per file
const perFile=files.map(f=>{const ast=decls(f);const fn=new Set(),lex=[];for(const st of ast.body){if(st.type==='FunctionDeclaration')fn.add(st.id.name);if(st.type==='VariableDeclaration')for(const d of st.declarations){walk.simple(d.id,{Identifier(n){lex.push(n.name)}},null)}}return {f,ast,fn,lex}});
const all=new Set(perFile.flatMap(p=>[...p.fn,...p.lex]));
const known=new Set();
for(const p of perFile){
  p.fn.forEach(n=>known.add(n));
  for(const st of p.ast.body){
    if(st.type==='FunctionDeclaration'){continue}
    // identificatori usati subito (non dentro funzioni)
    const used=[];
    walk.recursive(st,null,{Function(){}, ArrowFunctionExpression(){}, FunctionExpression(){}, Identifier(n){used.push(n.name)}, MemberExpression(n,s,c){c(n.object);if(n.computed)c(n.property)}, Property(n,s,c){if(n.computed)c(n.key);c(n.value)}});
    for(const u of used){if(all.has(u)&&!known.has(u))problems.push(`${p.f}: ${u} usato prima di essere dichiarato`)}
    if(st.type==='VariableDeclaration')for(const d of st.declarations)walk.simple(d.id,{Identifier(n){known.add(n.name)}},null);
  }
}
// nomi dichiarati due volte (in file diversi il secondo cancella il primo senza errori)
const seen=new Map();
for(const p of perFile)for(const n of [...p.fn,...p.lex]){if(seen.has(n)&&seen.get(n)!==p.f)problems.push(`"${n}" dichiarato sia in ${seen.get(n)} sia in ${p.f}`);else seen.set(n,p.f)}
// nomi globali pericolosi
const bad=['top','window','document','location','self','name','status','close','open','print','stop','focus','blur','find','alert','confirm','prompt','history','event','parent','frames','length','origin','scroll','navigator','external','screen'];
for(const p of perFile){for(const n of [...p.fn,...p.lex])if(bad.includes(n))problems.push(`${p.f}: nome globale rischioso "${n}"`)}
console.log(problems.length?problems.join('\n'):'tutto ok');
