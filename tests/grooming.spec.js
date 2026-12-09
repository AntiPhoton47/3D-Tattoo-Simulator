const {test, expect} = require('@playwright/test');

async function openModel(page, model) {
  await page.addInitScript(model => localStorage.setItem('inkAtlas_body_model', model), model);
  await page.goto('/');
  await expect(page.locator('#modelStatus')).toContainText('ready to pose');
}

async function applyGrooming(page, control, label, textured = false) {
  const selector = page.locator('#' + control);
  await selector.selectOption({label});
  const id = (await selector.inputValue()).slice(6);
  await expect.poll(() => page.evaluate(({id, textured}) => {
    requestDraw(); drawScene();
    const bridge = InkAtlasV7Bridge, fit = bridge.appearanceAssetStats(id);
    return bridge.visibleAppearanceAssetIds().includes(id) && fit?.finite &&
      fit.renderedVertices > 0 && (!textured || !!fit.alphaCoverage);
  }, {id, textured})).toBe(true);
  return id;
}

async function rearScalpPixels(page, resize = false) {
  return page.evaluate(resize => {
    requestDraw(); drawScene();
    if (resize) {
      // Resize without a separate redraw request, as when a panel reflows.
      canvas.width += 1;
      drawScene();
    }
    const size = 56, rgba = new Uint8Array(size ** 2 * 4);
    gl.readPixels(Math.floor(canvas.width / 2 - size / 2), Math.floor(canvas.height / 2 - size / 2),
      size, size, gl.RGBA, gl.UNSIGNED_BYTE, rgba);
    let dark = 0, totalRed = 0;
    for (let index = 0; index < rgba.length; index += 4) {
      if (rgba[index] < 81) dark++;
      totalRed += rgba[index];
    }
    return {dark, mean: totalRed / size ** 2, total: size ** 2};
  }, resize);
}

async function textureHashes(page, names) {
  return page.evaluate(names => {
    requestDraw(); drawScene();
    return names.map(name => {
      const {ctx, canvas} = partById[name];
      const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      let hash = 2166136261;
      for (let index = 0; index < pixels.length; index += 29) hash = Math.imul(hash ^ pixels[index], 16777619);
      return hash >>> 0;
    });
  }, names);
}

for (const model of ['male', 'female']) {
  test(`${model} lashes follow eyelid skin and cosmetic controls survive reload`, async ({page}, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop');
    await openModel(page, model);
    const strands = await applyGrooming(page, 'v7EyelashStyle', 'Long Fanned Lashes');
    const eyelids = await page.evaluate(id=>({
      roots:InkAtlasV7Bridge.appearanceAssetStats(id).lidRootCount,
      anchors:Object.values(importedRig.eyelids).flatMap(eye=>[...eye.upper,...eye.lower])
        .every(anchor=>anchor.ids.every(i=>importedRig.primitiveKind(i)==='surface'))
    }), strands);
    expect(eyelids.roots).toBeGreaterThan(500);
    expect(eyelids.anchors).toBe(true);

    await page.getByText('Makeup',{exact:true}).click();
    const bare = await textureHashes(page,['head','torso','pelvis']);
    await page.locator('#v7Detail-eyeliner').fill('75');
    await page.locator('#v7Detail-eyeshadow').fill('60');
    await page.locator('[data-makeup-color="eyeshadowColor"]').fill('#914d65');
    const makeup = await textureHashes(page,['head','torso','pelvis']);
    expect(makeup[0]).not.toBe(bare[0]);
    expect(makeup.slice(1)).toEqual(bare.slice(1));
    await page.getByText('Facial proportions',{exact:true}).click();
    const bareEyes=await page.evaluate(()=>InkAtlasV7Bridge.bodyPartStats('eyes'));
    await page.locator('#v7Detail-eyeSpacing').fill('16');
    await page.locator('#v7Detail-eyeSize').fill('15');
    await page.locator('#v7Detail-lashSize').fill('12');
    await expect.poll(()=>page.evaluate(()=>InkAtlasV7Bridge.bodyPartStats('eyes').max[0])).toBeGreaterThan(bareEyes.max[0]+.015);
    await expect.poll(()=>page.evaluate(id=>InkAtlasV7Bridge.appearanceAssetStats(id).lidRootCount,strands)).toBe(eyelids.roots);

    await page.locator('#v7BodyHairDensity').fill('100');
    await page.getByRole('checkbox',{name:'Pubic hair'}).check();
    const withHair = await textureHashes(page,['head','torso','pelvis']);
    expect(withHair.slice(0,2)).toEqual(makeup.slice(0,2));
    expect(withHair[2]).not.toBe(makeup[2]);
    await page.reload();
    await expect(page.locator('#modelStatus')).toContainText('ready to pose');
    await expect(page.locator('#v7Detail-eyeSpacing')).toHaveValue('16');
    await expect(page.locator('#v7Detail-eyeliner')).toHaveValue('75');
    await expect(page.locator('[data-makeup-color="eyeshadowColor"]')).toHaveValue('#914d65');
    await expect(page.getByRole('checkbox',{name:'Pubic hair'})).toBeChecked();
  });

  test(`${model} cheek blush updates the face and survives undo, redo and reload`, async ({page}, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop');
    await openModel(page, model);
    const blush = page.getByRole('slider', {name:'Cheek blush'});
    const capture = yaw => page.evaluate(yaw => {
      camTarget = InkAtlasV7Bridge.bodyPartStats('head').center;
      currentYaw = yaw;
      currentPitch = 0;
      camDist = 1.9;
      requestDraw();
      drawScene();
      const pixels = new Uint8Array(canvas.width * canvas.height * 4);
      gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      let red = 0, green = 0;
      for (let index = 0; index < pixels.length; index += 4) {
        red += pixels[index];
        green += pixels[index + 1];
      }
      return {red, green};
    }, yaw);
    const initial = await blush.inputValue();
    const front = await capture(0);
    const back = await capture(Math.PI);
    await blush.fill('100');
    const flushed = await capture(0);
    expect(flushed.red).toBeGreaterThan(front.red);
    expect(flushed.green).toBeLessThan(front.green);
    const backWithBlush = await capture(Math.PI);
    expect(Math.abs(backWithBlush.green - back.green)).toBeLessThan((front.green - flushed.green) * .01);
    await page.getByRole('button', {name:'Undo', exact:true}).click();
    await expect(blush).toHaveValue(initial);
    await page.getByRole('button', {name:'Redo', exact:true}).click();
    await expect(blush).toHaveValue('100');
    await page.reload();
    await expect(page.locator('#modelStatus')).toContainText('ready to pose');
    await expect(blush).toHaveValue('100');
  });

  test(`${model} grooming styles sit on the head and respond to colour`, async ({page}, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop');
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await openModel(page, model);
    await page.evaluate(() => {
      const {max, center} = InkAtlasV7Bridge.bodyPartStats('head');
      camTarget = [0, max[1] - .22, center[2]];
      currentYaw = Math.PI; currentPitch = 0; camDist = 2.45;
      requestDraw(); drawScene();
    });
    const bare = await rearScalpPixels(page);
    expect(bare.mean).toBeGreaterThan(88);
    await applyGrooming(page, 'v7HairStyle', 'Short Messy Crop', true);
    const hair = await rearScalpPixels(page);
    expect(hair.dark).toBeGreaterThan(hair.total * .85);
    const resized = await rearScalpPixels(page, true);
    expect(resized.dark).toBeGreaterThan(resized.total * .85);
    await page.locator('#glCanvas').screenshot({path:testInfo.outputPath('scalp-rear.png')});
    await page.locator('#v7HeadHairTone').fill('44');
    const lighter = await rearScalpPixels(page);
    expect(lighter.mean).toBeGreaterThan(hair.mean + 45);
    await page.locator('#v7HeadHairTone').fill('18');
    for (const label of [
      'Journalist Side Sweep', 'MakeHuman Centre-Part Updo', 'Maxwell Quiff',
      'Reverse French Braid Bun', 'Witchy Fringe Bob'
    ]) {
      const id = await applyGrooming(page, 'v7HairStyle', label, true);
      const cap = await page.evaluate(id => {
        const {max: headMax, min: headMin} = InkAtlasV7Bridge.bodyPartStats('head');
        const {max, min} = InkAtlasV7Bridge.appearanceAssetStats(id);
        const height = headMax[1] - headMin[1];
        return {rise: (max[1] - headMax[1]) / height, reachesScalp: min[1] < headMax[1] - height * .38};
      }, id);
      expect(cap.reachesScalp, label).toBe(true);
      expect(cap.rise, label).toBeLessThan(.32);
    }
    for (const label of ['Rounded Afro', 'Slicked-Back Ponytail', 'Textured Caesar Crop']) {
      await applyGrooming(page, 'v7HairStyle', label, true);
    }
    await page.locator('#v7HairStyle').selectOption({label:'None'});
    for (const label of ['Short Chin Goatee', 'Trimmed Jawline Beard']) {
      await applyGrooming(page, 'v7FacialHair', label, true);
    }
    const moustache = await applyGrooming(page, 'v7FacialHair', 'Viking Moustache', true);
    const lipClearance = await page.evaluate(id => {
      const mouth = partById.mouth_inner.positions;
      let top = -Infinity;
      for (let at = 1; at < mouth.length; at += 3) top = Math.max(top, mouth[at]);
      return InkAtlasV7Bridge.appearanceAssetStats(id).min[1] - top;
    }, moustache);
    expect(lipClearance).toBeGreaterThan(.001);
    await applyGrooming(page, 'v7EyebrowStyle', 'Short Defined Arch');
    await applyGrooming(page, 'v7EyelashStyle', 'Long Fanned Lashes');
    await page.locator('#v7FacialHairTone').fill('48');
    await page.locator('#v7EyebrowTone').fill('42');
    await page.locator('#v7EyelashTone').fill('30');
    await page.evaluate(() => {
      const {center} = InkAtlasV7Bridge.bodyPartStats('head');
      camTarget = center; camDist = 2.38; currentPitch = 0; currentYaw = 0;
      requestDraw(); drawScene();
    });
    await page.locator('#glCanvas').screenshot({path:testInfo.outputPath('face-front.png')});
    await page.evaluate(() => { currentYaw = -1.02; requestDraw(); drawScene(); });
    await page.locator('#glCanvas').screenshot({path:testInfo.outputPath('face-oblique.png')});
    await page.reload();
    await expect(page.locator('#v7FacialHair option:checked')).toHaveText('Viking Moustache');
    await expect(page.locator('#v7FacialHairTone')).toHaveValue('48');
    await expect(page.locator('#v7EyebrowTone')).toHaveValue('42');
    await expect(page.locator('#v7EyelashTone')).toHaveValue('30');
    expect(errors).toEqual([]);
  });

  test(`${model} body-hair controls change their own areas and preserve the selected strand length`, async ({page},testInfo) => {
    test.skip(testInfo.project.name !== 'desktop');
    await openModel(page, model);
    const names = ['torso','pelvis','left_upper_arm','left_forearm','left_thigh','left_calf','head'];
    const baseline = await textureHashes(page, names);
    const toggle = key => page.locator(`[data-body-hair="${key}"]`);
    await page.locator('#v7BodyHairDensity').fill('100');
    for (const [key, affected] of Object.entries({
      armpitHair:[0, 2], torsoHair:[0], backHair:[0], buttHair:[1, 4], armHair:[2, 3], legHair:[4, 5]
    })) {
      await toggle(key).check();
      const withHair = await textureHashes(page, names);
      expect(affected.some(index => withHair[index] !== baseline[index]), key).toBe(true);
      expect(withHair.at(-1), key).toBe(baseline.at(-1));
      if (key === 'armpitHair') {
        expect(withHair[3]).toBe(baseline[3]);
        expect(withHair[1]).toBe(baseline[1]);
      }
      await toggle(key).uncheck();
      expect(await textureHashes(page,names)).toEqual(baseline);
    }
    await toggle('armHair').check();
    await page.locator('#v7BodyHairHeight').fill('12');
    const short = await textureHashes(page,names);
    await page.locator('#v7BodyHairHeight').fill('87');
    expect(await textureHashes(page,names)).not.toEqual(short);
    await page.locator('#v7BodyHairDensity').fill('0');
    expect(await textureHashes(page,names)).toEqual(baseline);
    await page.reload();
    await expect(page.locator('#v7BodyHairDensity')).toHaveValue('0');
    await expect(page.locator('#v7BodyHairHeight')).toHaveValue('87');
    await expect(toggle('armHair')).toBeChecked();
  });
}
