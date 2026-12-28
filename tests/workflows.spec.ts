import {chordWays} from '../src/chords';
import {notesFor} from '../src/sound';

import {test,expect,Page} from '@playwright/test';

type Row = Record<string,any>;
async function mockBackend(page:Page, opts:{authorized?:boolean;loginError?:boolean;failLoad?:boolean}={}){
 const store:Record<string,Row[]>={songs:[],song_versions:[],programs:[],program_songs:[],song_notes:[]}; let next=1; const calls:Row[]=[];
 await page.route('https://example.supabase.co/**',async route=>{
  const req=route.request(),url=new URL(req.url());const path=url.pathname; const json=(data:any,status=200)=>route.fulfill({status,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify(data)});
  if(req.method()==='OPTIONS')return route.fulfill({status:204,headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'}});
  if(path.endsWith('/token')){if(opts.loginError)return json({msg:'Invalid login credentials'},400);const enc=(x:any)=>Buffer.from(JSON.stringify(x)).toString('base64url');const token=enc({alg:'none',typ:'JWT'})+'.'+enc({sub:'test-user',role:'authenticated',exp:2051222400})+'.sig';return json({access_token:token,refresh_token:'refresh',token_type:'bearer',expires_in:3600,expires_at:2051222400,user:{id:'test-user',aud:'authenticated',role:'authenticated',email:'band@example.com',app_metadata:{},user_metadata:{},created_at:'2025-01-01T00:00:00Z'}})}
  if(path.endsWith('/logout'))return json({});
  if(path.endsWith('/user'))return json({id:'test-user',aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{}});
  if(path.includes('/rpc/')){const name=path.split('/').pop()!,p=req.postDataJSON();calls.push({name,p});if(name==='is_band_member')return json(opts.authorized!==false);if(name==='get_band_snapshot'){if(opts.failLoad)return json({message:'Database unavailable'},400);return json(store)}
   if(name==='save_song_notes'){
     const row = store.song_notes.find(n => n.song_id === p.p_song_id && n.instrument === p.p_instrument);
     if ((row?.revision ?? 0) !== p.p_revision) return json({message:'CONFLICT: notes changed'},409);
     const update = {song_id:p.p_song_id, instrument:p.p_instrument, notes:p.p_notes, revision:p.p_revision+1};
     if (row) Object.assign(row,update);
     else store.song_notes.push(update);
     return json(null);
   }
   if(name==='save_song'){let s=store.songs.find(x=>x.id===p.p_id);if(s&&s.revision!==p.p_revision)return json({message:'CONFLICT: song changed'},409);if(!s){s={id:'s'+next++,revision:0};store.songs.push(s)} Object.assign(s,{title:p.p_title,artist:p.p_artist,original_key:p.p_original_key,tempo:p.p_tempo,links:p.p_links ?? s.links ?? [],revision:s.revision+1});let v=store.song_versions.find(x=>x.id===p.p_version_id);if(!v){v={id:'v'+next++,song_id:s.id,revision:0};store.song_versions.push(v)}Object.assign(v,{name:p.p_version_name,key:p.p_version_key,content:p.p_content,raw_import:p.p_raw_import,revision:v.revision+1});return json(s.id)}
   if(name==='save_program'){let x=store.programs.find(y=>y.id===p.p_id);if(x&&x.revision!==p.p_revision)return json({message:'CONFLICT: program changed'},409);if(!x){x={id:'p'+next++,revision:0};store.programs.push(x)}Object.assign(x,{title:p.p_title,starts_at:p.p_starts_at,location:p.p_location,notes:p.p_notes,revision:x.revision+1});store.program_songs=store.program_songs.filter(y=>y.program_id!==x!.id);p.p_songs.forEach((y:Row,i:number)=>store.program_songs.push({...y,id:'i'+next++,program_id:x!.id,position:i}));return json(x.id)}
   if(name==='delete_band_item'){const a=store[p.p_table],idx=a.findIndex(x=>x.id===p.p_id&&x.revision===p.p_revision);if(idx<0)return json(false);a.splice(idx,1);if(p.p_table==='songs')store.song_versions=store.song_versions.filter(x=>x.song_id!==p.p_id);if(p.p_table==='programs')store.program_songs=store.program_songs.filter(x=>x.program_id!==p.p_id);return json(true)}
   return json({message:'unknown rpc'},400);
  }
  const table=path.split('/').pop()!;if(store[table]){if(opts.failLoad)return json({message:'Database unavailable'},400);return json(store[table])}return json({message:'unknown path '+path},404);
 });
 return {store,calls};
}
async function login(page:Page){await page.goto('/');await page.getByLabel('Band email').fill('band@example.com');await page.getByLabel('Password').fill('test-password');await page.getByRole('button',{name:/Sign in to J Band/}).click()}
async function addSong(page:Page,title:string,content:string){await page.locator('nav').getByRole('button',{name:/Songs/}).click();await page.getByRole('button',{name:'Add song'}).click();await page.getByLabel('Song title').fill(title);await page.getByLabel('Paste lyrics & chords').fill(content);await page.getByRole('button',{name:/Format paste/}).click();await page.getByRole('button',{name:'Save song'}).click();await expect(page.getByText('Saved successfully')).toBeVisible()}

test('song create, search, edit, version, refresh persistence and confirmed deletion (mock)',async({page})=>{const {store,calls}=await mockBackend(page);await login(page);await expect(page.getByText('WELCOME BACK')).toBeVisible();await addSong(page,'Amazing Grace','[Verse 1]\nG   Em\nMy song');await expect(page.getByText('Amazing Grace')).toBeVisible();await page.getByPlaceholder(/Search songs/).fill('nothing');await expect(page.getByText('No songs found.')).toBeVisible();await page.getByPlaceholder(/Search songs/).fill('amazing');await page.getByRole('button',{name:'Edit Amazing Grace'}).click();await page.getByLabel('Artist').fill('John Newton');await page.getByRole('button',{name:'Save song'}).click();await expect(page.getByText(/John Newton/)).toBeVisible();expect(calls.filter(x=>x.name==='save_song')[1].p.p_revision).toBe(1);await page.reload();await expect(page.getByText('WELCOME BACK')).toBeVisible();await page.locator('nav').getByRole('button',{name:/Songs/}).click();await expect(page.getByText(/John Newton/)).toBeVisible();await page.getByRole('button',{name:'+ Add version'}).click();await page.getByLabel('Version name').fill('Acoustic');await page.getByLabel('Editable content').fill('D\nGrace');await page.getByRole('button',{name:'Save song'}).click();await expect(page.getByText(/Acoustic/)).toBeVisible();expect(store.song_versions).toHaveLength(2);page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Delete song'}).click();await expect(page.getByText('No songs found.')).toBeVisible();expect(store.songs).toHaveLength(0)});

test('program, reorder, save, reload, edit and reader font (mock)',async({page})=>{const {store,calls}=await mockBackend(page);await login(page);await addSong(page,'Song A','G\nFirst');await addSong(page,'Song B','C\nSecond');await page.locator('nav').getByRole('button',{name:/Programs/}).click();await page.getByRole('button',{name:'Add program'}).click();await page.getByLabel('Program name').fill('Fort Kochi');await page.getByLabel('Date & time (India)').fill('2026-12-05T18:00');const add=page.getByLabel('Add song');await add.selectOption('v2');await add.selectOption('v4');await page.locator('.setedit').nth(1).getByRole('button',{name:'↑'}).click();await page.getByRole('button',{name:'Save program'}).click();await expect(page.getByText('Fort Kochi')).toBeVisible();expect(calls.filter(x=>x.name==='save_program')[0].p.p_starts_at).toBe('2026-12-05T12:30:00.000Z');expect(store.program_songs.map(x=>x.song_id)).toEqual(['s3','s1']);await page.reload();await page.locator('nav').getByRole('button',{name:/Programs/}).click();await page.getByText('Fort Kochi').click();await expect(page.locator('.event').first()).toContainText('Song B');await page.getByRole('button',{name:'Edit program'}).click();await page.getByLabel('Location').fill('Fort Kochi');await page.getByRole('button',{name:'Save program'}).click();await page.getByText('Fort Kochi',{exact:true}).first().click();await page.getByRole('button',{name:/Start reading/}).click();await expect(page.locator('.reader h1')).toHaveText('Song B');await page.getByRole('button',{name:'A+'}).click();await expect(page.locator('.sheet')).toHaveCSS('font-size','20px');await page.getByRole('button',{name:'Next →'}).click();await expect(page.locator('.reader h1')).toHaveText('Song A');await page.reload();await page.getByRole('button',{name:'Settings'}).click();await expect(page.getByText('20px')).toBeVisible()});

test('login error and unauthorized account states (mock)',async({page})=>{await mockBackend(page,{loginError:true});await login(page);await expect(page.getByRole('alert')).toContainText('Invalid login credentials')});
test('unapproved account is denied (mock)',async({page})=>{await mockBackend(page,{authorized:false});await login(page);await expect(page.getByText('Access unavailable')).toBeVisible();await expect(page.getByText('WELCOME BACK')).toHaveCount(0)});
test('database failure is visible (mock)',async({page})=>{await mockBackend(page,{failLoad:true});await login(page);await expect(page.getByRole('alert')).toContainText('Database unavailable')});

test('stale song update is rejected and draft is retained (mock)',async({page})=>{const {store}=await mockBackend(page);await login(page);await addSong(page,'Original title','G\nWords');await page.getByRole('button',{name:'Edit Original title'}).click();await page.getByLabel('Song title').fill('Unsaved title');store.songs[0].revision++;await page.getByRole('button',{name:'Save song'}).click();await expect(page.getByRole('alert')).toContainText('CONFLICT');await expect(page.getByLabel('Song title')).toHaveValue('Unsaved title');expect(store.songs[0].title).toBe('Original title')});

test('calendar IST month, event date and reconnect refresh (mock)',async({browser})=>{const context=await browser.newContext({timezoneId:'America/Los_Angeles'});const page=await context.newPage();await page.clock.setFixedTime(new Date('2026-12-31T20:00:00Z'));const {store}=await mockBackend(page);await login(page);await page.locator('nav').getByRole('button',{name:/Calendar/}).click();await expect(page.getByText('January 2027')).toBeVisible();await page.getByRole('button',{name:'Create event on 2027-01-03'}).click();await page.getByLabel('Program name').fill('Worship');await page.getByLabel('Date & time (India)').fill('2027-01-03T00:15');await page.getByRole('button',{name:'Save program'}).click();expect(store.programs[0].starts_at).toBe('2027-01-02T18:45:00.000Z');await page.locator('nav').getByRole('button',{name:/Calendar/}).click();await expect(page.getByRole('button',{name:'Create event on 2027-01-03'})).toHaveClass(/has-event/);store.programs[0].title='Changed elsewhere';await page.evaluate(()=>window.dispatchEvent(new Event('online')));await expect(page.getByText('Changed elsewhere')).toBeVisible();await context.close()});

test('program deletion and unsaved-change confirmation (mock)',async({page})=>{const {store}=await mockBackend(page);await login(page);await page.locator('nav').getByRole('button',{name:/Programs/}).click();await page.getByRole('button',{name:'Add program'}).click();await page.getByLabel('Program name').fill('Practice');page.once('dialog',d=>d.dismiss());await page.locator('nav').getByRole('button',{name:/Songs/}).click();await expect(page.getByLabel('Program name')).toHaveValue('Practice');await page.getByRole('button',{name:'Save program'}).click();await page.getByText('Practice',{exact:true}).click();page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Delete',exact:true}).click();await expect(page.getByText('No programs yet.')).toBeVisible();expect(store.programs).toHaveLength(0)});

test('authenticated screens fit a small phone (mock)',async({page})=>{await page.setViewportSize({width:360,height:800});await mockBackend(page);await login(page);await addSong(page,'Responsive song','G     Em\nHello world');for(const label of ['Songs','Calendar','Programs','Home']){await page.locator('nav').getByRole('button',{name:new RegExp(label)}).click();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)}await page.getByRole('button',{name:'Settings'}).click();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)});

test('foreground refresh obtains a newer snapshot (mock)',async({page})=>{const {store,calls}=await mockBackend(page);await login(page);await addSong(page,'Before background','Em\nWords');store.songs[0].title='After background';const count=calls.filter(x=>x.name==='get_band_snapshot').length;await page.evaluate(()=>{Object.defineProperty(document,'visibilityState',{configurable:true,value:'visible'});document.dispatchEvent(new Event('visibilitychange'))});await expect(page.getByText('After background')).toBeVisible();expect(calls.filter(x=>x.name==='get_band_snapshot').length).toBeGreaterThan(count)});

for (const width of [360, 390, 1280]) test('reference links at ' + width, async ({page}, info) => {
  await page.setViewportSize({width, height: 900});
  const {store} = await mockBackend(page);
  await login(page);
  await addSong(page, 'Morning Light', 'Words');
  const button = (name: string) => page.getByRole('button', {name, exact: true});
  const box = page.getByLabel('Reference links');
  const alert = page.getByRole('alert');
  async function check(screen: string) {
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({path: info.outputPath(screen + '-' + width + '.png'), fullPage: true});
  }
  await button('Edit Morning Light').click();
  await box.fill('bad address');
  await box.press('Enter');
  await expect(alert).toContainText('web address');
  await box.fill('youtu.be/one');
  await button('Save song').click();
  await expect(alert).toContainText('before saving');
  await box.press('Enter');
  await box.fill('youtube.com/watch?v=two');
  await button('Add link').click();
  await check('editor');
  for (let i = 0; i < 8; i++) {
    await box.fill('example.com/' + i);
    await box.press('Enter');
  }
  await box.fill('example.com/extra');
  await button('Add link').click();
  await expect(alert).toContainText('10 links');
  await box.clear();
  for (let i = 0; i < 8; i++) await page.getByRole('button', {name: /^Remove/}).last().click();
  await button('Save song').click();
  await button('Edit Morning Light').click();
  await page.getByLabel('Artist').fill('J Band');
  await button('Save song').click();
  await expect(page.getByText(/J Band.*C/).first()).toBeVisible();
  expect(store.songs[0].links).toEqual(['https://youtu.be/one','https://youtube.com/watch?v=two']);
  const links = page.locator('.references a');
  await expect(links).toHaveText(['YouTube','YouTube 2']);
  await expect(links.first()).toHaveAttribute('target','_blank');
  await expect(links.first()).toHaveAttribute('rel','noopener noreferrer');
  await check('library');
  await page.getByRole('button',{name:/Original/}).click();
  await expect(page.locator('.line.lyrics').first()).toBeVisible();
  await expect(links).toHaveCount(0);
});

test('ambiguous lyric stays unchanged when transposing; explicit ChordPro chord transposes (mock)',async({page})=>{await mockBackend(page);await login(page);await addSong(page,'Ambiguous test','[G]Grace\nA\nഎന്റെ ഗാനം');await page.getByRole('button',{name:/Original · C/}).click();await expect(page.locator('.line.lyrics').filter({hasText:/^A$/})).toHaveText('A');await expect(page.locator('.line.chords').first()).toHaveText('G');await page.locator('.transpose').getByRole('button',{name:'+',exact:true}).click();await expect(page.locator('.line.lyrics').filter({hasText:/^A$/})).toHaveText('A');await expect(page.locator('.line.chords').first()).toHaveText('Ab');await expect(page.locator('.line.lyrics').filter({hasText:'എന്റെ ഗാനം'})).toBeVisible()});

for (const width of [360, 390, 1280]) test('Reader uses flats in F at ' + width, async ({page}) => {
  await page.setViewportSize({width, height: 850});
  const {store} = await mockBackend(page);
  await login(page);
  await page.locator('nav').getByRole('button', {name: /Songs/}).click();
  await page.getByRole('button', {name: 'Add song'}).click();
  await page.getByLabel('Song title').fill('Flat keys');
  await page.getByLabel('Original key').selectOption('G');
  await page.getByLabel('Version key').selectOption('G');
  const original = '| G | C | D | Em |';
  await page.getByLabel('Paste lyrics & chords').fill(original);
  await page.getByRole('button', {name: /Format paste/}).click();
  await page.getByRole('button', {name: 'Save song'}).click();
  await page.getByRole('button', {name: /Original.*G/}).click();
  const saved = structuredClone(store.song_versions);
  const controls = page.locator('.transpose');
  const down = controls.getByRole('button', {name: '\u2212'});
  await down.click();
  await down.click();
  await expect(controls.locator('strong')).toHaveText('F');
  await expect(page.locator('.line.chords')).toHaveText('| F | Bb | C | Dm |');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await controls.getByText('Reset').click();
  await expect(page.locator('.line.chords')).toHaveText(original);
  expect(store.song_versions).toEqual(saved);
  expect(store.songs[0].original_key).toBe('G');
});

for (const width of [360, 390, 1280]) test('Tap a chord at ' + width, async ({page}, info) => {
  await page.setViewportSize({width, height: 820});
  await page.addInitScript(() => {
    OscillatorNode.prototype.start = () => { document.body.dataset.played = 'yes'; };
  });
  await mockBackend(page);
  await login(page);
  const line = 'D/F#    Bm  x2';
  await addSong(page, 'Practice', line + '\nThese are words');
  await page.getByRole('button', {name: /Original.*C/}).click();
  const sheet = page.locator('.sheet');
  const panel = page.getByRole('dialog');
  const snap = (name: string) => page.screenshot({path: info.outputPath(name + '-' + width + '.png')});
  expect(await sheet.locator('.chords').textContent()).toBe(line);
  await expect(sheet.getByRole('button')).toHaveText(['D/F#','Bm']);
  await sheet.getByText('Bm', {exact:true}).click();
  await expect(panel).toContainText('Barre at fret 2');
  await snap('guitar');
  await page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);
  await sheet.getByText('D/F#', {exact:true}).click();
  await expect(panel.getByRole('heading')).toHaveText('D/F#');
  await panel.getByText('Piano').click();
  await expect(panel).toContainText('Middle C');
  await snap('piano');
  await panel.getByText('Bass').click();
  await expect(panel).toContainText('F# · E string · Fret 2');
  await snap('bass');
  await expect(page.locator('body')).not.toHaveAttribute('data-played','yes');
  await panel.getByText('Hear it').click();
  await expect(page.locator('body')).toHaveAttribute('data-played','yes');
  await panel.getByText('Close').click();
  await page.locator('.transpose').getByText('+', {exact:true}).click();
  await sheet.getByText('Eb/G', {exact:true}).click();
  await expect(panel.getByRole('heading')).toHaveText('Eb/G');
});

test('Landscape chord guide fits and closes only on an outside tap', async ({page}, info) => {
  await page.setViewportSize({width:740, height:360});
  await mockBackend(page);
  await login(page);
  await addSong(page, 'Landscape', 'G    Bm');
  await page.getByRole('button', {name:/Original.*C/}).click();
  await expect(page.getByText('Tap a chord to see how to play it')).toBeVisible();
  const sheet = page.locator('.sheet');
  expect(await sheet.evaluate(el => el.scrollHeight - el.clientHeight)).toBe(0);
  await sheet.getByText('Bm', {exact:true}).click();
  const panel = page.getByRole('dialog');
  for (const instrument of ['Guitar', 'Piano', 'Bass']) {
    await panel.getByText(instrument, {exact:true}).click();
    await expect(panel.getByText('Hear it')).toBeInViewport({ratio:1});
    expect(await panel.evaluate(el => el.scrollHeight - el.clientHeight)).toBe(0);
    await page.screenshot({path:info.outputPath(instrument + '-landscape.png')});
  }
  const box = (await panel.boundingBox())!;
  await page.mouse.click(box.x + 5, box.y + box.height / 2);
  await expect(panel).toBeVisible();
  await page.mouse.click(box.x - 5, box.y + box.height / 2);
  await expect(panel).toHaveCount(0);
});

test.describe('Stacked chord rows', () => {
  test.use({hasTouch:true, viewport:{width:360, height:740}});

  test('touching near the bottom opens the chord in that row', async ({page}) => {
    await mockBackend(page);
    await login(page);
    await addSong(page, 'Stacked', 'G    D\nC    F\nA    E');
    await page.getByRole('button', {name:/Original.*C/}).click();
    const rows = page.locator('.sheet .chords');
    await expect(rows).toHaveCount(3);
    for (const [i, name] of ['G', 'C', 'A'].entries()) {
      const row = rows.nth(i);
      const box = (await row.boundingBox())!;
      const chord = (await row.getByText(name, {exact:true}).boundingBox())!;
      await page.touchscreen.tap(chord.x + chord.width / 2, box.y + box.height * 0.9);
      const panel = page.getByRole('dialog');
      await expect(panel.getByRole('heading')).toHaveText(name);
      await panel.getByText('Close').tap();
      await expect(panel).toHaveCount(0);
    }
  });
});

for (const width of [360, 390, 1280]) test('Instrument profiles at ' + width, async ({page}, info) => {
  await page.setViewportSize({width, height:850});
  const {store} = await mockBackend(page);
  await login(page);
  await addSong(page, 'Morning Light', 'G    C\nMorning light');
  const button = (name: string) => page.getByRole('button', {name, exact:true});
  async function shot(name: string) {
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({path:info.outputPath(name + '-' + width + '.png'), fullPage:true});
  }
  for (const name of ['Vocal','Drums','Guitar','Piano','Bass','Vocal','Show everything']) {
    await button('Settings').click();
    await button(name).click();
    if (name === 'Piano') {
      await page.reload();
      await button('Settings').click();
      await shot('settings');
    }
    await expect(button(name)).toHaveAttribute('aria-pressed','true');
    await page.locator('nav').getByRole('button',{name:/Songs/}).click();
    await page.getByRole('button',{name:/Original.*C/}).click();
    const chords = name !== 'Vocal' && name !== 'Drums';
    await expect(page.locator('.sheet .chords')).toHaveCount(chords ? 1 : 0);
    await expect(page.locator('.chord-hint')).toHaveCount(chords ? 1 : 0);
    await expect(page.locator('.lyrics')).toHaveText('Morning light');
    if (name === 'Show everything') {
      await expect(page.locator('.player-notes')).toHaveCount(0);
      break;
    }
    if (chords) {
      await page.locator('.sheet button').first().click();
      await expect(button(name)).toHaveAttribute('aria-pressed','true');
      await button('Close').click();
    }
    if (store.song_notes.length < 5) {
      await expect(page.locator('.note-text')).toHaveCount(0);
      await button('Add notes').click();
      const input = page.getByLabel(name + ' notes');
      await expect(input).toHaveAttribute('maxlength','5000');
      await input.fill(name === 'Vocal' ? 'Join on the second verse' : 'Count in four for ' + name);
      if (name === 'Piano') await shot('editing');
      await button('Save notes').click();
      await expect(button('Edit notes')).toBeVisible();
      if (name === 'Piano') await shot('piano');
    }
    if (name === 'Vocal') {
      await expect(page.locator('.note-text')).toContainText('Join on the second verse');
      await shot('vocal');
    }
    await button('Back').click();
  }
  expect(store.song_notes.map(n => n.instrument)).toEqual(['vocal','drums','guitar','piano','bass']);
});

test('Notes survive a revision clash and a cancelled song change', async ({page}) => {
  const {store} = await mockBackend(page);
  await login(page);
  await page.getByRole('button',{name:'Settings'}).click();
  await page.getByRole('button',{name:'Bass', exact:true}).click();
  await addSong(page, 'First song', 'G   C\nFirst');
  await addSong(page, 'Second song', 'A   D\nSecond');
  await page.locator('nav').getByRole('button',{name:/Programs/}).click();
  await page.getByRole('button',{name:'Add program'}).click();
  await page.getByLabel('Program name').fill('Practice');
  await page.getByLabel('Date & time (India)').fill('2026-12-05T18:00');
  for (const v of store.song_versions) await page.getByLabel('Add song').selectOption(v.id);
  await page.getByRole('button',{name:'Save program'}).click();
  await page.getByText('Practice',{exact:true}).first().click();
  await page.getByRole('button',{name:/Start reading/}).click();
  await page.getByText('Add notes').click();
  const input = page.getByLabel('Bass notes');
  await input.fill('Quiet intro');
  await page.getByText('Save notes').click();
  await page.getByText('Edit notes').click();
  store.song_notes[0].revision++;
  await input.fill('New intro');
  await page.getByText('Save notes').click();
  await expect(page.locator('.error')).toContainText('CONFLICT');
  await expect(input).toHaveValue('New intro');
  const next = page.getByRole('button',{name:/Next/});
  page.once('dialog', d => d.dismiss());
  await next.click();
  await expect(input).toHaveValue('New intro');
  page.once('dialog', d => d.accept());
  await next.click();
  await expect(page.locator('.reader h1')).toHaveText('Second song');
  await expect(page.getByText('Add notes')).toBeVisible();
  expect(store.song_notes[0].notes).toBe('Quiet intro');
});

async function mockPitch(page: Page) {
  await page.addInitScript(() => {
    const test = window as typeof window & {tone?: OscillatorNode; track?: MediaStreamTrack};
    navigator.mediaDevices.getUserMedia = async () => {
      const audio = new AudioContext();
      const tone = test.tone = audio.createOscillator();
      const output = audio.createMediaStreamDestination();
      tone.connect(output);
      tone.start();
      test.track = output.stream.getAudioTracks()[0];
      return output.stream;
    };
  });
}

for (const width of [360, 390, 1280]) test('Pitch meter at ' + width, async ({page}, info) => {
  await page.setViewportSize({width, height:800});
  await mockBackend(page);
  await mockPitch(page);
  await login(page);
  const panel = page.getByRole('dialog');
  const open = page.getByRole('button', {name:'Check my pitch'});
  const start = panel.getByText('Start listening');
  const state = () => page.evaluate(() => (window as any).track?.readyState);
  const pitch = (hz: number) => page.evaluate(value => { (window as any).tone.frequency.value = value; }, hz);
  await open.click();
  expect(await state()).toBeUndefined();
  await expect(panel).toContainText('Nothing is recorded.');
  await start.click();
  await expect(panel.locator('.pitch-note')).toHaveText('A4');
  await expect(panel).toContainText('In tune');
  await expect(panel.getByText('Stop')).toBeInViewport({ratio:1});
  await page.screenshot({path:info.outputPath('home-' + width + '.png')});
  await pitch(434);
  await expect(panel).toContainText('A little low');
  await pitch(446);
  await expect(panel).toContainText('A little high');
  await pitch(0);
  await expect(panel).toContainText('Sing or play one note');
  await panel.getByText('Stop').click();
  await expect.poll(state).toBe('ended');
  await panel.getByText('Close').click();
  await addSong(page, 'Pitch practice', 'C   F');
  await page.getByRole('button',{name:/Original.*C/}).click();
  await page.locator('.transpose').getByText('+',{exact:true}).click();
  await open.click();
  await start.click();
  await expect.poll(state).toBe('live');
  await pitch(466.16);
  await expect(panel.locator('.pitch-note')).toHaveText('Bb4');
  await expect(panel).toContainText('In tune');
  await page.screenshot({path:info.outputPath('reader-' + width + '.png')});
  await panel.getByText('Close').click();
  await expect.poll(state).toBe('ended');
  await open.click();
  await start.click();
  await expect.poll(state).toBe('live');
  await page.evaluate(() => {
    Object.defineProperty(document,'hidden',{value:true, configurable:true});
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect.poll(state).toBe('ended');
  await expect(start).toBeVisible();
});

test('Pitch permission denied and permission granted after dismissal', async ({page}) => {
  await mockBackend(page);
  await mockPitch(page);
  await login(page);
  await page.evaluate(() => {
    const getStream = navigator.mediaDevices.getUserMedia;
    navigator.mediaDevices.getUserMedia = async () => {
      navigator.mediaDevices.getUserMedia = () => new Promise(resolve => {
        (window as any).allow = () => resolve(getStream());
      });
      throw new DOMException('Denied', 'NotAllowedError');
    };
  });
  await page.getByRole('button',{name:'Check my pitch'}).click();
  const panel = page.getByRole('dialog');
  await panel.getByText('Start listening').click();
  await expect(panel.getByRole('alert')).toContainText('The microphone is blocked');
  await panel.getByText('Start listening').click();
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await page.evaluate(() => (window as any).allow());
  await expect.poll(() => page.evaluate(() => (window as any).track?.readyState)).toBe('ended');
});

async function newSong(page: Page) {
  await page.locator('nav').getByRole('button',{name:/Songs/}).click();
  await page.getByRole('button',{name:'Add song'}).click();
}

async function dropSheet(page: Page, target: string) {
  return page.locator(target).evaluate(el => {
    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(new File(['{key: F}\nF    C\nPractice'], 'First_light.txt'));
    return el.dispatchEvent(new DragEvent('drop',{dataTransfer, bubbles:true, cancelable:true}));
  });
}

for (const width of [360,390,1280]) test('File drop at ' + width, async ({page}, info) => {
  await page.setViewportSize({width,height:850});
  const {store} = await mockBackend(page);
  await login(page);
  await newSong(page);
  const title = page.getByLabel('Song title');
  const picker = page.locator('input[type=file]');
  await expect(picker).not.toHaveAttribute('accept',/.*/);
  const choose = page.waitForEvent('filechooser');
  await page.getByText('Choose a file').click();
  await (await choose).setFiles({name:'sheet.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF')});
  await expect(page.getByRole('alert')).toContainText('PDFs and pictures');
  await title.fill('Keep me');
  expect(await dropSheet(page,'h1')).toBe(false);
  await expect(title).toHaveValue('Keep me');
  page.once('dialog',d => d.dismiss());
  await dropSheet(page,'.song-drop');
  await expect(title).toHaveValue('Keep me');
  page.once('dialog',d => d.accept());
  await dropSheet(page,'.song-drop');
  await expect(title).toHaveValue('First light');
  await expect(page.getByLabel('Original key')).toHaveValue('F');
  await expect(page.getByLabel('Editable content')).toHaveValue('F    C\nPractice');
  await expect(page.getByText('Check the chords before you save.')).toBeVisible();
  expect(store.songs).toHaveLength(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({path:info.outputPath('sheet-' + width + '.png')});
  await page.getByText('Save song').click();
  await page.getByRole('button',{name:'Edit First light'}).click();
  await expect(picker).toHaveCount(0);
});

// Mono PCM fixture with a repeated triad and a clear attack on every beat.
function practiceWav() {
  const rate = 11025, beat = Math.round(rate * .6), samples = beat * 40;
  const wav = Buffer.alloc(44 + samples * 2);
  wav.write('RIFF');
  wav.writeUInt32LE(wav.length-8,4);
  wav.write('WAVEfmt ',8);
  wav.writeUInt32LE(16,16);
  wav.writeUInt16LE(1,20);
  wav.writeUInt16LE(1,22);
  wav.writeUInt32LE(rate,24);
  wav.writeUInt32LE(rate*2,28);
  wav.writeUInt16LE(2,32);
  wav.writeUInt16LE(16,34);
  wav.write('data',36);
  wav.writeUInt32LE(samples*2,40);
  for (let i=0; i<beat; i++) {
    const t=i/rate;
    let value=0;
    for (const hz of [65.41,130.81,164.81,196]) {
      for (let n=1;n<=4;n++) value+=Math.sin(2*Math.PI*hz*n*t)/n;
    }
    for (let at=i;at<samples;at+=beat) wav.writeInt16LE(Math.round(value*2600*Math.exp(-3*t)),44+2*at);
  }
  return {name:'Practice_take.wav',mimeType:'audio/wav',buffer:wav};
}

test('Recording produces a draft and Vocal gets an empty lyrics message', async ({page}, info) => {
  await page.setViewportSize({width:390,height:844});
  const {store} = await mockBackend(page);
  await login(page);
  await page.getByRole('button',{name:'Settings'}).click();
  await page.getByRole('button',{name:'Vocal',exact:true}).click();
  await newSong(page);
  const title = page.getByLabel('Song title');
  await page.locator('input[type=file]').setInputFiles(practiceWav());
  await expect(title).toHaveValue('Practice take');
  await expect(page.getByText(/first draft made by listening/)).toBeVisible();
  await expect(page.getByLabel('Editable content')).toHaveValue(/\| C \|/);
  expect(store.songs).toHaveLength(0);
  await page.screenshot({path:info.outputPath('recording.png')});
  await page.getByText('Save song').click();
  await page.getByRole('button',{name:/Original.*C/}).click();
  await expect(page.getByText('No words in this song yet')).toBeVisible();
  await expect(page.locator('.chord-tap')).toHaveCount(0);
});

for (const audio of [false,true]) test('Pending import on navigation ' + (audio ? 'audio' : 'text'), async ({page}, info) => {
  await mockBackend(page);
  await login(page);
  await newSong(page);
  const before = await page.getByLabel('Song title').boundingBox();
  await page.evaluate(() => {
    File.prototype.arrayBuffer = () => new Promise(resolve => {
      (window as any).finishRead = () => resolve(new TextEncoder().encode('G   C').buffer);
    });
  });
  await page.locator('input[type=file]').setInputFiles({name:audio ? 'Pending.wav' : 'Pending.txt',mimeType:audio ? 'audio/wav' : 'text/plain',buffer:Buffer.from('G   C')});
  await expect(page.getByRole('progressbar')).toBeVisible();
  await expect(page.getByText(audio ? /Listening/ : /Reading file/)).toBeVisible();
  expect(await page.getByLabel('Song title').boundingBox()).toEqual(before);
  if (audio) await page.screenshot({path:info.outputPath('listening.png')});
  await expect(page.getByLabel('Song title')).toBeDisabled();
  const original = await page.evaluateHandle(() => (window as any).finishRead);
  await dropSheet(page,'.song-drop');
  expect(await page.evaluate(fn => fn === (window as any).finishRead,original)).toBe(true);
  await page.getByText(/Back to songs/).click();
  await newSong(page);
  await page.evaluate(() => (window as any).finishRead());
  await expect(page.getByLabel('Song title')).toHaveValue('');
});

test.describe('Song card touch navigation', () => {
  test.use({hasTouch:true});

  for (const width of [360,390,1280]) test('Card controls and Settings Back at ' + width, async ({page}, info) => {
    await page.setViewportSize({width,height:844});
    const {store} = await mockBackend(page);
    store.songs.push({id:'one',title:'Morning Light',artist:'J Band',original_key:'C',tempo:90,revision:1,links:['https://example.com/demo']});
    store.song_versions.push({id:'first',song_id:'one',name:'Original',key:'C',content:'First version',raw_import:'First version',revision:1});
    await login(page);
    const button = (name: string) => page.getByRole('button',{name,exact:true});
    const card = page.locator('article.song');
    const shot = async (name: string) => {
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.screenshot({path:info.outputPath(name + '-' + width + '.png')});
    };
    await button('Settings').tap();
    await page.locator('.back').tap();
    await expect(page.getByText('WELCOME BACK')).toBeVisible();
    await page.locator('nav').getByRole('button',{name:/Songs/}).tap();
    await page.getByPlaceholder(/Search songs/).fill('Morning');
    await button('Settings').tap();
    await shot('settings');
    await button('Settings').tap();
    await page.locator('.back').tap();
    await expect(page.getByPlaceholder(/Search songs/)).toHaveValue('Morning');
    await expect(card.locator('.version')).toHaveCount(0);
    await shot('card');
    // Tap over the icon, outside the title's own bounds.
    await card.tap({position:{x:40,y:40}});
    await expect(page.locator('.sheet')).toHaveText('First version');
    await button('Back').tap();
    await button('Edit Morning Light').tap();
    await expect(page.getByLabel('Song title')).toHaveValue('Morning Light');
    await button('Settings').tap();
    await page.locator('.back').tap();
    await expect(card).toBeVisible();

    await page.context().route('https://example.com/demo', route => route.fulfill({body:'Mock reference'}));
    const popup = page.waitForEvent('popup');
    await card.getByRole('link').tap();
    const reference = await popup;
    await expect(reference).toHaveURL('https://example.com/demo');
    await reference.close();
    await expect(card).toBeVisible();
    await button('+ Add version').tap();
    await page.getByLabel('Version name').fill('Acoustic');
    await page.getByLabel('Version key').selectOption('D');
    await page.getByLabel('Editable content').fill('Second version');
    await button('Save song').tap();
    await expect(card.locator('.version')).toHaveCount(2);
    for (const [name,words,key] of [['Original','First version','C'],['Acoustic','Second version','D']]) {
      await card.locator('.version .link').filter({hasText:name}).tap();
      await expect(page.locator('.sheet')).toHaveText(words);
      await expect(page.locator('.transpose strong')).toHaveText(key);
      await button('Back').tap();
    }
    page.once('dialog',d => d.accept());
    await button('Delete song').tap();
    await expect(page.getByText('No songs found.')).toBeVisible();
    expect(store.songs).toHaveLength(0);
  });

  test('Opening a song far down the library starts at the top', async ({page}) => {
    await page.setViewportSize({width:390,height:844});
    const {store} = await mockBackend(page);
    for (let i=0;i<40;i++) {
      const id = String(i);
      store.songs.push({id,title:'Practice ' + i,artist:'Band',original_key:'C',revision:1,links:[]});
      store.song_versions.push({id:'v'+id,song_id:id,name:'Original',key:'C',content:'Line\n'.repeat(400),revision:1});
    }
    await login(page);
    await page.locator('nav').getByRole('button',{name:/Songs/}).tap();
    const last = page.locator('article.song').last();
    await last.scrollIntoViewIfNeeded();
    expect(await page.evaluate(() => scrollY)).toBeGreaterThan(3000);
    await last.tap({position:{x:40,y:40}});
    await expect(page.locator('.reader h1')).toBeInViewport();
    expect(await page.evaluate(() => scrollY)).toBe(0);
  });
});

test('Reader warns only when transposed chords can move out of alignment with words', async ({page}) => {
  await mockBackend(page);
  await login(page);
  await addSong(page, 'Strumming', 'E Esus4   (Strumming DDU D)\n\nI am here');
  await page.getByRole('button', {name:/Open Strumming/}).click();
  await expect(page.locator('.sheet .chords')).toContainText('Esus4');
  await expect(page.locator('.sheet .blank')).toHaveCount(1);
  const up = page.locator('.transpose').getByRole('button', {name:'+', exact:true});
  const warning = page.getByText(/Some transposed chords need extra spacing/);
  for (const key of ['C','Db','D','Eb','E','F','F#','G','Ab','A','Bb','B']) {
    await expect(page.locator('.transpose strong')).toHaveText(key);
    await expect(warning).toHaveCount(0);
    await up.click();
  }
  await page.getByRole('button', {name:'Back', exact:true}).click();
  await addSong(page, 'With lyrics', 'G D A\nI am here');
  await page.getByRole('button', {name:/Open With lyrics/}).click();
  await expect(warning).toHaveCount(0);
  await up.click();
  await expect(warning).toBeVisible();
  await page.getByText('Reset', {exact:true}).click();
  await expect(warning).toHaveCount(0);
});

for (const width of [360,390,1280]) test('Centered add buttons at ' + width, async ({page}, info) => {
  await page.setViewportSize({width,height:844});
  await mockBackend(page);
  await login(page);
  for (const [screen, label] of [['Songs','Add song'],['Calendar','Add event'],['Programs','Add program']]) {
    await page.locator('nav').getByRole('button', {name:new RegExp(screen)}).click();
    const button = page.getByRole('button', {name:label, exact:true});
    await expect(button).toBeVisible();
    const strokes = await button.evaluate(el => ['::before','::after'].map(part => {
      const style = getComputedStyle(el,part);
      return [style.width,style.height,style.marginLeft === style.marginRight,style.marginTop === style.marginBottom];
    }));
    expect(strokes).toEqual([['16px','3px',true,true],['3px','16px',true,true]]);
    await button.screenshot({path:info.outputPath(screen + '-' + width + '.png')});
  }
});

for (const [width,height] of [[320,640],[360,640],[360,690],[844,390],[360,740],[390,844],[1280,800],[568,320]]) {
  test('Tuner layout at ' + width + 'x' + height, async ({page},info) => {
    await page.setViewportSize({width,height});
    await mockBackend(page);
    await mockPitch(page);
    await login(page);
    await page.getByRole('button',{name:'Tuner'}).click();
    const panel = page.locator('.tuner-page');
    await expect(panel.getByLabel('Instrument')).toHaveValue('guitar');
    await expect(panel.getByRole('status')).toHaveText('Play one string');
    const strings = panel.getByRole('group').getByRole('button');
    await expect(strings).toHaveText(['E','A','D','G','B','E']);
    expect(await strings.evaluateAll(nodes => new Set(nodes.map(n => n.getBoundingClientRect().top)).size)).toBe(3);
    const start = panel.getByText('Start listening');
    const nav = page.locator('nav');
    await expect(nav).toBeInViewport({ratio:1});
    if (height >= 690) {
      await expect(start).toBeInViewport({ratio:1});
      const box = (await start.boundingBox())!;
      expect(box.y + box.height).toBeLessThanOrEqual((await nav.boundingBox())!.y);
    }
    await start.click({trial:true});
    expect(await page.evaluate(() => (window as any).track)).toBeUndefined();
    await panel.getByText('Start listening').click();
    await page.evaluate(() => { (window as any).tone.frequency.value = 110; });
    await expect(panel.getByRole('status')).toHaveText('In tune');
    await expect(strings.nth(1)).toHaveAttribute('aria-current','true');
    await expect(strings.nth(1)).toHaveAttribute('aria-pressed','false');
    await expect(panel.locator('.tuner-note')).toHaveText('A2');
    await panel.getByText('Nothing is recorded.').scrollIntoViewIfNeeded();
    await expect(panel.getByText('Nothing is recorded.')).toBeInViewport({ratio:1});
    expect(await panel.evaluate(el => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight)).toBe(true);
    await page.screenshot({path:info.outputPath('tuner-' + width + '.png')});
    await panel.getByText('Stop').click();
    expect(await page.evaluate(() => (window as any).track.readyState)).toBe('ended');
  });
}

test('Tuner locks a string, returns to automatic and restarts for new instruments', async ({page}) => {
  await mockBackend(page);
  await mockPitch(page);
  await login(page);
  await page.getByRole('button',{name:'Tuner'}).click();
  const panel = page.locator('.tuner-page');
  const instrument = panel.getByLabel('Instrument');
  const status = panel.getByRole('status');
  const strings = panel.getByRole('group').getByRole('button');
  const tone = (hz:number) => page.evaluate(h => { (window as any).tone.frequency.value = h; },hz);
  await panel.getByText('Start listening').click();
  await tone(110);
  await expect(status).toHaveText('In tune');
  await strings.first().click();
  await expect(strings.first()).toHaveAttribute('aria-pressed','true');
  await expect(status).toHaveText('Too high, loosen');
  expect(await panel.locator('.bubble').evaluate(el => el.style.left)).toBe('92%');
  await strings.last().click();
  await expect(status).toHaveText('Too low, tighten');
  await strings.last().click();
  await expect(strings.last()).toHaveAttribute('aria-pressed','false');
  await expect(status).toHaveText('In tune');
  for (const id of ['bass','bass5','ukulele','violin','any']) {
    const old = await page.evaluateHandle(() => (window as any).track);
    await instrument.selectOption(id);
    expect(await old.evaluate(track => track.readyState)).toBe('ended');
    await expect.poll(() => page.evaluate(() => (window as any).track.readyState)).toBe('live');
  }
  await expect(strings).toHaveCount(0);
  await expect(status).toHaveText('In tune');
  await tone(434);
  await expect(status).toHaveText('Too low');
  await tone(446);
  await expect(status).toHaveText('Too high');
  await panel.getByText('Stop').click();
  await expect(status).toHaveText('Play one note');
});

test('Tuner follows Bass and releases the microphone on dismissal and backgrounding', async ({page}) => {
  await mockBackend(page);
  await mockPitch(page);
  await login(page);
  await page.getByRole('button',{name:'Settings'}).click();
  await page.getByRole('button',{name:'Bass',exact:true}).click();
  await page.locator('.back').click();
  const open = page.getByRole('button',{name:'Tuner'});
  const panel = page.locator('.tuner-page');
  for (const exit of ['Home','Songs','Settings','hidden','pagehide']) {
    await open.click();
    await expect(panel.getByLabel('Instrument')).toHaveValue('bass');
    await panel.getByText('Start listening').click();
    const track = await page.evaluateHandle(() => (window as any).track);
    expect(await track.evaluate(t => t.readyState)).toBe('live');
    if (exit === 'Settings') await page.getByRole('button',{name:'Settings'}).click();
    if (exit === 'Home' || exit === 'Songs') await page.locator('nav').getByText(exit).click();
    if (exit === 'hidden') await page.evaluate(() => {
      Object.defineProperty(document,'hidden',{value:true,configurable:true});
      document.dispatchEvent(new Event('visibilitychange'));
      Reflect.deleteProperty(document,'hidden');
    });
    if (exit === 'pagehide') await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
    await expect.poll(() => track.evaluate(t => t.readyState)).toBe('ended');
    if (exit === 'hidden' || exit === 'pagehide') await page.locator('nav').getByText('Home').click();
    await expect(panel).toBeHidden();
  }
  await page.evaluate(() => {
    const stream = navigator.mediaDevices.getUserMedia;
    navigator.mediaDevices.getUserMedia = () => new Promise(resolve => {
      (window as any).allow = () => resolve(stream());
    });
  });
  await open.click();
  await panel.getByText('Start listening').click();
  await page.locator('nav').getByText('Home').click();
  const previous = await page.evaluateHandle(() => (window as any).track);
  await page.evaluate(() => (window as any).allow());
  await expect.poll(() => page.evaluate(old => (window as any).track !== old && (window as any).track.readyState === 'ended',previous)).toBe(true);
});

async function seedTunerSong(page: Page) {
  const b = await mockBackend(page);
  b.store.songs.push({id:'s',title:'Open Skies',artist:'Band',original_key:'E',links:[],revision:1});
  b.store.song_versions.push({id:'v',song_id:'s',name:'Original',key:'E',content:'E     A\nMorning light',raw_import:'E     A\nMorning light',revision:1});
  await login(page);
  return b;
}
for (const [width,height] of [[320,568],[360,740],[390,844],[844,390],[1280,800]]) {
  test('common tuner at ' + width, async ({page}, info) => {
    await page.setViewportSize({width,height});
    const {store} = await seedTunerSong(page);
    const nav = page.locator('nav');
    const menu = nav.locator(':scope > button');
    const panel = page.locator('.tuner-page');
    const tuner = page.getByRole('button',{name:'Tuner',exact:true});
    for (const tab of ['Home','Songs','Calendar','Programs']) {
      await menu.filter({hasText:tab}).click();
      await expect(tuner).toHaveCount(1);
      await expect(tuner).toBeInViewport({ratio:1});
      const boxes = await menu.evaluateAll(n => n.map(e => {const r=e.getBoundingClientRect();return {t:r.top,l:r.left,r:r.right,h:r.height,fits:e.scrollWidth<=e.clientWidth}}));
      expect(boxes.length).toBe(5);
      expect(new Set(boxes.map(b => Math.round(b.t))).size).toBe(1);
      expect(new Set(boxes.map(b => Math.round(b.h))).size).toBe(1);
      expect(boxes.every(b => b.fits && b.h >= 44 && b.r-b.l >= 44)).toBe(true);
      for (let i=1;i<5;i++) expect(boxes[i].l).toBeGreaterThanOrEqual(boxes[i-1].r-0.5);
      const n = (await nav.boundingBox())!;
      expect(boxes[0].l >= n.x && boxes[4].r <= n.x+n.width).toBe(true);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await tuner.click();
      await expect(panel).toBeVisible();
      await panel.getByText('Nothing is recorded.').scrollIntoViewIfNeeded();
      await expect(panel.getByText('Nothing is recorded.')).toBeInViewport({ratio:1});
      const p = (await panel.boundingBox())!;
      expect(Math.abs(p.x+p.width/2-width/2)).toBeLessThan(2);
      await expect(tuner).toHaveClass('active');
      if (tab==='Home') await page.screenshot({path:info.outputPath(`panel-${width}.png`)});
      await menu.filter({hasText:tab}).click();
      await expect(menu.filter({hasText:tab})).toHaveClass('active');
      if (tab==='Home') await page.screenshot({path:info.outputPath(`home-${width}.png`)});
    }
    await menu.filter({hasText:'Songs'}).click();
    await page.getByRole('button',{name:'Edit Open Skies'}).click();
    await page.getByLabel('Song title').fill('Not saved yet');
    let prompt = '';
    page.once('dialog', d => { prompt = d.message(); return d.dismiss(); });
    await tuner.click();
    expect(prompt).toBe('Discard unsaved changes?');
    await expect(panel).toBeHidden();
    await expect(page.getByLabel('Song title')).toHaveValue('Not saved yet');
    expect(store.songs[0].title).toBe('Open Skies');
    page.once('dialog', d => d.accept());
    await tuner.click();
    await expect(panel).toBeVisible();
    await menu.filter({hasText:'Songs'}).click();
    await page.getByRole('button',{name:/Open Open Skies/}).click();
    await expect(page.locator('.reader h1')).toHaveText('Open Skies');
    await expect(page.getByRole('button',{name:'Check my pitch'})).toBeVisible();
    await expect(tuner).toHaveCount(0);
    await expect(nav).toHaveCount(0);
    await page.screenshot({path:info.outputPath(`song-${width}.png`)});
  });
}

test('Menu tuner follows Bass in Settings, program details and the program editor', async ({page}) => {
  const {store} = await mockBackend(page);
  store.programs.push({id:'p',title:'Practice',starts_at:'2026-12-01T12:00:00Z',location:'Hall',notes:'',revision:1});
  await login(page);
  const menu = page.locator('nav');
  async function checkBass() {
    await menu.getByRole('button',{name:'Tuner',exact:true}).click();
    const panel = page.locator('.tuner-page');
    await expect(panel.getByLabel('Instrument')).toHaveValue('bass');
    await menu.getByText('Home').click();
    await expect(panel).toBeHidden();
  }
  await page.getByRole('button',{name:'Settings'}).click();
  await page.getByRole('button',{name:'Bass',exact:true}).click();
  await checkBass();
  await menu.getByRole('button',{name:/Programs/}).click();
  await page.getByText('Practice',{exact:true}).click();
  await checkBass();
  await menu.getByText('Programs').click();
  await page.getByText('Practice',{exact:true}).click();
  await page.getByRole('button',{name:'Edit program'}).click();
  await page.getByLabel('Program name').fill('Draft practice');
  page.once('dialog', d => d.dismiss());
  await menu.getByText('Tuner').click();
  await expect(page.getByLabel('Program name')).toHaveValue('Draft practice');
  expect(store.programs[0].title).toBe('Practice');
  page.once('dialog', d => d.accept());
  await checkBass();
});

async function editLongSong(page: Page) {
  const {store} = await mockBackend(page);
  const content = Array.from({length:60}, (_,i) => 'E     A\nPractice line ' + i).join('\n\n');
  store.songs.push({id:'s',title:'Long song',artist:'Band',original_key:'E',links:[],revision:1});
  store.song_versions.push({id:'v',song_id:'s',name:'Original',key:'E',content,raw_import:content,revision:1});
  await login(page);
  await page.locator('nav').getByRole('button',{name:/Songs/}).click();
  await page.getByRole('button',{name:'Edit Long song'}).click();
  await expect(page.getByLabel('Song title')).toHaveValue('Long song');
  return {store,content};
}

for (const [width,height] of [[320,568],[360,740],[390,844],[844,390],[1280,800]]) {
  test('Save song and newly added links stay accessible at ' + width, async ({page},info) => {
    await page.setViewportSize({width,height});
    const {store,content} = await editLongSong(page);
    const save = page.getByRole('button',{name:'Save song'});
    const menu = page.locator('nav');
    for (const fraction of [0,0.5,1]) {
      await page.evaluate(f => scrollTo(0,f*(document.documentElement.scrollHeight-innerHeight)),fraction);
      await expect(save).toBeInViewport({ratio:1});
      const box = (await save.boundingBox())!;
      const gap = (await menu.boundingBox())!.y - box.y - box.height;
      expect(Math.round(gap)).toBe(10);
    }
    await page.getByLabel('Reference links').evaluate(el => el.scrollIntoView({block:'center'}));
    for (let i=1;i<=3;i++) {
      await page.getByLabel('Reference links').fill('example.com/' + i);
      await page.getByRole('button',{name:'Add link'}).click();
      const link = page.locator('.saved-links > div').last();
      await expect(link).toContainText('example.com/' + i);
      await expect(link).toBeInViewport({ratio:1});
      const row = (await link.boundingBox())!;
      expect(row.y + row.height).toBeLessThanOrEqual((await save.boundingBox())!.y - 10);
      expect(await link.evaluate(el => {
        const r = el.getBoundingClientRect();
        return el.contains(document.elementFromPoint(r.left+30,r.top+r.height/2));
      })).toBe(true);
    }
    await page.screenshot({path:info.outputPath('links-' + width + '.png')});
    await page.evaluate(() => scrollTo(0,document.documentElement.scrollHeight/2));
    expect(await page.evaluate(() => scrollY)).toBeGreaterThan(height);
    // Click the visible position without Playwright scrolling the button into view.
    const box = (await save.boundingBox())!;
    await page.mouse.click(box.x+box.width/2,box.y+box.height/2);
    await expect(page.getByText('Saved successfully')).toBeVisible();
    expect(store.songs[0].links).toHaveLength(3);
    expect(store.song_versions[0].content).toBe(content);
  });
}

test('Failed Save song stays visible and keeps edits midway through a long song', async ({page},info) => {
  await page.setViewportSize({width:390,height:844});
  const {store} = await editLongSong(page);
  await page.getByLabel('Artist').fill('Updated artist');
  store.songs[0].revision++;
  await page.evaluate(() => scrollTo(0,1500));
  await page.getByRole('button',{name:'Save song'}).click();
  const error = page.locator('main > .error');
  await expect(error).toContainText('CONFLICT');
  await expect(error).toBeInViewport({ratio:1});
  await expect(page.getByLabel('Artist')).toHaveValue('Updated artist');
  await page.screenshot({path:info.outputPath('conflict.png')});
});

for (const [width, height] of [[320,568],[360,740],[390,844],[740,360],[844,390],[1280,820]]) test('ways to play at ' + width, async ({page}) => {
  await page.setViewportSize({width, height});
  await page.addInitScript(() => {
    const w = window as unknown as {heard: number[]}; w.heard = [];
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (when) { w.heard.push(Math.round(69 + 12 * Math.log2(this.frequency.value / 440))); start.call(this, when); };
  });
  const heard = () => page.evaluate(() => (window as unknown as {heard: number[]}).heard.splice(0));
  await mockBackend(page); await login(page);
  await addSong(page, 'Practice', 'G    C    D/F#    Bm7');
  await page.getByRole('button', {name: /Original.*C/}).click();
  const panel = page.getByRole('dialog'), buttons = panel.locator('.ways button');
  for (const name of ['G', 'D/F#', 'Bm7']) {
    await page.locator('.sheet').getByText(name, {exact:true}).click();
    for (const ins of ['Guitar', 'Piano', 'Bass'] as const) {
      const id = ins.toLowerCase() as 'guitar' | 'piano' | 'bass', ways = chordWays(name, id);
      await panel.getByText(ins, {exact:true}).click();
      await expect(buttons).toHaveText(ways.map((_, i) => String(i + 1)));
      await expect(buttons.first()).toHaveAttribute('aria-pressed', 'true');
      const sizes = new Set<string>();
      for (const [i, way] of ways.entries()) {
        await buttons.nth(i).click();
        await expect(panel.locator('.ways [aria-pressed=true]')).toHaveText(String(i + 1));
        expect(await heard()).toEqual([]);
        if (id === 'guitar') await expect(panel.locator('svg')).toHaveAttribute('aria-label', 'Low to high: ' + way.guitar!.frets.map(f => f ?? 'mute').join(', '));
        if (id === 'bass') await expect(panel.locator('.diagram')).toContainText(`${'EADG'[way.bass.string]} string · ${way.bass.fret ? 'Fret ' + way.bass.fret : 'Open'}`);
        if (id === 'piano') expect(await panel.locator('rect[fill="#ff8eaa"]').count()).toBe(way.piano.right.length);
        await panel.getByText('Hear it').click();
        expect(await heard()).toEqual(notesFor(way, id));
        await expect(panel.getByRole('alert')).toHaveCount(0);
        await expect(panel.getByText('Hear it')).toBeInViewport({ratio:1});
        expect(await panel.evaluate(el => [el.scrollHeight - el.clientHeight, el.scrollWidth - el.clientWidth])).toEqual([0, 0]);
        sizes.add(JSON.stringify(await panel.locator('svg').boundingBox()));
      }
      expect(sizes.size).toBe(1);
      const box = (await buttons.first().boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(44); expect(box.width).toBeGreaterThanOrEqual(30);
    }
    await panel.getByText('Close').click();
  }
  // a new chord always opens on its usual way
  await page.locator('.sheet').getByText('C', {exact:true}).click();
  await buttons.nth(2).click(); await panel.getByText('Piano', {exact:true}).click();
  await expect(buttons.first()).toHaveAttribute('aria-pressed', 'true');
});

type TunerWindow = Window & {tone: OscillatorNode; sounds: number[]};

async function listenForChimes(page: Page) {
  await mockBackend(page);
  await mockPitch(page);
  await page.addInitScript(() => {
    const test = window as unknown as TunerWindow;
    test.sounds = [];
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (when) {
      start.call(this, when);
      if (this === test.tone) return;
      test.sounds.push(this.frequency.value);
      // Start feedback with the first chime, independent of Playwright polling delays.
      if (test.sounds.length === 1) {
        const frequency = test.tone.frequency;
        const now = test.tone.context.currentTime;
        const original = frequency.value;
        frequency.setValueAtTime(this.frequency.value, now);
        frequency.setValueAtTime(original, now + 0.39);
      }
    };
  });
  await login(page);
  return () => page.evaluate(() => (window as unknown as TunerWindow).sounds);
}

for (const [width, height] of [[320,568],[360,740],[390,844],[568,320],[1280,800]]) {
  test('green tuner and chime at ' + width, async ({page}) => {
    await page.setViewportSize({width, height});
    const sounds = await listenForChimes(page);
    const chime = [1319, 1976];
    await page.getByRole('button', {name:'Tuner'}).click();
    const panel = page.locator('.tuner-page');
    const status = panel.getByRole('status');
    const tone = (hz: number) => page.evaluate(h => {
      const frequency = (window as unknown as TunerWindow).tone.frequency;
      frequency.cancelScheduledValues(0);
      frequency.value = h;
    }, hz);
    await panel.getByText('Start listening').click();
    await tone(105);
    await expect(status).toHaveText('Too low, tighten');
    await expect(panel).not.toHaveClass(/good/);
    expect(await sounds()).toEqual([]);
    await tone(110);
    await expect(status).toHaveText('In tune');
    await expect(status).toHaveCSS('color', 'rgb(125, 240, 180)');
    await expect.poll(sounds, {intervals:[25]}).toEqual(chime);

    const seen = await panel.evaluate(async el => {
      const readings = new Set<string>();
      const end = performance.now() + 1800;
      while (performance.now() < end) {
        readings.add(el.querySelector('.tuner-note')!.textContent + '/' + el.classList.contains('good'));
        await new Promise(resolve => setTimeout(resolve, 20));
      }
      return [...readings];
    });
    expect(seen).toEqual(['A2/true']);
    expect(await sounds()).toEqual(chime);
    expect(await panel.evaluate(el => el.scrollHeight <= el.clientHeight && el.scrollWidth <= el.clientWidth)).toBe(true);
    await tone(146.83);
    await expect(panel.locator('.tuner-note')).toHaveText('D3');
    await expect.poll(sounds).toEqual([...chime, ...chime]);
    await tone(150);
    await expect(status).toHaveText('Too high, loosen');
    await expect(panel).not.toHaveClass(/good/);
    await tone(146.83);
    await expect.poll(sounds).toEqual([...chime, ...chime, ...chime]);
    await panel.getByText('Stop').click();
    await expect(panel).not.toHaveClass(/good/);
  });
}

test('Check my pitch stays quiet and keeps its usual colour', async ({page}) => {
  const sounds = await listenForChimes(page);
  await page.getByRole('button', {name:'Check my pitch'}).first().click();
  const panel = page.getByRole('dialog');
  await panel.getByText('Start listening').click();
  await expect(panel).toContainText('In tune');
  await page.waitForTimeout(1200);
  expect(await sounds()).toEqual([]);
  await expect(panel).not.toHaveClass(/good/);
});

async function playTestTone(page: Page, hz: number) {
  await page.evaluate(value => {
    (window as unknown as TunerWindow).tone.frequency.value = value;
  }, hz);
}

test('a fading low E stays green and the tuner follows the next strings', async ({page}) => {
  await mockBackend(page);
  await mockPitch(page);
  await login(page);
  await page.getByRole('button', {name:'Tuner'}).click();
  const panel = page.locator('.tuner-page');
  const note = panel.locator('.tuner-note');
  const status = panel.getByRole('status');
  const watch = () => panel.evaluate(async el => {
    const readings = new Set<string>();
    const end = performance.now() + 1500;
    while (performance.now() < end) {
      readings.add([el.querySelector('.tuner-note')!.textContent,
        el.querySelector('[role=status]')!.textContent, el.classList.contains('good')].join('/'));
      await new Promise(resolve => setTimeout(resolve, 20));
    }
    return [...readings];
  });
  await panel.getByText('Start listening').click();
  await playTestTone(page, 82.41);
  await expect(note).toHaveText('E2');
  await expect(status).toHaveText('In tune');
  // Let the chime and microphone hold finish before only the octave remains.
  await page.waitForTimeout(2500);
  await playTestTone(page, 164.82);
  expect(await watch()).toEqual(['E2/In tune/true']);

  for (const [hz, name] of [[110,'A2'], [146.83,'D3'], [196,'G3'], [246.94,'B3'], [329.63,'E4']] as const) {
    await playTestTone(page, hz);
    await expect(note).toHaveText(name);
    await expect(status).toHaveText('In tune');
  }
  await page.waitForTimeout(2300);
  await playTestTone(page, 329.63 * 2 ** (-7 / 1200));
  expect(await watch()).toEqual(['E4/In tune/true']);
  await playTestTone(page, 329.63 * 2 ** (-12 / 1200));
  await expect(status).toHaveText('Too low, tighten');
  await expect(panel).not.toHaveClass(/good/);
});

test('Check my pitch follows a singer up an octave', async ({page}) => {
  await mockBackend(page);
  await mockPitch(page);
  await login(page);
  await page.getByRole('button', {name:'Check my pitch'}).first().click();
  const panel = page.getByRole('dialog');
  await panel.getByText('Start listening').click();
  for (const [hz, name] of [[220,'A3'], [440,'A4']] as const) {
    await playTestTone(page, hz);
    await expect(panel.locator('.pitch-note')).toHaveText(name);
  }
});

test('Electric guitar has six pegs on one side and resets completed strings', async ({page}) => {
  await page.setViewportSize({width:360, height:690});
  await mockBackend(page);
  await mockPitch(page);
  await login(page);
  await page.locator('nav').getByText('Tuner').click();
  const panel = page.locator('.tuner-page');
  const instrument = panel.getByLabel('Instrument');
  await instrument.selectOption({label:'Electric guitar'});
  const strings = panel.getByRole('group', {name:'Strings'}).getByRole('button');
  await expect(strings).toHaveText(['E','A','D','G','B','E']);
  const pegs = await strings.evaluateAll(nodes => nodes.map(n => n.getBoundingClientRect().toJSON()));
  for (const [i, peg] of pegs.entries()) {
    expect(peg.right).toBeLessThan(180);
    if (i) expect(peg.top).toBeLessThan(pegs[i-1].top);
    await strings.nth(i).click({trial:true});
  }
  const ticks = panel.locator('.tuner-head .done');
  await panel.getByText('Start listening').click();
  await playTestTone(page, 110);
  await expect(strings.nth(1)).toHaveAccessibleName('A, string 5, in tune');
  await expect(ticks).toHaveText(['A']);
  await playTestTone(page, 146.83);
  await expect(ticks).toHaveText(['A','D']);
  await panel.getByText('Stop').click();
  await expect(ticks).toHaveCount(2);
  await panel.getByText('Start listening').click();
  await expect(ticks).toHaveCount(0);
  await playTestTone(page, 110);
  await expect(ticks).toHaveText(['A']);
  await instrument.selectOption('guitar');
  await expect(ticks).toHaveCount(0);
  await expect(panel.locator('.one-side')).toHaveCount(0);
  await page.locator('nav').getByText('Calendar').click();
  await expect(panel).toBeHidden();
  await expect.poll(() => page.evaluate(() => (window as any).track.readyState)).toBe('ended');
});
