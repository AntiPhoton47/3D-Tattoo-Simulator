const {test, expect} = require('@playwright/test');

async function selectSeamArtwork(page) {
  await page.locator('#imageUpload').setInputFiles({
    name:'Seam check.svg',mimeType:'image/svg+xml',
    buffer:Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="72" height="72"><rect width="72" height="72" fill="#bf3123"/><path d="M0 36h72M36 0v72" stroke="#fffacc" stroke-width="3"/></svg>')
  });
  await expect(page.locator('#library').getByRole('button',{name:/Seam check/})).toHaveClass(/\bon\b/);
}

async function focusShoulder(page) {
  return page.evaluate(() => {
    setView('front');
    camTarget=[-.70,1.90,0];camDist=4;currentYaw=0;currentPitch=0;
    requestDraw();drawScene();
    const rect=canvas.getBoundingClientRect();
    for(let row=.42;row<=.62;row+=.035){
      for(let fraction=.32;fraction<=.60;fraction+=.005){
        const locations=[fraction-.014,fraction+.014].map(column=>{
          const x=rect.x+rect.width*column,y=rect.y+rect.height*row;
          const hit=hitModel(...xy({clientX:x,clientY:y}));
          return {x,y,part:hit?.part,interior:hit?.weights.every(weight=>weight>.025)};
        });
        if(locations[0].part==='left_upper_arm'&&locations[1].part==='torso'&&locations.every(location=>location.interior)){
          return {arm:locations[0],chest:locations[1]};
        }
      }
    }
    return null;
  });
}

async function currentTattoo(page,id) {
  return page.evaluate(id=>{
    const tattoo=tattoos.find(item=>item.id===id);
    const bridge=InkAtlasV7Bridge,stats=bridge.decalMeshStats(id);
    const mesh=bridge.decalMeshes.get(id);
    const samples=new Set(),resolution=12;
    for(let offset=0;offset<mesh.indices.length;offset+=3){
      const [a,b,c]=Array.from(mesh.indices.subarray(offset,offset+3),index=>
        Array.from(mesh.uvs.subarray(index*2,index*2+2)));
      const low=a.map((value,axis)=>Math.floor(Math.min(value,b[axis],c[axis])*resolution));
      const high=a.map((value,axis)=>Math.min(resolution-1,Math.floor(Math.max(value,b[axis],c[axis])*resolution)));
      for(let y=low[1];y<=high[1];y++)for(let x=low[0];x<=high[0];x++){
        const point=[(x+.5)/resolution,(y+.5)/resolution];
        const area=(first,second)=>(second[0]-first[0])*(point[1]-first[1])-(second[1]-first[1])*(point[0]-first[0]);
        const signs=[area(a,b),area(b,c),area(c,a)];
        if(signs.every(value=>value>=0)||signs.every(value=>value<=0))samples.add(x+y*resolution);
      }
    }
    return {part:tattoo.part,surface:tattoo.surface,width:bridge.tattooDimensions(tattoo).width,stats,coverage:samples.size/resolution**2};
  },id);
}

for(const model of ['male','female']){
  test(`${model} shoulder artwork crosses onto the chest and back at the same size`,async({page},testInfo)=>{
    test.skip(testInfo.project.name!=='desktop');
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.addInitScript(model=>localStorage.setItem('inkAtlas_body_model',model),model);
    await page.goto('/');
    await expect(page.locator('#modelStatus')).toContainText('ready to pose');
    await selectSeamArtwork(page);
    const points=await focusShoulder(page);
    expect(points).not.toBeNull();
    await page.mouse.click(points.arm.x,points.arm.y);
    await expect(page.locator('#tatCount')).toHaveText('1 planned');
    const id=await page.evaluate(()=>tattoos[0].id);
    const initial=await currentTattoo(page,id);
    expect(initial.part).toBe('left_upper_arm');
    expect(initial.stats.regions.torso).toBeGreaterThan(0);
    expect(initial.coverage).toBeGreaterThan(.9);
    const visibleRed=await page.evaluate(()=>{
      requestDraw();drawScene();
      const pixels=new Uint8Array(canvas.width*canvas.height*4);
      gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      let painted=0;
      for(let index=0;index<pixels.length;index+=4){
        if(pixels[index]>pixels[index+1]*1.65&&pixels[index]>pixels[index+2]*1.65)painted++;
      }
      return painted;
    });
    expect(visibleRed).toBeGreaterThan(300);
    await page.locator('#glCanvas').screenshot({path:testInfo.outputPath('shoulder-front.png')});
    await page.mouse.move(points.arm.x,points.arm.y);
    await page.mouse.down();
    await page.mouse.move(points.chest.x,points.chest.y,{steps:10});
    await page.mouse.up();
    const crossed=await currentTattoo(page,id);
    expect(crossed.part).toBe('torso');
    expect(crossed.width).toBeCloseTo(initial.width,6);
    expect(crossed.stats.regions.left_upper_arm).toBeGreaterThan(0);
    expect(crossed.coverage).toBeGreaterThan(.9);
    await page.evaluate(()=>{currentYaw=-.55;requestDraw();drawScene();});
    await page.locator('#glCanvas').screenshot({path:testInfo.outputPath('chest-oblique.png')});
    await expect(page.locator('.inspector-preview .place')).toContainText('Torso');
    await page.locator('#v7Undo').click();
    expect((await currentTattoo(page,id)).surface).toEqual(initial.surface);
    await page.locator('#v7Redo').click();
    expect((await currentTattoo(page,id)).surface).toEqual(crossed.surface);
    await page.reload();
    await expect(page.locator('#modelStatus')).toContainText('ready to pose');
    expect((await currentTattoo(page,id)).surface).toEqual(crossed.surface);
    const reverse=await focusShoulder(page);
    await page.mouse.move(reverse.chest.x,reverse.chest.y);
    await page.mouse.down();
    await page.mouse.move(reverse.arm.x,reverse.arm.y,{steps:10});
    await page.mouse.up();
    const returned=await currentTattoo(page,id);
    expect(returned.part).toBe('left_upper_arm');
    expect(returned.width).toBeCloseTo(initial.width,6);
    expect(returned.coverage).toBeGreaterThan(.9);
    expect(errors).toEqual([]);
  });

  test(`${model} outer thigh artwork stays whole at the hip from the side and rear`,async({page},testInfo)=>{
    test.skip(testInfo.project.name!=='desktop');
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.addInitScript(model=>localStorage.setItem('inkAtlas_body_model',model),model);
    await page.goto('/');
    await expect(page.locator('#modelStatus')).toContainText('ready to pose');
    await selectSeamArtwork(page);
    const location=await page.evaluate(()=>{
      setView('left');
      camTarget=[-.65,-.10,-.53];camDist=3.0;currentYaw=-2.2;currentPitch=.02;
      requestDraw();drawScene();
      const bounds=canvas.getBoundingClientRect();
      return {x:bounds.x+bounds.width*.5,y:bounds.y+bounds.height*.5};
    });
    await page.mouse.click(location.x,location.y);
    await expect(page.locator('#tatCount')).toHaveText('1 planned');
    await page.locator('#tattooWidthCm').fill('13');
    await page.locator('#tattooWidthCm').press('Tab');
    const id=await page.evaluate(()=>tattoos[0].id);
    const placement=await currentTattoo(page,id);
    expect(placement.part).toBe('left_thigh');
    expect(placement.width).toBeCloseTo(13,1);
    expect(placement.coverage).toBeGreaterThan(.98);
    expect(Object.keys(placement.stats.regions).length).toBeGreaterThan(1);
    for(const [name,yaw] of [['hip-side',-1.6],['hip-rear',-2.65]]){
      const pixels=await page.evaluate(yaw=>{
        currentYaw=yaw;requestDraw();drawScene();
        const rgba=new Uint8Array(canvas.width*canvas.height*4);
        gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,rgba);
        let red=0;
        for(let index=0;index<rgba.length;index+=4){
          if(rgba[index]>rgba[index+1]*1.65&&rgba[index]>rgba[index+2]*1.65)red++;
        }
        return red;
      },yaw);
      expect(pixels).toBeGreaterThan(1200);
      await page.locator('#glCanvas').screenshot({path:testInfo.outputPath(name+'.png')});
    }
    await page.locator('#v7PoseLibrary').selectOption('stride');
    await page.locator('#v7ApplyPoseLibrary').click();
    const posed=await currentTattoo(page,id);
    expect(posed.surface).toEqual(placement.surface);
    expect(posed.coverage).toBe(placement.coverage);
    expect(errors).toEqual([]);
  });
}

test('clicking Move on model to a narrower region keeps the full calibrated size',async({page},testInfo)=>{
  test.skip(testInfo.project.name!=='desktop');
  await page.goto('/');
  await expect(page.locator('#modelStatus')).toContainText('ready to pose');
  const id=await page.evaluate(()=>{
    const tattoo=addTattoo('rose','torso',.5,.65,.56);
    selectTattoo(tattoo.id);saveLayout(false);return tattoo.id;
  });
  const initial=await currentTattoo(page,id);
  await page.locator('#repositionBtn').click();
  const point=await page.evaluate(()=>{
    setView('front');camTarget=[-.60,-2.36,0];camDist=3.0;currentYaw=.24;currentPitch=0;
    requestDraw();drawScene();
    const rect=canvas.getBoundingClientRect();
    for(let x=.35;x<=.66;x+=.02){
      const point={x:rect.x+rect.width*x,y:rect.y+rect.height*.52};
      if(hitModel(...xy({clientX:point.x,clientY:point.y}))?.part==='left_calf')return point;
    }
    return null;
  });
  expect(point).not.toBeNull();
  await page.mouse.click(point.x,point.y);
  const moved=await currentTattoo(page,id);
  expect(moved.part).toBe('left_calf');
  expect(moved.width).toBeCloseTo(initial.width,6);
  await page.reload();
  await expect(page.locator('#modelStatus')).toContainText('ready to pose');
  expect((await currentTattoo(page,id)).width).toBeCloseTo(initial.width,6);
});

test('a waist design covers both torso and pelvis and can be grabbed from either side',async({page},testInfo)=>{
  test.skip(testInfo.project.name!=='desktop');
  await page.goto('/');
  await expect(page.locator('#modelStatus')).toContainText('ready to pose');
  await page.locator('#library').getByRole('button',{name:/Classic rose/}).click();
  const points=await page.evaluate(()=>{
    setView('front');
    camTarget=[0,.66,0];camDist=3.5;currentYaw=0;currentPitch=0;
    requestDraw();drawScene();
    const rect=canvas.getBoundingClientRect();
    for(let row=.35;row<=.62;row+=.0125){
      const locations=[row-.022,row+.022].map(fraction=>{
        const x=rect.x+rect.width*.5,y=rect.y+rect.height*fraction;
        const hit=hitModel(...xy({clientX:x,clientY:y}));
        return {x,y,part:hit?.part};
      });
      if(locations[0].part==='torso'&&locations[1].part==='pelvis')return locations;
    }
    return null;
  });
  expect(points).not.toBeNull();
  const [above,below]=points;
  await page.mouse.click(above.x,above.y);
  await expect(page.locator('#tatCount')).toHaveText('1 planned');
  const id=await page.evaluate(()=>tattoos[0].id);
  const waist=await currentTattoo(page,id);
  expect(waist.stats.regions.torso).toBeGreaterThan(0);
  expect(waist.stats.regions.pelvis).toBeGreaterThan(0);
  expect(waist.coverage).toBeGreaterThan(.9);
  const inkOnPelvis=await page.evaluate(point=>{
    requestDraw();drawScene();
    return nearestTattoo(hitModel(...xy({clientX:point.x,clientY:point.y})))?.id;
  },below);
  expect(inkOnPelvis).toBe(id);
  await page.mouse.move(above.x,above.y);
  await page.mouse.down();
  await page.mouse.move(below.x,below.y,{steps:10});
  await page.mouse.up();
  const moved=await currentTattoo(page,id);
  expect(moved.part).toBe('pelvis');
  expect(moved.width).toBeCloseTo(waist.width,6);
  expect(moved.stats.regions.torso).toBeGreaterThan(0);
});
