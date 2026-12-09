'use strict';

const BODY_SEGMENT_CONTROLS = [
  ['Shoulder', 'shoulder'], ['Upper arm', 'upperArm'], ['Forearm', 'forearm'],
  ['Hand', 'hand'], ['Torso', 'torso'], ['Neck', 'neck'], ['Head', 'head'],
  ['Upper leg', 'upperLeg'], ['Lower leg', 'lowerLeg'], ['Foot', 'foot']
];

const FACE_DETAIL_CONTROLS = [
  ['Eyes and brows', [
    ['Eye spacing', 'eyeSpacing'], ['Eye size', 'eyeSize'],
    ['Eyebrow spacing', 'browSpacing'], ['Eyebrow size', 'browSize']
  ]],
  ['Eyelashes', [
    ['Lash placement', 'lashPlacement'], ['Lash size', 'lashSize']
  ]],
  ['Nose', [
    ['Nose width', 'noseWidth'], ['Nose height on face', 'nosePosition'],
    ['Nose length', 'noseLength'], ['Nose bridge curve', 'noseBend']
  ]],
  ['Mouth', [
    ['Mouth width', 'mouthWidth'], ['Mouth height', 'mouthHeight'],
    ['Mouth height on face', 'mouthPosition'], ['Lip fullness', 'lipFullness'],
    ['Mouth corner curve', 'mouthCurve'], ['Lip pout', 'mouthPout']
  ]],
  ['Ears', [
    ['Ear size', 'earSize'], ['Ear height on head', 'earPosition'], ['Ear projection', 'earFlare']
  ]]
];

const MAKEUP_CONTROLS = [
  ['Eyeliner', 'eyeliner', '#241921'], ['Eyeshadow', 'eyeshadow', '#73506a'],
  ['Matte foundation', 'foundation'], ['Highlighter', 'highlighter']
];

function cleanDetailSettings(input = {}) {
  input ||= {};
  const values = {pubicHair: input.pubicHair === true};
  for (const [, key] of BODY_SEGMENT_CONTROLS) {
    for (const dimension of ['Length','Thickness']) {
      const field = key + dimension;
      values[field] = clamp(Number(input[field]) || 0, -25, 25);
    }
  }
  for (const [, controls] of FACE_DETAIL_CONTROLS) {
    for (const [, key] of controls) values[key] = clamp(Number(input[key]) || 0, -25, 25);
  }
  for (const [, key, color] of MAKEUP_CONTROLS) {
    values[key] = clamp(Number(input[key]) || 0, 0, 100);
    if (color) values[key + 'Color'] = /^#[0-9a-f]{6}$/i.test(input[key + 'Color']) ? input[key + 'Color'] : color;
  }
  return values;
}

function eyeSurfaceSample(part, xMin, xMax, yMin, yMax) {
  const cell = .029, grid = new Map(), pos = part.restPositions;
  for (let at=0; at<part.indices.length; at+=3) {
    const ids = Array.from(part.indices.subarray(at,at+3));
    const x = ids.map(i=>pos[i*3]), y = ids.map(i=>pos[i*3+1]);
    const loX=Math.max(Math.min(...x),xMin),hiX=Math.min(Math.max(...x),xMax);
    const loY=Math.max(Math.min(...y),yMin),hiY=Math.min(Math.max(...y),yMax);
    if (loX>hiX||loY>hiY) continue;
    const abx=x[1]-x[0],aby=y[1]-y[0],acx=x[2]-x[0],acy=y[2]-y[0];
    const area=abx*acy-aby*acx;
    if (Math.abs(area)<1e-10) continue;
    const candidate={ids,x:x[0],y:y[0],abx,aby,acx,acy,area};
    for (let u=Math.floor(loX/cell);u<=Math.floor(hiX/cell);u++) {
      for (let v=Math.floor(loY/cell);v<=Math.floor(hiY/cell);v++) {
        const key=u+','+v;
        if(!grid.has(key))grid.set(key,[]);
        grid.get(key).push(candidate);
      }
    }
  }
  return (x,y) => {
    let best=null, depth=-Infinity;
    for (const t of grid.get(Math.floor(x/cell)+','+Math.floor(y/cell))||[]) {
      const u=((x-t.x)*t.acy-(y-t.y)*t.acx)/t.area;
      const v=(t.abx*(y-t.y)-t.aby*(x-t.x))/t.area;
      if(u<-.00001||v<-.00001||u+v>1.00001)continue;
      const weights=[1-u-v,u,v],z=t.ids.reduce((d,id,i)=>d+pos[id*3+2]*weights[i],0);
      if(z<=depth)continue;
      depth=z;
      best={point:[x,y,z],ids:t.ids,weights};
    }
    return best;
  };
}

function buildEyelidGuide(head,eyes) {
  if(!head||!eyes)return null;
  const guide={};
  for(const side of ['left','right']){
    const sign=side==='left'?-1:1, min=[Infinity,Infinity,Infinity], max=[-Infinity,-Infinity,-Infinity];
    const positions=eyes.restPositions;
    for(let i=0;i<positions.length;i+=3)if(sign*positions[i]>0)for(let k=0;k<3;k++){
      min[k]=Math.min(min[k],positions[i+k]);max[k]=Math.max(max[k],positions[i+k]);
    }
    if(!min.every(Number.isFinite)||max[0]-min[0]<.025)continue;
    const center=min.map((value,i)=>(value+max[i])*.5),margin=.105;
    const skin=eyeSurfaceSample(head,min[0]-.025,max[0]+.025,min[1]-.02,max[1]+margin);
    const globe=eyeSurfaceSample(eyes,min[0],max[0],min[1],max[1]);
    // The globe locates the visible opening. All returned anchors are triangles
    // of eyelid skin, including the anchors used after a facial morph.
    const open=(x,y)=>{
      const eye=globe(x,y),face=skin(x,y);
      return !!eye&&(!face||eye.point[2]>face.point[2]+.00012);
    };
    const anchor=(sample)=>sample&&({
      point:sample.point, ids:sample.ids.map(i=>head.sourceIndices[i]),weights:sample.weights,
      uv:[0,1].map(axis=>sample.ids.reduce((sum,id,i)=>sum+head.uvs[id*2+axis]*sample.weights[i],0))
    });
    const upper=[],lower=[];
    for(let col=0;col<=48;col++){
      const x=min[0]+(max[0]-min[0])*(col+.1)/48.2;
      const visible=[];
      for(let row=1;row<34;row++){
        const y=min[1]+(max[1]-min[1])*row/34;
        if(open(x,y))visible.push(y);
      }
      if(!visible.length)continue;
      for(const [target,inside,outside] of [[upper,visible.at(-1),max[1]+.012],[lower,visible[0],min[1]-.012]]){
        let near=inside,far=outside;
        for(let i=0;i<12;i++){
          const mid=(near+far)*.5;
          if(open(x,mid))near=mid;else far=mid;
        }
        const sign=target===upper?1:-1;
        const lid=anchor(skin(x,far+sign*.0008));
        if(lid&&lid.point[2]>min[2]+.015)target.push(lid);
      }
    }
    if(upper.length<7||lower.length<7)continue;
    const shadow=Array.from({length:8},(_,band)=>{
      const phase=(band+1)/8;
      return upper.map(({point},i)=>{
        const t=i/(upper.length-1),lift=(.023+.060*Math.sin(Math.PI*t))*phase;
        return anchor(skin(point[0],point[1]+lift))?.uv;
      });
    });
    guide[side]={min,max,center,upper,lower,shadow};
  }
  return Object.keys(guide).length?guide:null;
}

function liveLidPoint(curve,t,worldPoint){
  const at=t*(curve.length-1),i=Math.min(curve.length-2,Math.max(0,Math.floor(at))),mix=clamp(at-i,0,1);
  const position=anchor=>{
    const point=[0,0,0];
    anchor.ids.forEach((id,j)=>{
      const v=worldPoint(id);
      for(let k=0;k<3;k++)point[k]+=v[k]*anchor.weights[j];
    });
    return point;
  };
  const a=position(curve[i]),b=position(curve[i+1]);
  return a.map((value,k)=>value+(b[k]-value)*mix);
}

function paintEyeMakeup(part,guide,settings){
  if(!guide||(!settings.eyeliner&&!settings.eyeshadow))return;
  const ctx=part.ctx,W=part.canvas.width,H=part.canvas.height;
  const drawPoint=([u,v],first)=>ctx[first?'moveTo':'lineTo'](u*W,(1-v)*H);
  ctx.save();
  for(const eye of Object.values(guide)){
    if(settings.eyeshadow){
      ctx.fillStyle=settings.eyeshadowColor;
      let inner=eye.upper.map(anchor=>anchor.uv);
      for(let band=0;band<eye.shadow.length;band++){
        const outer=eye.shadow[band];
        ctx.globalAlpha=settings.eyeshadow/100*.65*(1-band/eye.shadow.length)**1.55;
        ctx.beginPath();
        inner.forEach((uv,i)=>drawPoint(uv,i===0));
        outer.slice().reverse().forEach((uv,i)=>drawPoint(uv||inner[inner.length-1-i],false));
        ctx.closePath();ctx.fill();
        inner=outer.map((uv,i)=>uv||inner[i]);
      }
    }
    if(settings.eyeliner){
      ctx.strokeStyle=settings.eyelinerColor;
      ctx.lineJoin='round';ctx.lineCap='round';
      for(const [curve,strength] of [[eye.upper,1],[eye.lower,.53]]){
        ctx.globalAlpha=settings.eyeliner/100*strength;
        ctx.lineWidth=(1.05+settings.eyeliner*.031)*W/1024;
        ctx.beginPath();curve.forEach(({uv},i)=>drawPoint(uv,i===0));ctx.stroke();
      }
    }
  }
  ctx.restore();
}

function detailShapeEditor(rig, settings, joint){
  const value=key=>(settings[key]||0)/100;
  const segments=Object.fromEntries(BODY_SEGMENT_CONTROLS.map(([,key])=>[
    key,{length:value(key+'Length'),thickness:value(key+'Thickness')}
  ]));
  const bodyActive=Object.values(segments).some(s=>s.length||s.thickness);
  const faceActive=FACE_DETAIL_CONTROLS.some(([,rows])=>rows.some(([,key])=>
    !/^(brow|lash)/.test(key)&&value(key)));
  if(!bodyActive&&!faceActive)return null;

  const neckBase=2.16,headBase=2.60,pelvisY=.17;
  const male=rig.bundledModel==='male',trunkDepth=male?-.49:-.35;
  const eyeGuide=rig.eyelids;
  const faceEye=eyeGuide?.right||eyeGuide?.left;
  const faceY=faceEye?.center[1]??3.04,faceZ=faceEye?.max[2]??(male?.01:.11);
  const faceControls=Object.fromEntries(FACE_DETAIL_CONTROLS.flatMap(([,rows])=>rows.map(([,key])=>[key,value(key)])));
  const frames={};

  function segment(side,key,first,last){
    const option=segments[key];
    if(!option.length&&!option.thickness)return null;
    const start=joint(side,first,true),end=joint(side,last,true);
    const posedStart=joint(side,first,false),posedEnd=joint(side,last,false);
    if(!start||!end||!posedStart||!posedEnd)return null;
    const vector=sub(end,start), length=Math.hypot(...vector);
    return {start,axis:normal(vector),posedStart,posedAxis:normal(sub(posedEnd,posedStart)),length,
      lengthChange:option.length,thickness:option.thickness};
  }
  for(const side of ['left','right']){
    frames[side]={
      arm:[
        segment(side,'upperArm','upperarm01','lowerarm01'),
        segment(side,'forearm','lowerarm01','wrist'),
        segment(side,'hand','wrist','finger31')
      ],
      leg:[
        segment(side,'upperLeg','upperleg01','lowerleg01'),
        segment(side,'lowerLeg','lowerleg01','foot'),
        segment(side,'foot','foot','toe12')
      ]
    };
  }
  const ramp=(t,soft=.12)=>{
    if(t<0)return 0;
    if(t<soft)return t*t*(2*soft-t)/(soft*soft);
    if(t>1-soft){const f=Math.max(0,1-t);return 1-f*f*(2*soft-f)/(soft*soft);}
    return t;
  };
  const bell=(a,b)=>Math.exp(-((a/b)**2));
  function lengthAt(p,start,end,amount){
    return amount*(end-start)*ramp((p-start)/(end-start));
  }
  const legLift=Object.values(frames).reduce((total,frame)=>total+frame.leg.slice(0,2).reduce(
    (sum,part)=>sum-(part?part.length*part.axis[1]*part.lengthChange:0),0),0)*.5;
  const heightChange=y=>legLift+lengthAt(y,pelvisY,neckBase,segments.torso.length)
    +lengthAt(y,neckBase,headBase,segments.neck.length)
    +lengthAt(y,headBase,3.47,segments.head.length);

  function chainOffset(point,rest,chain,weight,offset){
    for(let i=0;i<chain.length;i++){
      const frame=chain[i];
      if(!frame)continue;
      const along=dot(sub(rest,frame.start),frame.axis);
      const t=along/frame.length;
      const projected=dot(sub(point,frame.posedStart),frame.posedAxis);
      // The end segment continues through the digits, whose tips lie beyond
      // the last named joint. Proximal movement carries the downstream joints.
      const progress=i===2?Math.max(0,t)*step01(-.05,.17,t):ramp(t);
      const length=frame.lengthChange*frame.length*progress;
      const thickness=frame.thickness*step01(-.05,.19,t)*(i===2?1:1-step01(.81,1.08,t));
      for(let axis=0;axis<3;axis++){
        const radial=point[axis]-frame.posedStart[axis]-projected*frame.posedAxis[axis];
        offset[axis]+=weight*(frame.posedAxis[axis]*length+radial*thickness);
      }
    }
  }

  function adjustFace(point,rest,kind){
    const [x,y,z]=rest, ax=Math.abs(x),side=Math.sign(x)||1;
    const deltaY=y-faceY;
    if(y<faceY-.56||y>faceY+.26)return;
    const f=faceControls,front=step01(faceZ-.26,faceZ-.065,z);
    if(f.eyeSpacing||f.eyeSize){
      const eye=(side<0?eyeGuide?.left:eyeGuide?.right);
      if(eye){
        const [ex,ey]=eye.center,rx=(eye.max[0]-eye.min[0])*.70,ry=(eye.max[1]-eye.min[1])*.67;
        const radius=Math.hypot((x-ex)/rx,(y-ey)/ry),wholeEye=kind==='eyes';
        const sizeWeight=wholeEye?1:(1-step01(.91,2.55,radius))*front*step01(.007,.065,ax);
        const spacingWeight=wholeEye?1:front*step01(.006,.078,ax)*(1-step01(.21,.36,ax))
          *(1-step01(.073,.29,Math.abs(y-ey)));
        point[0]+=sizeWeight*(x-ex)*f.eyeSize+.120*side*f.eyeSpacing*spacingWeight;
        point[1]+=sizeWeight*(y-ey)*f.eyeSize;
      }
    }
    const nose=front*bell(x,.104)*bell(deltaY+.119,.150);
    const tip=step01(faceZ-.014,faceZ+.09,z);
    point[0]+=nose*x*1.35*f.noseWidth;
    point[1]+=nose*(.165*f.nosePosition+(deltaY+.035)*.95*f.noseLength);
    point[2]+=nose*tip*bell(deltaY+.08,.074)*.218*f.noseBend;

    const mouthY=deltaY+.293;
    const mouth=front*bell(x,.159)*bell(mouthY,.094);
    const lips=mouth*bell(mouthY,.052);
    point[0]+=mouth*x*1.82*f.mouthWidth;
    point[1]+=mouth*(.156*f.mouthPosition+mouthY*2.15*f.mouthHeight)
      +lips*(mouthY*1.76*f.lipFullness+step01(.023,.132,ax)*.108*f.mouthCurve);
    point[2]+=lips*.233*f.mouthPout;

    const earCenter=[male?.282:.293,faceY-.103,faceZ-.315];
    const ear=step01(.205,.280,ax)*bell(deltaY+.10,.162)*bell(z-earCenter[2],.156);
    point[0]+=ear*side*((ax-earCenter[0])*1.9*f.earSize+.194*f.earFlare);
    point[1]+=ear*((y-earCenter[1])*1.65*f.earSize+.197*f.earPosition);
    point[2]+=ear*(z-earCenter[2])*.92*f.earSize;
  }

  function transform(point,rest,armWeight=0,kind='surface'){
    if(faceActive)adjustFace(point,rest,kind);
    if(!bodyActive)return point;
    const [x,y,z]=rest,ax=Math.abs(x),side=x<0?'left':'right';
    const segmentFrames=frames[side],sign=x<0?-1:1;
    const arm=step01(.18,.83,armWeight);
    const leg=(1-arm)*(1-step01(-.29,.21,y))*step01(.02,.23,ax);
    const torso=step01(-.14,.46,y)*(1-step01(1.86,2.29,y))*(1-arm);
    const neck=step01(2.07,2.28,y)*(1-step01(2.53,2.67,y))*(1-step01(.20,.41,ax));
    const head=step01(2.46,2.68,y)*(1-arm);
    const thickness=segments.torso.thickness*torso+segments.neck.thickness*neck+segments.head.thickness*head;
    const shoulder=step01(.09,.65,ax)*step01(1.31,1.85,y)*(1-step01(2.19,2.46,y));
    const deltoid=bell(ax-.76,.25)*bell(y-1.97,.31);
    const offset=[
      point[0]*thickness+sign*.68*segments.shoulder.length*Math.max(arm,shoulder),
      (1-arm)*heightChange(y)+arm*heightChange(2.06),
      (point[2]-trunkDepth)*thickness+(z-trunkDepth)*segments.shoulder.thickness*deltoid
    ];
    offset[1]+=(y-1.98)*segments.shoulder.thickness*deltoid;
    if(arm)chainOffset(point,rest,segmentFrames.arm,arm,offset);
    if(leg)chainOffset(point,rest,segmentFrames.leg,leg,offset);
    for(let axis=0;axis<3;axis++)point[axis]+=offset[axis];
    return point;
  }
  return {transform,bodyActive};
}
