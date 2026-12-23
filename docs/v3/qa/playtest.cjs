const { chromium } = require('playwright');
const D=__dirname+'/baseline/';
(async()=>{
const b=await chromium.launch(process.env.AUDIO?{args:['--autoplay-policy=no-user-gesture-required']}:undefined); const p=await b.newPage({viewport:{width:1440,height:900}});
const errs=[]; let turn=0;
p.on('console',m=>{if(m.type()==='error'||(m.type()==='warning'&&!/AudioContext/.test(m.text())))errs.push(`[t${turn}] ${m.type()}: ${m.text().slice(0,300)}`)});
p.on('pageerror',e=>errs.push(`[t${turn}] PAGEERR ${e.message}`));
p.on('dialog',d=>{console.log('DIALOG',d.message());d.dismiss()});
const shot=n=>p.screenshot({path:D+n+'.png'});
const text=(s)=>p.evaluate(s=>{const e=document.querySelector(s);return e?e.innerText.replace(/\n+/g,' / '):null},s);
const click=async(loc,label)=>{try{await loc.first().click({timeout:1500});return true}catch(e){console.log(`CLICKFAIL t${turn} ${label}: ${e.message.split('\n').filter(l=>/intercepts|not visible|not stable|disabled|waiting/.test(l)).slice(0,2).join(' | ')}`);return false}};
const seen={};
async function clearPopups(tag){
 for(let i=0;i<8;i++){
  await p.waitForTimeout(350);
  const sels=[['.achievement-popup','.achievement-popup'],['.environmental-popup','.environmental-popup'],['.discovery-popup','.discovery-popup'],['.combat-modal-overlay','.combat-modal-overlay .dismiss-btn'],['.nuclear-overlay','.nuclear-choices button >> nth=1'],['.crisis-overlay','.crisis-confirm'],['.leader-reactions-overlay, .dismiss-btn','.dismiss-btn'],['.popup-overlay','.popup-overlay .popup-btn']];
  let did=false;
  for(const [s,c] of sels){ if(await p.locator(s).first().isVisible().catch(()=>false)){
    const t=await text(s.split(',')[0])||await text('.dismiss-btn'); const k=s.split(/[ ,]/)[0];
    seen[k]=(seen[k]||0)+1; console.log(`POPUP t${turn} ${k}: ${(t||'').slice(0,280)}`);
    if(seen[k]<=2 && !(k==='.crisis-overlay'&&seen[k]>2)) await shot(`popup-${k.replace('.','')}-${seen[k]}`);
    if(k==='.crisis-overlay'){ await click(p.locator('.crisis-choice').nth(0),'choice'); await click(p.locator(c),c); await p.waitForTimeout(1900); } else await click(p.locator(c),c); did=true; break; }}
  if(!did) return;
 }
 console.log('popup loop did not end', tag);
}
await p.goto('http://localhost:4173'); await p.waitForTimeout(1500);
await click(p.getByText('PLAY AS USA'),'usa'); await p.waitForTimeout(800);
for(let i=0;i<8;i++){ console.log('TUT',await text('.tutorial-modal')); if(i===3) await shot('02-tutorial'); const n=p.locator('.tutorial-btn.primary'); if(!await n.count())break; await n.click(); await p.waitForTimeout(150); }
await p.waitForTimeout(1000); await shot('03-leader-greeting'); await clearPopups('greet');
await shot('04-main-2d');
const zonePos={Barents:[840,475],GIUK:[772,275],Alaska:[569,545],Kara:[840,545],Pole:[705,468]};
const clickZone=async n=>{ if(await p.locator('.close-action-bar').count()) await p.locator('.close-action-bar').dispatchEvent('click'); await p.waitForTimeout(300); await p.mouse.click(...zonePos[n]); };
await clickZone('Barents'); await p.waitForTimeout(600); await shot('05-zone-selected'); console.log('ZONEBAR',await text('.top-action-bar'));
await clickZone('GIUK'); await p.waitForTimeout(600); console.log('ZONEBAR2',await text('.top-action-bar')); await shot('06-zone-unclaimed');
// zone actions
const za=await p.locator('.zone-actions button').allInnerTexts(); console.log('ZONEACTIONS',za);
if(za.length){ await click(p.locator('.zone-actions button'),'zoneaction'); await p.waitForTimeout(600); await shot('07-after-zone-action'); console.log('EVENTS',await text('.right-panel'), 'ZONEBAR',await text('.top-action-bar')); }
await click(p.locator('.close-action-bar'),'close bar'); if(await p.locator('.close-action-bar').count()) await p.locator('.close-action-bar').dispatchEvent('click');
// action categories
for(const c of ['diplomatic','economic','military','covert']){ await click(p.locator('.category-tab',{hasText:new RegExp(c,'i')}),c); console.log('CAT',c,await text('.action-list')); }
await click(p.locator('.category-tab',{hasText:/diplomatic/i}),'dip'); await click(p.locator('.action-item'),'item'); await shot('08-action-config');
if(await p.locator('.faction-buttons .faction-btn').count()) await click(p.locator('.faction-buttons .faction-btn'),'target');
console.log('CONFIG',await text('.action-config'));
await shot('08b-action-config'); await click(p.locator('.execute-btn'),'execute'); await p.waitForTimeout(900); console.log('AFTER EXEC',await text('.right-panel')); await shot('09-after-exec'); await clearPopups('exec');
// side panels
for(const [n,sel] of [['reputation','.left-panel >> text=Reputation'],['objective','.left-panel >> text=Objective'],['economy','.left-panel >> text=Economy >> nth=1'],['tech','.left-panel >> text=Technology']]){
 await clearPopups(n); await click(p.locator(sel),n); await p.waitForTimeout(500); await shot('10-panel-'+n); console.log('PANEL',n,(await text('.panel-modal')||'NOT OPEN').slice(0,900));
 if(n==='tech'){ const t=p.locator('.panel-modal button',{hasText:/research|start/i}); if(await t.count()) await click(t,'research'); else await click(p.locator('.panel-modal [class*=tech-card], .panel-modal [class*=tech-item], .panel-modal [class*=node]'),'techcard'); await p.waitForTimeout(400); await shot('10b-tech-clicked'); console.log('TECHAFTER',(await text('.panel-modal')||'').slice(0,500), await p.locator('.panel-modal button').allInnerTexts()); const s=p.locator('.panel-modal button',{hasText:/start|research/i}); if(await s.count()) await click(s,'start research'); }
 if(n==='economy'){ console.log('ECOBTNS',await p.locator('.panel-modal button').allInnerTexts()); }
 const xs=p.locator('.panel-modal button').filter({hasText:/^\s*[x×✕]\s*$/}); if(await xs.count()) await click(xs,'close '+n); if(await p.locator('.modal-overlay').count()) console.log('panel still open',n);
}
// leader diplomacy
await click(p.locator('.left-panel >> text=CHINA >> nth=-1'),'diplo leader'); await p.waitForTimeout(800); await shot('11-leader-dialog'); await clearPopups('diplo');
// AI guide + advisor
await click(p.locator('.ai-guide-button'),'guide'); await p.waitForTimeout(500); await shot('12-ai-guide'); console.log('GUIDE',(await p.evaluate(()=>document.body.innerText)).slice(-500)); await p.reload===0; 
{const x=p.locator('[class*=guide] button').filter({hasText:/^\s*[x×✕]\s*$|close/i}); if(await x.count()) await click(x,'close guide'); else console.log('no guide close')}
// military
await click(p.locator('.panel-tab',{hasText:'Military'}),'miltab'); console.log('MIL',await text('.military-panel')); await shot('13-military');
await click(p.locator('.build-btn'),'build'); await p.waitForTimeout(300); await shot('14-build-menu'); console.log('BUILD',await text('.build-menu')); await click(p.locator('.build-option:not(.disabled)'),'buildopt'); console.log('MIL after build',await text('.military-panel'));
// build in own zone, then select units with no zone and pick an enemy zone
await clickZone('Alaska'); await p.waitForTimeout(400); await click(p.locator('.build-btn'),'build'); await p.waitForTimeout(300); await shot('14-build-menu'); console.log('BUILD',await text('.build-menu')); await click(p.locator('.build-option:not(.disabled)'),'buildopt');
if(await p.locator('.close-action-bar').count()) await p.locator('.close-action-bar').dispatchEvent('click'); await p.waitForTimeout(400);
await click(p.locator('.unit-card').nth(0),'unit0'); await click(p.locator('.unit-card').nth(1),'unit1'); await click(p.locator('.unit-card').nth(2),'unit2');
await clickZone('Kara'); await p.waitForTimeout(600);
console.log('OPS',await p.locator('.operation-type').allInnerTexts()); await click(p.locator('.operation-type',{hasText:/strike/i}),'strike'); if(await p.locator('.military-panel .faction-btn').count()) await click(p.locator('.military-panel .faction-btn',{hasText:/russia/i}),'tgt'); await shot('15-operation-setup'); console.log('OPSUM',await text('.execute-section'));
await click(p.locator('.execute-operation-btn'),'execop'); await p.waitForTimeout(900); await shot('16-combat'); console.log('COMBAT',await text('.combat-result')); await clearPopups('combat');
if(await p.locator('.close-action-bar').count()) await p.locator('.close-action-bar').dispatchEvent('click');
// map modes
await click(p.locator('.map-mode-btn',{hasText:'3D'}),'3d'); await p.waitForTimeout(2500); await shot('17-map-3d');
const box=await p.locator('.map-container').boundingBox(); await p.mouse.click(box.x+box.width/2+80,box.y+box.height/2+40); await p.waitForTimeout(500); console.log('3D click zone', await text('.selected-zone-info')); await shot('17b-map-3d-click'); await clearPopups('3d');
await click(p.locator('.map-mode-btn',{hasText:'🌍'}),'world'); await p.waitForTimeout(3500); await shot('18-map-world'); await clearPopups('world');
await click(p.locator('.map-mode-btn',{hasText:'2D'}),'2d'); await click(p.locator('.panel-tab',{hasText:'Actions'}),'acttab');
// play turns
for(let i=0;i<22;i++){
 if(!await p.locator('.end-turn-btn').count()) break;
 turn=i+1; await clearPopups('pre');
 // one action per turn
 if(i%2===0){ const cat=['diplomatic','economic','military','covert'][(i/2)%4]; if(!await p.locator('.category-tab.active',{hasText:new RegExp(cat,'i')}).count()) await click(p.locator('.category-tab',{hasText:new RegExp(cat,'i')}),cat); if(await p.locator('.action-item').count()){ await click(p.locator('.action-item'),'item'); if(await p.locator('.action-config .faction-btn').count()) await click(p.locator('.action-config .faction-btn'),'t'); if(await p.locator('.execute-btn:not([disabled])').count()) await click(p.locator('.execute-btn'),'x'); } await clearPopups('act'); }
 if(!await click(p.locator('.end-turn-btn'),'endturn')) { await shot('stuck-t'+turn); await clearPopups('stuck'); continue; }
 await p.waitForTimeout(700); 
 if(!await p.locator('#root > *').count()){console.log('BLANK SCREEN after end turn',turn); await shot('crash-blank-t'+turn); break;}
 console.log('TURN',turn,await text('.header-status'),'||',(await text('.right-panel')||'').split('Recent Events')[1]?.slice(0,300));
 await clearPopups('post');
 if([3,8,14].includes(turn)) await shot('20-turn-'+turn);
}
await p.waitForTimeout(1000); await shot('30-end'); console.log('END',(await p.evaluate(()=>document.body.innerText)).replace(/\n+/g,' / ').slice(0,2500));
await p.screenshot({path:D+'31-end-full.png',fullPage:true});
await p.setViewportSize({width:390,height:844}); await p.waitForTimeout(800); await shot('40-phone-end'); const q=await b.newPage({viewport:{width:390,height:844},hasTouch:true}); q.on('pageerror',e=>errs.push('[phone] PAGEERR '+e.message)); await q.goto('http://localhost:4173'); await q.waitForTimeout(1500); await q.screenshot({path:D+'41-phone-faction.png'}); await q.getByText('PLAY AS USA').click(); await q.waitForTimeout(800); await q.screenshot({path:D+'42-phone-tutorial.png'}); const sk=q.getByText('Skip Tutorial'); if(await sk.count()) await sk.click(); await q.waitForTimeout(3500); await q.screenshot({path:D+'43-phone-main.png'}); console.log('PHONE',JSON.stringify(await q.evaluate(()=>({sw:document.documentElement.scrollWidth,sh:document.documentElement.scrollHeight,map:document.querySelector('.map-container')?.getBoundingClientRect(),end:document.querySelector('.end-turn-btn')?.getBoundingClientRect()}))));
console.log('SEEN',JSON.stringify(seen)); console.log('ERRORS',errs.length); console.log([...new Set(errs)].slice(0,40).join('\n'));
await b.close();
})();
