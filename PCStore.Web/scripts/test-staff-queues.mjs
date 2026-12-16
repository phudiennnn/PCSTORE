// Run with Node 20+ and installed Web dependencies:
// node --experimental-vm-modules scripts/test-staff-queues.mjs
// The component and its event handlers are real; hooks and services are mocked.
// No browser, database, real credentials, or network access is used.
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { transformWithOxc } from 'vite';

const path = fileURLToPath(new URL('../src/components/StaffPanel.jsx', import.meta.url));
const {code} = await transformWithOxc(fs.readFileSync(path,'utf8'),path);
const icons = 'Package Users Headphones Loader2 X Printer Eye CheckCircle2 ClipboardList Truck Cpu FolderTree Search CircleCheck Wallet'.split(' ');
const allow = (module,action)=>({module,action,isAllowed:true});
const order = (id,orderCode,status)=>({id,orderCode,status,totalAmount:10,items:[]});
const sameDeps = (a,b) => a && b && a.length===b.length && a.every((x,i)=>Object.is(x,b[i]));
const jsx = (type,props) => ({type,props});
const flatten = x => x==null || x===false ? '' : Array.isArray(x) ? x.map(flatten).join(' ') : typeof x === 'object' ? flatten(x.props?.children) : String(x);
const find = (x,predicate) => {
  if (x==null || typeof x!=='object') return;
  if (Array.isArray(x)) return x.map(y=>find(y,predicate)).find(Boolean);
  if (predicate(x)) return x;
  return find(x.props?.children,predicate);
};

const setup = async (...permissions) => {
  const slots=[], effects=[], calls=[], connects=[], confirms=[];
  let cursor=0, view;
  const req = (store, status, params) => new Promise((resolve,reject)=>store.push({status,params,resolve,reject}));
  const react = {
    useState(initial) {
      const i=cursor++;
      const ref=slots[i] ??= {value:typeof initial==='function'?initial():initial};
      return [ref.value, value=> { ref.value=typeof value==='function'?value(ref.value):value; }];
    },
    useRef(value) {const i=cursor++; return slots[i] ??= {current:value};},
    useCallback(fn,deps) {
      const i=cursor++;
      if(!sameDeps(slots[i]?.deps,deps)) slots[i]={fn,deps};
      return slots[i].fn;
    },
    useEffect(fn,deps) {
      const i=cursor++;
      const prev=slots[i];
      if(!sameDeps(prev?.deps,deps)) {
        slots[i]={deps};
        effects.push(()=>{prev?.cleanup?.();slots[i].cleanup=fn()});
      }
    },
  };
  const services={
    orderService: {
      getAllOrders: (status,params)=>req(calls,status,params),
      connectToNewOrderNotifications: async (...callbacks)=>(connects.push(callbacks),{stop:async()=>{}}),
      confirmOrder: id=>req(confirms,id),
    },
    staffService:{getSupportTickets:()=>req(calls,'support')},
    getApiErrorMessage:(error,fallback)=>error?.message || fallback,
  };
  const context=vm.createContext({queueMicrotask});
  const imports={
    react,
    'react/jsx-runtime': {jsx,jsxs:jsx,Fragment:'Fragment'},
    'lucide-react':Object.fromEntries(icons.map(x=>[x,x])),
    '../services/api':services,
    '../services/orderDelivery':{deliveryConfirmationLabels:{}},
  };
  for(const n of ['OrderDocumentPreview','CustomerLookup','StaffCompatibilityTool','WorkspaceLayout']) imports['./'+n]={default:n};
  const live = new vm.SourceTextModule(code,{context});
  await live.link(s=>{
    const values=imports[s];
    assert.ok(values,'unexpected import: '+s);
    return new vm.SyntheticModule(Object.keys(values),function(){for(const [n,v] of Object.entries(values)) this.setExport(n,v)},{context});
  });
  await live.evaluate();
  const StaffPanel=live.namespace.default;
  const render=()=>{
    cursor=0;
    view=StaffPanel({permissions});
    for(const run of effects.splice(0)) run();
    return view;
  };
  const turn = async () => { await new Promise(r=>setImmediate(r)); render(); await new Promise(r=>setImmediate(r)); return render(); };
  const select = async(tab) => {view.props.onTabChange(tab); return turn();};
  const text=()=>flatten(view);
  render(); await turn();
  return {calls,connects,confirms,select,turn,text, view:()=>view};
};

{
 const a=await setup(allow('pcbuilder','create'));
 assert.equal(a.view().props.tab,'compatibility');
 assert.equal(a.calls.length,0);
 const b=await setup();
 assert.equal(b.view().props.tab,'support');
 assert.equal(b.calls.length,1);
 assert.equal(b.calls[0].status,'support');
}
{
 const a=await setup(allow('orders','view'));
 const pending=a.calls[0];
 await a.select('warehouse');
 assert.equal(a.calls.length,2);
 assert.equal(a.calls[1].status,'Confirmed');
 a.calls[1].resolve([order(2,'SYN-WAREHOUSE','Confirmed')]);await a.turn();
 assert.match(a.text(),/SYN-WAREHOUSE/);
 pending.resolve([order(1,'SYN-PENDING','Pending')]);await a.turn();
 assert.match(a.text(),/SYN-WAREHOUSE/);
 assert.doesNotMatch(a.text(),/SYN-PENDING/);
 await a.select('delivery');
 a.calls.at(-1).reject(new Error('synthetic load failure'));await a.turn();
 assert.match(a.text(),/synthetic load failure/);
 assert.doesNotMatch(a.text(),/SYN-WAREHOUSE|SYN-PENDING/);
 const recovered=a.connects.at(-1)[2]();
 a.calls.at(-1).resolve([order(4,'SYN-RECOVERED','Shipping')]);
 await recovered;await a.turn();
 assert.match(a.text(),/SYN-RECOVERED/);
 assert.doesNotMatch(a.text(),/synthetic load failure/);
}
{
 const a=await setup(allow('orders','view'),allow('cod','update'));
 a.view().props.onReload();
 await a.turn();
 assert.equal(a.calls.length,2);
 a.calls[1].resolve([order(11,'SYN-LATEST','Pending')]);await a.turn();
 a.calls[0].reject(new Error('synthetic stale failure'));await a.turn();
 assert.match(a.text(),/SYN-LATEST/);
 assert.doesNotMatch(a.text(),/synthetic stale failure/);
 const push=a.connects[0][2]();
 await a.turn();
 const delayedPush=a.calls.at(-1);
 await a.select('cod');
 const cod=a.calls.at(-1);
 assert.equal(cod.status,'Completed');
 assert.equal(cod.params.pendingCod,true);
 cod.resolve([order(44,'SYN-COD','Completed')]);await a.turn();
 delayedPush.resolve([order(55,'SYN-REALTIME','Pending')]);await push; await a.turn();
 assert.match(a.text(),/SYN-COD/);
 assert.doesNotMatch(a.text(),/SYN-REALTIME/);
}
{
 const a=await setup(allow('orders','view'),allow('orders','update'));
 a.calls[0].resolve([order(1,'SYN-CONFIRM-START','Pending')]);await a.turn();
 const button=find(a.view(),x=>x.type==='button'&&flatten(x).includes('Xác nhận đơn'));
 assert.ok(button, 'normal confirm-order control was rendered');
 const completing=button.props.onClick();
 assert.equal(a.confirms[0].status,1);
 await a.select('warehouse');
 a.calls.at(-1).resolve([order(2,'SYN-CONFIRMED-OTHER','Confirmed')]);await a.turn();
 a.confirms[0].resolve({});await a.turn();
 assert.equal(a.calls.at(-1).status,'Pending');
 a.calls.at(-1).resolve([order(3,'SYN-CONFIRM-FRESH','Pending')]);
 await completing;await a.turn();
 assert.match(a.text(),/SYN-CONFIRMED-OTHER/);
 assert.doesNotMatch(a.text(),/SYN-CONFIRM-FRESH/);
}
console.log('PASS: allowed tab default; cross-tab response/failure/recovery; same-tab stale error; realtime and COD filter; post-confirmation refresh stays on origin queue');
