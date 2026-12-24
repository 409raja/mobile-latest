const fs = require('fs');
const ts = require('typescript');
const vm = require('vm');
const assert = require('node:assert/strict');
const source = fs.readFileSync('src/components/WorkflowScrollView.tsx', 'utf8');
function mount(platform, viewportBottom, fieldBottom) {
 const refs=[], effects=[], listeners={}, moves=[], padding=[];
 const react={createContext:()=>({Provider:'Provider'}),useContext:()=>{},useRef:v=>{const ref={current:v};refs.push(ref);return ref;},useState:()=>[0,v=>padding.push(v)],useEffect:fn=>effects.push(fn)};
 const jsx={jsx:(type,props)=>({type,props}),jsxs:(type,props)=>({type,props})};
 const rn={Platform:{OS:platform},ScrollView:'ScrollView',View:'View',Keyboard:{addListener:(name,fn)=>{listeners[name]=fn;return {remove:()=>delete listeners[name]};}}};
 const sandbox={exports:{},require:name=>name==='react'?react:name==='react-native'?rn:jsx,requestAnimationFrame:fn=>fn()};
 vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText,sandbox);
 const tree=sandbox.exports.WorkflowScrollView({children:'form'});
 refs[0].current={scrollTo:move=>moves.push(move)};
 refs[1].current={measureInWindow:fn=>fn(0,100,390,viewportBottom-100)};
 const field={measureInWindow:fn=>fn(0,fieldBottom-100,360,100)};
 const cleanup=effects.map(fn=>fn());
 tree.props.value(field);
 return {listeners,moves,padding,cleanup,tree};
}
let test=mount('android',900,840);test.moves.length=0;
test.listeners.keyboardDidShow({endCoordinates:{screenY:550}});
assert.equal(test.padding.at(-1),350);assert.equal(test.moves.at(-1).y,306);
test.listeners.keyboardDidHide();assert.equal(test.padding.at(-1),0);
test.cleanup.forEach(fn=>fn?.());assert.deepEqual(Object.keys(test.listeners),[]);
test=mount('android',550,500);test.moves.length=0;test.listeners.keyboardDidShow({endCoordinates:{screenY:550}});
assert.equal(test.padding.at(-1),0);assert.equal(test.moves.length,0);
test=mount('web',900,840);assert.equal(Object.keys(test.listeners).length,0);assert.equal(test.moves.length,0);
console.log('PASS: keyboard overlay reveals field; resized viewport adds no duplicate space; hide/cleanup; web unchanged.');
