// Repro: with the browser's default autoplay policy, ending turn 1 can blank the app.
const { chromium } = require('playwright');
(async()=>{ const b=await chromium.launch(); const p=await b.newPage({viewport:{width:1440,height:900}});
p.on('pageerror',e=>console.log('PAGEERR',e.message));
await p.goto('http://localhost:4173'); await p.getByText('PLAY AS USA').click(); await p.getByText('Skip Tutorial').click(); await p.waitForTimeout(1500);
for(let i=1;i<=3;i++){ const c=p.getByRole('button',{name:'Continue'}); if(await c.count()) await c.first().click(); await p.locator('.end-turn-btn').click({timeout:3000}).catch(e=>console.log('click failed')); await p.waitForTimeout(800); const n=await p.evaluate(()=>document.querySelector('#root').children.length); console.log('after end turn',i,'root children',n); if(!n){await p.screenshot({path:__dirname+'/baseline/50-crash-blank.png'});break;} }
await b.close(); })();
