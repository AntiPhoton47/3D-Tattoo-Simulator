const { test, expect } = require('@playwright/test');
const { pathToFileURL } = require('node:url');
const { resolve } = require('node:path');

async function openClean(page, model = 'male') {
  await page.addInitScript(selected => {
    localStorage.clear();
    localStorage.setItem('inkAtlas_body_model', selected);
    sessionStorage.setItem('inkAtlas_disable_durable_restore', '1');
  }, model);
  await page.goto('/');
  await expect(page.locator('#modelStatus')).toContainText(/base mesh|vertices/, { timeout: 30_000 });
}

test('uploaded artwork and project state survive tab disposal and reload', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop');
  await page.goto('/');
  await page.evaluate(async () => {
    localStorage.clear(); sessionStorage.clear();
    try { const db=await window.INK_ATLAS_DURABLE_DB; db?.close(); } catch (_) {}
    window.INK_ATLAS_DURABLE_DB=null;
    await new Promise(resolve => { const request=indexedDB.deleteDatabase('inkAtlasDurable'); request.onsuccess=request.onerror=request.onblocked=resolve; });
    localStorage.setItem('inkAtlas_body_model','female');
  });
  await page.reload();
  await expect(page.locator('#modelStatus')).toContainText(/base mesh|vertices/, { timeout: 30_000 });
  await page.locator('#imageUpload').setInputFiles({name:'sleep-safe.svg',mimeType:'image/svg+xml',buffer:Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><circle cx="4" cy="4" r="3" fill="#cf5d51"/></svg>')});
  await expect.poll(() => page.evaluate(() => ASSETS.some(asset => asset.name === 'sleep-safe'))).toBe(true);
  await page.evaluate(() => { const asset=ASSETS.find(item=>item.name==='sleep-safe'); addTattoo(asset.id,'torso',.45,.55,.12); saveLayout(false); });
  await expect.poll(() => page.evaluate(async () => { const saved=await readDurableLayout(); return !!saved?.customAssets?.some(asset=>asset.name==='sleep-safe')&&saved.tattoos.some(tattoo=>tattoo.asset===saved.customAssets.find(asset=>asset.name==='sleep-safe').id); })).toBe(true);
  await page.evaluate(() => { for(const key of [STORE,BACKUP_STORE,PENDING_STORE])localStorage.removeItem(key); });
  await page.reload();
  await expect.poll(() => page.evaluate(() => ASSETS.some(asset=>asset.name==='sleep-safe')&&tattoos.some(tattoo=>tattoo.asset===ASSETS.find(asset=>asset.name==='sleep-safe').id)), { timeout: 10_000 }).toBe(true);
});

test('refresh during wardrobe loading restores a rendered body and saved project', async({browser},testInfo)=>{
  test.skip(testInfo.project.name!=='desktop');
  const context=await browser.newContext({serviceWorkers:'block',baseURL:'http://127.0.0.1:8765'});
  const page=await context.newPage(),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  const trousers='pants02_ccby_elvs_disco_pants_single_ruffles';
  await page.addInitScript(()=>localStorage.setItem('inkAtlas_body_model','female'));
  await page.goto('/');
  await expect(page.locator('#modelStatus')).toContainText('ready to pose');
  const placement=await page.evaluate(()=>{
    const tattoo=addTattoo('rose','left_calf',.42,.58,.21);
    saveLayout(false);
    return tattoo.id;
  });
  const appearanceFile=await page.evaluate(id=>InkAtlasV7Bridge.appearanceCatalog.find(item=>item.id===id).file,trousers);
  let releaseAsset;
  const assetGate=new Promise(resolve=>{releaseAsset=resolve;});
  let assetRequested;
  const assetRequest=new Promise(resolve=>{assetRequested=resolve;});
  const holdAsset=async route=>{assetRequested();await assetGate;await route.continue().catch(()=>{});};
  const assetPattern=url=>url.pathname.endsWith('/'+appearanceFile.replace(/^\.\//,''));
  await page.route(assetPattern,holdAsset);
  await page.locator('#v7BottomAsset').selectOption('asset:'+trousers);
  await assetRequest;
  await page.reload({waitUntil:'domcontentloaded'});
  releaseAsset();
  await page.unroute(assetPattern,holdAsset);
  await expect(page.locator('#modelStatus')).toContainText('ready to pose');
  expect(await page.evaluate(id=>tattoos.some(tattoo=>tattoo.id===id),placement)).toBe(true);
  await page.locator('#v7BottomAsset').selectOption('asset:'+trousers);
  await expect.poll(()=>page.evaluate(id=>InkAtlasV7Bridge.appearanceAssetStats(id)?.finite,trousers)).toBe(true);

  let releaseBody;
  const bodyGate=new Promise(resolve=>{releaseBody=resolve;});
  await page.route('**/female-base-mesh-base_female.glb',async route=>{await bodyGate;await route.continue();});
  await page.addInitScript(()=>{
    const nextFrame=window.requestAnimationFrame.bind(window),callbacks=[];
    window.requestAnimationFrame=callback=>callbacks.push(callback);
    window.resumeTestFrames=()=>{
      window.requestAnimationFrame=nextFrame;
      for(const callback of callbacks)nextFrame(callback);
    };
  });
  await page.reload({waitUntil:'domcontentloaded'});
  try{
    await expect.poll(()=>page.evaluate(id=>Boolean(window.INK_ATLAS_APPEARANCE_ASSETS?.[id]||window.INK_ATLAS_ASSET_PAYLOADS?.[id]),trousers)).toBe(true);
    expect(await page.evaluate(()=>importedRig)).toBe(null);
  }finally{releaseBody();}
  await expect(page.locator('#modelStatus')).toContainText('ready to pose',{timeout:30_000});
  await page.evaluate(()=>window.resumeTestFrames());
  await expect.poll(()=>page.evaluate(id=>InkAtlasV7Bridge.appearanceAssetStats(id)?.finite,trousers)).toBe(true);
  expect(await page.evaluate(id=>tattoos.some(tattoo=>tattoo.id===id),placement)).toBe(true);
  expect(await page.evaluate(()=>{
    requestDraw();drawScene();
    const pixel=new Uint8Array(4),background=new Uint8Array(4);
    gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,background);
    for(let i=1;i<12;i++){
      gl.readPixels(canvas.width>>1,Math.floor(canvas.height*i/12),1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
      if(pixel.some((value,channel)=>Math.abs(value-background[channel])>15))return true;
    }
    return false;
  })).toBe(true);
  expect(errors).toEqual([]);
  await context.close();
});

test('3D graphics recover after the browser resets them', async({page},testInfo)=>{
  test.skip(testInfo.project.name!=='desktop');
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await openClean(page);
  await page.evaluate(()=>addTattoo('rose','left_forearm',.4,.51,.22));
  await expect.poll(()=>page.evaluate(()=>InkAtlasV7Bridge.decalMeshes.size)).toBeGreaterThan(0);
  const supported=await page.evaluate(()=>{
    const extension=gl.getExtension('WEBGL_lose_context');
    if(!extension)return false;
    window.testRestoreGraphics=()=>extension.restoreContext();
    extension.loseContext();
    return true;
  });
  test.skip(!supported,'Browser cannot simulate a graphics reset');
  await expect(page.locator('#modelStatus')).toContainText('Restoring the 3D view');
  const saved=await page.evaluate(()=>tattoos.map(tattoo=>tattoo.id));
  await page.evaluate(()=>window.testRestoreGraphics());
  await expect(page.locator('#modelStatus')).toContainText('ready to pose');
  await expect.poll(()=>page.evaluate(()=>{
    drawScene();
    return !gl.isContextLost()&&gl.getError()===gl.NO_ERROR&&InkAtlasV7Bridge.decalMeshes.size>0;
  })).toBe(true);
  expect(await page.evaluate(()=>tattoos.map(tattoo=>tattoo.id))).toEqual(saved);
  expect(errors).toEqual([]);
});

test('garment refinement completes for the latest pose after rapid changes',async({page},testInfo)=>{
  test.skip(testInfo.project.name!=='desktop');
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await openClean(page,'female');
  const top='shirts01_cc0_toigo_camisole_top';
  await page.evaluate(id=>InkAtlasV7Bridge.equipAppearanceAsset(id),top);
  await expect.poll(()=>page.evaluate(id=>InkAtlasV7Bridge.appearanceAssetStats(id)?.finite,top)).toBe(true);
  await page.locator('#abductL').fill('40');
  await page.locator('#abductL').fill('80');
  await expect(page.locator('#abductL')).toHaveValue('80');
  await expect.poll(()=>page.evaluate(id=>InkAtlasV7Bridge.appearanceAssetStats(id)?.refinedTriangles||0,top),
    {timeout:20_000}).toBeGreaterThan(0);
  expect(await page.evaluate(()=>pose.leftShoulder)).toBe(80);
  expect(errors).toEqual([]);
});

test('undoing the final tattoo stays empty after reload and remains redoable', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop');
  await page.goto('/');
  await expect(page.locator('#modelStatus')).toContainText(/vertices/, { timeout: 30_000 });
  await page.evaluate(async () => {
    await InkAtlasV7Bridge.layoutReady;
    tattoos = [];
    window.INK_ATLAS_MARK_EMPTY_INTENT();
    saveLayout(false);
    addTattoo('rose', 'left_calf', .997, .513, .18);
    saveLayout(false);
  });
  await page.locator('#v7Undo').click();
  await expect(page.locator('#tatCount')).toHaveText('0 planned');
  await page.reload();
  await expect(page.locator('#modelStatus')).toContainText(/vertices/, { timeout: 30_000 });
  await expect(page.locator('#tatCount')).toHaveText('0 planned');
  await page.locator('#v7Redo').click();
  await expect(page.locator('#tatCount')).toHaveText('1 planned');
  expect(await page.evaluate(() => tattoos[0])).toMatchObject({ part:'left_calf', u:.997, v:.513 });
});

async function visibleCalfPoint(page){
  return page.evaluate(()=>{
    camTarget=[-.59,-2.36,-.28];camDist=3.0;currentYaw=.24;currentPitch=0;
    requestDraw();drawScene();
    const bounds=canvas.getBoundingClientRect();
    for(let x=.35;x<=.66;x+=.02){
      if(hitModel(canvas.width*x,canvas.height*.52)?.part==='left_calf'){
        return {x:bounds.x+bounds.width*x,y:bounds.y+bounds.height*.52};
      }
    }
    throw Error('Calf is outside of the view');
  });
}

test('choosing new artwork cancels a pending tattoo move',async({page},testInfo)=>{
  test.skip(testInfo.project.name!=='desktop');
  await openClean(page,'female');
  const id=await page.evaluate(()=>{
    const tattoo=addTattoo('snake','torso',.43,.57,.18);
    selectTattoo(tattoo.id);
    saveLayout(false);
    return tattoo.id;
  });
  await page.locator('#repositionBtn').click();
  await page.locator('#library').getByRole('button',{name:/Classic rose/}).click();
  const point=await visibleCalfPoint(page);
  await page.mouse.click(point.x,point.y);
  await expect(page.locator('#tatCount')).toHaveText('2 planned');
  expect(await page.evaluate(id=>({original:tattoos.find(tattoo=>tattoo.id===id).part,created:tattoos.at(-1).part}),id))
    .toEqual({original:'torso',created:'left_calf'});
  await expect(page.locator('#glCanvas')).not.toHaveClass(/placing/);
  await page.locator('#repositionBtn').click();
  await page.locator('#searchInput').focus();
  await page.keyboard.press('Escape');
  await expect(page.locator('#glCanvas')).not.toHaveClass(/placing/);
});

test('generated artwork and inward hip pose survive a reload',async({page},testInfo)=>{
  test.skip(testInfo.project.name!=='desktop');
  await page.addInitScript(()=>localStorage.setItem('inkAtlas_body_model','female'));
  await page.goto('/');
  await expect(page.locator('#modelStatus')).toContainText('ready to pose');
  await page.locator('#generatorPrompt').fill('Mountain and fern');
  await page.locator('#generateTattooBtn').click();
  const generated=page.locator('#library [data-asset^="generated_"]').first();
  await expect(generated).toBeVisible();
  const id=await generated.getAttribute('data-asset');
  const point=await visibleCalfPoint(page);
  await page.mouse.click(point.x,point.y);
  await expect(page.locator('#tatCount')).toHaveText('1 planned');
  await page.locator('#hipL').fill('-19');
  await page.locator('#saveBtn').click();
  await page.reload();
  await expect(page.locator('#modelStatus')).toContainText('ready to pose');
  await expect(page.locator('#tatCount')).toHaveText('1 planned');
  await expect(page.locator('#hipL')).toHaveValue('-19');
  expect(await page.evaluate(id=>({asset:tattoos[0]?.asset,loaded:imgCache[id]?.naturalWidth>0}),id)).toEqual({asset:id,loaded:true});
});

test('layout import rejects malformed input and applies a valid empty layout as one edit',async({page},testInfo)=>{
  test.skip(testInfo.project.name!=='desktop');
  await page.goto('/');
  await expect(page.locator('#modelStatus')).toContainText('ready to pose');
  const baseline=await page.evaluate(()=>{
    const tattoo=addTattoo('rose','left_calf',.53,.61,.22);
    saveLayout(false);
    return {id:tattoo.id,model:InkAtlasV7Bridge.bodySettings.modelType,height:InkAtlasV7Bridge.bodySettings.heightCm};
  });
  const importLayout=layout=>page.locator('#jsonImport').setInputFiles({
    name:'ink-atlas-regression.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(layout))
  });
  await importLayout({bodySettings:{modelType:'female',heightCm:195}});
  await expect(page.locator('#toast')).toContainText('Not a tattoo layout');
  expect(await page.evaluate(()=>({
    id:tattoos[0]?.id,model:InkAtlasV7Bridge.bodySettings.modelType,height:InkAtlasV7Bridge.bodySettings.heightCm,
  }))).toEqual(baseline);
  await importLayout({format:'InkAtlas/3',tattoos:[],pose:{leftHip:-22,rightKnee:800},bodySettings:{heightCm:194}});
  await expect(page.locator('#toast')).toContainText('Layout imported successfully');
  await expect(page.locator('#tatCount')).toHaveText('0 planned');
  await expect(page.locator('#bodyHeight')).toHaveValue('194');
  await expect(page.locator('#hipL')).toHaveValue('-22');
  await expect(page.locator('#kneeR')).toHaveValue('135');
  await page.locator('#v7Undo').click();
  await expect(page.locator('#tatCount')).toHaveText('1 planned');
  await expect(page.locator('#bodyHeight')).toHaveValue(String(baseline.height));
  await page.locator('#v7Redo').click();
  await page.reload();
  await expect(page.locator('#modelStatus')).toContainText('ready to pose');
  await expect(page.locator('#tatCount')).toHaveText('0 planned');
  await expect(page.locator('#hipL')).toHaveValue('-22');
});

test('a model switch from import restores the accepted pose and placements',async({page},testInfo)=>{
  test.skip(testInfo.project.name!=='desktop');
  await page.goto('/');
  await expect(page.locator('#bodyModelType')).toHaveValue('male');
  await expect(page.locator('#modelStatus')).toContainText('ready to pose');
  await page.locator('#jsonImport').setInputFiles({
    name:'feminine-project.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({
      format:'InkAtlas/3',tattoos:[{id:'imported_rose',asset:'rose',part:'left_calf',u:.52,v:.58,size:.2}],
      pose:{leftHip:-20,leftKnee:66},bodySettings:{modelType:'female',heightCm:168}
    }))
  });
  await expect(page.locator('#bodyModelType')).toHaveValue('female');
  await expect(page.locator('#modelStatus')).toContainText('ready to pose');
  await expect(page.locator('#bodyHeight')).toHaveValue('168');
  await expect(page.locator('#hipL')).toHaveValue('-20');
  await expect(page.locator('#kneeL')).toHaveValue('66');
  expect(await page.evaluate(()=>tattoos[0])).toMatchObject({id:'imported_rose',part:'left_calf',u:.52,v:.58});
});

test('pose analysis preserves the active pose and its saved values while it runs',async({page},testInfo)=>{
  test.skip(testInfo.project.name!=='desktop');
  await openClean(page);
  await page.evaluate(()=>{
    const tattoo=addTattoo('rose','left_forearm',.5,.75,.32);
    selectTattoo(tattoo.id);
  });
  await page.locator('#elbowL').fill('38');
  await page.locator('#v7Analyze').click();
  await expect(page.locator('.v7-analysis-progress')).toBeVisible();
  expect(await page.evaluate(()=>pose.leftElbow)).toBe(38);
  await page.locator('#elbowL').fill('72');
  await page.locator('#saveBtn').click();
  const saved=await page.evaluate(()=>({active:pose.leftElbow,stored:readStoredLayout()?.pose?.leftElbow}));
  expect(saved).toEqual({active:72,stored:72});
  await expect(page.locator('.v7-joint-row')).toHaveCount(8,{timeout:30_000});
  expect(await page.evaluate(()=>pose.leftElbow)).toBe(72);
  await expect(page.locator('#elbowL')).toHaveValue('72');
});

test('the stencil exports the calibrated width and artwork aspect ratio',async({page},testInfo)=>{
  test.skip(testInfo.project.name!=='desktop');
  await page.addInitScript(()=>{window.open=()=>null;});
  await openClean(page);
  await page.evaluate(()=>{
    const tattoo=addTattoo('snake','left_thigh',.5,.7,.33);
    selectTattoo(tattoo.id);
  });
  const input=page.locator('#tattooWidthCm');
  await input.fill('11.6');
  await input.press('Tab');
  await expect(input).toHaveValue('11.6');
  const expected=await page.evaluate(()=>{
    const tattoo=tattoos.find(item=>item.id===selectedId);
    return (11.6/assetMap()[tattoo.asset].ratio).toFixed(1);
  });
  const pending=page.waitForEvent('download');
  await page.locator('#v7Stencil').click();
  const download=await pending;
  const html=await require('node:fs/promises').readFile(await download.path(),'utf8');
  expect(html).toContain(`width:11.6cm;height:${expected}cm`);
  expect(html).toContain(`Target size: 11.6 × ${expected} cm`);
});

test('a newer compact save restores placements with artwork from durable storage', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop');
  await page.goto('/');
  await expect(page.locator('#modelStatus')).toContainText(/vertices/, { timeout: 30_000 });
  await page.locator('#imageUpload').setInputFiles({
    name:'durable-art.svg', mimeType:'image/svg+xml',
    buffer:Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12"><circle cx="6" cy="6" r="4"/></svg>')
  });
  await expect.poll(() => page.evaluate(() => ASSETS.some(asset => asset.name === 'durable-art'))).toBe(true);
  await page.evaluate(async () => {
    const asset = ASSETS.find(item => item.name === 'durable-art');
    const tattoo = addTattoo(asset.id, 'left_calf', .3, .46);
    saveLayout(false);
    await layoutCommit;
    const saved = await readDurableLayout();
    const newer = { ...saved, date:new Date(Date.now()+3000).toISOString(),
      tattoos:[{ ...tattoo, u:.64 }], customAssets:[], artworkInDurableStore:true };
    localStorage.setItem(STORE, JSON.stringify(newer));
  });
  // Navigate without running the old page's lifecycle saving hooks.
  const recovered=await page.context().newPage();
  await recovered.goto('/');
  await expect(recovered.locator('#modelStatus')).toContainText(/vertices/, { timeout: 30_000 });
  expect(await recovered.evaluate(() => ({
    placement:tattoos[0], found:ASSETS.some(asset => asset.name === 'durable-art')
  }))).toMatchObject({ placement:{ part:'left_calf', u:.64 }, found:true });
});

test('camera movement leaves the selected tattoo at its exact coordinates',async({page},testInfo)=>{
  test.skip(testInfo.project.name!=='desktop');
  await openClean(page,'female');
  const expected={u:.387,v:.541,rotation:13};
  await page.evaluate(expected=>{
    const tattoo=addTattoo('rose','left_calf',expected.u,expected.v,.20,{rotation:expected.rotation});
    selectTattoo(tattoo.id);
  },expected);
  const surface=await page.locator('#glCanvas').boundingBox();
  const x=surface.x+surface.width*.26,y=surface.y+surface.height*.80;
  await page.mouse.move(x,y);
  await page.mouse.down();
  await page.mouse.move(x-40,y-20,{steps:5});
  await page.mouse.up();
  expect(await page.evaluate(()=>tattoos.find(tattoo=>tattoo.id===selectedId))).toMatchObject(expected);
  await page.locator('#generatorPrompt').fill('Rose 12');
  await page.locator('#generatorPrompt').press('Backspace');
  expect(await page.evaluate(()=>tattoos.find(tattoo=>tattoo.id===selectedId))).toMatchObject(expected);
});

test('the first installed shell reloads completely offline', async ({ page, context }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop');
  await page.goto('/');
  await expect(page.locator('#modelStatus')).toContainText(/vertices/, { timeout:30_000 });
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  try{
    await page.reload();
    await expect(page.locator('#modelStatus')).toContainText(/vertices/, { timeout:30_000 });
    await expect(page.locator('#v7Undo')).toBeVisible();
  }finally{
    await context.setOffline(false);
  }
});

test('desktop studio remains collision-free', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop');
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await openClean(page, 'male');
  await expect(page.locator('#glCanvas')).toBeVisible();
  await expect(page.locator('.v7-toolbar')).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('desktop-model-render.png') });
  await expect(page).toHaveScreenshot('desktop-studio.png', { mask: [page.locator('#glCanvas')] });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  expect(errors).toEqual([]);
});

test('feminine model supports covered and non-explicit unclothed planning', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop');
  await openClean(page, 'female');
  await expect(page.locator('#bodyModelType')).toHaveValue('female');
  await expect(page.locator('#v7Outfit')).toHaveValue('none');
  await expect(page.locator('#v7Outfit option[value="none"]')).toHaveCount(1);
  await expect(page.locator('#v7Outfit option')).toHaveCount(22);
  await expect(page.locator('#v7Outfit option[value="sport"]')).toHaveCount(0);
  await page.locator('#v7BreastSize').fill('0');
  expect(await page.evaluate(() => window.INK_ATLAS_MEASUREMENTS.breastSize)).toBe(0);
  await page.locator('#v7BreastSize').fill('200');
  await expect(page.locator('#v7BreastSizeOut')).toHaveValue('200');
  expect(await page.evaluate(() => window.INK_ATLAS_MEASUREMENTS.breastSize)).toBe(200);
  await expect(page.locator('#glCanvas')).toHaveScreenshot('feminine-max-volume.png', { maxDiffPixelRatio: .10 });
  await page.screenshot({ path: testInfo.outputPath('feminine-covered-render.png') });
  await expect(page).toHaveScreenshot('desktop-feminine-covered.png', { mask: [page.locator('#glCanvas')] });
});

test('pose extremes keep the corrected shoulder surface stable', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop');
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await openClean(page, 'female');
  for (const id of ['#abductL', '#abductR']) await page.locator(id).fill('150');
  await page.locator('#forwardL').fill('58');
  await page.locator('#forwardR').fill('-35');
  await page.locator('#twistL').fill('45');
  await page.locator('#twistR').fill('-45');
  for (const id of ['#elbowL', '#elbowR']) await page.locator(id).fill('90');
  await page.locator('#v7TopAsset').selectOption('asset:shirts01_cc0_toigo_keyhole_tank_top');
  await page.waitForTimeout(250);
  await expect(page.locator('#glCanvas')).toHaveScreenshot('feminine-pose-extremes.png', { maxDiffPixelRatio: .10 });
  await page.locator('#v7Calibrate').click();
  await expect(page.locator('#v7CalibrationModal')).toBeVisible();
  await page.locator('#v7CalibrationModal .v7-close').click();
  expect(errors).toEqual([]);
});

test('MakeHuman wardrobe, hair and facial hair controls render and persist', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop');
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await openClean(page, 'male');
  const chosen=['shirts03_ccby_drednicolson_asymmetric_tunic_and_sash','shoes02_ccby_dressupdoc_balletflat1','gloves01_cc0_culturalibre_hero_heroine_gloves_1','hats03_cc_by_elvs_slouchy_beanie1','glasses01_cc0_ews_3d_glasses','hair01_cc0_learning_anime_hair','bodyparts05_cc0_culturalibre_faun_beard'];
  await page.locator('#v7TopAsset').selectOption(`asset:${chosen[0]}`);
  await page.locator('#v7Shoes').selectOption(`asset:${chosen[1]}`);
  await page.locator('#v7Gloves').selectOption(`asset:${chosen[2]}`);
  await page.locator('#v7Hat').selectOption(`asset:${chosen[3]}`);
  await page.locator('#v7Eyewear').selectOption(`asset:${chosen[4]}`);
  await page.locator('#v7HairStyle').selectOption(`asset:${chosen[5]}`);
  await page.locator('#v7FacialHair').selectOption(`asset:${chosen[6]}`);
  await page.waitForTimeout(450);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('inkAtlas_tattoo_v1')).bodySettings);
  expect(saved.equippedAssets).toEqual(expect.arrayContaining(chosen));
  for(const legacy of ['outfit','shoes','socks','gloves','hat','eyewear','hairStyle','facialHair'])expect(saved[legacy]).toBeUndefined();
  await page.screenshot({ path: testInfo.outputPath('styled-model-render.png') });
  expect(errors).toEqual([]);
});

test('downloaded MakeHuman assets deform with the body and persist', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop');
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await openClean(page, 'male');
  await expect(page.locator('#v7TopAsset option')).toHaveCount(43);
  await page.locator('#v7TopAsset').selectOption('asset:shirts01_cc0_toigo_keyhole_tank_top');
  await expect.poll(() => page.evaluate(() => window.INK_ATLAS_MEASUREMENTS.equippedAssets?.includes('shirts01_cc0_toigo_keyhole_tank_top'))).toBe(true);
  await page.locator('#abductL').fill('125');
  await page.locator('#abductR').fill('125');
  await page.waitForTimeout(300);
  const stats = await page.evaluate(() => window.InkAtlasV7Bridge.appearanceAssetStats('shirts01_cc0_toigo_keyhole_tank_top'));
  expect(stats.finite).toBe(true);
  expect(stats.vertices).toBe(823);
  expect(stats.min[0]).toBeGreaterThan(-3);
  expect(stats.max[0]).toBeLessThan(3.4);
  expect(stats.min[1]).toBeGreaterThan(-3.5);
  expect(stats.max[1]).toBeLessThan(3.6);
  const saved=await page.evaluate(() => JSON.parse(localStorage.getItem('inkAtlas_tattoo_v1')).bodySettings.equippedAssets);
  expect(saved).toContain('shirts01_cc0_toigo_keyhole_tank_top');
  expect(errors).toEqual([]);
});

test('face, hair and grooming details use the shared adaptive asset path', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop');
  const errors=[];page.on('pageerror',error=>errors.push(error.message));await openClean(page,'male');
  await page.locator('#v7HairStyle').selectOption('asset:hair01_cc0_learning_anime_hair');
  await page.locator('#v7FacialHair').selectOption('asset:bodyparts05_cc0_wdg_scruffy_beard');
  await page.locator('#v7EyebrowStyle').selectOption('asset:eyebrows01_cc0_mindfront_eyebrows_01');
  await page.locator('#v7EyelashStyle').selectOption('asset:eyelashes01_cc0_mindfront_eyelashes_01');
  await page.locator('#v7EyeStyle').selectOption('asset:makehuman_system_assets_cc0_high_poly');
  await page.locator('#v7FingerNailStyle').selectOption('asset:bodyparts04_cc0_wolgade_female_fingernails');
  await page.locator('#v7ToeNailStyle').selectOption({index:1});
  await page.locator('#v7NoseShape').selectOption({index:1});
  await page.locator('[data-measure="chestCm"]').fill('118');
  await page.locator('[data-measure="shoulderCm"]').fill('54');
  await page.waitForTimeout(450);
  for(const id of ['hair01_cc0_learning_anime_hair','bodyparts05_cc0_wdg_scruffy_beard','makehuman_system_assets_cc0_high_poly']){const stats=await page.evaluate(id=>window.InkAtlasV7Bridge.appearanceAssetStats(id),id);expect(stats?.finite).toBe(true);}
  const beard=await page.evaluate(()=>window.InkAtlasV7Bridge.appearanceAssetStats('bodyparts05_cc0_wdg_scruffy_beard'));expect(beard.min[1]).toBeGreaterThan(2.25);expect(beard.max[1]).toBeLessThan(3.08);
  await page.evaluate(()=>window.InkAtlasV7Bridge.focusBodyRegion('head'));
  await page.waitForTimeout(250);
  await page.screenshot({path:testInfo.outputPath('adaptive-grooming-render.png')});
  await expect(page.locator('#glCanvas')).toHaveScreenshot('adaptive-grooming.png',{maxDiffPixelRatio:.08});expect(errors).toEqual([]);
});

test('feminine face keeps fine features aligned with anatomy changes',async({page},testInfo)=>{
  test.skip(testInfo.project.name!=='desktop');const errors=[];page.on('pageerror',error=>errors.push(error.message));await openClean(page,'female');
  await page.locator('#v7EyebrowStyle').selectOption('asset:eyebrows01_cc0_mindfront_eyebrows_01');
  await page.locator('#v7EyelashStyle').selectOption('asset:eyelashes01_cc0_mindfront_eyelashes_01');
  await page.locator('#v7EyeStyle').selectOption('asset:makehuman_system_assets_cc0_high_poly');
  await page.locator('#v7NoseShape').selectOption('nose_jujube_greek_statue_nose');
  await page.locator('#v7EarShape').selectOption('ears_elvs_flap_ears_2');
  await page.locator('#v7CheekShape').selectOption('cheeks_elvs_chipmunk_cheeks_low_1');
  await page.evaluate(()=>window.InkAtlasV7Bridge.focusBodyRegion('head'));await page.waitForTimeout(350);
  for(const id of ['eyebrows01_cc0_mindfront_eyebrows_01','eyelashes01_cc0_mindfront_eyelashes_01','makehuman_system_assets_cc0_high_poly']){const stats=await page.evaluate(id=>window.InkAtlasV7Bridge.appearanceAssetStats(id),id);expect(stats?.finite).toBe(true);expect(stats?.deformationMode).toBe('paired anatomical head frames');}
  await expect(page.locator('#glCanvas')).toHaveScreenshot('feminine-adaptive-face.png',{maxDiffPixelRatio:.08});expect(errors).toEqual([]);
});

for (const model of ['male','female']) test(`${model} body keeps MakeHuman assets fitted through combined shape and pose extremes`, async ({page},testInfo)=>{
  test.skip(testInfo.project.name!=='desktop');const errors=[];page.on('pageerror',error=>errors.push(error.message));await openClean(page,model);
  const baselineMask=await page.evaluate(()=>window.InkAtlasV7Bridge.appearanceBodyMaskStats().hiddenTriangles);
  const ids=['shirts01_cc0_toigo_camisole_top','pants02_ccby_punkduck_female_tight_jeans','shoes02_ccby_punkduck_comfortable_sneakers','gloves01_cc0_toigo_gloves_long','hair02_ccby_elvs_micky_afro','glasses02_ccby_punkduck_sport_sunglasses'];
  for(const id of ids)await page.evaluate(id=>window.InkAtlasV7Bridge.equipAppearanceAsset(id),id);
  await expect.poll(()=>page.evaluate(ids=>ids.every(id=>window.InkAtlasV7Bridge.appearanceAssetStats(id)?.finite===true),ids)).toBe(true);
  const dressedMask=await page.evaluate(()=>window.InkAtlasV7Bridge.appearanceBodyMaskStats());expect(dressedMask.hiddenTriangles).toBe(baselineMask);expect(dressedMask.hiddenVertices).toBe(0);
  for(const [key,value] of Object.entries({chestCm:125,waistCm:115,hipsCm:125,bicepsCm:48,thighsCm:76,shoulderCm:57}))await page.locator(`[data-measure="${key}"]`).fill(String(value));
  if(model==='female')await page.locator('#v7BreastSize').fill('200');
  for(const [id,value] of Object.entries({abductL:145,abductR:135,forwardL:70,forwardR:-35,twistL:60,twistR:-60,elbowL:125,elbowR:110,hipL:45,hipR:-20,kneeL:110,kneeR:95}))await page.locator(`#${id}`).fill(String(value));
  await page.waitForTimeout(700);
  const stats=await page.evaluate(ids=>Object.fromEntries(ids.map(id=>[id,window.InkAtlasV7Bridge.appearanceAssetStats(id)])),ids);
  expect(stats.shoes02_ccby_punkduck_comfortable_sneakers.vertices).toBe(1078);
  for(const [,result] of Object.entries(stats)){expect(result.bound).toBe(true);expect(result.finite).toBe(true);expect(result.invalidVertices).toBe(0);expect(result.deformationMode).toMatch(/(?:head frame|MakeHuman proxy binding|topology-preserving body displacement field|authored per-foot frame transfer|anatomical closed-glove replacement geometry)/);expect(Math.max(...result.max.map(Math.abs),...result.min.map(Math.abs))).toBeLessThan(8);if(result.surfaceCollision){expect(result.surfaceCollision.minAfter).toBeGreaterThanOrEqual(result.surfaceCollision.clearance-.0001);expect(result.maxClearanceCorrection).toBeLessThanOrEqual(.15);}else if(result.maxClearanceCorrection!==undefined)expect(result.maxClearanceCorrection).toBeLessThanOrEqual(.0251);}
  await page.screenshot({path:testInfo.outputPath(`${model}-adaptive-assets.png`)});
  for(const id of ids)await page.evaluate(id=>window.InkAtlasV7Bridge.removeAppearanceAsset(id),id);
  await expect.poll(()=>page.evaluate(()=>window.InkAtlasV7Bridge.appearanceBodyMaskStats().hiddenTriangles)).toBe(baselineMask);expect(errors).toEqual([]);
});

test('all face-shape choices remain smooth, finite and bounded', async ({page},testInfo)=>{
  test.skip(testInfo.project.name!=='desktop');const errors=[];page.on('pageerror',error=>errors.push(error.message));await openClean(page,'male');
  for(const selector of ['#v7NoseShape','#v7EarShape','#v7CheekShape']){const values=await page.locator(`${selector} option`).evaluateAll(options=>options.slice(1).map(option=>option.value));for(const value of values){await page.locator(selector).selectOption(value);await expect.poll(()=>page.evaluate(id=>importedRig.anatomyMorphStats(id),value)).not.toBeNull();const result=await page.evaluate(id=>({stats:importedRig.anatomyMorphStats(id),finite:parts.every(part=>Array.from(part.positions).every(Number.isFinite))}),value);expect(result.finite).toBe(true);expect(result.stats.deformationMode).toBe('MakeHuman target surface transfer');expect(result.stats.maxDisplacement).toBeLessThan(.08);expect(result.stats.strength).toBeGreaterThan(.1);await page.locator(selector).selectOption('none');}}
  await page.locator('#v7NoseShape').selectOption('nose_elvs_bulbous_nose_1');await page.locator('#v7EarShape').selectOption('ears_elvs_flap_ears_1');await page.locator('#v7CheekShape').selectOption('cheeks_elvs_high_chubby_cheekbones_1');await page.evaluate(()=>window.InkAtlasV7Bridge.focusBodyRegion('head'));await expect(page.locator('#glCanvas')).toHaveScreenshot('bounded-face-shapes.png',{maxDiffPixelRatio:.10});expect(errors).toEqual([]);
});

test('head appearance controls are continuous, rigid where required, and free of implementation copy',async({page},testInfo)=>{
  test.skip(testInfo.project.name!=='desktop');await openClean(page,'male');
  expect(await page.evaluate(()=>new Set(parts).size===parts.length)).toBe(true);
  await expect(page.locator('#v7LipTone')).toBeVisible();await page.locator('#v7LipTone').fill('0');expect(await page.evaluate(()=>window.INK_ATLAS_MEASUREMENTS.lipColor)).toBe('#623b3d');await page.locator('#v7LipTone').fill('100');expect(await page.evaluate(()=>window.INK_ATLAS_MEASUREMENTS.lipColor)).toBe('#efb7ae');
  await expect(page.locator('#v7FacialHairTone')).toBeVisible();await page.locator('#v7FacialHairTone').fill('0');expect(await page.evaluate(()=>window.INK_ATLAS_MEASUREMENTS.facialHairColor)).toBe('#171412');await page.locator('#v7FacialHairTone').fill('75');expect(await page.evaluate(()=>window.INK_ATLAS_MEASUREMENTS.facialHairColor)).toBe('#e4cb94');await page.locator('#v7FacialHairTone').fill('100');expect(await page.evaluate(()=>window.INK_ATLAS_MEASUREMENTS.facialHairColor)).toBe('#f2f0ea');
  await expect(page.locator('#v7EyebrowTone')).toBeVisible();await page.locator('#v7EyebrowTone').fill('75');expect(await page.evaluate(()=>window.INK_ATLAS_MEASUREMENTS.eyebrowColor)).toBe('#e4cb94');await page.locator('#v7EyebrowTone').fill('100');expect(await page.evaluate(()=>window.INK_ATLAS_MEASUREMENTS.eyebrowColor)).toBe('#f2f0ea');
  await expect(page.locator('#v7EyelashTone')).toBeVisible();await page.locator('#v7EyelashTone').fill('0');expect(await page.evaluate(()=>window.INK_ATLAS_MEASUREMENTS.eyelashColor)).toBe('#171412');await page.locator('#v7EyelashTone').fill('75');expect(await page.evaluate(()=>window.INK_ATLAS_MEASUREMENTS.eyelashColor)).toBe('#e4cb94');
  await page.evaluate(id=>window.InkAtlasV7Bridge.equipAppearanceAsset(id),'hats03_cc_by_elvs_male_trilby_hat');await expect.poll(()=>page.evaluate(()=>window.InkAtlasV7Bridge.appearanceAssetStats('hats03_cc_by_elvs_male_trilby_hat')?.finite)).toBe(true);const hat=await page.evaluate(()=>window.InkAtlasV7Bridge.appearanceAssetStats('hats03_cc_by_elvs_male_trilby_hat'));expect(hat.deformationMode).toBe('rigid head fit');const current=hat.max.map((value,index)=>value-hat.min[index]),rest=hat.restMax.map((value,index)=>value-hat.restMin[index]),ratios=current.map((value,index)=>value/rest[index]);expect(Math.max(...ratios)-Math.min(...ratios)).toBeLessThan(.002);
  await page.evaluate(id=>window.InkAtlasV7Bridge.removeAppearanceAsset(id),'hats03_cc_by_elvs_male_trilby_hat');await page.evaluate(id=>window.InkAtlasV7Bridge.equipAppearanceAsset(id),'hats03_cc_by_mindfront_patrol_cap');await expect.poll(()=>page.evaluate(()=>window.InkAtlasV7Bridge.appearanceAssetStats('hats03_cc_by_mindfront_patrol_cap')?.deformationMode)).toBe('rigid head fit');const patrol=await page.evaluate(()=>window.InkAtlasV7Bridge.appearanceAssetStats('hats03_cc_by_mindfront_patrol_cap'));expect(patrol.finite).toBe(true);expect(patrol.placementCalibration).toEqual([0,-.04,0]);
  await page.evaluate(id=>window.InkAtlasV7Bridge.removeAppearanceAsset(id),'hats03_cc_by_mindfront_patrol_cap');await page.locator('#v7EyeStyle').selectOption('asset:makehuman_system_assets_cc0_high_poly');await page.locator('#v7EyelashStyle').selectOption('asset:eyelashes01_cc0_mindfront_eyelashes_01');await page.locator('#v7EyeColor').fill('#2866ba');await page.evaluate(()=>window.InkAtlasV7Bridge.focusBodyRegion('head'));await page.waitForTimeout(300);await expect(page.locator('#glCanvas')).toHaveScreenshot('iris-only-colour-and-lashes.png',{maxDiffPixelRatio:.08});
  const copy=await page.locator('body').innerText();expect(copy).not.toMatch(/corrective shoulder skinning|legacy interface|previous app version|as requested/i);
});

test('body-volume controls use their full ranges and hair does not cover the face',async({page},testInfo)=>{
  test.skip(testInfo.project.name!=='desktop');const errors=[];page.on('pageerror',error=>errors.push(error.message));await openClean(page,'female');
  await expect(page.locator('#v7BreastSize')).toHaveAttribute('max','400');await page.locator('#v7BreastSize').fill('400');await page.locator('#v7ButtSize').fill('200');await page.locator('#v7MuscleDefinition').fill('100');
  expect(await page.evaluate(()=>({breast:INK_ATLAS_MEASUREMENTS.breastSize,butt:INK_ATLAS_MEASUREMENTS.buttSize,muscle:INK_ATLAS_MEASUREMENTS.muscleDefinition}))).toEqual({breast:400,butt:200,muscle:100});
  await page.evaluate(()=>InkAtlasV7Bridge.focusBodyRegion('head'));await page.waitForTimeout(120);const renderedHash=()=>page.evaluate(()=>{drawScene();const pixels=new Uint8Array(canvas.width*canvas.height*4);gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);let hash=2166136261;for(let at=0;at<pixels.length;at+=17)hash=Math.imul(hash^pixels[at],16777619);return hash>>>0;}),bare=await renderedHash();
  await page.evaluate(async id=>{await InkAtlasV7Bridge.equipAppearanceAsset(id);return InkAtlasV7Bridge.visibleAppearanceAssetIds();},'hair01_cc0_learning_anime_hair');await page.waitForTimeout(300);const hair=await page.evaluate(()=>InkAtlasV7Bridge.appearanceAssetStats('hair01_cc0_learning_anime_hair'));expect(hair.finite).toBe(true);expect(hair.deformationMode).toContain('authored scalp fit');expect(await page.evaluate(()=>InkAtlasV7Bridge.visibleAppearanceAssetIds())).toContain('hair01_cc0_learning_anime_hair');expect(await renderedHash()).not.toBe(bare);expect(await page.evaluate(()=>InkAtlasV7Bridge.appearancePassStats())).toEqual([]);await page.locator('#glCanvas').screenshot({path:testInfo.outputPath('female-authored-hair.png')});expect(errors).toEqual([]);
});

for (const model of ['female','male']) {
  test(`${model} segment length and thickness controls keep artwork attached and save the shape`,async({page},testInfo)=>{
    test.skip(testInfo.project.name!=='desktop');
    await page.addInitScript(model=>localStorage.setItem('inkAtlas_body_model',model),model);
    await page.goto('/');
    await expect(page.locator('#modelStatus')).toContainText('ready to pose');
    await page.evaluate(()=>InkAtlasV7Bridge.layoutReady);
    await page.getByText('Segment proportions',{exact:true}).click();
    await expect(page.getByText('Segment proportions',{exact:true}).locator('..').locator('[data-detail]')).toHaveCount(20);
    const id=await page.evaluate(()=>{
      const ink=addTattoo('rose','right_forearm',.51,.45,.17);
      saveLayout(false);
      return ink.id;
    });
    const measurements=()=>page.evaluate(()=>{
      const p=key=>importedRig.accessoryJoint('right',key);
      return {
        forearm:Math.hypot(...sub(p('lowerarm01'),p('wrist'))),
        upperArm:Math.hypot(...sub(p('lowerarm01'),p('upperarm01'))),
        calf:Math.hypot(...sub(p('foot'),p('lowerleg01')))
      };
    });
    const baseline=await measurements();
    await page.locator('#v7Detail-forearmLength').fill('20');
    await expect.poll(async()=>(await measurements()).forearm).toBeGreaterThan(baseline.forearm*1.14);
    expect((await measurements()).upperArm).toBeCloseTo(baseline.upperArm,2);
    await page.locator('#v7Detail-lowerLegLength').fill('-17');
    await expect.poll(async()=>(await measurements()).calf).toBeLessThan(baseline.calf*.88);
    await page.locator('#v7Detail-lowerLegThickness').fill('14');
    expect(await page.evaluate(id=>InkAtlasV7Bridge.decalMeshStats(id)?.exactSurface,id)).toBe(true);
    await page.reload();
    await expect(page.locator('#modelStatus')).toContainText('ready to pose');
    await expect(page.locator('#v7Detail-forearmLength')).toHaveValue('20');
    await expect(page.locator('#v7Detail-lowerLegThickness')).toHaveValue('14');
    expect(await page.evaluate(id=>tattoos.some(t=>t.id===id),id)).toBe(true);
  });
}

test('breast and butt volume isolate the intended anatomy',async({page},testInfo)=>{
  test.skip(testInfo.project.name!=='desktop');
  const distance=(a,b)=>Math.hypot(...a.map((value,index)=>value-b[index]));
  await openClean(page,'female');
  await page.locator('#v7BreastSize').fill('50');await page.waitForTimeout(100);const breastBase=await page.evaluate(()=>InkAtlasV7Bridge.bodyMorphRegionStats()),nippleBase=await page.evaluate(()=>partById.torso.nippleUVs.map(uv=>[...uv]));
  const lowerLegGeometry=()=>page.evaluate(()=>{
    const points=[];
    for(let vertex=0;vertex<importedRig.surfaceVertexCount;vertex++){
      if(importedRig.neutralPoint(vertex)[1]<-2.24)points.push(...importedRig.worldPoint(vertex));
    }
    return points;
  });
  const lowerLegAtBaseline=await lowerLegGeometry();
  let projection=breastBase.breastLobes.mean[2];
  for(const volume of [110,170,230,290]){
    await page.locator('#v7BreastSize').fill(String(volume));
    const shape=await page.evaluate(async()=>{
      await new Promise(resolve=>requestAnimationFrame(resolve));
      return InkAtlasV7Bridge.bodyMorphRegionStats();
    });
    expect(shape.breastLobes.mean[2]).toBeGreaterThan(projection);
    expect(distance(shape.lowerChest.mean,breastBase.lowerChest.mean)).toBeLessThan(1e-4);
    expect(await page.evaluate(()=>partById.torso.nippleUVs)).toEqual(nippleBase);
    projection=shape.breastLobes.mean[2];
  }
  const forwardMedialClearance=()=>page.evaluate(()=>{
    let nearest=Infinity,count=0;
    for(let vertex=0;vertex<importedRig.surfaceVertexCount;vertex++){
      const [x,y,z]=importedRig.neutralPoint(vertex),ax=Math.abs(x);
      if(ax<.035||ax>.33||y<1.38||y>1.8||z<.10)continue;
      const [posedX,,posedZ]=importedRig.worldPoint(vertex);
      if(posedZ<=.28)continue;
      nearest=Math.min(nearest,Math.sign(x)*posedX);
      count++;
    }
    return {nearest,count};
  });
  await page.locator('#v7BreastSize').fill('328');await page.waitForTimeout(100);
  const workingVolumeClearance=await forwardMedialClearance();
  await page.locator('#v7BreastSize').fill('400');await page.waitForTimeout(100);const breastMax=await page.evaluate(()=>InkAtlasV7Bridge.bodyMorphRegionStats()),nippleState=await page.evaluate(()=>{const torso=partById.torso,inner=[];for(let vertex=0;vertex<torso.positions.length/3;vertex++){const at=vertex*3,x=torso.positions[at],y=torso.positions[at+1],z=torso.positions[at+2];if(x>0&&y>.85&&y<1.55&&z>.20)inner.push(x);}return {uvs:torso.nippleUVs.map(uv=>[...uv]),innerGap:2*Math.min(...inner)};});
  expect(await lowerLegGeometry()).toEqual(lowerLegAtBaseline);
  expect(breastBase.sternum.count).toBeGreaterThan(20);expect(breastBase.breastLobes.count).toBeGreaterThan(100);
  const breastMotion=distance(breastMax.breastLobes.mean,breastBase.breastLobes.mean),sternumMotion=distance(breastMax.sternum.mean,breastBase.sternum.mean),lowerChestMotion=distance(breastMax.lowerChest.mean,breastBase.lowerChest.mean);
  expect(breastBase.lowerChest.count).toBeGreaterThan(40);expect(breastMotion).toBeGreaterThan(.10);expect(sternumMotion).toBeLessThan(1e-4);expect(lowerChestMotion).toBeLessThan(1e-4);
  // Use each vertex's neutral side to detect crossings that an unsigned gap misses.
  for(const clearance of [workingVolumeClearance,await forwardMedialClearance()]){
    expect(clearance.count).toBeGreaterThan(20);
    expect(clearance.nearest).toBeGreaterThan(.005);
    expect(clearance.nearest).toBeLessThan(.035);
  }
  expect(nippleState.innerGap).toBeLessThan(.05);expect(nippleState.innerGap).toBeGreaterThan(.0001);expect(nippleState.uvs).toEqual([[.37260722827911374,.5782814906747],[.6273927717208863,.5782814906747]]);expect(nippleState.uvs).toEqual(nippleBase);
  expect(distance(breastMax.centralPelvis.mean,breastBase.centralPelvis.mean)).toBeLessThan(1e-5);
  await openClean(page,'male');
  await page.locator('#v7ButtSize').fill('50');await page.waitForTimeout(100);const buttBase=await page.evaluate(()=>InkAtlasV7Bridge.bodyMorphRegionStats());
  await page.locator('#v7ButtSize').fill('200');await page.waitForTimeout(100);const buttMax=await page.evaluate(()=>InkAtlasV7Bridge.bodyMorphRegionStats());
  const gluteMotion=distance(buttMax.gluteLobes.mean,buttBase.gluteLobes.mean),pelvisMotion=distance(buttMax.centralPelvis.mean,buttBase.centralPelvis.mean);
  expect(gluteMotion).toBeGreaterThan(.08);expect(distance(buttMax.lowerHamstrings.mean,buttBase.lowerHamstrings.mean)).toBeLessThan(1e-5);expect(pelvisMotion).toBeLessThan(gluteMotion*.20);
  expect(Math.abs(buttMax.centralPelvis.mean[0]-buttBase.centralPelvis.mean[0])).toBeLessThan(1e-5);
  expect(Math.abs(buttMax.centralPelvis.mean[1]-buttBase.centralPelvis.mean[1])).toBeLessThan(1e-5);
  await page.locator('#v7PecSize').fill('50');await page.waitForTimeout(100);const pecBase=await page.evaluate(()=>InkAtlasV7Bridge.bodyMorphRegionStats());
  await page.locator('#v7PecSize').fill('250');await page.waitForTimeout(100);const pecMax=await page.evaluate(()=>InkAtlasV7Bridge.bodyMorphRegionStats());
  const pecMotion=distance(pecMax.pecPlate.mean,pecBase.pecPlate.mean),pecSternumMotion=distance(pecMax.pecSternum.mean,pecBase.pecSternum.mean);
  expect(pecBase.pecPlate.count).toBeGreaterThan(100);expect(pecMotion).toBeGreaterThan(.18);expect(pecMotion).toBeLessThan(.52);expect(pecSternumMotion).toBeLessThan(pecMotion*.25);
});

for(const model of ['female','male']){
  test(`${model} measurements target separate anatomical regions`,async({page},testInfo)=>{
    test.skip(testInfo.project.name!=='desktop');
    await openClean(page,model);
    const neutral=await page.evaluate(()=>{
      const sample={waist:[],midBack:[],hip:[],thigh:[],glute:[],calf:[]};
      for(let index=0;index<importedRig.surfaceVertexCount;index++){
        const [x,y,z]=importedRig.neutralPoint(index),ax=Math.abs(x);
        const point=importedRig.worldPoint(index);
        if(ax>.32&&ax<.68&&y>.91&&y<1.04)sample.waist.push([index,point]);
        if(ax<.55&&y>1.46&&y<1.78&&z<-.49)sample.midBack.push([index,point]);
        if(ax>.52&&ax<.82&&y>.09&&y<.38)sample.hip.push([index,point]);
        if(ax>.24&&ax<.86&&y>-.83&&y<-.49)sample.thigh.push([index,point]);
        if(ax>.16&&ax<.53&&y>.04&&y<.3&&z<-.73)sample.glute.push([index,point]);
        if(y<-2.15&&y>-2.50)sample.calf.push([index,point]);
      }
      return sample;
    });
    const variation=()=>page.evaluate(points=>Object.fromEntries(Object.entries(points).map(([region,list])=>{
      let lateral=0,depth=0,peak=0;
      for(const [index,before] of list){
        const after=importedRig.worldPoint(index);
        lateral+=Math.abs(after[0])-Math.abs(before[0]);
        depth+=Math.abs(after[2]-before[2]);
        peak=Math.max(peak,Math.hypot(...sub(after,before)));
      }
      return [region,{lateral:lateral/list.length,depth:depth/list.length,peak}];
    })),neutral);
    const slider=key=>page.locator(`[data-measure="${key}"]`);
    const originalWaist=await slider('waistCm').inputValue();
    await slider('waistCm').fill('120');
    await expect.poll(async()=>(await variation()).waist.lateral).toBeGreaterThan(.04);
    expect((await variation()).midBack.peak).toBeLessThan(1e-5);
    await slider('waistCm').fill(originalWaist);
    await slider('hipsCm').fill('125');
    await expect.poll(async()=>(await variation()).hip.lateral).toBeGreaterThan(.04);
    expect((await variation()).glute.depth).toBeLessThan(1e-5);
    await slider('thighsCm').fill('76');
    await expect.poll(async()=>(await variation()).thigh.peak).toBeGreaterThan(.018);
    expect((await variation()).calf.peak).toBeLessThan(1e-5);
  });
}

test('limb tattoos wrap seams without crossing onto unrelated body regions',async({page},testInfo)=>{
  test.skip(testInfo.project.name!=='desktop');const errors=[];page.on('pageerror',error=>errors.push(error.message));await openClean(page,'female');
  const ids=await page.evaluate(()=>[
    addTattoo('rose','left_forearm',.995,.52,.62,{opacity:1}).id,
    addTattoo('snake','left_calf',.995,.52,.58,{opacity:1}).id,
    addTattoo('butterfly','left_upper_arm',.50,.72,.72,{opacity:1}).id
  ]);
  await expect.poll(()=>page.evaluate(ids=>ids.map(id=>InkAtlasV7Bridge.decalMeshStats(id)),ids)).not.toContain(null);
  const [forearm,calf,upper]=await page.evaluate(ids=>ids.map(id=>InkAtlasV7Bridge.decalMeshStats(id)),ids);
  for(const stats of [forearm,calf,upper]){expect(stats.triangles).toBeGreaterThan(200);expect(stats.uniqueBindings).toBeGreaterThan(stats.nodes*.55);}
  expect(Object.keys(upper.regions)).not.toContain('torso');expect(Object.keys(forearm.regions)).not.toContain('torso');expect(Object.keys(calf.regions)).not.toContain('pelvis');
  await page.evaluate(()=>InkAtlasV7Bridge.focusBodyRegion('legs'));await page.waitForTimeout(120);await page.locator('#glCanvas').screenshot({path:testInfo.outputPath('calf-seam-placement.png')});
  expect(errors).toEqual([]);
});

test('legacy upper-arm points resolve on the arm and large bent-arm artwork clears the torso',async({page},testInfo)=>{
  test.skip(testInfo.project.name!=='desktop');
  await openClean(page,'male');
  const reports=await page.evaluate(()=>{
    tattoos=[];
    const regions=['left_upper_arm','right_upper_arm'];
    const ids=regions.map(region=>addTattoo('rose',region,.49,.34,.58,{rotation:-45}).id);
    const shoulder=addTattoo('butterfly','left_upper_arm',.38,.68,.69);
    setPose({leftShoulder:64,rightShoulder:35,leftElbow:63,rightElbow:40},false);
    const report=ids.map(id=>InkAtlasV7Bridge.decalMeshStats(id));
    InkAtlasV7Bridge.measureTattooDistortion(shoulder);
    const mesh=InkAtlasV7Bridge.decalMeshes.get(shoulder.id);
    const armWeights=mesh.nodes.map(node=>node.ids.reduce(
      (weight,id,index)=>weight+importedRig.armWeight('left',id)*node.weights[index],0));
    return {report,minimumWeight:Math.min(...armWeights),allFinite:mesh.positions.every(Number.isFinite)};
  });
  for(const stats of reports.report){expect(stats.exactSurface).toBe(true);expect(stats.triangles).toBeGreaterThan(200);}
  expect(reports.allFinite).toBe(true);
  expect(reports.minimumWeight).toBeGreaterThan(.61);
});

test('placing artwork on a calf keeps the exact point and same-face triangles',async({page},testInfo)=>{
  test.skip(testInfo.project.name!=='desktop');
  await openClean(page,'female');
  await page.evaluate(()=>{
    camTarget=[-.59,-2.36,-.28];camDist=3.0;currentYaw=.24;currentPitch=0;
    requestDraw();drawScene();
  });
  const location=await page.evaluate(()=>{
    const bounds=canvas.getBoundingClientRect();
    for(let x=.35;x<=.66;x+=.02){
      const hit=hitModel(canvas.width*x,canvas.height*.52);
      if(hit?.part==='left_calf'&&hit.weights.every(weight=>weight>.08)){
        return {x:bounds.x+bounds.width*x,y:bounds.y+bounds.height*.52};
      }
    }
    return null;
  });
  expect(location).not.toBe(null);
  await page.evaluate(()=>{pendingAsset='rose';});
  await page.mouse.click(location.x,location.y);
  await expect.poll(()=>page.evaluate(()=>tattoos.at(-1)?.surface?.part)).toBe('left_calf');
  const result=await page.evaluate(({x,y})=>{
    const tattoo=tattoos.at(-1),hit=hitModel(...xy({clientX:x,clientY:y}));
    const anchor=worldAt(partById[tattoo.part],tattoo.u,tattoo.v,tattoo.surface);
    const stats=InkAtlasV7Bridge.decalMeshStats(tattoo.id);
    const mesh=InkAtlasV7Bridge.decalMeshes.get(tattoo.id);
    let joinedAcrossFaces=0,badBarycentrics=0;
    for(let i=0;i<mesh.indices.length;i+=3){
      const [a,b,c]=Array.from(mesh.indices.subarray(i,i+3),index=>mesh.nodes[index]);
      if(a.ids!==b.ids||a.ids!==c.ids)joinedAcrossFaces++;
    }
    for(const node of mesh.nodes){
      if(node.weights.some(weight=>weight< -1e-8||weight>1+1e-8)||
          Math.abs(node.weights.reduce((sum,weight)=>sum+weight,0)-1)>1e-8)badBarycentrics++;
    }
    return {distance:Math.hypot(...sub(anchor,hit.point)),exactSurface:stats.exactSurface,joinedAcrossFaces,badBarycentrics};
  },location);
  expect(result).toEqual({distance:expect.any(Number),exactSurface:true,joinedAcrossFaces:0,badBarycentrics:0});
  expect(result.distance).toBeLessThan(.00001);
  await page.locator('#glCanvas').screenshot({path:testInfo.outputPath('calf-click-anchored.png')});
});

for(const model of ['female','male']){
  test(`${model} tattoo keeps its measured size and exact anchor through a move and reload`,async({page},testInfo)=>{
    test.skip(testInfo.project.name!=='desktop');
    await page.addInitScript(model=>localStorage.setItem('inkAtlas_body_model',model),model);
    await page.goto('/');
    await expect(page.locator('#modelStatus')).toContainText('ready to pose');
    const screenPoint=partId=>page.evaluate(id=>{
      const part=partById[id];
      camTarget=part.bboxMin.map((value,axis)=>(value+part.bboxMax[axis])/2);
      camDist=4;currentYaw=.18;currentPitch=.02;requestDraw();drawScene();
      const bounds=canvas.getBoundingClientRect();
      for(const row of [.49,.53,.44,.60,.38,.65]){
        for(const column of [.49,.53,.44,.60,.38,.65]){
          const hit=hitModel(canvas.width*column,canvas.height*row);
          if(hit?.part===id&&hit.weights.every(weight=>weight>.035)){
            return {x:bounds.x+bounds.width*column,y:bounds.y+bounds.height*row};
          }
        }
      }
      return null;
    },partId);
    await page.locator('#library').getByRole('button',{name:/Classic rose/}).click();
    const calf=await screenPoint('left_calf');
    expect(calf).not.toBe(null);
    await page.mouse.click(calf.x,calf.y);
    await expect.poll(()=>page.evaluate(()=>tattoos.at(-1)?.part)).toBe('left_calf');
    const getTattoo=()=>page.evaluate(()=>{
      const tattoo=tattoos.at(-1);
      return {id:tattoo.id,surface:tattoo.surface,width:tattoo.size*partById[tattoo.part].circumference};
    });
    const first=await getTattoo();
    await page.locator('#repositionBtn').click();
    const arm=await screenPoint('left_forearm');
    expect(arm).not.toBe(null);
    await page.mouse.click(arm.x,arm.y);
    await expect.poll(()=>page.evaluate(()=>tattoos.at(-1)?.part)).toBe('left_forearm');
    const moved=await getTattoo();
    expect(moved.id).toBe(first.id);
    expect(moved.width).toBeCloseTo(first.width,6);
    await page.locator('#elbowL').fill('85');
    await page.locator('#saveBtn').click();
    await page.reload();
    await expect(page.locator('#modelStatus')).toContainText('ready to pose');
    expect(await getTattoo()).toEqual(moved);
  });
}

test('body-hair locations and density act independently',async({page},testInfo)=>{
  test.skip(testInfo.project.name!=='desktop');
  await openClean(page,'male');
  const textureChange=()=>page.evaluate(()=>{
    requestDraw();drawScene();
    const part=partById.torso,width=part.canvas.width,height=part.canvas.height;
    const pixels=part.ctx.getImageData(0,0,width,height).data;
    const last=window.originalTorsoPixels||pixels;
    window.originalTorsoPixels=last;
    const changed={front:0,back:0};
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){
      const index=(y*width+x)*4;
      if(Math.abs(pixels[index]-last[index])<=4)continue;
      if(x>width*.34&&x<width*.66)changed.front++;
      if(x<width*.17||x>width*.83)changed.back++;
    }
    return changed;
  });
  await textureChange();
  await page.locator('[data-body-hair="backHair"]').check();
  await page.locator('#v7BodyHairDensity').fill('25');
  const light=await textureChange();
  expect(light.back).toBeGreaterThan(35);
  expect(light.front).toBe(0);
  await page.locator('#v7BodyHairDensity').fill('92');
  const dense=await textureChange();
  expect(dense.back).toBeGreaterThan(light.back*1.7);
  expect(dense.front).toBe(0);
  await page.locator('[data-body-hair="backHair"]').uncheck();
  await page.locator('[data-body-hair="torsoHair"]').check();
  const front=await textureChange();
  expect(front.front).toBeGreaterThan(100);
  expect(front.back).toBe(0);
  await page.locator('#v7BodyHairDensity').fill('0');
  expect(await textureChange()).toEqual({front:0,back:0});
});

test('close-fitting assets keep a continuous body and receive the anatomical limb envelope',async({page},testInfo)=>{
  test.skip(testInfo.project.name!=='desktop');const errors=[];page.on('pageerror',error=>errors.push(error.message));await openClean(page,'female');
  const ids=['shirts03_ccby_drednicolson_asymmetric_tunic_and_sash','underwear04_cc0_toigo_lace_frill_socks','underwear01_cc0_marco_105_armsleeve02','gloves01_cc0_culturalibre_hero_heroine_gloves_1','gloves01_cc0_learning_mma_fighting_gloves'];
  for(const id of ids)await page.evaluate(id=>InkAtlasV7Bridge.equipAppearanceAsset(id),id);
  await expect.poll(()=>page.evaluate(ids=>ids.every(id=>InkAtlasV7Bridge.appearanceAssetStats(id)?.finite),ids)).toBe(true);
  const state=await page.evaluate(ids=>({mask:InkAtlasV7Bridge.appearanceBodyMaskStats(),clips:InkAtlasV7Bridge.appearanceClipStats(),stats:Object.fromEntries(ids.map(id=>[id,InkAtlasV7Bridge.appearanceAssetStats(id)]))}),ids);
  expect(state.mask).toMatchObject({hiddenTriangles:0,hiddenVertices:0});expect(state.clips).toEqual([]);
  for(const stats of Object.values(state.stats)){expect(stats.invalidVertices).toBe(0);expect(stats.deformationMode).not.toMatch(/collision envelope|close-fitting limb envelope|lower-leg layer|outside leg surface/);}
  expect(state.stats.gloves01_cc0_culturalibre_hero_heroine_gloves_1.deformationMode).toContain('anatomical glove envelope');
  expect(state.stats.gloves01_cc0_learning_mma_fighting_gloves.deformationMode).toContain('anatomical glove envelope');
  expect(errors).toEqual([]);
});

test('authored sleeve geometry follows enlarged chests without substitute meshes',async({page},testInfo)=>{
  test.skip(testInfo.project.name!=='desktop');const errors=[];page.on('pageerror',error=>errors.push(error.message));await openClean(page,'female');await page.locator('#v7BreastSize').fill('250');
  const top='shirts02_ccby_mindfront_knitted_sweater_01',sleeve='underwear01_cc0_marco_105_armsleeve02';
  await page.evaluate(id=>InkAtlasV7Bridge.equipAppearanceAsset(id),top);
  await expect.poll(()=>page.evaluate(id=>InkAtlasV7Bridge.appearanceAssetStats(id)?.refinedTriangles||0,top),
    {timeout:25_000}).toBeGreaterThan(0);
  const topStats=await page.evaluate(id=>InkAtlasV7Bridge.appearanceAssetStats(id),top);
  expect(topStats).toMatchObject({authoredGeometryOnly:true,finite:true,invalidVertices:0});
  expect(topStats.renderedVertices).toBe(topStats.vertices);
  expect(topStats.refinedSharedProjectionPoints).toBeGreaterThan(topStats.refinedCanonicalVertices);
  expect(topStats.refinedProjectedSamples).toBeGreaterThan(0);
  expect(await page.evaluate(()=>InkAtlasV7Bridge.appearanceBodyMaskStats())).toMatchObject({hiddenTriangles:0,hiddenVertices:0});
  await page.getByRole('button',{name:'Front',exact:true}).click();await page.evaluate(()=>{camTarget=[0,1.35,0];camDist=3.2;requestDraw();});await page.waitForTimeout(150);await page.locator('#glCanvas').screenshot({path:testInfo.outputPath('high-volume-top-surface.png')});await page.getByRole('button',{name:'Left',exact:true}).click();await page.waitForTimeout(150);await page.locator('#glCanvas').screenshot({path:testInfo.outputPath('high-volume-top-side.png')});await page.getByRole('button',{name:'¾ view',exact:true}).click();await page.evaluate(()=>InkAtlasV7Bridge.focusBodyRegion('leftHand'));await page.waitForTimeout(180);await page.locator('#glCanvas').screenshot({path:testInfo.outputPath('high-volume-top-cuff.png')});
  await page.evaluate(()=>{window.__inkAtlasBodyCounts=parts.map(part=>part.count);parts.forEach(part=>part.count=0);requestDraw();});await page.waitForTimeout(100);await page.locator('#glCanvas').screenshot({path:testInfo.outputPath('authored-top-only.png')});await page.evaluate(()=>{parts.forEach((part,index)=>part.count=window.__inkAtlasBodyCounts[index]);requestDraw();});
  await page.evaluate(id=>InkAtlasV7Bridge.removeAppearanceAsset(id),top);
  await page.evaluate(id=>InkAtlasV7Bridge.equipAppearanceAsset(id),sleeve);
  await expect.poll(()=>page.evaluate(id=>InkAtlasV7Bridge.appearanceAssetStats(id)?.refinedTriangles||0,sleeve),
    {timeout:25_000}).toBeGreaterThan(0);
  const sleeveStats=await page.evaluate(id=>InkAtlasV7Bridge.appearanceAssetStats(id),sleeve);
  expect(sleeveStats).toMatchObject({authoredGeometryOnly:true,finite:true,invalidVertices:0});
  expect(sleeveStats.renderedVertices).toBe(sleeveStats.vertices);
  expect(sleeveStats.refinedProjectedSamples).toBeGreaterThan(0);
  await page.getByRole('button',{name:'Front',exact:true}).click();await page.evaluate(()=>{camTarget=[0,1.16,0];camDist=2.8;requestDraw();});await page.waitForTimeout(120);await page.locator('#glCanvas').screenshot({path:testInfo.outputPath('forearm-sleeves-front.png')});await page.getByRole('button',{name:'Back',exact:true}).click();await page.waitForTimeout(120);await page.locator('#glCanvas').screenshot({path:testInfo.outputPath('forearm-sleeves-back.png')});await page.getByRole('button',{name:'Left',exact:true}).click();await page.waitForTimeout(120);await page.locator('#glCanvas').screenshot({path:testInfo.outputPath('forearm-sleeves-side.png')});expect(errors).toEqual([]);
});

test('all upper-body garments keep complete authored geometry on both models',async({page},testInfo)=>{
  test.skip(testInfo.project.name!=='desktop');
  test.setTimeout(150_000);
  for(const model of ['female','male']){
    await openClean(page,model);
    const ids=await page.evaluate(()=>InkAtlasV7Bridge.appearanceCatalog.filter(item=>['Tops','Dresses'].includes(item.category)||item.category==='Underlayers'&&/armsleeve/i.test(`${item.id} ${item.name||''}`)).map(item=>item.id));
    for(const id of ids){
      await page.evaluate(id=>InkAtlasV7Bridge.equipAppearanceAsset(id),id);
      await expect.poll(()=>page.evaluate(id=>InkAtlasV7Bridge.appearanceAssetStats(id)?.finite,id)).toBe(true);
      const state=await page.evaluate(id=>({stats:InkAtlasV7Bridge.appearanceAssetStats(id),mask:InkAtlasV7Bridge.appearanceBodyMaskStats(),clips:InkAtlasV7Bridge.appearanceClipStats()}),id);
      expect(state.stats.authoredGeometryOnly,`${model}:${id}`).toBe(true);
      expect(state.stats.invalidVertices||0,`${model}:${id}`).toBe(0);
      expect(state.stats.renderedVertices,`${model}:${id}`).toBe(state.stats.vertices);
      expect(state.stats.backingTriangles||0,`${model}:${id}`).toBe(0);
      expect(state.mask,`${model}:${id}`).toMatchObject({hiddenTriangles:0,hiddenVertices:0});
      expect(state.clips,`${model}:${id}`).toEqual([]);
      await page.evaluate(id=>InkAtlasV7Bridge.removeAppearanceAsset(id),id);
    }
  }
});

test('male pectoral morph retains authored garment coverage',async({page},testInfo)=>{
  test.skip(testInfo.project.name!=='desktop');
  await openClean(page,'male');
  await page.locator('#v7PecSize').fill('250');
  const top='shirts02_ccby_mindfront_knitted_sweater_01';
  await page.evaluate(id=>InkAtlasV7Bridge.equipAppearanceAsset(id),top);
  await expect.poll(()=>page.evaluate(id=>InkAtlasV7Bridge.appearanceAssetStats(id)?.refinedTriangles||0,top),
    {timeout:25_000}).toBeGreaterThan(0);
  const stats=await page.evaluate(id=>InkAtlasV7Bridge.appearanceAssetStats(id),top);
  expect(stats).toMatchObject({authoredGeometryOnly:true,finite:true,invalidVertices:0});
  expect(stats.renderedVertices).toBe(stats.vertices);
  expect(stats.refinedProjectedSamples).toBeGreaterThan(0);
  expect(await page.evaluate(()=>InkAtlasV7Bridge.appearanceBodyMaskStats())).toMatchObject({hiddenTriangles:0,hiddenVertices:0});
});

test('watches and jewelry use rigid anatomical attachment frames',async({page},testInfo)=>{
  test.skip(testInfo.project.name!=='desktop');const errors=[];page.on('pageerror',error=>errors.push(error.message));await openClean(page,'female');
  await expect(page.locator('#v7WristAccessories option',{hasText:'Digital Watch · Left Wrist'})).toHaveCount(1);await expect(page.locator('#v7WristAccessories option',{hasText:'Digital Watch · Right Wrist'})).toHaveCount(1);
  const watchIds=['polyhaven_digital_wrist_watch_left','polyhaven_digital_wrist_watch_right'],stats={};for(const id of watchIds){await page.evaluate(id=>InkAtlasV7Bridge.equipAppearanceAsset(id),id);await expect.poll(()=>page.evaluate(id=>InkAtlasV7Bridge.appearanceAssetStats(id)?.deformationMode,id)).toBe('rigid articulated wristwatch fit');stats[id]=await page.evaluate(id=>InkAtlasV7Bridge.appearanceAssetStats(id),id);}
  const jewelryIds=['jewelry01_cc0_toigo_wedding_ring','jewelry01_cc0_toigo_pearl_necklace'];for(const id of jewelryIds){await page.evaluate(id=>InkAtlasV7Bridge.equipAppearanceAsset(id),id);await expect.poll(()=>page.evaluate(id=>InkAtlasV7Bridge.appearanceAssetStats(id)?.deformationMode,id)).toBeTruthy();stats[id]=await page.evaluate(id=>InkAtlasV7Bridge.appearanceAssetStats(id),id);}
  expect(stats.jewelry01_cc0_toigo_wedding_ring.deformationMode).toContain('ring-finger registration');expect(stats.jewelry01_cc0_toigo_pearl_necklace.deformationMode).toContain('authored jewelry surface fit');for(const item of Object.values(stats)){expect(item.invalidVertices).toBe(0);expect(Math.max(...item.max.map(Math.abs),...item.min.map(Math.abs))).toBeLessThan(4);}
  await page.evaluate(()=>InkAtlasV7Bridge.equipAppearanceAsset('polyhaven_digital_wrist_watch_left'));await page.getByRole('button',{name:'Front',exact:true}).click();await page.evaluate(()=>{const stats=InkAtlasV7Bridge.appearanceAssetStats('polyhaven_digital_wrist_watch_left');camTarget=stats.min.map((value,axis)=>(value+stats.max[axis])*.5);camDist=1.25;requestDraw();});await page.waitForTimeout(250);await page.screenshot({path:testInfo.outputPath('left-wrist-and-hand-placement.png')});await page.evaluate(()=>InkAtlasV7Bridge.equipAppearanceAsset('polyhaven_digital_wrist_watch_right'));await page.evaluate(()=>{const stats=InkAtlasV7Bridge.appearanceAssetStats('polyhaven_digital_wrist_watch_right');camTarget=stats.min.map((value,axis)=>(value+stats.max[axis])*.5);camDist=1.25;requestDraw();});await page.waitForTimeout(250);await page.screenshot({path:testInfo.outputPath('right-wrist-and-hand-placement.png')});await page.evaluate(()=>{const stats=InkAtlasV7Bridge.appearanceAssetStats('jewelry01_cc0_toigo_wedding_ring');camTarget=stats.min.map((value,axis)=>(value+stats.max[axis])*.5);camDist=.72;requestDraw();});await page.waitForTimeout(250);await page.screenshot({path:testInfo.outputPath('ring-finger-placement.png')});
  expect(errors).toEqual([]);
});

for(const model of ['male','female'])test(`${model} head assets keep authored shape and anatomical contact`,async({page},testInfo)=>{
  test.skip(testInfo.project.name!=='desktop');const errors=[];page.on('pageerror',error=>errors.push(error.message));await openClean(page,model);
  await page.locator('#v7NoseShape').selectOption({index:2});await page.locator('#v7EarShape').selectOption({index:2});await page.locator('#v7CheekShape').selectOption({index:2});
  await page.locator('#v7HairStyle').selectOption('asset:hair02_ccby_elvs_ashley_may_hair');await page.locator('#v7FacialHair').selectOption('asset:bodyparts05_cc0_grinsegold_beard_sigmund_wip');await page.locator('#v7EyeStyle').selectOption('asset:makehuman_system_assets_cc0_high_poly');await page.locator('#v7EyelashStyle').selectOption('asset:eyelashes01_cc0_mindfront_eyelashes_01');await page.evaluate(()=>window.InkAtlasV7Bridge.focusBodyRegion('head'));await page.waitForTimeout(350);
  const beard=await page.evaluate(()=>window.InkAtlasV7Bridge.appearanceAssetStats('bodyparts05_cc0_grinsegold_beard_sigmund_wip'));expect(beard.deformationMode).toContain('topology-regularized landmark face fit');expect(beard.finite).toBe(true);await expect(page.locator('#glCanvas')).toHaveScreenshot(`${model}-adaptive-head-grooming.png`,{maxDiffPixelRatio:.08});
  await page.locator('#v7Hat').selectOption('asset:hats03_cc_by_elvs_male_trilby_hat');await page.waitForTimeout(250);const combinedHat=await page.evaluate(()=>window.InkAtlasV7Bridge.appearanceAssetStats('hats03_cc_by_elvs_male_trilby_hat'));expect(combinedHat.deformationMode).toBe('rigid head fit');expect(combinedHat.maxClearanceCorrection).toBeGreaterThan(0);expect(combinedHat.maxClearanceCorrection).toBeLessThanOrEqual(.2401);await expect(page.locator('#glCanvas')).toHaveScreenshot(`${model}-combined-hair-beard-trilby.png`,{maxDiffPixelRatio:.08});
  await page.locator('#v7HairStyle').selectOption('none');await page.locator('#v7FacialHair').selectOption('none');await page.locator('#v7Hat').selectOption('asset:hats03_cc_by_mindfront_patrol_cap');await expect.poll(()=>page.evaluate(()=>window.InkAtlasV7Bridge.appearanceAssetStats('hats03_cc_by_mindfront_patrol_cap')?.deformationMode)).toBe('rigid head fit');const hat=await page.evaluate(()=>window.InkAtlasV7Bridge.appearanceAssetStats('hats03_cc_by_mindfront_patrol_cap'));expect(hat.finite).toBe(true);await expect(page.locator('#glCanvas')).toHaveScreenshot(`${model}-rigid-hat-contact.png`,{maxDiffPixelRatio:.08});expect(errors).toEqual([]);
});

test('every bundled hat stays rigid and every footwear footbed stays registered',async({page},testInfo)=>{
  test.skip(testInfo.project.name!=='desktop');test.setTimeout(90_000);const errors=[];page.on('pageerror',error=>errors.push(error.message));await openClean(page,'female');
  const hats=await page.locator('#v7Hat option').evaluateAll(options=>options.map(option=>option.value).filter(value=>value.startsWith('asset:')));for(const value of hats){const id=value.slice(6);await page.locator('#v7Hat').selectOption(value);await expect.poll(()=>page.evaluate(id=>InkAtlasV7Bridge.appearanceAssetStats(id)?.deformationMode,id)).toBe('rigid head fit');const stats=await page.evaluate(id=>InkAtlasV7Bridge.appearanceAssetStats(id),id);expect(stats.finite).toBe(true);expect(stats.invalidVertices).toBe(0);const size=stats.max.map((entry,index)=>entry-stats.min[index]),rest=stats.restMax.map((entry,index)=>entry-stats.restMin[index]),ratios=size.map((entry,index)=>entry/rest[index]);expect(Math.max(...ratios)-Math.min(...ratios)).toBeLessThan(.0025);expect(stats.maxClearanceCorrection).toBeLessThanOrEqual(.2401);}
  await page.locator('#v7Hat').selectOption('asset:hats03_cc_by_culturalibre_cl_bowler_hat');await page.getByRole('button',{name:'Right',exact:true}).click();await page.evaluate(()=>InkAtlasV7Bridge.focusBodyRegion('head'));await page.waitForTimeout(120);await page.locator('#glCanvas').screenshot({path:testInfo.outputPath('hat-contact-band-side-view.png')});
  const shoes=await page.locator('#v7Shoes option').evaluateAll(options=>options.map(option=>option.value).filter(value=>value.startsWith('asset:')));for(const value of shoes){const id=value.slice(6);await page.locator('#v7Shoes').selectOption(value);await expect.poll(()=>page.evaluate(id=>InkAtlasV7Bridge.appearanceAssetStats(id)?.deformationMode?.includes('foot'),id)).toBe(true);const registration=await page.evaluate(id=>InkAtlasV7Bridge.footwearRegistrationStats(id),id);for(const [foot,side] of Object.entries(registration)){expect(Math.abs(side.centerDelta[0]),`${id} ${foot} lateral footbed`).toBeLessThan(.04);expect(Math.abs(side.centerDelta[1]),`${id} ${foot} longitudinal footbed`).toBeLessThan(.065);expect(side.contactVertices,`${id} ${foot} contact sample`).toBeGreaterThan(8);}}
  await page.locator('#v7Shoes').selectOption('asset:shoes03_ccby_punkduck_riding_boots');await page.getByRole('button',{name:'Front',exact:true}).click();await page.evaluate(()=>InkAtlasV7Bridge.focusBodyRegion('legs'));await page.waitForTimeout(120);await page.locator('#glCanvas').screenshot({path:testInfo.outputPath('boot-footbed-registration.png')});expect(errors).toEqual([]);
});

test('MakeHuman pose library applies bounded limb adaptations', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop');
  await openClean(page, 'male');
  await expect(page.locator('#v7PoseLibrary option')).toHaveCount(14);
  await page.locator('#v7PoseLibrary').selectOption('poses04_cc0_spreadcore_arms_up_pose_001');
  await page.locator('#v7ApplyPoseLibrary').click();
  await expect(page.locator('#abductL')).toHaveValue('127');
  await expect(page.locator('#abductR')).toHaveValue('127');
  await expect(page.locator('#elbowL')).toHaveValue('6');
  expect(await page.evaluate(() => Object.values(pose).every(Number.isFinite))).toBe(true);
});

test('both legs support hip abduction and adduction', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop');
  await openClean(page, 'male');
  await page.locator('#hipL').fill('55');
  await page.locator('#hipR').fill('-25');
  await page.locator('#kneeL').fill('45');
  await expect(page.locator('#out-hipL')).toHaveText('55°');
  await expect(page.locator('#out-hipR')).toHaveText('-25°');
  const state=await page.evaluate(()=>({pose:{...pose},controls:{...importedRig.controls},finite:parts.every(part=>Array.from(part.positions).every(Number.isFinite))}));
  expect(state.pose).toMatchObject({leftHip:55,rightHip:-25,leftKnee:45});
  expect(state.controls.leftHip).toBeGreaterThanOrEqual(0);
  expect(state.controls.rightHip).toBeGreaterThanOrEqual(0);
  expect(state.finite).toBe(true);
  await expect(page.locator('#glCanvas')).toHaveScreenshot('hip-abduction-adduction.png', { maxDiffPixelRatio: .10 });
});

test('garment fitting preserves a watertight body at open edges',async({page},testInfo)=>{
  test.skip(testInfo.project.name!=='desktop');const errors=[];page.on('pageerror',error=>errors.push(error.message));await openClean(page,'female');
  const baseline=await page.evaluate(()=>InkAtlasV7Bridge.appearanceBodyMaskStats().hiddenTriangles);
  await page.locator('#v7TopAsset').selectOption('asset:shirts02_ccby_punkduck_lace_up_blouse');await expect.poll(()=>page.evaluate(()=>InkAtlasV7Bridge.appearanceAssetStats('shirts02_ccby_punkduck_lace_up_blouse')?.finite)).toBe(true);
  const blouse=await page.evaluate(()=>({mesh:InkAtlasV7Bridge.appearanceAssetStats('shirts02_ccby_punkduck_lace_up_blouse'),mask:InkAtlasV7Bridge.appearanceBodyMaskStats(),clips:InkAtlasV7Bridge.appearanceClipStats()}));expect(blouse.mesh.authoredGeometryOnly).toBe(true);expect(blouse.mask.hiddenTriangles).toBe(baseline);expect(blouse.clips).toEqual([]);
  await page.locator('#v7BottomAsset').selectOption('asset:pants02_ccby_punkduck_female_tight_jeans');await expect.poll(()=>page.evaluate(()=>InkAtlasV7Bridge.appearanceBodyMaskStats().hiddenTriangles)).toBe(baseline);expect(errors).toEqual([]);
});

test('wardrobe groups, native nail registration and cached accessory fitting stay coherent', async ({page},testInfo)=>{
  test.skip(testInfo.project.name!=='desktop');const errors=[];page.on('pageerror',error=>errors.push(error.message));await openClean(page,'male');
  await expect(page.locator('#tatCount')).toHaveText('0 planned');await expect(page.locator('#v7Outfit option')).toHaveCount(22);
  for(const selector of ['#v7BraAsset','#v7UnderwearAsset','#v7SocksAsset','#v7ArmSleevesAsset','#v7OtherUnderlayerAsset']){await expect(page.locator(selector)).toBeVisible();expect(await page.locator(`${selector} option`).count()).toBeGreaterThan(1);}
  await page.locator('#v7Outfit').selectOption('outfit:0');await expect.poll(()=>page.evaluate(()=>window.INK_ATLAS_MEASUREMENTS.equippedAssets.includes('pants01_cc0_cortu_cargo_pants'))).toBe(true);
  await page.locator('#v7Shoes').selectOption('none');await page.locator('#v7Gloves').selectOption('none');
  await page.locator('#v7FingerNailStyle').selectOption('asset:bodyparts04_cc0_wolgade_female_fingernails');await page.locator('#v7ToeNailStyle').selectOption('asset:bodyparts04_cc0_mindfront_nails_toes_01');
  const waitForFit=ids=>expect.poll(()=>page.evaluate(ids=>ids.every(id=>InkAtlasV7Bridge.appearanceAssetStats(id)?.deformationMode),ids)).toBe(true);
  await waitForFit(['bodyparts04_cc0_wolgade_female_fingernails','bodyparts04_cc0_mindfront_nails_toes_01']);
  const nailStats=await page.evaluate(()=>({finger:InkAtlasV7Bridge.appearanceAssetStats('bodyparts04_cc0_wolgade_female_fingernails'),toe:InkAtlasV7Bridge.appearanceAssetStats('bodyparts04_cc0_mindfront_nails_toes_01')}));
  await page.locator('#v7Gloves').selectOption('asset:gloves01_cc0_culturalibre_hero_heroine_gloves_1');await page.locator('#v7Shoes').selectOption('asset:shoes02_ccby_dressupdoc_balletflat1');
  await waitForFit(['gloves01_cc0_culturalibre_hero_heroine_gloves_1','shoes02_ccby_dressupdoc_balletflat1']);
  const stats=await page.evaluate(()=>({gloves:InkAtlasV7Bridge.appearanceAssetStats('gloves01_cc0_culturalibre_hero_heroine_gloves_1'),shoes:InkAtlasV7Bridge.appearanceAssetStats('shoes02_ccby_dressupdoc_balletflat1'),mask:InkAtlasV7Bridge.appearanceBodyMaskStats()}));
  expect(nailStats.finger.deformationMode).toContain('native nail-surface registration');expect(nailStats.finger.detailRegistration.matched).toBe(10);expect(nailStats.finger.detailRegistration.targetMatched).toBe(10);expect(nailStats.toe.detailRegistration.matched).toBe(20);expect(nailStats.toe.detailRegistration.sourceGroups).toBe(10);expect(nailStats.toe.detailRegistration.targetMatched).toBe(10);expect(stats.gloves.deformationMode).toContain('anatomical glove envelope');expect(stats.gloves.deformationMode).not.toMatch(/collision envelope|distal hand registration/);expect(stats.shoes.deformationMode).toContain('anatomical footwear envelope');for(const item of [nailStats.finger,nailStats.toe,stats.gloves,stats.shoes])expect(item.finite).toBe(true);expect(stats.mask.hiddenTriangles).toBe(0);expect(stats.mask.hiddenVertices).toBe(0);const visible=await page.evaluate(()=>InkAtlasV7Bridge.visibleAppearanceAssetIds());expect(visible).not.toContain('bodyparts04_cc0_wolgade_female_fingernails');expect(visible).not.toContain('bodyparts04_cc0_mindfront_nails_toes_01');
  await page.locator('#v7Gloves').selectOption('asset:gloves01_cc0_learning_mma_fighting_gloves');
  await waitForFit(['gloves01_cc0_learning_mma_fighting_gloves']);
  const mma=await page.evaluate(()=>InkAtlasV7Bridge.appearanceAssetStats('gloves01_cc0_learning_mma_fighting_gloves'));expect(mma.finite).toBe(true);expect(mma.renderedVertices).toBeGreaterThan(2500);expect(mma.deformationMode).toContain('anatomical glove envelope');expect(mma.deformationMode).not.toMatch(/collision envelope|distal hand registration/);
  const before=await page.evaluate(()=>InkAtlasV7Bridge.appearancePerformanceStats());await page.evaluate(()=>{for(let index=0;index<16;index++)requestDraw();});await page.waitForTimeout(150);const after=await page.evaluate(()=>InkAtlasV7Bridge.appearancePerformanceStats());expect(after.refits).toBe(before.refits);expect(after.fitRevision).toBe(before.fitRevision);
  await page.locator('#hipL').fill('28');await expect.poll(()=>page.evaluate(()=>InkAtlasV7Bridge.appearancePerformanceStats().fitRevision)).toBeGreaterThan(before.fitRevision);expect(errors).toEqual([]);
});

test('close-fit layers preserve the body surface and physically occlude tattoos',async({page},testInfo)=>{
  test.skip(testInfo.project.name!=='desktop');const errors=[];page.on('pageerror',error=>errors.push(error.message));await openClean(page,'male');
  await page.evaluate(()=>{for(let index=0;index<8;index++)addTattoo(index%2?'rose':'butterfly','left_calf',index/8,.52,.28,{opacity:1});});
  await page.locator('#v7BottomAsset').selectOption('asset:pants02_ccby_punkduck_male_classic_jeans');await page.locator('#v7Gloves').selectOption('asset:gloves01_cc0_toigo_gloves_long');await page.locator('#v7FingerNailStyle').selectOption('asset:bodyparts04_cc0_wolgade_female_fingernails');const jeans='pants02_ccby_punkduck_male_classic_jeans';
  await expect.poll(()=>page.evaluate(id=>InkAtlasV7Bridge.appearanceAssetStats(id)?.refinedTriangles||0,jeans),
    {timeout:25_000}).toBeGreaterThan(0);
  await expect.poll(()=>page.evaluate(()=>InkAtlasV7Bridge.appearanceAssetStats('gloves01_cc0_toigo_gloves_long')?.refinedTriangles||0),
    {timeout:25_000}).toBeGreaterThan(0);
  const state=await page.evaluate(()=>({mask:InkAtlasV7Bridge.appearanceBodyMaskStats(),visible:InkAtlasV7Bridge.visibleAppearanceAssetIds(),tattoos:tattoos.length,bottoms:InkAtlasV7Bridge.appearanceAssetStats('pants02_ccby_punkduck_male_classic_jeans')}));expect(state.mask.hiddenTriangles).toBe(0);expect(state.mask.hiddenVertices).toBe(0);expect(state.visible).not.toContain('bodyparts04_cc0_wolgade_female_fingernails');expect(state.tattoos).toBe(8);expect(state.bottoms).toMatchObject({authoredGeometryOnly:true,finite:true});expect(state.bottoms.surfaceCollision).toBeUndefined();expect(state.bottoms.renderedVertices).toBe(state.bottoms.vertices);
  await page.evaluate(()=>InkAtlasV7Bridge.focusBodyRegion('legs'));await page.getByRole('button',{name:'Front',exact:true}).click();await page.waitForTimeout(250);await page.screenshot({path:testInfo.outputPath('physical-clothing-occlusion.png')});await page.evaluate(()=>{camTarget=[0,-.55,0];camDist=2.2;requestDraw();});await page.waitForTimeout(180);await page.locator('#glCanvas').screenshot({path:testInfo.outputPath('bottoms-close-geometry.png')});
  expect(await page.locator('#v7ClothingXRay').count()).toBe(0);expect(errors).toEqual([]);
});

test('every bottoms asset preserves authored topology on both body models',async({page},testInfo)=>{
  test.skip(testInfo.project.name!=='desktop');test.setTimeout(120_000);const errors=[];page.on('pageerror',error=>errors.push(error.message));
  for(const model of ['female','male']){
    await openClean(page,model);const ids=await page.evaluate(()=>InkAtlasV7Bridge.appearanceCatalog.filter(item=>item.category==='Bottoms').map(item=>item.id));expect(ids.length).toBeGreaterThanOrEqual(17);
    for(const id of ids){await page.evaluate(id=>InkAtlasV7Bridge.equipAppearanceAsset(id),id);await expect.poll(()=>page.evaluate(id=>InkAtlasV7Bridge.appearanceAssetStats(id)?.finite,id)).toBe(true);const stats=await page.evaluate(id=>InkAtlasV7Bridge.appearanceAssetStats(id),id);expect(stats.finite,`${model} · ${id}`).toBe(true);expect(stats.invalidVertices||0,`${model} · ${id}`).toBe(0);expect(stats.renderedVertices,`${model} · ${id}`).toBe(stats.vertices);expect(stats.authoredGeometryOnly,`${model} · ${id}`).toBe(true);expect(await page.evaluate(()=>InkAtlasV7Bridge.appearanceBodyMaskStats())).toMatchObject({hiddenTriangles:0,hiddenVertices:0});await page.evaluate(id=>InkAtlasV7Bridge.removeAppearanceAsset(id),id);}
    const proof=model==='female'?'pants02_ccby_elvs_jeans_bootcut':'pants02_ccby_punkduck_male_classic_jeans';await page.evaluate(id=>InkAtlasV7Bridge.equipAppearanceAsset(id),proof);await expect.poll(()=>page.evaluate(id=>InkAtlasV7Bridge.appearanceAssetStats(id)?.refinedTriangles||0,proof),{timeout:25_000}).toBeGreaterThan(0);await page.evaluate(()=>{camTarget=[0,-.55,0];camDist=3.6;camYaw=0;camPitch=0;requestDraw();});await page.waitForTimeout(160);await page.locator('#glCanvas').screenshot({path:testInfo.outputPath(`${model}-bottoms-topology.png`)});
  }
  expect(errors).toEqual([]);
});

test('full-body camera keeps close clothing in a precise depth range',async({page},testInfo)=>{
  test.skip(testInfo.project.name!=='desktop');const errors=[];page.on('pageerror',error=>errors.push(error.message));await openClean(page,'female');
  await page.locator('#v7BottomAsset').selectOption('asset:pants01_cc0_toigo_wool_pants');
  await page.evaluate(()=>{addTattoo('rose','pelvis',.5,.5,.30,{opacity:1});camDist=17.6;requestDraw();});await page.waitForTimeout(300);
  const state=await page.evaluate(()=>({depth:window.INK_ATLAS_CAMERA_DEPTH,mask:InkAtlasV7Bridge.appearanceBodyMaskStats(),asset:InkAtlasV7Bridge.appearanceAssetStats('pants01_cc0_toigo_wool_pants')}));
  expect(state.depth.distance).toBe(17.6);expect(state.depth.near).toBeGreaterThan(1.3);expect(state.depth.far).toBeLessThan(30);expect(state.depth.far/state.depth.near).toBeLessThan(24);
  expect(state.mask.hiddenTriangles).toBe(0);expect(state.mask.hiddenVertices).toBe(0);expect(state.asset.finite).toBe(true);
  await page.screenshot({path:testInfo.outputPath('full-body-waist-depth.png')});expect(errors).toEqual([]);
});

test('close oblique camera keeps fitted tops in a precise depth range',async({page},testInfo)=>{
  test.skip(testInfo.project.name!=='desktop');const errors=[];page.on('pageerror',error=>errors.push(error.message));await openClean(page,'female');await page.locator('#v7BreastSize').fill('250');const top='shirts02_ccby_mindfront_knitted_sweater_01';await page.evaluate(id=>InkAtlasV7Bridge.equipAppearanceAsset(id),top);await expect.poll(()=>page.evaluate(id=>InkAtlasV7Bridge.appearanceAssetStats(id)?.finite,top)).toBe(true);
  await page.evaluate(()=>{camTarget=[0,1.42,.04];camDist=2.6;currentYaw=.72;currentPitch=.03;requestDraw();});await page.waitForTimeout(180);let depth=await page.evaluate(()=>window.INK_ATLAS_CAMERA_DEPTH);expect(depth.near).toBeGreaterThanOrEqual(.20);expect(depth.far).toBeLessThan(11);expect(depth.far/depth.near).toBeLessThan(55);await page.locator('#glCanvas').screenshot({path:testInfo.outputPath('close-top-depth-left.png')});
  await page.evaluate(()=>{currentYaw=-.72;requestDraw();});await page.waitForTimeout(180);depth=await page.evaluate(()=>window.INK_ATLAS_CAMERA_DEPTH);expect(depth.far/depth.near).toBeLessThan(55);await page.locator('#glCanvas').screenshot({path:testInfo.outputPath('close-top-depth-right.png')});expect(errors).toEqual([]);
});

test('every eyewear frame remains bounded to both faces',async({page},testInfo)=>{
  test.skip(testInfo.project.name!=='desktop');const errors=[];page.on('pageerror',error=>errors.push(error.message));
  for(const model of ['male','female']){await openClean(page,model);const ids=await page.evaluate(()=>InkAtlasV7Bridge.appearanceCatalog.filter(item=>item.category==='Eyewear').map(item=>item.id));for(const id of ids){await page.evaluate(id=>InkAtlasV7Bridge.equipAppearanceAsset(id),id);await expect.poll(()=>page.evaluate(id=>InkAtlasV7Bridge.appearanceAssetStats(id)?.bound===true,id)).toBe(true);const stats=await page.evaluate(id=>InkAtlasV7Bridge.appearanceAssetStats(id),id);expect(stats.max[0]-stats.min[0],`${model} · ${id} · ${stats.deformationMode}`).toBeLessThan(.58);expect(stats.max[0]-stats.min[0]).toBeGreaterThan(.38);await page.evaluate(id=>InkAtlasV7Bridge.removeAppearanceAsset(id),id);}if(model==='female'){await page.evaluate(()=>InkAtlasV7Bridge.equipAppearanceAsset('glasses02_ccby_punkduck_glasses_modern_form'));await page.getByRole('button',{name:'Front',exact:true}).click();await page.evaluate(()=>InkAtlasV7Bridge.focusBodyRegion('head'));await page.waitForTimeout(250);await page.screenshot({path:testInfo.outputPath('female-eyewear-temple-fit.png')});await page.getByRole('button',{name:'Left',exact:true}).click();await page.evaluate(()=>InkAtlasV7Bridge.focusBodyRegion('head'));await page.waitForTimeout(250);await page.screenshot({path:testInfo.outputPath('female-eyewear-side-fit.png')});}}
  expect(errors).toEqual([]);
});

test('body model switching and direct-file mode both load', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop');
  await page.goto('/');
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('inkAtlas_body_model', 'male'); });
  await page.reload();
  await expect(page.locator('#modelStatus')).toContainText(/base mesh|vertices/, { timeout: 30_000 });
  await page.locator('#bodyModelType').selectOption('female');
  await expect(page.locator('#modelStatus')).toContainText('Anatomical body', { timeout: 30_000 });
  await expect(page.locator('#bodyModelType')).toHaveValue('female');
  await expect(page.locator('#v7Outfit')).toHaveValue('none');
  await page.goto(pathToFileURL(resolve('index.html')).href);
  await expect(page.locator('#modelStatus')).toContainText(/base mesh|vertices/, { timeout: 30_000 });
  await expect(page.locator('#glCanvas')).toBeVisible();
  const directMale = await page.evaluate(() => ({
    selected: window.INK_ATLAS_SELECTED_BODY_MODEL,
    vertices: importedRig?.vertexCount || 0,
    faces: importedRig?.faceCount || 0,
    nonAnatomicalParts: parts.filter(part => !part.rigged || !part.sourceIndices).map(part => part.id)
  }));
  expect(directMale.selected).toBe('male');
  expect(directMale.vertices).toBeGreaterThan(70_000);
  expect(directMale.faces).toBeGreaterThan(100_000);
  expect(directMale.nonAnatomicalParts).toEqual([]);
  await page.evaluate(() => localStorage.setItem('inkAtlas_body_model', 'female'));
  await page.reload();
  await expect(page.locator('#modelStatus')).toContainText('Anatomical body', { timeout: 30_000 });
  const directFemale = await page.evaluate(() => ({
    selected: window.INK_ATLAS_SELECTED_BODY_MODEL,
    vertices: importedRig?.vertexCount || 0,
    nonAnatomicalParts: parts.filter(part => !part.rigged || !part.sourceIndices).map(part => part.id)
  }));
  expect(directFemale.selected).toBe('female');
  expect(directFemale.vertices).toBeGreaterThan(70_000);
  expect(directFemale.nonAnatomicalParts).toEqual([]);
});

test('periodic saving cannot replace a valid tattoo layout with a transient empty array', async ({browser},testInfo)=>{
  test.skip(testInfo.project.name!=='desktop');const context=await browser.newContext();const page=await context.newPage();await page.goto('/');await page.evaluate(()=>{localStorage.clear();localStorage.setItem('inkAtlas_body_model','male');});await page.reload();await expect(page.locator('#modelStatus')).toContainText(/base mesh|vertices/,{timeout:30_000});
  await page.evaluate(()=>{tattoos=[];addTattoo('rose','left_upper_arm',.48,.54,.18,{opacity:.93});saveLayout(false);});
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('inkAtlas_tattoo_v1')).tattoos.filter(t=>!t.protected).length)).toBe(1);
  const guarded=await page.evaluate(()=>{tattoos=[];saveLayout(false);return {live:tattoos.filter(t=>!t.protected).length,stored:JSON.parse(localStorage.getItem('inkAtlas_tattoo_v1')).tattoos.filter(t=>!t.protected).length,backup:JSON.parse(localStorage.getItem('inkAtlas_tattoo_v1_backup')).tattoos.filter(t=>!t.protected).length};});
  expect(guarded).toEqual({live:1,stored:1,backup:1});await page.reload();await expect(page.locator('#tatCount')).toHaveText('1 planned');
  const intentional=await page.evaluate(()=>{window.INK_ATLAS_MARK_EMPTY_INTENT();tattoos=[];saveLayout(false);return JSON.parse(localStorage.getItem('inkAtlas_tattoo_v1')).tattoos.filter(t=>!t.protected).length;});expect(intentional).toBe(0);await context.close();
});

test('nipple size and body-hair controls persist per body model',async({browser},testInfo)=>{
  test.skip(testInfo.project.name!=='desktop');const context=await browser.newContext();const page=await context.newPage();await page.goto('/');await page.evaluate(()=>{localStorage.clear();localStorage.setItem('inkAtlas_body_model','female');});await page.reload();await expect(page.locator('#modelStatus')).toContainText(/base mesh|vertices/,{timeout:30_000});
  await expect(page.locator('#v7NippleSize')).toBeVisible();await expect(page.locator('#v7NippleSize')).toHaveAttribute('max','200');await expect(page.locator('[data-body-hair]')).toHaveCount(7);await expect(page.locator('#v7BodyHairDensity')).toBeVisible();await expect(page.locator('#v7BodyHairHeight')).toBeVisible();await page.locator('#v7NippleSize').fill('188');await page.locator('#v7BodyHairDensity').fill('82');await page.locator('#v7BodyHairHeight').fill('71');await page.locator('[data-body-hair="armpitHair"]').check();await page.locator('[data-body-hair="legHair"]').check();await page.locator('[data-body-hair="torsoHair"]').check();await page.evaluate(()=>saveLayout(false));await page.reload();
  await expect(page.locator('#v7NippleSize')).toHaveValue('188');await expect(page.locator('#v7BodyHairDensity')).toHaveValue('82');await expect(page.locator('#v7BodyHairHeight')).toHaveValue('71');await expect(page.locator('[data-body-hair="armpitHair"]')).toBeChecked();await expect(page.locator('[data-body-hair="legHair"]')).toBeChecked();await expect(page.locator('[data-body-hair="torsoHair"]')).toBeChecked();
  await page.evaluate(()=>localStorage.setItem('inkAtlas_body_model','male'));await page.reload();await expect(page.locator('[data-body-hair]')).toHaveCount(7);await expect(page.locator('[data-body-hair="torsoHair"]')).toBeVisible();await expect(page.locator('[data-body-hair="backHair"]')).toBeVisible();await expect(page.locator('[data-body-hair="buttHair"]')).toBeVisible();
  const renderedHash=()=>page.evaluate(()=>{drawScene();const pixels=new Uint8Array(canvas.width*canvas.height*4);gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);let hash=2166136261;for(let at=0;at<pixels.length;at+=17)hash=Math.imul(hash^pixels[at],16777619);return hash>>>0;});
  const textureHash=id=>page.evaluate(id=>{drawScene();const part=partById[id],data=part.ctx.getImageData(0,0,part.canvas.width,part.canvas.height).data;let hash=2166136261;for(let at=0;at<data.length;at+=23)hash=Math.imul(hash^data[at],16777619);return hash>>>0;},id);await page.locator('[data-body-hair="armpitHair"]').uncheck();await page.waitForTimeout(120);const bareTorso=await textureHash('torso'),bareArm=await textureHash('left_forearm');await page.locator('[data-body-hair="armpitHair"]').check();await page.waitForTimeout(200);expect(await textureHash('torso')).not.toBe(bareTorso);expect(await textureHash('left_forearm')).toBe(bareArm);await page.locator('#abductL').fill('110');await page.locator('#abductR').fill('110');await page.evaluate(()=>InkAtlasV7Bridge.focusBodyRegion('torso'));await page.waitForTimeout(200);await page.locator('#glCanvas').screenshot({path:testInfo.outputPath('armpit-hair-anatomical-placement.png')});
  const bare=await renderedHash();for(const key of ['armHair','legHair','torsoHair','backHair','buttHair'])await page.locator(`[data-body-hair="${key}"]`).check();await page.waitForTimeout(250);const haired=await renderedHash();expect(haired).not.toBe(bare);await page.screenshot({path:testInfo.outputPath('body-hair-controls.png')});await context.close();
});

test('direct-file model failure leaves an empty scene', async ({ browser }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop');
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.addInitScript(() => {
    Object.defineProperty(window, 'INK_ATLAS_MODEL_BASE64', { configurable: false, get: () => undefined, set: () => {} });
  });
  await page.route('**/*.glb*', route => route.abort());
  await page.goto(pathToFileURL(resolve('index.html')).href);
  await expect(page.locator('#modelStatus')).toContainText('Failed to fetch');
  await expect(page.locator('#glCanvas')).toBeHidden();
  const scene = await page.evaluate(() => ({ parts: parts.length, rig: !!importedRig, payload: !!window.INK_ATLAS_MODEL_BASE64 }));
  expect(scene).toEqual({ parts: 0, rig: false, payload: false });
  await context.close();
});

test('direct-file body loads when document.write is unavailable', async ({ browser }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop');
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.addInitScript(() => {
    Document.prototype.write = () => { throw new Error('document.write is disabled by this webview'); };
    Document.prototype.writeln = Document.prototype.write;
  });
  await page.goto(pathToFileURL(resolve('index.html')).href);
  await expect(page.locator('#modelStatus')).toContainText(/base mesh|vertices/, { timeout: 30_000 });
  await expect(page.locator('#glCanvas')).toBeVisible();
  const scene = await page.evaluate(() => ({
    selected: window.INK_ATLAS_SELECTED_BODY_MODEL,
    vertices: importedRig?.vertexCount || 0,
    parts: parts.length,
    payload: !!window.INK_ATLAS_MODEL_BASE64
  }));
  expect(scene.selected).toBe('male');
  expect(scene.vertices).toBeGreaterThan(70_000);
  expect(scene.parts).toBeGreaterThan(0);
  expect(scene.payload).toBe(true);
  await context.close();
});

test('mobile shell fits without menu collisions', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile');
  await openClean(page, 'male');
  await expect(page.locator('.mobile-nav')).toBeVisible();
  await expect(page.locator('#glCanvas')).toBeVisible();
  const layout = await page.evaluate(() => {
    const rect = selector => document.querySelector(selector)?.getBoundingClientRect();
    const top = rect('.top'), toolbar = rect('.v7-toolbar'), canvas = rect('.canvas-wrap'), nav = rect('.mobile-nav');
    return { overflow: document.documentElement.scrollWidth - innerWidth, topBottom: top?.bottom, toolbarTop: toolbar?.top, toolbarBottom: toolbar?.bottom, canvasTop: canvas?.top, canvasBottom: canvas?.bottom, navTop: nav?.top, toastBottom: rect('#toast')?.bottom };
  });
  expect(layout.overflow).toBeLessThanOrEqual(1);
  expect(layout.toolbarTop).toBeGreaterThanOrEqual(layout.topBottom - 1);
  expect(layout.canvasTop).toBeGreaterThanOrEqual(layout.toolbarBottom - 1);
  expect(layout.navTop).toBeGreaterThanOrEqual(layout.canvasBottom - 2);
  expect(layout.toastBottom).toBeLessThanOrEqual(layout.navTop - 8);
  await page.screenshot({ path: testInfo.outputPath('mobile-model-render.png') });
  await expect(page).toHaveScreenshot('mobile-studio.png', { mask: [page.locator('#glCanvas')] });
});

test('skirts, bras, underwear and Classic Pantyhose use the shared garment clearance',async({page},testInfo)=>{
  test.skip(testInfo.project.name!=='desktop');
  test.setTimeout(75_000);
  await openClean(page,'female');
  await page.locator('#v7BreastSize').fill('250');
  const bikiniBottom='option[value="asset:underwear02_cc0_punkduck_brazilian_bikini_slip"]';
  await expect(page.locator('#v7BraAsset').locator(bikiniBottom)).toHaveCount(0);
  await expect(page.locator('#v7UnderwearAsset').locator(bikiniBottom)).toHaveCount(1);
  const items=[
    ['#v7SkirtAsset','skirts02_cc_by_elvs_asymmetrical_skirt'],
    ['#v7BraAsset','underwear02_cc0_punkduck_bandeau_bikini_bra'],
    ['#v7UnderwearAsset','underwear01_cc0_wolgade_female_panties_01'],
    ['#v7SocksAsset','underwear01_cc0_kwnet_at_pantyhose01']
  ];
  for(const [selector,id] of items){
    await page.locator(selector).selectOption('asset:'+id);
    const stats=()=>page.evaluate(assetId=>InkAtlasV7Bridge.appearanceAssetStats(assetId),id);
    await expect.poll(async()=> (await stats())?.refinedTriangles||0,{timeout:25_000}).toBeGreaterThan(0);
    const item=await stats();
    expect(item.authoredGeometryOnly).toBe(true);
    expect(item.renderedVertices).toBe(item.vertices);
    expect(item.refinedProjectedSamples).toBeGreaterThan(0);
    if(id.endsWith('pantyhose01'))expect(item.textureTransparent).toBe(true);
    await page.locator(selector).selectOption('none');
  }
  expect(await page.evaluate(()=>InkAtlasV7Bridge.appearanceBodyMaskStats())).toMatchObject({hiddenTriangles:0,hiddenVertices:0});
});

test('re-equipping a garment restarts an interrupted fit on the same body',async({page},testInfo)=>{
  test.skip(testInfo.project.name!=='desktop');
  await openClean(page,'female');
  const id='shirts02_ccby_mindfront_knitted_sweater_01';
  const revisions=await page.evaluate(async id=>{
    const bridge=InkAtlasV7Bridge,initial=bridge.appearancePerformanceStats().fitRevision;
    await bridge.equipAppearanceAsset(id);
    drawScene();
    bridge.removeAppearanceAsset(id);
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    await bridge.equipAppearanceAsset(id);
    return [initial,bridge.appearancePerformanceStats().fitRevision];
  },id);
  expect(revisions[1]).toBe(revisions[0]);
  await expect.poll(()=>page.evaluate(id=>InkAtlasV7Bridge.appearanceAssetStats(id)?.refinedTriangles||0,id),
    {timeout:25_000}).toBeGreaterThan(0);
});

test('high trouser waistbands sit closer to the body while low rises retain their height',async({page},testInfo)=>{
  test.skip(testInfo.project.name!=='desktop');
  await openClean(page,'male');
  const selector=page.locator('#v7BottomAsset');
  const high='pants02_ccby_elvs_jeans_bootcut',low='pants01_cc0_cortu_cargo_pants';
  await selector.selectOption('asset:'+high);
  const waist=()=>page.evaluate(id=>InkAtlasV7Bridge.appearanceAssetStats(id)?.waistRegistration,high);
  await expect.poll(async()=> (await waist())?.drop||0).toBeGreaterThan(.07);
  expect((await waist()).maxThicknessCorrection).toBeGreaterThan(0);
  await selector.selectOption('asset:'+low);
  await expect.poll(()=>page.evaluate(id=>InkAtlasV7Bridge.appearanceAssetStats(id)?.finite,low)).toBe(true);
  expect(await page.evaluate(id=>InkAtlasV7Bridge.appearanceAssetStats(id)?.waistRegistration?.drop,low)).toBe(0);
});

test('bands align their authored openings to fingers and wrists',async({page},testInfo)=>{
  test.skip(testInfo.project.name!=='desktop');
  await openClean(page,'female');
  const styles=[
    ['#v7Rings','jewelry01_cc0_toigo_wedding_ring',1],
    ['#v7WristAccessories','jewelry02_cc_by_elvs_bangle_bracelet1',1],
    ['#v7WristAccessories','jewelry02_cc_by_culturalibre_cl_spiral_bracelets',2]
  ];
  for(const [selector,id,count] of styles){
    await page.locator(selector).selectOption('asset:'+id);
    const records=()=>page.evaluate(assetId=>InkAtlasV7Bridge.appearanceAssetStats(assetId)?.accessoryRegistration||[],id);
    await expect.poll(async()=> (await records()).length).toBe(count);
    for(const registration of await records()){
      expect(registration.sourceAxis.filter(value=>Math.abs(value)>.15).length).toBeGreaterThan(1);
      expect(Math.hypot(...registration.axis)).toBeCloseTo(1,5);
      expect(registration.uniform*registration.sourceRadius).toBeCloseTo(registration.targetRadius,5);
    }
    if(count===2)expect((await records()).map(entry=>Math.sign(entry.center[0])).sort()).toEqual([-1,1]);
    await page.locator(selector).selectOption('none');
  }
});

test('double-ruffle trousers cover the backs of both knees on the masculine model',async({page},testInfo)=>{
  test.skip(testInfo.project.name!=='desktop');
  await openClean(page,'male');
  const id='pants02_ccby_elvs_disco_pants_double_ruffles';
  const readKnees=()=>page.evaluate(()=>{
    const points=['left','right'].map(side=>{
      const knee=importedRig.accessoryJoint(side,'lowerleg01');
      const ankle=importedRig.accessoryJoint(side,'foot');
      return knee.map((value,axis)=>value+(ankle[axis]-value)*.10);
    });
    camTarget=points[0].map((value,axis)=>(value+points[1][axis])*.5);
    currentYaw=Math.PI;
    currentPitch=.02;
    camDist=3.25;
    requestDraw();
    drawScene();
    return points.map(point=>{
      const target=project(point,viewProjection,canvas.width,canvas.height),size=30;
      const pixels=new Uint8Array(size*size*4);
      gl.readPixels(Math.round(target.x-size/2),Math.round(canvas.height-target.y-size/2),
        size,size,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      return Array.from(pixels);
    });
  });
  const bare=await readKnees();
  await page.locator('#v7BottomAsset').selectOption('asset:'+id);
  await expect.poll(()=>page.evaluate(assetId=>InkAtlasV7Bridge.appearanceAssetStats(assetId)?.refinedTriangles||0,id),
    {timeout:30_000}).toBeGreaterThan(0);
  const clothed=await readKnees();
  for(let knee=0;knee<bare.length;knee++){
    let tested=0,skinShowing=0;
    for(let pixel=0;pixel<bare[knee].length;pixel+=4){
      if(bare[knee][pixel]<60)continue;
      tested++;
      const difference=[0,1,2].reduce((sum,channel)=>sum+Math.abs(bare[knee][pixel+channel]-clothed[knee][pixel+channel]),0);
      if(difference<16)skinShowing++;
    }
    expect(tested).toBeGreaterThan(100);
    expect(skinShowing/tested).toBeLessThan(.10);
  }
});

test('the knit cuff, arm sleeve, cardigan and pencil skirt cover their fitted panels',async({page},testInfo)=>{
  test.skip(testInfo.project.name!=='desktop');
  test.setTimeout(90_000);
  await openClean(page,'female');
  await page.evaluate(()=>InkAtlasV7Bridge.layoutReady);
  await page.locator('#v7BreastSize').fill('400');
  await page.locator('[data-measure="hipsCm"]').fill('112');
  await page.locator('[data-measure="waistCm"]').fill('64');
  await page.locator('[data-measure="thighsCm"]').fill('65');

  const sample=region=>page.evaluate(region=>{
    const wrist=importedRig.accessoryJoint('right','wrist');
    const elbow=importedRig.accessoryJoint('right','lowerarm01');
    const armPoint=phase=>wrist.map((value,axis)=>value+(elbow[axis]-value)*phase);
    const hip=region==='hip',chest=region==='chest';
    const target=hip?[.76,-.40,-.30]:chest?[.70,1.24,.57]:armPoint(.20);
    const height=InkAtlasV7Bridge.bodySettings.heightCm/178;
    camTarget=hip?[0,(-.63+3.41)*height-3.41,0]:chest?[0,(1.55+3.41)*height-3.41,0]:armPoint(.38);
    camDist=hip?3.55:chest?4.20:2.20;
    currentYaw=hip||chest?1.39:2.92;
    currentPitch=hip||chest?0:-.05;
    requestDraw();
    drawScene();
    const screen=project(target,viewProjection,canvas.width,canvas.height),size=30;
    const pixels=new Uint8Array(size*size*4);
    gl.readPixels(Math.round(screen.x-size/2),Math.round(canvas.height-screen.y-size/2),
      size,size,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
    return Array.from(pixels);
  },region);

  for(const [selector,id,region] of [
    ['#v7TopAsset','shirts02_ccby_mindfront_knitted_sweater_01','forearm'],
    ['#v7ArmSleevesAsset','underwear01_cc0_marco_105_armsleeve02','forearm'],
    ['#v7SkirtAsset','skirts02_cc_by_elvs_pencil_skirt','hip'],
    ['#v7TopAsset','shirts02_ccby_mindfront_cardigan_long_open_front','chest']
  ]){
    const bare=await sample(region);
    await page.locator(selector).selectOption('asset:'+id);
    await expect.poll(()=>page.evaluate(assetId=>InkAtlasV7Bridge.appearanceAssetStats(assetId)?.refinedTriangles||0,id),
      {timeout:30_000}).toBeGreaterThan(0);
    const clothed=await sample(region);
    let skin=0,showing=0;
    for(let pixel=0;pixel<bare.length;pixel+=4){
      if(bare[pixel]<66||bare[pixel]-bare[pixel+2]<15)continue;
      skin++;
      const delta=[0,1,2].reduce((sum,channel)=>sum+Math.abs(bare[pixel+channel]-clothed[pixel+channel]),0);
      if(delta<15)showing++;
    }
    expect(skin,id).toBeGreaterThan(100);
    expect(showing/skin,id).toBeLessThan(.10);
    await page.locator(selector).selectOption('none');
  }
});

test('hand-length gloves and draped sleeves cover the intended panels',async({page},testInfo)=>{
  test.skip(testInfo.project.name!=='desktop');
  test.setTimeout(90_000);
  await openClean(page,'female');
  await page.evaluate(()=>InkAtlasV7Bridge.layoutReady);
  await page.locator('#v7BreastSize').fill('400');

  const sample=(region,side)=>page.evaluate(({region,side})=>{
    const hand=region==='hand';
    const wrist=importedRig.accessoryJoint(side,'wrist');
    const end=importedRig.accessoryJoint(side,hand?'finger31':'lowerarm01');
    const between=phase=>wrist.map((value,axis)=>value+(end[axis]-value)*phase);
    const target=hand?importedRig.accessoryJoint(side,'finger32'):between(.30);
    camTarget=between(hand?.54:.38);
    camDist=hand?1.50:2.20;
    currentYaw=(side==='right'?1:-1)*(hand?.38:2.92);
    currentPitch=hand?0:-.05;
    requestDraw();
    drawScene();
    const screen=project(target,viewProjection,canvas.width,canvas.height),size=22;
    const pixels=new Uint8Array(size*size*4);
    gl.readPixels(Math.round(screen.x-size/2),Math.round(canvas.height-screen.y-size/2),
      size,size,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
    return Array.from(pixels);
  },{region,side});

  for(const [selector,id,region] of [
    ['#v7Gloves','gloves01_cc0_toigo_gloves_short','hand'],
    ['#v7DressAsset','dress02_cc_by_elvs_goddess_dress6','sleeve']
  ]){
    const sides=['right','left'];
    const bare=await Promise.all(sides.map(side=>sample(region,side)));
    await page.locator(selector).selectOption('asset:'+id);
    await expect.poll(()=>page.evaluate(assetId=>InkAtlasV7Bridge.appearanceAssetStats(assetId)?.refinedTriangles||0,id),
      {timeout:30_000}).toBeGreaterThan(0);
    for(const [index,side] of sides.entries()){
      const clothed=await sample(region,side);
      let skin=0,showing=0;
      for(let pixel=0;pixel<clothed.length;pixel+=4){
        if(bare[index][pixel]-bare[index][pixel+2]<15)continue;
        skin++;
        const delta=[0,1,2].reduce((sum,channel)=>sum+Math.abs(bare[index][pixel+channel]-clothed[pixel+channel]),0);
        if(delta<15)showing++;
      }
      expect(skin,id+' '+side).toBeGreaterThan(60);
      expect(showing/skin,id+' '+side).toBeLessThan(.18);
    }
    expect(await page.evaluate(()=>InkAtlasV7Bridge.appearanceBodyMaskStats())).toMatchObject({hiddenTriangles:0,hiddenVertices:0});
    await page.locator(selector).selectOption('none');
  }
});
