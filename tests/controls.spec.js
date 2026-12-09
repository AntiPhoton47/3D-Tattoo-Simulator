const { test, expect } = require('@playwright/test');
const { readFile } = require('node:fs/promises');

async function openStudio(page) {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await expect(page.locator('#modelStatus')).toContainText('ready to pose', { timeout: 30_000 });
  await page.evaluate(() => InkAtlasV7Bridge.layoutReady);
  return errors;
}

async function downloadWith(page, selector) {
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator(selector).click()]);
  return readFile(await download.path());
}

async function prepareTattoo(page, asset = 'rose') {
  return page.evaluate(asset => {
    const tattoo = addTattoo(asset, 'left_forearm', .43, .56, .19);
    selectTattoo(tattoo.id);
    saveLayout(false);
    return tattoo.id;
  }, asset);
}

test('camera presets, hand target, pose controls and model details stay in sync', async ({page}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop');
  const errors = await openStudio(page);
  await page.locator('.model-note-toggle').click();
  await expect(page.locator('.model-note-toggle')).toHaveAttribute('aria-expanded', 'true');
  await page.locator('.model-note-toggle').click();
  await expect(page.locator('.model-note-body')).toBeHidden();
  for (const [view, title] of [['back', 'Back'], ['left', 'Left profile'], ['right', 'Right profile'], ['three', 'Three-quarter'], ['shoulders', 'Shoulder detail'], ['front', 'Front']]) {
    await page.locator(`[data-view="${view}"]`).click();
    await expect(page.locator('#viewTitle')).toContainText(title);
  }
  await page.locator('#bodyFocus').selectOption('feet');
  await expect(page.locator('#viewTitle')).toHaveText('Feet · focused view');
  await page.locator('#resetBtn').click();
  await expect(page.locator('#viewTitle')).toHaveText('Front · placement view');
  await expect(page.locator('#bodyFocus')).toHaveValue('full');
  await page.locator('#v7PoseLibrary').selectOption('arms_out');
  await page.locator('#v7ApplyPoseLibrary').click();
  await expect(page.locator('#abductL')).toHaveValue('90');
  await page.locator('[data-ik-side="right"]').click();
  await page.locator('#elbowR').fill('65');
  await expect(page.locator('#v7IkHandle')).toHaveJSProperty('offsetLeft', await page.locator('#v7IkPad').evaluate(pad => Math.round(pad.clientWidth / 2)));
  await page.locator('#v7IkPad').click({ position: { x: 25, y: 30 } });
  expect(Number(await page.locator('#elbowR').inputValue())).toBeGreaterThan(65);
  await page.locator('#modelStatusBtn').click();
  await expect(page.locator('#toast')).toContainText('Body model ready');
  expect(errors).toEqual([]);
});

test('project version, load, duplicate, delete and downloads retain the intended layout', async ({page}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop');
  const errors = await openStudio(page);
  await page.locator('#v7ProjectName').fill('Control audit');
  await page.locator('#v7ProjectName').press('Tab');
  const id = await prepareTattoo(page);
  await page.locator('#saveBtn').click();
  await expect(page.locator('#saveStatus')).toHaveAttribute('data-saved', 'true');
  const layout = JSON.parse((await downloadWith(page, '#exportBtn')).toString());
  expect(layout.tattoos).toEqual(expect.arrayContaining([expect.objectContaining({id})]));
  const capture = await downloadWith(page, '#shotBtn');
  expect(capture.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  await page.evaluate(() => { window.open = () => null; });
  const packet = (await downloadWith(page, '#v7Packet')).toString();
  expect(packet).toContain('Classic rose');
  expect(packet).toContain('data:image/jpeg;base64,');
  await page.locator('#v7ProjectsBtn').click();
  page.once('dialog', dialog => dialog.accept('Initial placement'));
  await page.locator('[data-project-action="version"]').click();
  await page.locator('[data-copy="Control audit"]').click();
  await expect(page.locator('[data-load="Control audit copy"]')).toBeVisible();
  await page.locator('[data-project-action="new"]').click();
  await expect(page.locator('#tatCount')).toHaveText('0 planned');
  await page.locator('#v7ProjectsBtn').click();
  await page.locator('[data-load="Control audit copy"]').click();
  await expect(page.locator('#tatCount')).toHaveText('1 planned');
  await page.locator('#v7ProjectsBtn').click();
  await page.locator('article').filter({ has: page.locator('[data-load="Control audit"]') }).locator('summary').click();
  await page.locator('[data-version-project="Control audit"]').click();
  await expect(page.locator('#v7ProjectName')).toHaveValue('Control audit');
  await expect(page.locator('#tatCount')).toHaveText('1 planned');
  await page.locator('#v7ProjectsBtn').click();
  page.once('dialog', dialog => dialog.accept());
  await page.locator('[data-delete="Control audit copy"]').click();
  await expect(page.locator('[data-load="Control audit copy"]')).toHaveCount(0);
  await page.locator('#v7ProjectModal .v7-close').click();
  page.once('dialog', dialog => dialog.accept());
  await page.locator('#clearBtn').click();
  await expect(page.locator('#tatCount')).toHaveText('0 planned');
  page.once('dialog', dialog => dialog.accept());
  await page.locator('#resetLayoutBtn').click();
  await expect(page.locator('#tatCount')).toHaveText('5 planned');
  expect(errors).toEqual([]);
});

test('calibration updates the ruler, measurements and selected tattoo together', async ({page}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop');
  const errors = await openStudio(page);
  await prepareTattoo(page);
  const oldWidth = Number(await page.locator('#tattooWidthCm').inputValue());
  await page.locator('#v7Calibrate').click();
  await page.locator('[data-calibrate="heightCm"]').fill('195');
  await page.locator('[data-calibrate="waistCm"]').fill('125');
  await page.locator('#v7ApplyCalibration').click();
  await expect(page.locator('#v7CalibrationModal')).toBeHidden();
  await expect(page.locator('.height-ruler strong')).toHaveText('195 cm');
  await expect(page.locator('#bodyHeight')).toHaveValue('195');
  await expect(page.locator('[data-measure="waistCm"]')).toHaveValue('125');
  expect(Number(await page.locator('#tattooWidthCm').inputValue())).toBeGreaterThan(oldWidth);
  await page.locator('#v7Undo').click();
  await expect(page.locator('.height-ruler strong')).toHaveText('178 cm');
  await page.locator('#v7Redo').click();
  await expect(page.locator('.height-ruler strong')).toHaveText('195 cm');
  await page.locator('#v7Calibrate').click();
  await page.locator('#v7ResetCalibration').click();
  await expect(page.locator('[data-calibrate="heightCm"]')).toHaveValue('178');
  await page.locator('#v7CalibrationModal .v7-close').click();
  await expect(page.locator('.height-ruler strong')).toHaveText('195 cm');
  expect(errors).toEqual([]);
});

test('placement and layer buttons keep artwork and protected markers consistent', async ({page}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop');
  const errors = await openStudio(page);
  const id = await prepareTattoo(page);
  await page.locator('#v7Guides').click();
  await expect(page.locator('#v7GuidesOverlay')).toHaveClass(/\bon\b/);
  await page.locator('#v7Guides').click();
  await expect(page.locator('#v7GuidesOverlay')).not.toHaveClass(/\bon\b/);
  await page.locator('#v7Center').click();
  await expect(page.locator('[data-exact="u"]')).toHaveValue('50.0');
  await page.locator('#v7Duplicate').click();
  await expect(page.locator('#tatCount')).toHaveText('2 planned');
  await page.locator('#v7Mirror').click();
  await expect(page.locator('.inspector-preview .place')).toContainText('Right Forearm');
  await expect(page.locator('#tatCount')).toHaveText('3 planned');
  await page.locator('.v7-inspector summary').filter({hasText:'Layers, group'}).click();
  await page.locator('#v7Group').fill('Forearms');
  await page.locator('#v7Group').press('Tab');
  await page.locator('#v7Mask').selectOption('ellipse');
  await page.locator('#v7Healing').selectOption('fresh');
  await page.locator('#v7InkDensity').fill('101');
  await page.locator('#v7LayerDown').click();
  expect(await page.evaluate(() => tattoos[1])).toMatchObject({group: 'Forearms', mask: 'ellipse', healing: 'fresh', inkDensity: 101});
  await page.locator('[data-nudge="1,0"]').click();
  expect(await page.evaluate(() => tattoos[1].u)).toBeCloseTo(.485);
  await page.locator(`[data-layer-select="${id}"]`).click();
  await page.locator(`[data-layer-eye="${id}"]`).click();
  expect(await page.evaluate(id => tattoos.find(tattoo => tattoo.id === id).hidden, id)).toBe(true);
  await page.locator(`[data-layer-eye="${id}"]`).click();
  await page.locator('#deleteBtn').click();
  await expect(page.locator('#tatCount')).toHaveText('2 planned');
  await prepareTattoo(page, 'wrist_reserved');
  await page.locator('#v7Duplicate').click();
  await expect(page.locator('#tatCount')).toHaveText('2 planned');
  await expect(page.locator('.inspector-preview .place')).toContainText('Protected marker');
  expect(errors).toEqual([]);
});

test('mobile can open project files and move artwork without dismissing the inspector manually', async ({page}, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile');
  const errors = await openStudio(page);
  await page.locator('#v7ProjectsBtn').click();
  const exported = JSON.parse((await downloadWith(page, '#v7MobileExport')).toString());
  expect(exported.format).toBe('InkAtlas/3');
  const chooser = page.waitForEvent('filechooser');
  await page.locator('#v7MobileImport').click();
  await (await chooser).setFiles({
    name: 'mobile-audit.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ tattoos: [] }))
  });
  await expect(page.locator('#toast')).toContainText('Layout imported successfully');
  await expect(page.locator('#v7ProjectModal')).toBeHidden();
  await prepareTattoo(page);
  await expect(page.locator('.app')).toHaveAttribute('data-mobile-panel', 'edit');
  await page.locator('#repositionBtn').click();
  await expect(page.locator('.app')).toHaveAttribute('data-mobile-panel', 'body');
  await expect(page.locator('#glCanvas')).toHaveClass(/\bplacing\b/);
  await page.locator('#v7Install').scrollIntoViewIfNeeded();
  await expect(page.locator('#v7Install')).toBeInViewport();
  expect(errors).toEqual([]);
});

test('reloading the bundled model keeps the current pose and selected artwork', async ({page}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop');
  const errors = await openStudio(page);
  await prepareTattoo(page);
  await page.locator('#elbowL').fill('71');
  await page.locator('#loadBundledModelBtn').click();
  await expect(page.locator('#loadBundledModelBtn')).toBeEnabled();
  await expect(page.locator('#modelStatus')).toContainText('ready to pose');
  await expect(page.locator('#elbowL')).toHaveValue('71');
  await expect(page.locator('.inspector-preview .nm')).toHaveText('Classic rose');
  expect(errors).toEqual([]);
});

test('pose analysis results expire after editing the measured placement', async ({page}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop');
  const errors = await openStudio(page);
  await prepareTattoo(page);
  await page.locator('#v7RangeTest').click();
  await expect(page.locator('.v7-joint-row')).toHaveCount(8);
  await page.locator('#v7Heatmap').press('Space');
  await expect(page.locator('#v7Heatmap')).toBeChecked();
  expect(await page.evaluate(() => window.INK_ATLAS_ANALYSIS_ON)).toBe(true);
  await page.locator('#v7Center').click();
  await expect(page.locator('.v7-joint-row')).toHaveCount(0);
  await expect(page.locator('#v7AnalysisBody')).toContainText('Current-pose estimate');
  await page.locator('#v7Undo').click();
  await expect(page.locator('.v7-joint-row')).toHaveCount(8);
  expect(errors).toEqual([]);
});

for (const model of ['female', 'male']) {
  test(`${model} skin marks attach to face and body and survive project export and reload`, async ({page}, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop');
    await page.addInitScript(model => localStorage.setItem('inkAtlas_body_model', model), model);
    const errors = await openStudio(page);
    await page.getByRole('button', {name:'Browse scars & facial lines'}).click();
    await expect(page.locator('[data-cat="Skin marks"]')).toHaveClass('on');
    const place = async (asset, part, aboveCenter = 0) => {
      await page.locator(`[data-asset="${asset}"]`).click();
      const location = await page.evaluate(({part, aboveCenter}) => {
        const {center} = InkAtlasV7Bridge.bodyPartStats(part);
        camTarget = [aboveCenter ? 0 : .18, center[1] + aboveCenter, center[2]];
        currentYaw = .12;
        currentPitch = 0;
        camDist = part === 'head' ? 1.95 : 3.2;
        requestDraw();
        drawScene();
        const box = canvas.getBoundingClientRect();
        const hit = hitModel(canvas.width / 2, canvas.height / 2);
        return {part:hit?.part, x:box.x + box.width / 2, y:box.y + box.height / 2};
      }, {part, aboveCenter});
      expect(location.part).toBe(part);
      await page.mouse.click(location.x, location.y);
      await expect(page.getByRole('slider', {name:'Strength'})).toBeVisible();
      const id = await page.evaluate(() => selectedId);
      await expect.poll(() => page.evaluate(id => {
        const stats = InkAtlasV7Bridge.decalMeshStats(id);
        return stats?.exactSurface && stats.triangles > 0;
      }, id)).toBe(true);
      return id;
    };
    const forehead = await place('forehead_lines','head',.13);
    await expect(page.getByRole('spinbutton',{name:'Mark width in centimetres'})).toHaveValue('5.8');
    await page.getByRole('slider',{name:'Strength'}).fill('0.64');
    const faceScar = await place('fine_healed_scar','head',.01);
    await page.locator('#rotateRange').fill('37');
    await page.locator('#glCanvas').screenshot({path:testInfo.outputPath('facial-marks.png')});
    const scar = await place('raised_healed_scar','torso');
    await page.locator('#glCanvas').screenshot({path:testInfo.outputPath('body-scar.png')});
    await page.locator('#v7Undo').click();
    await expect(page.locator(`[data-layer-select="${scar}"]`)).toHaveCount(0);
    await page.locator('#v7Redo').click();
    await expect(page.locator(`[data-layer-select="${scar}"]`)).toBeVisible();
    const exported = JSON.parse((await downloadWith(page, '#exportBtn')).toString());
    expect(exported.tattoos).toEqual(expect.arrayContaining([
      expect.objectContaining({id:forehead,asset:'forehead_lines',part:'head',opacity:.64}),
      expect.objectContaining({id:faceScar,asset:'fine_healed_scar',part:'head',rotation:37}),
      expect.objectContaining({id:scar,asset:'raised_healed_scar',part:'torso'})
    ]));
    await page.reload();
    await expect(page.locator('#modelStatus')).toContainText('ready to pose');
    for (const id of [forehead,faceScar,scar]) await expect(page.locator(`[data-layer-select="${id}"]`)).toBeVisible();
    page.once('dialog',dialog=>dialog.accept());
    await page.locator('#clearBtn').click();
    for (const id of [forehead,faceScar,scar]) await expect(page.locator(`[data-layer-select="${id}"]`)).toBeVisible();
    expect(errors).toEqual([]);
  });
}

test('library filters and the neural generator handle a local test endpoint', async ({page}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop');
  const errors = await openStudio(page);
  const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==';
  const received = [];
  await page.route('**/qa-tattoo-endpoint', async route => {
    received.push(route.request().postDataJSON());
    await route.fulfill({ json: { images: Array(3).fill('data:image/png;base64,' + png) } });
  });
  await page.locator('[data-cat="Animals"]').click();
  await page.locator('#searchInput').fill('moth');
  await expect(page.locator('#library .asset')).toHaveCount(1);
  await expect(page.locator('#library .asset')).toContainText('Linework moth');
  await page.locator('#library .asset').click();
  await page.locator('#cancelPlace').click();
  await expect(page.locator('#glCanvas')).not.toHaveClass(/\bplacing\b/);
  await page.locator('#searchInput').clear();
  await page.locator('#generateTattooBtn').click();
  await expect(page.locator('#generatorStatus')).toContainText('Add a short description');
  await page.locator('#generatorEngine').selectOption({ label: 'Neural image endpoint' });
  await page.locator('#generatorPrompt').fill('Botanical sparrow');
  await page.locator('#neuralEndpoint').fill(new URL('/qa-tattoo-endpoint', page.url()).href);
  await page.locator('#generateTattooBtn').click();
  await expect(page.locator('#generatorStatus')).toContainText('3 neural PNG');
  await expect(page.locator('#library .asset')).toHaveCount(3);
  expect(received).toEqual([expect.objectContaining({prompt: 'Botanical sparrow', count: 3, format: 'png'})]);
  expect(errors).toEqual([]);
});

test('each wardrobe and grooming selector can apply and remove an asset', async ({page}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop');
  test.setTimeout(150_000);
  const errors = await openStudio(page);
  const controls = await page.locator('.v7-style-grid select').evaluateAll(selects => selects
    .map(select => ({
      id: select.id,
      option: [...select.options].find(option => option.value.startsWith('asset:'))?.value
    }))
    .filter(control => control.option));
  expect(controls).toHaveLength(23);
  for (const {id, option} of controls) {
    await test.step(id, async () => {
      const field = page.locator('#' + id), asset = option.slice('asset:'.length);
      await field.selectOption(option);
      await expect.poll(() => page.evaluate(asset => InkAtlasV7Bridge.isAppearanceAssetEquipped(asset), asset)).toBe(true);
      await expect.poll(() => page.evaluate(asset => InkAtlasV7Bridge.appearanceAssetStats(asset)?.finite, asset)).toBe(true);
      await field.selectOption('none');
      await expect.poll(() => page.evaluate(asset => InkAtlasV7Bridge.isAppearanceAssetEquipped(asset), asset)).toBe(false);
    });
  }
  await page.locator('#v7Outfit').selectOption('outfit:0');
  await expect(page.locator('#toast')).toContainText('Everyday denim applied');
  expect(await page.evaluate(() => InkAtlasV7Bridge.visibleAppearanceAssetIds())).toHaveLength(3);
  await page.locator('#v7Outfit').selectOption('none');
  expect(await page.evaluate(() => InkAtlasV7Bridge.visibleAppearanceAssetIds())).toHaveLength(0);
  await page.locator('#v7RenderQuality').selectOption('battery');
  expect(await page.evaluate(() => window.INK_ATLAS_DPR_CAP)).toBe(1);
  await page.locator('#v7RenderQuality').selectOption('high');
  expect(await page.evaluate(() => window.INK_ATLAS_DPR_CAP)).toBe(2);
  expect(errors).toEqual([]);
});

test('install uses the browser prompt once and recovers when it is unavailable', async ({page}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop');
  const errors = await openStudio(page);
  await page.evaluate(() => {
    const event = new Event('beforeinstallprompt', {cancelable: true});
    event.prompt = () => Promise.reject(new Error('Test prompt unavailable'));
    window.dispatchEvent(event);
  });
  const button = page.locator('#v7Install');
  await expect(button).toHaveClass(/\bactive\b/);
  await button.click();
  await expect(page.locator('#toast')).toContainText('could not open the install prompt');
  await expect(button).toBeEnabled();
  await expect(button).not.toHaveClass(/\bactive\b/);
  await button.click();
  await expect(page.locator('#toast')).toContainText('Use your browser menu');
  expect(errors).toEqual([]);
});

test('artwork and model file pickers open from the keyboard', async ({page}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop');
  const errors = await openStudio(page);
  const [artworkChooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.locator('#chooseArtworkBtn').press('Enter')
  ]);
  await artworkChooser.setFiles({
    name: 'keyboard-art.svg',
    mimeType: 'image/svg+xml',
    buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12"><circle cx="6" cy="6" r="4"/></svg>')
  });
  await expect(page.locator('#library .asset')).toContainText('keyboard-art');
  const [modelChooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.locator('#chooseBodyBtn').press('Space')
  ]);
  await modelChooser.setFiles([]);
  await expect(page.locator('#modelStatus')).toContainText('ready to pose');
  expect(errors).toEqual([]);
});
