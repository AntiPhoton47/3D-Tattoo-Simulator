(() => {
  'use strict';

  const appearanceBuildVersion=new URL(document.currentScript?.src||location.href,location.href).searchParams.get('v')||'dev';
  const selectedBodyModel = window.INK_ATLAS_SELECTED_BODY_MODEL === 'female' ? 'female' : 'male';
  const V6 = {
    modelURL: selectedBodyModel === 'female' ? 'assets/female-base-mesh-base_female.glb' : 'assets/male-base-mesh-base_male.glb',
    modelFile: selectedBodyModel === 'female' ? 'female-base-mesh-base_female.glb' : 'male-base-mesh-base_male.glb',
    modelName: selectedBodyModel === 'female' ? 'MakeHuman CC0 feminine base mesh' : 'MakeHuman CC0 masculine base mesh',
    palette: {
      traditional: ['#171716', '#eee2cf', '#c74432', '#176378', '#c89459'],
      nocturne: ['#121318', '#ded8cf', '#5c3f83', '#187c83', '#b98545'],
      botanical: ['#171714', '#e8dfce', '#2f6951', '#a4413c', '#d1a05e'],
      mineral: ['#11161c', '#dfe1dc', '#315d77', '#9e4f3f', '#ae8b69'],
      blackwork: ['#121212', '#efe9dc', '#343434', '#77736d', '#b9b0a1']
    }
  };
  const bodyDefaults = selectedBodyModel === 'female'
    ? { heightCm: 165, chestCm: 91, waistCm: 74, hipsCm: 99, bicepsCm: 28, thighsCm: 58, shoulderCm: 39, breastSize: 50, pecSize: 50, buttSize: 50, muscleDefinition: 35 }
    : { heightCm: 178, chestCm: 96, waistCm: 82, hipsCm: 96, bicepsCm: 32, thighsCm: 56, shoulderCm: 44, breastSize: 50, pecSize: 50, buttSize: 50, muscleDefinition: 35 };
  const appearanceCatalog = Array.isArray(window.INK_ATLAS_APPEARANCE_CATALOG) ? window.INK_ATLAS_APPEARANCE_CATALOG : [];
  const appearanceById = new Map(appearanceCatalog.map(item => [item.id, item]));
  const defaultEyeId=appearanceById.has('makehuman_system_assets_cc0_high_poly')?'makehuman_system_assets_cc0_high_poly':'none';
  window.INK_ATLAS_ASSET_PAYLOADS = window.INK_ATLAS_ASSET_PAYLOADS || {};
  const bodySettings = { profile: 'balanced', frame: 'balanced', skinTone: '#dfc8b3', skinTonePosition: 72, lipColor:'#ba9485', lipTonePosition:50, cheekBlush:CHEEK_BLUSH_DEFAULT, hairColor:'#35261f', hairTonePosition:18, facialHairColor:'#3b2a22', facialHairTonePosition:24, eyebrowColor:'#3b2a22', eyebrowTonePosition:24, eyelashColor:'#171412', eyelashTonePosition:0, nippleSize:50, bodyHairDensity:50, bodyHairHeight:50, armpitHair:false, torsoHair:false, backHair:false, buttHair:false, armHair:false, legHair:false, modelType: selectedBodyModel, eyeStyle:defaultEyeId, eyebrowStyle:'none', eyelashStyle:'none', fingerNailStyle:'none', toeNailStyle:'none', noseShape:'none', earShape:'none', cheekShape:'none', eyeColor:'#514c48', renderQuality: 'auto', equippedAssets: defaultEyeId==='none'?[]:[defaultEyeId], ...bodyDefaults };
  const syncNativeEyeVisibility=()=>{window.INK_ATLAS_EXTERNAL_EYES_ACTIVE=(bodySettings.equippedAssets||[]).some(id=>appearanceById.get(id)?.category==='Eyes');};
  Object.assign(bodySettings,cleanDetailSettings());
  syncNativeEyeVisibility();
  try {
    const prior = readStoredLayout()?.bodySettings;
    Object.assign(bodySettings,cleanDetailSettings(prior));
    if (prior && ['balanced', 'athletic', 'broad', 'lean'].includes(prior.profile)) bodySettings.profile = prior.profile;
    if (prior && Number.isFinite(prior.heightCm)) bodySettings.heightCm = Math.max(130, Math.min(220, prior.heightCm));
    if (prior) for (const key of ['frame', 'skinTone', 'skinTonePosition', 'lipColor', 'lipTonePosition', 'cheekBlush', 'hairColor', 'hairTonePosition', 'facialHairColor', 'facialHairTonePosition', 'eyebrowColor', 'eyebrowTonePosition', 'eyelashColor', 'eyelashTonePosition', 'nippleSize', 'bodyHairDensity', 'bodyHairHeight', 'armpitHair', 'torsoHair', 'backHair', 'buttHair', 'armHair', 'legHair', 'chestCm', 'waistCm', 'hipsCm', 'bicepsCm', 'thighsCm', 'shoulderCm', 'breastSize', 'pecSize', 'buttSize', 'muscleDefinition', 'eyeStyle', 'eyebrowStyle', 'eyelashStyle', 'fingerNailStyle', 'toeNailStyle', 'noseShape', 'earShape', 'cheekShape', 'eyeColor', 'renderQuality']) if (prior[key] !== undefined) bodySettings[key] = prior[key];
    if (Array.isArray(prior?.equippedAssets)) bodySettings.equippedAssets = prior.equippedAssets.filter(id => appearanceById.has(id)).slice(0, 20);
  } catch (_) {}
  bodySettings.modelType = selectedBodyModel;
  const restoredBreastSize = Number(bodySettings.breastSize);
  bodySettings.breastSize = Number.isFinite(restoredBreastSize) ? Math.max(0, Math.min(400, restoredBreastSize)) : 50;
  const finiteNumber=(value,fallback)=>typeof value==='number'&&Number.isFinite(value)?value:fallback;
  bodySettings.pecSize = clamp(finiteNumber(bodySettings.pecSize,50),0,250);
  bodySettings.buttSize = clamp(finiteNumber(bodySettings.buttSize,50),0,200);
  bodySettings.muscleDefinition = clamp(Number(bodySettings.muscleDefinition)||0,0,100);
  bodySettings.nippleSize = clamp(finiteNumber(bodySettings.nippleSize,50),0,200);
  const autoDpr = matchMedia('(max-width: 780px)').matches || (navigator.deviceMemory && navigator.deviceMemory <= 4) ? 1.15 : 1.75;
  window.INK_ATLAS_DPR_CAP = bodySettings.renderQuality === 'high' ? 2 : bodySettings.renderQuality === 'battery' ? 1 : autoDpr;
  window.INK_ATLAS_BODY_PROFILE = bodySettings.profile;
  window.INK_ATLAS_MEASUREMENTS = bodySettings;

  const leftRail = document.querySelector('.sidebar.left');
  const app = document.querySelector('.app');
  const canvasWrapV6 = document.getElementById('canvasWrap');

  function svgIcon(paths) {
    return `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`;
  }

  function installGenerator() {
    const section = document.createElement('section');
    section.className = 'generator-panel';
    section.innerHTML = `<form id="tattooGeneratorForm">
      <div class="eyebrow">Tattoo generator</div>
      <h2>Create artwork</h2>
      <textarea id="generatorPrompt" aria-label="Describe your tattoo design" class="generator-prompt" maxlength="180" placeholder="Describe a motif — e.g. koi with flowing waves, red chrysanthemum, geometric moth"></textarea>
      <label class="generator-control generator-engine">Generator
        <select id="generatorEngine">
          <option value="local">Local procedural</option>
          <option value="neural">Neural image endpoint</option>
        </select>
      </label>
      <div class="generator-controls">
        <label class="generator-control">Style
          <select id="generatorStyle">
            <option value="traditional">Traditional</option>
            <option value="neo">Neo-traditional</option>
            <option value="watercolour">Watercolour</option>
            <option value="linework">Fine line</option>
            <option value="blackwork">Blackwork</option>
          </select>
        </label>
        <label class="generator-control">Palette
          <select id="generatorPalette">
            <option value="traditional">Vermilion &amp; teal</option>
            <option value="botanical">Botanical</option>
            <option value="nocturne">Nocturne</option>
            <option value="mineral">Mineral</option>
            <option value="blackwork">Black ink</option>
          </select>
        </label>
      </div>
      <div class="neural-settings" id="neuralSettings" hidden>
        <label class="generator-control">HTTPS endpoint
          <input id="neuralEndpoint" type="url" inputmode="url" autocomplete="off" placeholder="https://your-service.example/generate">
        </label>
        <label class="generator-control">Bearer token · optional, never saved
          <input id="neuralToken" type="password" autocomplete="off" placeholder="Session only">
        </label>
        <p>POSTs the prompt, style, palette and <code>transparent: true</code>. Accepts <code>{ images: [...] }</code> with PNG data URLs, base64 PNGs or image URLs.</p>
      </div>
      <div class="generator-swatches" id="generatorSwatches" aria-label="Selected colour palette"></div>
      <button type="button" class="generator-button" id="generateTattooBtn">✦ Generate three designs</button>
      <div class="generator-status" id="generatorStatus">Local mode runs in this browser and sends nothing online.</div></form>`;
    leftRail.prepend(section);

    const paletteSelect = document.getElementById('generatorPalette');
    const swatches = document.getElementById('generatorSwatches');
    const renderSwatches = () => {
      swatches.innerHTML = V6.palette[paletteSelect.value].map(c => `<i style="--swatch:${c}" title="${c}"></i>`).join('');
    };
    paletteSelect.addEventListener('change', renderSwatches);
    renderSwatches();
    const engine = document.getElementById('generatorEngine');
    engine.addEventListener('change', () => {
      const neural = engine.value === 'neural';
      document.getElementById('neuralSettings').hidden = !neural;
      document.getElementById('generateTattooBtn').textContent = neural ? '✦ Generate transparent PNGs' : '✦ Generate three designs';
      document.getElementById('generatorStatus').textContent = neural ? 'Nothing is sent until you press Generate. The endpoint must allow browser requests.' : 'Local mode runs in this browser and sends nothing online.';
    });
    document.getElementById('generateTattooBtn').addEventListener('click', generateTattooSet);
  }

  function hashSeed(value) {
    let h = 2166136261;
    for (let i = 0; i < value.length; i++) {
      h ^= value.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function randomFrom(seed) {
    let a = seed >>> 0;
    return () => {
      a += 0x6D2B79F5;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function detectTheme(prompt) {
    const p = prompt.toLowerCase();
    if (/koi|fish|carp/.test(p)) return 'koi';
    if (/rose|flower|peony|chrysanthemum|botan|leaf/.test(p)) return 'flower';
    if (/snake|serpent|dragon/.test(p)) return 'serpent';
    if (/wave|ocean|sea|water|storm/.test(p)) return 'wave';
    if (/moon|sun|star|celest|eclipse/.test(p)) return 'celestial';
    if (/moth|butterfl|insect/.test(p)) return 'moth';
    if (/skull|bone|death/.test(p)) return 'skull';
    if (/bird|crane|raven|swallow/.test(p)) return 'bird';
    return 'geometric';
  }

  function motifMarkup(theme, colours, rnd, variant) {
    const [ink, paper, red, teal, ochre] = colours;
    const accent = variant % 2 ? teal : red;
    const second = variant % 3 ? ochre : teal;
    const wobble = Math.round((rnd() - .5) * 18);
    const line = `stroke="${ink}" stroke-width="${variant === 2 ? 11 : 15}" stroke-linecap="round" stroke-linejoin="round"`;
    const fine = `stroke="${ink}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"`;
    const common = `<g fill="none" ${fine} opacity=".78"><path d="M105 660 Q320 ${610 + wobble} 535 660"/><path d="M145 695 Q320 ${650 - wobble} 495 695"/></g>`;
    const art = {
      koi: `<g transform="rotate(${wobble / 3} 320 390)"><path d="M176 530 C116 424 166 245 330 170 C417 130 511 192 487 290 C466 375 347 390 269 338 C229 312 190 335 178 393 C166 451 210 512 276 547 C234 578 196 566 176 530Z" fill="${accent}" ${line}/><path d="M280 340 C362 414 442 480 490 602 C416 574 353 535 303 466" fill="${second}" ${line}/><path d="M251 262 Q354 215 439 267 Q359 318 271 318Z" fill="${paper}" ${fine}/><circle cx="414" cy="256" r="13" fill="${ink}"/><g ${fine}>${[0,1,2,3].map(i => `<path d="M${248+i*44} ${360+i*18} q38 -24 66 12 q-35 34 -71 12"/>`).join('')}</g></g><path d="M93 562 Q171 508 248 563 T404 563 T560 563" fill="none" ${line}/>${common}`,
      flower: `<g transform="rotate(${wobble / 4} 320 360)">${[0,45,90,135].map((a,i) => `<ellipse cx="320" cy="270" rx="78" ry="158" transform="rotate(${a} 320 360)" fill="${i%2?accent:second}" ${line}/>`).join('')}<circle cx="320" cy="360" r="92" fill="${paper}" ${line}/><circle cx="320" cy="360" r="48" fill="${accent}" ${fine}/></g><path d="M321 459 C316 548 260 604 194 674 M321 514 C382 548 429 592 463 668" fill="none" ${line}/><path d="M258 561 Q175 525 151 588 Q218 614 273 581Z M380 562 Q472 525 499 594 Q428 617 368 583Z" fill="${teal}" ${line}/>${common}`,
      serpent: `<path d="M241 132 C446 174 460 314 298 354 C152 390 163 514 322 526 C469 538 494 647 392 708" fill="none" stroke="${accent}" stroke-width="94" stroke-linecap="round"/><path d="M241 132 C446 174 460 314 298 354 C152 390 163 514 322 526 C469 538 494 647 392 708" fill="none" ${line}/><path d="M184 118 L242 70 L309 128 L245 178Z" fill="${second}" ${line}/><circle cx="226" cy="121" r="10" fill="${paper}"/><path d="M396 704 l-45 45 m42-45 l29 55" ${fine}/>${[0,1,2,3,4].map(i => `<path d="M${286+(i%2)*42} ${220+i*84} l34 22 l-34 24" fill="none" ${fine}/>`).join('')}`,
      wave: `<path d="M83 528 C153 527 163 435 231 424 C299 413 317 505 379 486 C436 468 441 377 528 380 C460 313 388 295 330 328 C266 365 279 259 203 244 C231 330 168 354 128 395 C89 435 74 486 83 528Z" fill="${teal}" ${line}/><path d="M117 523 Q177 472 232 515 T349 515 T475 509" fill="none" ${fine}/><path d="M162 402 Q220 334 281 396 M322 338 Q390 272 461 347" fill="none" stroke="${paper}" stroke-width="16" stroke-linecap="round"/><circle cx="438" cy="215" r="74" fill="${accent}" ${line}/>${common}`,
      celestial: `<circle cx="320" cy="323" r="144" fill="${second}" ${line}/><circle cx="379" cy="277" r="145" fill="${paper}" ${line}/><g fill="${accent}" ${fine}>${[[147,187],[481,183],[134,453],[498,462],[321,102]].map(([x,y]) => `<path d="M${x} ${y-26} L${x+8} ${y-8} L${x+27} ${y} L${x+8} ${y+8} L${x} ${y+27} L${x-8} ${y+8} L${x-27} ${y} L${x-8} ${y-8}Z"/>`).join('')}</g><path d="M320 80 V38 M320 606 V720 M79 322 H34 M606 322 H560" ${line}/>${common}`,
      moth: `<g transform="rotate(${wobble/6} 320 372)"><path d="M302 322 C239 171 104 143 91 286 C83 383 185 435 298 421Z" fill="${accent}" ${line}/><path d="M338 322 C401 171 536 143 549 286 C557 383 455 435 342 421Z" fill="${second}" ${line}/><path d="M299 416 C209 404 151 467 174 568 C207 530 254 529 309 495Z" fill="${second}" ${line}/><path d="M341 416 C431 404 489 467 466 568 C433 530 386 529 331 495Z" fill="${accent}" ${line}/><ellipse cx="320" cy="399" rx="35" ry="164" fill="${ink}"/><path d="M308 235 Q260 152 219 123 M332 235 Q380 152 421 123" fill="none" ${fine}/><circle cx="203" cy="292" r="28" fill="${paper}" ${fine}/><circle cx="437" cy="292" r="28" fill="${paper}" ${fine}/></g>${common}`,
      skull: `<path d="M178 274 C180 136 459 126 466 273 C469 351 425 398 389 427 L382 554 L345 524 L318 558 L288 524 L247 554 L245 429 C199 396 176 352 178 274Z" fill="${paper}" ${line}/><path d="M221 306 Q270 254 304 321 Q275 381 218 352Z M419 306 Q370 254 336 321 Q365 381 422 352Z" fill="${ink}"/><path d="M320 345 l-30 78 h60Z" fill="${accent}" ${fine}/><path d="M260 449 H379 M282 449 V524 M320 449 V548 M359 449 V524" ${fine}/><path d="M144 552 Q321 620 500 552" fill="none" ${line}/>${common}`,
      bird: `<path d="M96 368 C196 371 217 277 312 321 C382 223 477 245 554 306 C474 303 437 360 394 403 C345 451 267 466 207 431 C166 407 130 385 96 368Z" fill="${paper}" ${line}/><path d="M207 430 Q276 354 391 403 M273 401 Q295 325 312 321 M349 377 Q421 318 502 311" fill="none" ${fine}/><path d="M386 402 Q457 471 518 548 Q416 529 342 456Z" fill="${accent}" ${line}/><circle cx="452" cy="300" r="10" fill="${ink}"/><path d="M538 299 l69 24 l-67 22" fill="${second}" ${fine}/>${common}`,
      geometric: `<g transform="rotate(${wobble/5} 320 370)">${[0,30,60,90,120,150].map((a,i) => `<ellipse cx="320" cy="315" rx="74" ry="210" transform="rotate(${a} 320 370)" fill="${i%3===0?accent:'none'}" ${fine}/>`).join('')}<circle cx="320" cy="370" r="108" fill="${paper}" ${line}/><path d="M320 216 L452 447 L188 447Z" fill="${second}" fill-opacity=".72" ${line}/><circle cx="320" cy="370" r="40" fill="${accent}" ${fine}/></g>${common}`
    };
    return art[theme] || art.geometric;
  }

  function buildTattooSVG(prompt, style, paletteKey, variant) {
    const colours = [...V6.palette[paletteKey]];
    if (style === 'blackwork' || style === 'linework') {
      colours.splice(2, 3, '#272727', '#55514d', '#92897d');
    }
    const rnd = randomFrom(hashSeed(`${prompt}|${style}|${paletteKey}|${variant}`));
    const theme = detectTheme(prompt);
    const paperOpacity = style === 'watercolour' ? '.45' : '1';
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 780" width="640" height="780">
      <g opacity="${paperOpacity}">${motifMarkup(theme, colours, rnd, variant)}</g>
      <g fill="${colours[0]}" opacity=".7">${Array.from({length: 9}, (_, i) => {
        const x = 105 + rnd() * 430, y = 95 + rnd() * 590, r = 2 + rnd() * 5;
        return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}"/>`;
      }).join('')}</g>
    </svg>`;
  }

  function titleFromPrompt(prompt) {
    return prompt.trim().split(/\s+/).slice(0, 5).map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
  }

  async function imageSourceToDataURL(value) {
    if (typeof value !== 'string' || !value.trim()) throw new Error('The endpoint returned an empty image.');
    if (/^data:image\/(png|webp);base64,/i.test(value)) return value;
    if (/^[A-Za-z0-9+/=\s]+$/.test(value) && value.replace(/\s/g, '').length > 256) return `data:image/png;base64,${value.replace(/\s/g, '')}`;
    const url = new URL(value, location.href);
    if (url.protocol !== 'https:' && url.origin !== location.origin) throw new Error('Image URLs must use HTTPS.');
    const response = await fetch(url.href, { mode: 'cors' });
    if (!response.ok) throw new Error(`Could not fetch generated image (${response.status}).`);
    const blob = await response.blob();
    if (!/^image\/(png|webp)$/i.test(blob.type)) throw new Error('The endpoint must return PNG or WebP artwork.');
    return await new Promise((resolve, reject) => { const reader = new FileReader(); reader.onerror = () => reject(new Error('Could not read generated image.')); reader.onload = () => resolve(reader.result); reader.readAsDataURL(blob); });
  }

  async function requestNeuralTattooSet(prompt, style, paletteKey) {
    const endpointValue = document.getElementById('neuralEndpoint').value.trim();
    if (!endpointValue) throw new Error('Add your neural image endpoint first.');
    const endpoint = new URL(endpointValue);
    if (endpoint.protocol !== 'https:' && endpoint.origin !== location.origin) throw new Error('Use an HTTPS endpoint.');
    const token = document.getElementById('neuralToken').value.trim();
    const response = await fetch(endpoint.href, {
      method: 'POST', mode: 'cors',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ prompt, style, palette: V6.palette[paletteKey], transparent: true, format: 'png', count: 3 })
    });
    if (!response.ok) throw new Error(`Neural endpoint returned ${response.status}.`);
    const payload = await response.json();
    const values = Array.isArray(payload.images) ? payload.images : payload.data;
    if (!Array.isArray(values) || !values.length) throw new Error('Expected an images array from the endpoint.');
    return await Promise.all(values.slice(0, 3).map(item => imageSourceToDataURL(typeof item === 'string' ? item : item.url || item.data || item.b64_json)));
  }

  async function generateTattooSet() {
    const promptEl = document.getElementById('generatorPrompt');
    const prompt = promptEl.value.trim();
    const status = document.getElementById('generatorStatus');
    if (prompt.length < 3) {
      promptEl.focus();
      status.textContent = 'Add a short description first — a subject, mood, or composition is enough.';
      return;
    }
    const style = document.getElementById('generatorStyle').value;
    const paletteKey = document.getElementById('generatorPalette').value;
    const title = titleFromPrompt(prompt);
    const engine = document.getElementById('generatorEngine').value;
    const button = document.getElementById('generateTattooBtn');
    const created = [];
    button.disabled = true;
    status.textContent = engine === 'neural' ? 'Requesting transparent PNG artwork…' : 'Creating three local variations…';
    try {
      const sources = engine === 'neural'
        ? await requestNeuralTattooSet(prompt, style, paletteKey)
        : [0, 1, 2].map(variant => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(buildTattooSVG(prompt, style, paletteKey, variant))}`);
      for (let variant = 0; variant < sources.length; variant++) {
        const asset = {
          id: `generated_${Date.now()}_${variant}_${hashSeed(prompt).toString(36)}`,
          name: `${title} ${variant + 1}`,
          cat: 'Generated', src: sources[variant], size: .24, ratio: 640 / 780,
          reference: false, colour: engine === 'neural' || (paletteKey !== 'blackwork' && style !== 'blackwork' && style !== 'linework'), prompt, style, palette: paletteKey, engine
        };
        ASSETS.push(asset); loadAssetImg(asset); created.push(asset);
      }
      activeFilter = 'Generated'; selectAsset(created[0].id); saveLayout(false);
      status.innerHTML = `<span class="colour-flag">${created.length} ${engine === 'neural' ? 'neural PNG' : style.replace('-', ' ')} design${created.length === 1 ? '' : 's'} added</span> · Select one, then tap the body.`;
      toast(`${created.length} tattoo variation${created.length === 1 ? '' : 's'} generated`);
    } catch (error) {
      status.textContent = error.message;
      toast('Generation failed: ' + error.message);
    } finally {
      button.disabled = false;
    }
  }

  const originalRenderLibrary = renderLibrary;
  renderLibrary = function renderLibraryV6() {
    const cats = ['All', SKIN_MARK_CATEGORY, 'Generated', 'Botanical', 'Animals', 'Nature', 'Traditional', 'Geometric', 'Minimal', 'Utilities', 'Uploads'];
    const filtersEl = $('filters');
    filtersEl.innerHTML = cats.filter(cat => cat === 'All' || ASSETS.some(a => a.cat === cat)).map(cat => `<button data-cat="${cat}" class="${cat === activeFilter ? 'on' : ''}">${escapeHTML(cat)}</button>`).join('');
    for (const button of filtersEl.children) button.onclick = () => { activeFilter = button.dataset.cat; renderLibrary(); };
    const query = $('searchInput').value.toLowerCase().trim();
    const items = ASSETS.filter(a => (activeFilter === 'All' || a.cat === activeFilter) && (!query || `${a.name} ${a.prompt || ''}`.toLowerCase().includes(query)));
    $('library').innerHTML = items.length ? items.map(a => `<button class="asset ${pendingAsset === a.id ? 'on' : ''}" data-asset="${escapeHTML(a.id)}" data-colour="${a.colour === true}"><div class="preview"><img src="${escapeHTML(a.src)}" loading="lazy" alt="${escapeHTML(a.name)}"></div><div class="assetname">${escapeHTML(a.name)}</div><div class="assetkind">${escapeHTML(a.cat)} ${a.colour ? '· full colour' : a.reference ? '· reference' : ''}</div></button>`).join('') : '<div class="empty">No matching motifs found.</div>';
    for (const button of $('library').querySelectorAll('[data-asset]')) button.onclick = () => selectAsset(button.dataset.asset);
  };

  const originalSelectAsset = selectAsset;
  selectAsset = function selectAssetV6(id) {
    originalSelectAsset(id);
    if (matchMedia('(max-width: 780px)').matches) setMobilePanel('body');
  };

  const originalSelectTattoo = selectTattoo;
  selectTattoo = function selectTattooV6(id) {
    originalSelectTattoo(id);
    if (id && matchMedia('(max-width: 780px)').matches) setMobilePanel('edit');
  };

  const originalStartMoveTattoo = startMoveTattoo;
  startMoveTattoo = function startMoveTattooV6(tattoo) {
    originalStartMoveTattoo(tattoo);
    if (matchMedia('(max-width: 780px)').matches) setMobilePanel('body');
  };

  const tintCache = new WeakMap();
  function tintedImage(image, colour) {
    let colours = tintCache.get(image);
    if (!colours) { colours = new Map(); tintCache.set(image, colours); }
    if (colours.has(colour)) return colours.get(colour);
    const c = document.createElement('canvas');
    c.width = Math.max(1, image.naturalWidth);
    c.height = Math.max(1, image.naturalHeight);
    const cctx = c.getContext('2d');
    cctx.drawImage(image, 0, 0);
    cctx.globalCompositeOperation = 'source-in';
    cctx.fillStyle = colour;
    cctx.fillRect(0, 0, c.width, c.height);
    colours.set(colour, c);
    return c;
  }

  const seamLinks = [
    ['torso', 'low', 'pelvis', 'high'], ['pelvis', 'high', 'torso', 'low'],
    ['pelvis', 'low', 'left_thigh', 'high'], ['pelvis', 'low', 'right_thigh', 'high'],
    ['left_thigh', 'high', 'pelvis', 'low'], ['right_thigh', 'high', 'pelvis', 'low'],
    ['left_thigh', 'low', 'left_calf', 'high'], ['right_thigh', 'low', 'right_calf', 'high'],
    ['left_calf', 'high', 'left_thigh', 'low'], ['right_calf', 'high', 'right_thigh', 'low'],
    ['left_upper_arm', 'low', 'left_forearm', 'high'], ['right_upper_arm', 'low', 'right_forearm', 'high'],
    ['left_forearm', 'high', 'left_upper_arm', 'low'], ['right_forearm', 'high', 'right_upper_arm', 'low'],
    ['left_forearm', 'low', 'left_hand', 'high'], ['right_forearm', 'low', 'right_hand', 'high'],
    ['left_hand', 'high', 'left_forearm', 'low'], ['right_hand', 'high', 'right_forearm', 'low'],
    ['left_calf', 'low', 'left_foot', 'high'], ['right_calf', 'low', 'right_foot', 'high'],
    ['left_foot', 'high', 'left_calf', 'low'], ['right_foot', 'high', 'right_calf', 'low'],
    ['torso', 'high', 'neck', 'low'], ['neck', 'low', 'torso', 'high'],
    ['neck', 'high', 'head', 'low'], ['head', 'low', 'neck', 'high']
  ];

  function decalsForPart(target) {
    const visible = tattoos.filter(tattoo => !tattoo.hidden);
    const copies = visible.filter(tattoo => tattoo.part === target.id).map(tattoo => ({ tattoo, u: tattoo.u, v: tattoo.v, size: tattoo.size }));
    for (const tattoo of visible) {
      const source = partById[tattoo.part], asset = assetMap()[tattoo.asset];
      if (!source || !asset) continue;
      const normalizedHeight = clamp(tattoo.size * source.circumference / (source.length * (asset.ratio || 1)), .006, 1.25);
      for (const [sourceId, sourceEdge, targetId, targetEdge] of seamLinks) {
        if (sourceId !== tattoo.part || targetId !== target.id) continue;
        const edgeDistance = sourceEdge === 'low' ? tattoo.v : 1 - tattoo.v;
        if (edgeDistance > normalizedHeight / 2) continue;
        const targetV = targetEdge === 'high' ? 1 + edgeDistance * source.length / target.length : -edgeDistance * source.length / target.length;
        copies.push({ tattoo, u: tattoo.u, v: targetV, size: tattoo.size * source.circumference / target.circumference });
      }
    }
    return copies;
  }

  const markDirtyBase = markDirty;
  markDirty = function markDirtyWithSeams(id) {
    markDirtyBase(id);
    for (const [sourceId, , targetId] of seamLinks) if (sourceId === id || targetId === id) {
      const linked = partById[sourceId === id ? targetId : sourceId];
      if (linked) linked.dirty = true;
    }
  };

  function clothingCoverage(partId, v = .5) {
    let covered = false;
    const equippedCategories = new Set((bodySettings.equippedAssets || []).map(id => appearanceById.get(id)?.category).filter(Boolean));
    if (equippedCategories.has('Dresses') && (partId === 'torso' || partId === 'pelvis' || partId.endsWith('_thigh'))) covered = true;
    if ((equippedCategories.has('Tops') || equippedCategories.has('Underlayers')) && (partId === 'torso' || partId === 'pelvis' || partId.endsWith('_upper_arm'))) covered = true;
    if ((equippedCategories.has('Bottoms') || equippedCategories.has('Skirts') || equippedCategories.has('Underlayers')) && (partId === 'pelvis' || partId.endsWith('_thigh') || partId.endsWith('_calf'))) covered = true;
    if (equippedCategories.has('Shoes') && (partId.endsWith('_foot') || (partId.endsWith('_calf') && v < .38))) covered = true;
    if (equippedCategories.has('Gloves') && (partId.endsWith('_hand') || (partId.endsWith('_forearm') && v < .58))) covered = true;
    if (partId === 'head' && ['Hair','Hats','Eyewear'].some(category => equippedCategories.has(category))) covered = true;
    return covered;
  }

  // Clothing and grooming are rendered exclusively from the MakeHuman asset
  // catalog. The earlier texture-painted procedural layer has been retired.

  const colour4 = (hex, alpha=1) => { const value=String(hex||'#333333').replace('#',''),full=value.length===3?value.split('').map(c=>c+c).join(''):value;return [parseInt(full.slice(0,2),16)/255,parseInt(full.slice(2,4),16)/255,parseInt(full.slice(4,6),16)/255,alpha]; };
  function appearancePasses() {
    // Every visible wardrobe and grooming surface comes from its authored
    // asset mesh. Body-following colour passes hide fitting defects and can
    // occlude real hair, so this compatibility hook intentionally stays empty.
    return [];
  }
  function appearanceBodyClipBoxes(){
    // Never carve axis-aligned volumes out of the anatomical mesh.  A garment
    // may be open, asymmetric, fingerless, fishnet, or split into disconnected
    // components; its AABB cannot describe what it actually covers.  These
    // clip boxes caused the apparent missing shoulders, wrists, pelvis and
    // lower legs reported for otherwise unrelated assets.  Ordinary depth
    // testing now provides exact per-pixel occlusion and keeps tattoos visible
    // wherever cloth is not physically in front of them.
    return [];
  }
  // MakeHuman wardrobe and grooming meshes remain local, retain their source
  // materials, and are loaded only when selected.
  let meshAppearanceProgram = null;
  const meshAppearanceCache = new Map();
  const appearanceLoadPromises = new Map();
  let appearanceFitRevision=1,appearanceRefits=0;
  const applyPoseBeforeAppearanceCache=applyPose;
  applyPose=function applyPoseWithAppearanceInvalidation(){appearanceFitRevision++;const result=applyPoseBeforeAppearanceCache();updateAppearanceBodyMask();return result;};
  const baseVertexMapCache = new Map();
  let canonicalBasePositionCache = null;
  function typedArrayFromBase64(encoded, Type) {
    const binary = atob(encoded), bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return new Type(bytes.buffer);
  }
  function baseVertexMap(){const key=bodySettings.modelType;if(!baseVertexMapCache.has(key)){const encoded=window.INK_ATLAS_BASE_VERTEX_MAPS?.[key];baseVertexMapCache.set(key,encoded?typedArrayFromBase64(encoded,Uint32Array):null);}return baseVertexMapCache.get(key);}
  function canonicalBasePositions(){if(canonicalBasePositionCache)return canonicalBasePositionCache;const source=window.INK_ATLAS_BASE_VERTEX_MAPS;if(!source?.positions)return null;const encoded=typedArrayFromBase64(source.positions,Uint16Array),positions=new Float32Array(encoded.length);for(let index=0;index<encoded.length;index++)positions[index]=source.positionMin[index%3]+encoded[index]*source.positionScale[index%3];return canonicalBasePositionCache=positions;}
  window.INK_ATLAS_ACTIVE_BASE_VERTEX_MAP=baseVertexMap();
  window.INK_ATLAS_ANATOMY_DECODED=new Map((window.INK_ATLAS_ANATOMY_LIBRARY||[]).map(item=>{const decoded={...item,indices:typedArrayFromBase64(item.indices,Uint16Array),deltas:typedArrayFromBase64(item.deltas,Int16Array)};if(item.positionType==='q16'&&item.positions){const encoded=typedArrayFromBase64(item.positions,Uint16Array),positions=new Float32Array(encoded.length);for(let i=0;i<encoded.length;i++)positions[i]=item.positionMin[i%3]+encoded[i]*item.positionScale[i%3];decoded.positions=positions;}return [item.id,decoded];}));
  function loadAppearanceAsset(id) {
    if (window.INK_ATLAS_APPEARANCE_ASSETS?.[id] || window.INK_ATLAS_ASSET_PAYLOADS?.[id]) return Promise.resolve(id);
    if (appearanceLoadPromises.has(id)) return appearanceLoadPromises.get(id);
    const item = appearanceById.get(id); if (!item) return Promise.reject(new Error('Unknown appearance asset'));
    const promise = new Promise((resolve, reject) => {
      const script = document.createElement('script'); script.src = `${item.file}?v=${encodeURIComponent(appearanceBuildVersion)}`; script.async = true;
      script.onload = () => { if((bodySettings.equippedAssets||[]).includes(id))updateAppearanceBodyMask();requestDraw();resolve(id); };
      script.onerror = () => { appearanceLoadPromises.delete(id); reject(new Error(`Could not load ${item.name}`)); };
      document.head.append(script);
    });
    appearanceLoadPromises.set(id, promise); return promise;
  }
  function ensureMeshAppearanceProgram() {
    if (meshAppearanceProgram || software) return;
    const vertex = `attribute vec3 aPosition;attribute vec3 aNormal;attribute vec2 aUV;uniform mat4 uViewProjection;uniform float uDepthBias;varying vec3 vNormal;varying vec3 vPosition;varying vec2 vUV;void main(){vNormal=aNormal;vPosition=aPosition;vUV=aUV;gl_Position=uViewProjection*vec4(aPosition,1.);gl_Position.z-=uDepthBias*gl_Position.w;}`;
    const fragment = `precision mediump float;uniform vec4 uColour;uniform vec3 uAccent;uniform vec3 uAtlasFallback;uniform float uFabric;uniform float uUseTexture;uniform float uForceOpaque;uniform float uAlphaCutout;uniform float uShininess;uniform float uEye;uniform float uFiber;uniform vec3 uCameraEye;uniform sampler2D uTexture;varying vec3 vNormal;varying vec3 vPosition;varying vec2 vUV;${studioLighting}
void main(){vec3 n=normalize(vNormal)*(gl_FrontFacing?1.:-1.);vec3 light=studioLight(n);
float key=max(0.,dot(n,studioKey()));
float grain=uFabric*.018*sin(vPosition.x*155.)*sin(vPosition.y*190.);vec4 sample=texture2D(uTexture,vUV);float texelVisible=step(.035,sample.a);vec3 sampleColour=mix(uAtlasFallback,sample.rgb,texelVisible);float luma=dot(sampleColour,vec3(.299,.587,.114));float sourceChroma=max(sampleColour.r,max(sampleColour.g,sampleColour.b))-min(sampleColour.r,min(sampleColour.g,sampleColour.b));float iris=smoothstep(.035,.12,sourceChroma)*(1.-smoothstep(.86,.98,luma))*uEye;vec3 selectedIris=mix(uAccent*.40,uAccent*1.16,clamp(luma*1.45,0.,1.));vec3 textured=mix(sampleColour,selectedIris,iris*.96);float grooming=step(.5,uAlphaCutout);vec3 plain=mix(mix(uAccent,uColour.rgb,.90+.06*key),uColour.rgb,grooming);
float referenceLuma=dot(uAtlasFallback,vec3(.299,.587,.114));
float strands=clamp(sqrt((luma+.025)/(referenceLuma+.025)),.55,1.48);
vec3 colour=mix(plain,mix(textured*uColour.rgb,uColour.rgb*strands,grooming),uUseTexture);
vec3 view=normalize(uCameraEye-vPosition);
float halfAngle=max(0.,dot(n,normalize(studioKey()+view)));
float spec=pow(halfAngle,mix(8.,72.,uShininess))*.18*uShininess;
float fiberSheen=pow(halfAngle,15.)*(.018+.017*strands);
spec=mix(spec,fiberSheen,uFiber);
float sampledAlpha=mix(sample.a,step(.012,sample.a),step(.2,uFabric));
float fineAlpha=smoothstep(.03,.88,sample.a);
sampledAlpha=mix(sampledAlpha,mix(smoothstep(.07,.65,sample.a),fineAlpha,uFiber),grooming);
float alpha=mix(uColour.a*mix(1.,sampledAlpha,uUseTexture),uColour.a,uForceOpaque);
if(alpha<.025)discard;
if(uAlphaCutout>1.5&&uAlphaCutout<2.5&&alpha<.84)discard;
if(uAlphaCutout>2.5&&alpha>=.84)discard;
gl_FragColor=vec4(colour*(light+grain)+spec+.018,alpha);}`;
    const instance = gl.createProgram(); gl.attachShader(instance, shader(gl.VERTEX_SHADER, vertex)); gl.attachShader(instance, shader(gl.FRAGMENT_SHADER, fragment)); gl.linkProgram(instance);
    meshAppearanceProgram = { instance, pos:gl.getAttribLocation(instance,'aPosition'), norm:gl.getAttribLocation(instance,'aNormal'), uv:gl.getAttribLocation(instance,'aUV'), vp:gl.getUniformLocation(instance,'uViewProjection'), depthBias:gl.getUniformLocation(instance,'uDepthBias'), colour:gl.getUniformLocation(instance,'uColour'), accent:gl.getUniformLocation(instance,'uAccent'), atlasFallback:gl.getUniformLocation(instance,'uAtlasFallback'), fabric:gl.getUniformLocation(instance,'uFabric'), useTexture:gl.getUniformLocation(instance,'uUseTexture'), forceOpaque:gl.getUniformLocation(instance,'uForceOpaque'), alphaCutout:gl.getUniformLocation(instance,'uAlphaCutout'), shininess:gl.getUniformLocation(instance,'uShininess'), eye:gl.getUniformLocation(instance,'uEye'), fiber:gl.getUniformLocation(instance,'uFiber'), cameraEye:gl.getUniformLocation(instance,'uCameraEye'), texture:gl.getUniformLocation(instance,'uTexture') };
  }
  function featherGroomingTexture(mesh,image){
    if(!['Hair','Facial hair'].includes(mesh.catalog?.category))return image;
    const count=mesh.restPositions.length/3,vertices=new Uint32Array(count);
    vertices.forEach((_,i)=>{vertices[i]=i;});
    for(const group of assetSeamGroups(mesh))for(const at of group)vertices[at/3]=group[0]/3;
    const edges=new Map();
    for(let at=0;at<mesh.indices.length;at+=3){
      for(let corner=0;corner<3;corner++){
        const a=mesh.indices[at+corner],b=mesh.indices[at+(corner+1)%3];
        const va=vertices[a],vb=vertices[b];
        if(va===vb)continue;
        const key=Math.min(va,vb)*count+Math.max(va,vb);
        edges.set(key,edges.has(key)?null:[a,b,mesh.indices[at+(corner+2)%3]]);
      }
    }
    const canvas=document.createElement('canvas'),W=image.naturalWidth,H=image.naturalHeight;
    canvas.width=W;canvas.height=H;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    ctx.drawImage(image,0,0);
    let source;
    try{source=ctx.getImageData(0,0,W,H).data;}catch(_){return image;}
    const alphaAt=(x,y)=>source[(clamp(Math.round(y),0,H-1)*W+clamp(Math.round(x),0,W-1))*4+3]/255;
    ctx.globalCompositeOperation='destination-out';
    // Feather the open ends of strands. Welded texture seams are interior
    // edges, so this leaves the density through the crown and beard intact.
    for(const edge of edges.values()){
      if(!edge)continue;
      const uv=vertex=>[mesh.uvs[vertex*2]*W,(1-mesh.uvs[vertex*2+1])*H];
      const [[x,y],[bx,by],[cx,cy]]=edge.map(uv);
      const dx=bx-x,dy=by-y,length=Math.hypot(dx,dy);
      if(length<1.5||length>Math.max(W,H)*.65)continue;
      const signedAltitude=(dx*(cy-y)-dy*(cx-x))/length;
      const a=Array.from(mesh.restPositions.subarray(edge[0]*3,edge[0]*3+3));
      const b=Array.from(mesh.restPositions.subarray(edge[1]*3,edge[1]*3+3));
      const c=Array.from(mesh.restPositions.subarray(edge[2]*3,edge[2]*3+3));
      const axis=sub(b,a),axisLength=Math.hypot(...axis);
      const altitude=axisLength>0?Math.hypot(...cross(axis,sub(c,a)))/axisLength:0;
      if(altitude<.001||Math.abs(signedAltitude)<.8)continue;
      const width=clamp(Math.abs(signedAltitude)/altitude*.006,.6,3.0);
      const nx=-dy/length*Math.sign(signedAltitude),ny=dx/length*Math.sign(signedAltitude);
      const edgeAlpha=[.20,.50,.80].map(t=>alphaAt(x+dx*t+nx*.65,y+dy*t+ny*.65));
      // Leave opaque overlapping cards dense. The source alpha identifies the
      // drawn strand edges, which can accept a softer falloff without striping.
      const transparentEdge=edgeAlpha.some(value=>value>.08&&value<.93);
      if(!transparentEdge)continue;
      const gradient=ctx.createLinearGradient(x,y,x+nx*width,y+ny*width);
      gradient.addColorStop(0,'rgba(0,0,0,.52)');
      gradient.addColorStop(1,'rgba(0,0,0,0)');
      ctx.fillStyle=gradient;
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(bx,by);
      ctx.lineTo(bx+nx*width,by+ny*width);ctx.lineTo(x+nx*width,y+ny*width);
      ctx.fill();
    }
    return canvas;
  }
  function ensureMeshAppearanceAsset(id) {
    if (meshAppearanceCache.has(id)) return meshAppearanceCache.get(id);
    const raw = window.INK_ATLAS_APPEARANCE_ASSETS?.[id] || window.INK_ATLAS_ASSET_PAYLOADS?.[id]; if (!raw || software) return null;
    const catalog=appearanceById.get(id);let restPositions;
    if (raw.positionType === 'q16') {
      const quantized = typedArrayFromBase64(raw.positions, Uint16Array); restPositions = new Float32Array(quantized.length);
      for (let i = 0; i < quantized.length; i++) restPositions[i] = raw.positionMin[i % 3] + quantized[i] * raw.positionScale[i % 3];
    } else restPositions = typedArrayFromBase64(raw.positions, Float32Array);
    const sourceIndices = typedArrayFromBase64(raw.indices, raw.indexType === 'u32' ? Uint32Array : Uint16Array);let indices=sourceIndices;
    // A few community glove and footwear exports contain triangles that join
    // the wearable mesh to a distant helper vertex. Those triangles become
    // screen-spanning spikes even though the actual authored object is sound.
    if(['Shoes','Gloves'].includes(catalog?.category)){
      const gloves=catalog.category==='Gloves',malformedMma=gloves&&/mma/i.test(`${catalog.id} ${catalog.name}`),kept=[];
      // The MMA export contains four otherwise valid glove shells with a few
      // vertices stretched more than three body units upward. Removing the
      // entire connected shell also removed the palm and knuckle coverage.
      // Clip only triangles that cross the corrupted source range; the intact
      // lower shell and all finger components then retain their authored form.
      for(let at=0;at<sourceIndices.length;at+=3){const ids=[sourceIndices[at],sourceIndices[at+1],sourceIndices[at+2]];let longest=0,outside=false;for(const id of ids){const y=restPositions[id*3+1];if(malformedMma&&(y<.15||y>1.35))outside=true;}for(const [first,second] of [[0,1],[1,2],[2,0]]){const a=ids[first]*3,b=ids[second]*3;longest=Math.max(longest,Math.hypot(restPositions[a]-restPositions[b],restPositions[a+1]-restPositions[b+1],restPositions[a+2]-restPositions[b+2]));}if(!outside&&longest<=.75)kept.push(...ids);}if(kept.length!==sourceIndices.length)indices=new sourceIndices.constructor(kept);
    }
    let uvs=new Float32Array(restPositions.length/3*2);if(raw.uvs){const encodedUV=typedArrayFromBase64(raw.uvs,Uint16Array);for(let i=0;i<encodedUV.length;i++)uvs[i]=encodedUV[i]/65535;}
    let bindOffsets=null;if(raw.bindOffsets){const encoded=typedArrayFromBase64(raw.bindOffsets,raw.bindOffsetType==='q8'?Uint8Array:Uint16Array);bindOffsets=new Float32Array(encoded.length);for(let i=0;i<encoded.length;i++)bindOffsets[i]=raw.bindOffsetMin[i%3]+encoded[i]*raw.bindOffsetScale[i%3];}
    let bindWeights=null,bindWeightDivisor=255;if(raw.bindWeights&&raw.bindWeightType==='q16x2'){const encoded=typedArrayFromBase64(raw.bindWeights,Uint16Array),count=restPositions.length/3;bindWeights=new Float32Array(count*3);for(let vertex=0;vertex<count;vertex++){const a=raw.bindWeightMin[0]+encoded[vertex*2]*raw.bindWeightScale[0],b=raw.bindWeightMin[1]+encoded[vertex*2+1]*raw.bindWeightScale[1];bindWeights[vertex*3]=a;bindWeights[vertex*3+1]=b;bindWeights[vertex*3+2]=1-a-b;}bindWeightDivisor=1;}else if(raw.bindWeights){bindWeights=typedArrayFromBase64(raw.bindWeights,raw.bindWeightType==='u16'?Uint16Array:Uint8Array);bindWeightDivisor=raw.bindWeightType==='u16'?65535:255;}
    const mesh = { id, catalog, material:raw.material||{}, textureURL:raw.texture||'', textureReady:false, restPositions, positions:restPositions.slice(), normals:new Float32Array(restPositions.length), uvs, indices, watchParts:raw.watchParts?typedArrayFromBase64(raw.watchParts,Uint8Array):null, deleteVerts:raw.deleteVerts?typedArrayFromBase64(raw.deleteVerts,Uint16Array):null, bindIndices:raw.bindIndices?typedArrayFromBase64(raw.bindIndices,Uint16Array):null, bindWeights, bindWeightDivisor, bindOffsets, bindScaleRefs:raw.bindScaleRefs||null, bindCanonicalScale:Number(raw.canonicalScale)||6.88/(8.4967- -8.4488), bindRig:null, bindLocalOffsets:null, bindFrameScales:null, bindNeutralAnchors:null, bindRestPositions:null, bindSourceError:null, fitStats:null, count:indices.length, indexType:indices instanceof Uint32Array?gl.UNSIGNED_INT:gl.UNSIGNED_SHORT, pb:gl.createBuffer(), nb:gl.createBuffer(), ub:gl.createBuffer(), ib:gl.createBuffer(), texture:gl.createTexture() };
    recomputeNormals(mesh);gl.bindBuffer(gl.ARRAY_BUFFER,mesh.ub);gl.bufferData(gl.ARRAY_BUFFER,mesh.uvs,gl.STATIC_DRAW);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,mesh.ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,mesh.indices,gl.STATIC_DRAW);gl.bindTexture(gl.TEXTURE_2D,mesh.texture);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([255,255,255,255]));
    if(mesh.textureURL){const image=new Image();image.onload=()=>{if(meshAppearanceCache.get(id)!==mesh||gl.isContextLost())return;gl.bindTexture(gl.TEXTURE_2D,mesh.texture);const surface=featherGroomingTexture(mesh,image);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,surface);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);try{const size=128,canvas=document.createElement('canvas');canvas.width=canvas.height=size;const context=canvas.getContext('2d',{willReadFrequently:true});context.drawImage(surface,0,0,size,size);const rgba=context.getImageData(0,0,size,size).data,alpha=new Uint8Array(size*size);let opaque=0,weight=0,red=0,green=0,blue=0;for(let pixel=0;pixel<alpha.length;pixel++){const a=rgba[pixel*4+3];alpha[pixel]=a;if(a>=250)opaque++;if(a>=96){const w=a/255;weight+=w;red+=rgba[pixel*4]*w;green+=rgba[pixel*4+1]*w;blue+=rgba[pixel*4+2]*w;}}let sampled=0,sampledOpaque=0,sampledLow=0,sampledAlpha=0;const triangleStride=Math.max(1,Math.floor(mesh.indices.length/3/6000)),sampleWeights=[[1/3,1/3,1/3],[.5,.5,0],[0,.5,.5],[.5,0,.5]];for(let tri=0;tri<mesh.indices.length/3;tri+=triangleStride){const ids=[mesh.indices[tri*3],mesh.indices[tri*3+1],mesh.indices[tri*3+2]];for(const weights of sampleWeights){let u=0,v=0;for(let corner=0;corner<3;corner++){u+=mesh.uvs[ids[corner]*2]*weights[corner];v+=mesh.uvs[ids[corner]*2+1]*weights[corner];}const x=Math.min(size-1,Math.max(0,Math.round(u*(size-1)))),y=Math.min(size-1,Math.max(0,Math.round((1-v)*(size-1)))),a=alpha[y*size+x];sampled++;sampledAlpha+=a;if(a>=250)sampledOpaque++;if(a<96)sampledLow++;}}mesh.alphaMap={data:alpha,size,opaqueFraction:opaque/alpha.length,sampledOpaqueFraction:sampled?sampledOpaque/sampled:1,sampledLowFraction:sampled?sampledLow/sampled:0,sampledMean:sampled?sampledAlpha/(255*sampled):1};mesh.texturePixels={data:new Uint8ClampedArray(rgba),size};if(weight)mesh.textureAverage=[red/(255*weight),green/(255*weight),blue/(255*weight),1];}catch(_){}mesh.textureReady=!mesh.generatedAccessoryGeometry;delete mesh.backing;if((bodySettings.equippedAssets||[]).includes(id))updateAppearanceBodyMask();requestDraw();};image.src=mesh.textureURL;}
    meshAppearanceCache.set(id,mesh);return mesh;
  }
  function attachmentFrame(points) {
    const first=sub(points[1],points[0]),second=sub(points[2],points[0]),length1=Math.hypot(...first),normalRaw=cross(first,second),normalLength=Math.hypot(...normalRaw);
    if(length1<1e-7||normalLength<1e-9)return {x:[1,0,0],y:[0,1,0],n:[0,0,1],sx:1,sy:1};
    const x=scale(first,1/length1),n=scale(normalRaw,1/normalLength),y=normal(cross(n,x)),length2=Math.max(1e-7,Math.abs(dot(second,y)));
    return {x,y,n,sx:length1,sy:length2};
  }
  function outwardAttachmentFrame(points,anchor){
    let frame=attachmentFrame(points),outward;
    // Around the head, a horizontal body-axis heuristic cannot distinguish an
    // outward chin normal from an inward one.  Orient the frame from the posed
    // head centre so scalp, cheeks and the underside of the jaw all receive a
    // coherent three-dimensional outward direction.
    if(anchor[1]>2.05&&partById.head?.positions)outward=sub(anchor,positionBounds(partById.head.positions).center);
    else outward=[anchor[0],0,anchor[2]];
    let length=Math.hypot(...outward);
    if(length<.08){outward=[0,anchor[1]>=2.35?1:-1,0];length=1;}
    if(dot(frame.n,outward)<0)frame={...frame,y:scale(frame.y,-1),n:scale(frame.n,-1)};
    return frame;
  }
  function boundAttachmentFrame(mesh,at,points,anchor){
    if(mesh.catalog?.category!=='Bottoms'||!mesh.bindFrameSigns)return outwardAttachmentFrame(points,anchor);
    let frame=attachmentFrame(points);if(mesh.bindFrameSigns[at/3]<0)frame={...frame,y:scale(frame.y,-1),n:scale(frame.n,-1)};return frame;
  }
  function meshBindingWeights(mesh,at){const divisor=mesh.bindWeightDivisor||255,weights=[mesh.bindWeights[at]/divisor,mesh.bindWeights[at+1]/divisor,mesh.bindWeights[at+2]/divisor],total=weights[0]+weights[1]+weights[2]||1;return weights.map(value=>value/total);}
  function meshProxyScales(mesh,baseMap,pointAt){
    return [0,1,2].map(axis=>{const ref=mesh.bindScaleRefs?.[axis];if(!ref||ref.length<3||ref[2]===0)return mesh.bindCanonicalScale;const first=baseMap[ref[0]],second=baseMap[ref[1]];if(first===undefined||second===undefined)return mesh.bindCanonicalScale;const a=pointAt(first),b=pointAt(second),value=Math.abs(a[axis]-b[axis])/Math.abs(ref[2]);return Number.isFinite(value)&&value>1e-8?value:mesh.bindCanonicalScale;});
  }
  function appearanceClearance(category){return {Eyes:.0008,Eyebrows:.0015,Eyelashes:.0015,'Finger nails':.005,'Toe nails':.005,'Facial hair':.0008,Hair:.0025,Hats:.0025,Eyewear:.0025,Underlayers:.008,Tops:.012,Dresses:.015,Bottoms:.016,Skirts:.017,Shoes:.011,Gloves:.010,'Wrist accessories':.006,Rings:.003,Necklaces:.009}[category]??.006;}
  function proxyGuidePoint(mesh,vertex,canonical){const at=vertex*3;if(!canonical||!mesh.bindIndices||!mesh.bindWeights)return [mesh.restPositions[at],mesh.restPositions[at+1],mesh.restPositions[at+2]];const weights=meshBindingWeights(mesh,at),point=[0,0,0];for(let corner=0;corner<3;corner++){const source=mesh.bindIndices[at+corner]*3;if(source+2>=canonical.length)continue;for(let axis=0;axis<3;axis++)point[axis]+=canonical[source+axis]*weights[corner];}return point;}
  function prepareSurfaceBindings(mesh) {
    if (!importedRig?.surfaceAttachment || !importedRig.neutralPoint) return false;
    if (mesh.bindRig === importedRig && mesh.bindSurfaceIndices) return true;
    const count=mesh.restPositions.length/3,indices=new Uint32Array(count*3),weights=new Float32Array(count*3),offsets=new Float32Array(count*3),signs=new Int8Array(count),distances=new Float32Array(count),neutralAnchors=new Float32Array(count*3),guidePositions=new Float32Array(count*3),fittedRest=new Float32Array(count*3),sourceErrors=[],clearance=appearanceClearance(mesh.catalog?.category),canonical=canonicalBasePositions();
    for(let vertex=0;vertex<count;vertex++){
      const at=vertex*3,rest=[mesh.restPositions[at],mesh.restPositions[at+1],mesh.restPositions[at+2]];
      // Several community trouser proxies were authored against an hm08 base
      // whose numeric vertex order differs from the converted body used here.
      // Their OBJ geometry is nevertheless in the correct MakeHuman neutral
      // space. Register bottoms from that geometry itself; replaying the stale
      // proxy indices attaches crotch and shin panels to unrelated triangles.
      const geometryGuide=mesh.id===classicPantyhoseId||['Bottoms','Gloves'].includes(mesh.catalog?.category),guide=geometryGuide?rest:proxyGuidePoint(mesh,vertex,canonical),attachment=importedRig.surfaceAttachment(guide);if(!attachment)return false;indices.set(attachment.ids,at);weights.set(attachment.weights,at);guidePositions.set(guide,at);const points=attachment.ids.map(index=>importedRig.neutralPoint(index)),anchor=[0,0,0];for(let corner=0;corner<3;corner++)for(let axis=0;axis<3;axis++)anchor[axis]+=points[corner][axis]*attachment.weights[corner];let frame=outwardAttachmentFrame(points,anchor),sign=1;if(mesh.catalog?.category==='Bottoms'){const raw=attachmentFrame(points),toGarment=sub(rest,anchor);sign=dot(raw.n,toGarment)<0?-1:1;frame=sign<0?{...raw,y:scale(raw.y,-1),n:scale(raw.n,-1)}:raw;}const offset=sub(rest,guide),local=[dot(offset,frame.x),dot(offset,frame.y),Math.max(clearance,dot(offset,frame.n))],expected=[anchor[0]+frame.x[0]*local[0]+frame.y[0]*local[1]+frame.n[0]*local[2],anchor[1]+frame.x[1]*local[0]+frame.y[1]*local[1]+frame.n[1]*local[2],anchor[2]+frame.x[2]*local[0]+frame.y[2]*local[1]+frame.n[2]*local[2]];offsets.set(local,at);signs[vertex]=sign;distances[vertex]=Math.hypot(...offset);neutralAnchors.set(anchor,at);fittedRest.set(expected,at);sourceErrors.push(Math.hypot(expected[0]-rest[0],expected[1]-rest[1],expected[2]-rest[2]));
    }
    sourceErrors.sort((a,b)=>a-b);mesh.bindRig=importedRig;mesh.bindSurfaceIndices=indices;mesh.bindSurfaceWeights=weights;mesh.bindFrameSigns=signs;mesh.bindSurfaceDistances=distances;mesh.bindLocalOffsets=offsets;mesh.bindNeutralAnchors=neutralAnchors;mesh.bindGuidePositions=guidePositions;mesh.bindRestPositions=fittedRest;mesh.bindSourceError={median:sourceErrors[Math.floor(sourceErrors.length*.5)]||0,p95:sourceErrors[Math.floor(sourceErrors.length*.95)]||0,max:sourceErrors.at(-1)||0};return true;
  }
  function blendPoint(a,b,t){return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];}
  // Only objects whose authored shape must remain rigid use landmark frames.
  // Surface-bound details and grooming assets use their MakeHuman proxy data,
  // so the same face and body deformation reaches the asset vertex-for-vertex.
  const rigidHeadCategories=new Set(['Eyes','Eyebrows','Eyelashes','Eyewear','Hats']),pairedHeadCategories=new Set(['Eyes','Eyebrows','Eyelashes','Eyewear']);
  function median(values){if(!values.length)return 0;values.sort((a,b)=>a-b);return values[Math.floor(values.length/2)];}
  function percentile(values,fraction){if(!values.length)return 0;values.sort((a,b)=>a-b);return values[Math.max(0,Math.min(values.length-1,Math.floor((values.length-1)*fraction)))];}
  function positionBounds(values){const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];for(let at=0;at<values.length;at+=3)for(let axis=0;axis<3;axis++){min[axis]=Math.min(min[axis],values[at+axis]);max[axis]=Math.max(max[axis],values[at+axis]);}return {min,max,center:min.map((value,axis)=>(value+max[axis])*.5)};}
  function sideBounds(values,side){const selected=[],sign=side==='left'?-1:1;for(let at=0;at<values.length;at+=3)if(values[at]*sign>0)selected.push(values[at],values[at+1],values[at+2]);return selected.length?positionBounds(selected):null;}
  function boundsSize(bounds){return bounds.min.map((value,axis)=>Math.max(1e-5,bounds.max[axis]-value));}
  function alignEyesToSockets(mesh){
    const sockets=partById.eyes?.positions;if(!sockets)return 0;let largest=0;
    for(const side of ['left','right']){
      const source=sideBounds(mesh.positions,side),target=sideBounds(sockets,side);if(!source||!target)continue;const sourceSize=boundsSize(source),targetSize=boundsSize(target),scaleByAxis=targetSize.map((value,axis)=>clamp(value/sourceSize[axis],.55,2.2));
      for(let at=0;at<mesh.positions.length;at+=3){if((mesh.positions[at]<0?'left':'right')!==side)continue;for(let axis=0;axis<3;axis++){const value=target.center[axis]+(mesh.positions[at+axis]-source.center[axis])*scaleByAxis[axis];largest=Math.max(largest,Math.abs(value-mesh.positions[at+axis]));mesh.positions[at+axis]=value;}}
    }
    return largest;
  }
  function anchorLashesToLids(mesh,guide){
    if(!mesh.lashRoots){
      const positions=mesh.restPositions, bounds={};
      const components=meshTopologyComponents(mesh).map(vertices=>{
        const rear=vertices.slice().sort((a,b)=>positions[a*3+2]-positions[b*3+2]).slice(0,5);
        const root=[0,1,2].map(axis=>rear.reduce((sum,id)=>sum+positions[id*3+axis]/rear.length,0));
        const side=root[0]<0?'left':'right';
        bounds[side]??={lo:[Infinity,Infinity],hi:[-Infinity,-Infinity]};
        for(let axis=0;axis<2;axis++){
          bounds[side].lo[axis]=Math.min(bounds[side].lo[axis],root[axis]);
          bounds[side].hi[axis]=Math.max(bounds[side].hi[axis],root[axis]);
        }
        return {vertices,root,side};
      });
      mesh.lashRoots=components.map(strand=>{
        const {root,side}=strand,{lo,hi}=bounds[side];
        return {...strand,t:clamp((root[0]-lo[0])/(hi[0]-lo[0]||1),0,1),
          upper:root[1]>(lo[1]+hi[1])*.5};
      });
    }
    const size=1+(bodySettings.lashSize||0)/100*1.6;
    const placement=(bodySettings.lashPlacement||0)*.00023;
    let maxMotion=0,anchored=0;
    for(const strand of mesh.lashRoots){
      const {vertices,root,side,t,upper}=strand,eye=guide[side];
      if(!eye)continue;
      const curve=upper?eye.upper:eye.lower;
      const target=liveLidPoint(curve,t,importedRig.worldPoint);
      target[1]+=placement*(upper?1:-1);
      target[2]+=.0013;
      for(const id of vertices){
        const at=id*3;
        for(let axis=0;axis<3;axis++){
          const value=target[axis]+(mesh.restPositions[at+axis]-root[axis])*size;
          maxMotion=Math.max(maxMotion,Math.abs(value-mesh.positions[at+axis]));
          mesh.positions[at+axis]=value;
        }
      }
      anchored++;
    }
    mesh.lidRootCount=anchored;
    return maxMotion;
  }
  function alignPeriocularAsset(mesh){
    const sockets=partById.eyes?.positions,head=groomingHead();
    if(!sockets||!head)return 0;
    let largest=0;
    const brow=mesh.catalog.category==='Eyebrows';
    if(!brow&&importedRig.eyelids?.left&&importedRig.eyelids?.right)return anchorLashesToLids(mesh,importedRig.eyelids);
    for(const side of ['left','right']){
      const source=sideBounds(mesh.positions,side),eye=sideBounds(sockets,side);
      if(!source||!eye)continue;
      const sourceSize=boundsSize(source),eyeSize=boundsSize(eye);
      const uniform=clamp(eyeSize[0]*(brow?1.14:.99)/sourceSize[0],.68,1.45)
        *(brow?1+(bodySettings.browSize||0)*.014:1);
      const targetY=brow?eye.max[1]-.008:eye.center[1]+eyeSize[1]*.03;
      const sourceFront=(source.max[2]-source.center[2])*uniform+source.center[2];
      const spacing=brow?(side==='left'?-1:1)*(bodySettings.browSpacing||0)*.00115:0;
      const translation=[eye.center[0]-source.center[0]+spacing,targetY-source.center[1],eye.max[2]+(brow?.013:.006)-sourceFront];
      const points=[];
      for(let at=0;at<mesh.positions.length;at+=3){
        if((mesh.positions[at]<0?'left':'right')!==side)continue;
        const previous=Array.from(mesh.positions.subarray(at,at+3));
        const point=previous.map((value,axis)=>source.center[axis]+(value-source.center[axis])*uniform+translation[axis]);
        const front=head.depth(point,2,1);
        points.push({at,previous,point,front});
      }
      const offsets=points.filter(({front})=>Number.isFinite(front)).map(({front,point})=>front+.003-point[2]);
      // Match the lash roots to the lid and retain the authored outward curl.
      // Brows have a flatter profile and can follow the skin at each point.
      const seat=brow?0:clamp(percentile(offsets,.63),-.020,.032);
      for(const {at,previous,point,front} of points){
        point[2]+=seat;
        if(Number.isFinite(front))point[2]=front+clamp(point[2]-front,brow?.004:.002,brow?.017:.046);
        mesh.positions.set(point,at);
        largest=Math.max(largest,Math.hypot(...sub(point,previous)));
      }
    }
    return largest;
  }
  function alignEyewearToFace(mesh){
    const eyes=partById.eyes?.positions,ears=bodyPrimitiveBounds('earSkin'),head=partById.head?.positions;if(!eyes||!head)return 0;const eyeBounds=positionBounds(eyes),eyeSize=boundsSize(eyeBounds),source=positionBounds(mesh.positions),sourceSize=boundsSize(source),earWidth=ears?ears.max[0]-ears.min[0]:positionBounds(head).max[0]*2,frontSource=[];
    for(let at=0;at<mesh.positions.length;at+=3)if(mesh.positions[at+2]>source.center[2]&&mesh.positions[at+1]>source.min[1]+sourceSize[1]*.18)frontSource.push(mesh.positions[at],mesh.positions[at+1],mesh.positions[at+2]);
    const lensSource=frontSource.length?positionBounds(frontSource):source,lensWidth=Math.max(.001,lensSource.max[0]-lensSource.min[0]),templeScale=earWidth*.92/sourceSize[0],lensScale=eyeSize[0]*1.26/lensWidth,maxWidthScale=.57/sourceSize[0],uniform=clamp(Math.max(lensScale,templeScale),.08,Math.min(1.32,maxWidthScale)),faceFront=[];
    for(let at=0;at<head.length;at+=3)if(head[at+1]>eyeBounds.min[1]-.05&&head[at+1]<eyeBounds.max[1]+.09&&Math.abs(head[at]-eyeBounds.center[0])<eyeSize[0]*.68)faceFront.push(head[at+2]);
    const targetFront=(faceFront.length?percentile(faceFront,.94):eyeBounds.max[2])+.014,targetBack=(ears?(ears.min[2]+ears.max[2])*.5:positionBounds(head).center[2])-.012,sourceDepth=Math.max(.025,lensSource.max[2]-source.min[2]),depthScale=clamp((targetFront-targetBack)/sourceDepth,.72,2.35),translation=[eyeBounds.center[0]-source.center[0],eyeBounds.center[1]+.008-source.center[1]];let largest=0;
    for(let at=0;at<mesh.positions.length;at+=3){for(let axis=0;axis<2;axis++){const value=source.center[axis]+(mesh.positions[at+axis]-source.center[axis])*uniform+translation[axis];largest=Math.max(largest,Math.abs(value-mesh.positions[at+axis]));mesh.positions[at+axis]=value;}const depth=targetFront-(lensSource.max[2]-mesh.positions[at+2])*depthScale;largest=Math.max(largest,Math.abs(depth-mesh.positions[at+2]));mesh.positions[at+2]=depth;}
    if(mesh.bindSurfaceIndices){const corrections=[];for(let vertex=0;vertex<mesh.positions.length/3;vertex++){const at=vertex*3,anchor=currentSurfaceAnchor(mesh,at),points=[0,1,2].map(corner=>importedRig.worldPoint(mesh.bindSurfaceIndices[at+corner])),frame=outwardAttachmentFrame(points,anchor);if(Math.abs(anchor[0]-eyeBounds.center[0])>eyeSize[0]*.75||anchor[1]<eyeBounds.min[1]-.08||anchor[1]>eyeBounds.max[1]+.12||frame.n[2]<.35)continue;const distance=dot(sub([mesh.positions[at],mesh.positions[at+1],mesh.positions[at+2]],anchor),frame.n);corrections.push((.008-distance)/frame.n[2]);}const forward=clamp(percentile(corrections,.90),0,.065);if(forward){for(let at=2;at<mesh.positions.length;at+=3)mesh.positions[at]+=forward;largest=Math.max(largest,forward);}}
    return largest;
  }
  function currentSurfaceAnchor(mesh,at){const anchor=[0,0,0];for(let corner=0;corner<3;corner++){const point=importedRig.worldPoint(mesh.bindSurfaceIndices[at+corner]),weight=mesh.bindSurfaceWeights[at+corner];for(let axis=0;axis<3;axis++)anchor[axis]+=point[axis]*weight;}return anchor;}
  function fitRigidHatToHead(mesh){
    const headPart=partById.head;if(!headPart?.restPositions||!headPart.positions)return null;
    const neutral=positionBounds(headPart.restPositions),current=positionBounds(headPart.positions),neutralSize=boundsSize(neutral),currentSize=boundsSize(current),hatBounds=positionBounds(mesh.restPositions),hatSize=boundsSize(hatBounds);
    // A hat is a rigid manufactured object. Follow the head with one uniform
    // scale and a translation, preserving the authored crown, brim and any
    // disconnected ribbons instead of pulling each vertex toward the scalp.
    let uniform=clamp(median([currentSize[0]/neutralSize[0],currentSize[1]/neutralSize[1],currentSize[2]/neutralSize[2]]),.78,1.22);
    if(hatRequiresBareScalp(mesh.catalog)){
      const scalpValues=[];for(let at=0;at<headPart.positions.length;at+=3)if(headPart.positions[at+1]>current.max[1]-.58)scalpValues.push(headPart.positions[at],headPart.positions[at+1],headPart.positions[at+2]);if(scalpValues.length){const scalp=boundsSize(positionBounds(scalpValues));uniform=clamp(Math.max(uniform,(scalp[0]+.018)/hatSize[0],(scalp[2]+.018)/hatSize[2]),.78,1.30);}
    }
    const translation=current.center.map((value,axis)=>value-neutral.center[axis]*uniform);let maxMotion=0,invalid=0;
    for(let at=0;at<mesh.restPositions.length;at+=3)for(let axis=0;axis<3;axis++){const value=mesh.restPositions[at+axis]*uniform+translation[axis];mesh.positions[at+axis]=value;maxMotion=Math.max(maxMotion,Math.abs(value-mesh.restPositions[at+axis]));if(!Number.isFinite(value))invalid++;}
    return {maxMotion,invalid:invalid/3,uniform};
  }
  const hatPlacementCalibration={
    hats03_cc_by_elvs_slouchy_beanie1:[0,-.18,.10],hats03_cc_by_elvs_basic_brave_feathers1:[0,-.18,0],hats03_cc_by_elvs_charity_veil1:[0,-.045,.025],hats03_cc_by_culturalibre_cl_bowler_hat:[0,-.075,-.025],hats03_cc_by_culturalibre_cl_don_quixote_hat:[0,-.075,-.04],hats03_cc_by_mindfront_fishing_hat_01:[0,-.10,0],hats03_cc_by_elvs_male_flat_cap1:[0,-.10,.10],hats03_cc_by_elvs_dirty_lil_maid_bonnet:[0,-.10,0],hats03_cc_by_mindfront_patrol_cap:[0,-.04,0],hats03_cc_by_elvs_santa_hat:[0,-.05,0],hats03_cc_by_mindfront_sherpa_hat:[0,.025,0],hats03_cc_by_punkduck_swim_cap:[0,.04,0],hats03_cc_by_elvs_tophat1:[0,-.065,-.025],hats03_cc_by_elvs_male_trilby_hat:[0,-.10,0],hats03_cc_by_elvs_unisex_chef_hat_1:[0,-.13,0],hats03_cc_by_elvs_witchy_hallows_hat1:[0,.095,0],hats03_cc_by_maciekg_wizard_hat:[0,.035,0]
  };
  const hatUniformScale={
    hats03_cc_by_elvs_slouchy_beanie1:.90,
    hats03_cc_by_culturalibre_cl_bowler_hat:.98,
    hats03_cc_by_culturalibre_cl_don_quixote_hat:1.01,
    hats03_cc_by_elvs_santa_hat:.82,
    hats03_cc_by_elvs_tophat1:.94,
    hats03_cc_by_elvs_male_trilby_hat:.94,
    hats03_cc_by_elvs_unisex_chef_hat_1:.82,
    hats03_cc_by_elvs_witchy_hallows_hat1:.90,
    hats03_cc_by_maciekg_wizard_hat:1.01
  };
  const hatYawDegrees={hats03_cc_by_maciekg_wizard_hat:180};
  function cleanAuthoredHatGeometry(mesh){
    if(mesh.hatGeometryCleaned||mesh.id!=='hats03_cc_by_maciekg_wizard_hat')return;
    mesh.hatGeometryCleaned=true;
    const source=mesh.restPositions,kept=[];
    for(let at=0;at<mesh.indices.length;at+=3){
      const a=mesh.indices[at],b=mesh.indices[at+1],c=mesh.indices[at+2];
      if(source[a*3+1]>=2.50&&source[b*3+1]>=2.50&&source[c*3+1]>=2.50)kept.push(a,b,c);
    }
    mesh.indices=new mesh.indices.constructor(kept);
    mesh.count=mesh.indices.length;
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,mesh.ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,mesh.indices,gl.STATIC_DRAW);
  }
  function seatRigidHatOnScalp(mesh){
    const headPart=partById.head,head=headPart&&positionBounds(headPart.positions);if(!head)return 0;const yaw=(hatYawDegrees[mesh.id]||0)*RAD,cos=Math.cos(yaw),sin=Math.sin(yaw),scale=hatUniformScale[mesh.id]||1;if(yaw||scale!==1)for(let at=0;at<mesh.positions.length;at+=3){const dx=mesh.positions[at]-head.center[0],dz=mesh.positions[at+2]-head.center[2];mesh.positions[at]=head.center[0]+(dx*cos-dz*sin)*scale;mesh.positions[at+1]=head.center[1]+(mesh.positions[at+1]-head.center[1])*scale;mesh.positions[at+2]=head.center[2]+(dx*sin+dz*cos)*scale;}const cell=.035,bins=new Map(),key=(x,z)=>`${Math.round(x/cell)},${Math.round(z/cell)}`;
    // Register the hat's lowest crown-facing surface to the actual scalp
    // height field. This is independent of MakeHuman proxy indices, which are
    // inconsistent across several community hats and previously made one hat
    // float while pulling another through the forehead.
    for(let at=0;at<headPart.positions.length;at+=3){const x=headPart.positions[at],y=headPart.positions[at+1],z=headPart.positions[at+2];if(y<head.max[1]-.48)continue;const id=key(x,z),prior=bins.get(id);if(prior===undefined||y>prior)bins.set(id,y);}
    const gaps=[];for(let at=0;at<mesh.positions.length;at+=3){const x=mesh.positions[at],y=mesh.positions[at+1],z=mesh.positions[at+2];if(y<head.max[1]-.46)continue;const cx=Math.round(x/cell),cz=Math.round(z/cell);let scalp=-Infinity;for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++){const value=bins.get(`${cx+dx},${cz+dz}`);if(value!==undefined)scalp=Math.max(scalp,value);}if(Number.isFinite(scalp))gaps.push(y-scalp);}
    if(gaps.length<8)return 0;const before=positionBounds(mesh.positions),height=before.max[1]-before.min[1],width=before.max[0]-before.min[0],wideBrim=width>height*1.35,contactGap=percentile(gaps,.06),desired=.008,foreheadFloor=head.max[1]-(wideBrim ? .37 : .31);let correction=clamp(desired-contactGap,-.24,.24);if(height<.68)correction=Math.max(correction,foreheadFloor-before.min[1]);correction=clamp(correction,-.24,.24);const authored=hatPlacementCalibration[mesh.id]||[0,0,0];for(let at=0;at<mesh.positions.length;at+=3){mesh.positions[at]+=authored[0];mesh.positions[at+1]+=correction+authored[1];mesh.positions[at+2]+=authored[2];}mesh.hatPlacementCalibration=[...authored];mesh.hatUniformScale=scale;mesh.hatYawDegrees=hatYawDegrees[mesh.id]||0;return Math.max(Math.abs(correction),...authored.map(Math.abs),Math.abs(1-scale));
  }
  let groomingHeadGeometry;
  function groomingHead(){
    const part=partById.head;
    if(!part?.positions.length)return null;
    if(groomingHeadGeometry?.part===part&&groomingHeadGeometry.revision===appearanceFitRevision)return groomingHeadGeometry;
    const bounds=positionBounds(part.positions);
    const cell=.055;
    const grids=[0,1,2].map(axis=>({axis,u:(axis+1)%3,v:(axis+2)%3,cells:new Map()}));
    const key=(x,y)=>x+','+y;
    for(let offset=0;offset<part.indices.length;offset+=3){
      const ids=part.indices.subarray(offset,offset+3);
      if(importedRig.primitiveKind?.(part.sourceIndices[ids[0]])==='earSkin')continue;
      const triangle=Array.from(ids,id=>Array.from(part.positions.subarray(id*3,id*3+3)));
      for(const {u,v,cells} of grids){
        const xs=triangle.map(point=>Math.floor(point[u]/cell)),ys=triangle.map(point=>Math.floor(point[v]/cell));
        for(let x=Math.min(...xs);x<=Math.max(...xs);x++)for(let y=Math.min(...ys);y<=Math.max(...ys);y++){
          const id=key(x,y);
          if(!cells.has(id))cells.set(id,[]);
          cells.get(id).push(triangle);
        }
      }
    }
    function depth(point,axis,side){
      const {u,v,cells}=grids[axis];
      const candidates=cells.get(key(Math.floor(point[u]/cell),Math.floor(point[v]/cell)));
      let outer=-Infinity;
      for(const [a,b,c] of candidates||[]){
        const bu=b[u]-a[u],bv=b[v]-a[v],cu=c[u]-a[u],cv=c[v]-a[v];
        const area=bu*cv-bv*cu;
        if(Math.abs(area)<1e-10)continue;
        const x=point[u]-a[u],y=point[v]-a[v],first=(x*cv-y*cu)/area,second=(bu*y-bv*x)/area;
        if(first< -1e-6||second< -1e-6||first+second>1.000001)continue;
        outer=Math.max(outer,side*(a[axis]+first*(b[axis]-a[axis])+second*(c[axis]-a[axis])));
      }
      return outer*side;
    }
    groomingHeadGeometry={part,revision:appearanceFitRevision,bounds,depth};
    return groomingHeadGeometry;
  }
  const scalpFitByStyle={
    hair02_ccby_elvs_short_side_do: {width:.96,crown:.85,depth:.87,drop:.02,napeDepth:1.04,hairline:.11},
    hair01_cc0_faydaen_hair_1: {width:.94,crown:.84,depth:.86,drop:.005},
    hair02_ccby_elvs_maxwell_hair: {width:.95,crown:.77,depth:.89,drop:.022,hairline:.10},
    hair01_cc0_elvs_reverse_french_braid_bun: {width:.96,crown:.88,depth:.87,drop:.025,hairline:.175},
    hair02_ccby_elvs_witchy_lil_bob: {width:.93,crown:.88,depth:.79,drop:.015,napeDepth:1.02,hairline:.17}
  };
  function registerHairstyleCap(mesh,bounds,fit){
    const height=bounds.max[1]-bounds.min[1],earLevel=bounds.max[1]-height*.56;
    const [centerX,,centerZ]=bounds.center,headDepth=bounds.max[2]-bounds.min[2];
    let motion=0;
    for(let at=0;at<mesh.positions.length;at+=3){
      const x=mesh.positions[at],y=mesh.positions[at+1],z=mesh.positions[at+2];
      // Correct the cap around the head while retaining the free ends of the style.
      const grip=step01(earLevel-height*.26,earLevel,y);
      const dx=(x-centerX)*(fit.width-1)*grip;
      const dy=Math.max(0,y-earLevel)*(fit.crown-1)-height*fit.drop;
      // Keep layered cards clear at the back when the front overhang moves in.
      const rear=1-step01(centerZ-headDepth*.25,centerZ,z);
      const depth=fit.depth+((fit.napeDepth??fit.depth)-fit.depth)*rear;
      const dz=(z-centerZ)*(depth-1)*grip;
      mesh.positions[at]+=dx;
      mesh.positions[at+1]+=dy;
      mesh.positions[at+2]+=dz;
      motion=Math.max(motion,Math.hypot(dx,dy,dz));
    }
    return motion;
  }
  function seatFrontHairline(mesh,bounds,inset){
    const height=bounds.max[1]-bounds.min[1],headDepth=bounds.max[2]-bounds.min[2];
    const centerZ=bounds.center[2],crown=bounds.max[1];
    let largest=0;
    for(let at=0;at<mesh.positions.length;at+=3){
      const y=mesh.positions[at+1],z=mesh.positions[at+2],level=(crown-y)/height;
      // Apply one continuous inset across overlapping cards. Snapping each
      // vertex to a separate depth ray kinks strands near the temples.
      const band=step01(-.06,.22,level)*(1-step01(.47,.68,level));
      const front=step01(centerZ,centerZ+headDepth*.48,z);
      const shift=headDepth*inset*band*front;
      mesh.positions[at+2]-=shift;
      largest=Math.max(largest,shift);
    }
    return largest;
  }
  function fitAuthoredHair(mesh,proxyBound){
    const head=groomingHead();
    if(!head)return 0;
    const {bounds}=head,crown=bounds.max[1];
    let vertical=0;
    if(proxyBound){
      regularizeProxyDeformation(mesh,2,.52);
      const map=baseVertexMap(),distances=[];
      for(let vertex=0;vertex<mesh.positions.length/3;vertex++){
        const at=vertex*3,weights=meshBindingWeights(mesh,at);
        let y=0;
        for(let corner=0;corner<3;corner++)y+=weights[corner]*importedRig.worldPoint(map[mesh.bindIndices[at+corner]])[1];
        if(y>crown-.39)distances.push(mesh.positions[at+1]-y);
      }
      if(distances.length)vertical=clamp(.015-percentile(distances,.10),-.17,.23);
    }else{
      const authored=positionBounds(mesh.restPositions),ratio=clamp((crown-bounds.min[1])/.93,.66,1.40);
      for(let at=0;at<mesh.positions.length;at+=3){
        mesh.positions[at]=bounds.center[0]+mesh.restPositions[at]*ratio;
        mesh.positions[at+1]=crown+.075+(mesh.restPositions[at+1]-authored.max[1])*ratio;
        mesh.positions[at+2]=bounds.center[2]+(mesh.restPositions[at+2]-authored.center[2])*ratio;
      }
    }
    const source=positionBounds(mesh.positions);
    const liftLimit=crown-(crown-bounds.min[1])*.60;
    // The lower edge of a cropped style still needs to touch the scalp.
    // Use this limit for lifted exports without flattening the crown or bun.
    if(source.min[1]+vertical>liftLimit)vertical-=Math.min(.32,source.min[1]+vertical-liftLimit);
    const reverseBraid=mesh.id==='hair01_cc0_elvs_reverse_french_braid_bun';
    if(reverseBraid&&source.min[1]>liftLimit){
      // This mesh's proxy vertically compresses the braid into its bun.
      // Recover the authored shape and register its crown directly.
      const authored=positionBounds(mesh.restPositions);
      const height=clamp((crown-bounds.min[1])/.93,.80,1.22);
      for(let at=0;at<mesh.positions.length;at+=3){
        mesh.positions[at]=bounds.center[0]+mesh.restPositions[at]*height;
        mesh.positions[at+1]=crown+.075+(mesh.restPositions[at+1]-authored.max[1])*height;
        mesh.positions[at+2]=bounds.center[2]+(mesh.restPositions[at+2]-authored.center[2])*height;
      }
    }else{
      for(let at=1;at<mesh.positions.length;at+=3)mesh.positions[at]+=vertical;
    }
    if(mesh.id==='hair02_ccby_elvs_inverted_curly_bob'){
      const mouth=bodyPrimitiveBounds('mouth');
      if(mouth){
        const halfWidth=boundsSize(mouth)[0]*.63;
        for(let at=0;at<mesh.positions.length;at+=3){
          const x=mesh.positions[at]-mouth.center[0],y=mesh.positions[at+1];
          if(mesh.positions[at+2]<mouth.min[2]-.10)continue;
          const weight=step01(mouth.min[1]-.14,mouth.min[1]-.025,y)
            *(1-step01(mouth.max[1]+.015,mouth.max[1]+.16,y));
          const spread=Math.max(0,halfWidth-Math.abs(x))*weight*.78;
          mesh.positions[at]+=(Math.sign(mesh.restPositions[at])||1)*spread;
        }
      }
    }
    const fit=scalpFitByStyle[mesh.id];
    const capMotion=fit?registerHairstyleCap(mesh,bounds,fit):0;
    const hairlineMotion=fit?.hairline?seatFrontHairline(mesh,bounds,fit.hairline):0;
    return Math.max(Math.abs(vertical),capMotion,hairlineMotion,seatHairOnScalp(mesh,head));
  }
  function scalpCorrection(point,head,clearance){
    const {bounds,depth}=head;
    if(point.some((value,axis)=>value<bounds.min[axis]-clearance||value>bounds.max[axis]+clearance))return [0,0,0];
    const direction=normal(sub(point,bounds.center));
    let distance=0;
    for(let pass=0;pass<3;pass++){
      const sample=add(point,scale(direction,distance));
      let nearest=Infinity;
      for(const axis of [0,1,2]){
        if(Math.abs(direction[axis])<.20||axis===1&&direction[axis]<0)continue;
        const side=Math.sign(direction[axis]);
        const gap=(depth(sample,axis,side)-sample[axis])*side+clearance;
        nearest=Math.min(nearest,gap/Math.abs(direction[axis]));
      }
      if(nearest<=.001||!Number.isFinite(nearest))break;
      distance+=nearest;
    }
    return scale(direction,Math.min(distance,.19));
  }
  function seatHairOnScalp(mesh,head){
    let largest=0,adjusted=0;
    const clearance=.013;
    for(let at=0;at<mesh.positions.length;at+=3){
      const point=Array.from(mesh.positions.subarray(at,at+3));
      const correction=scalpCorrection(point,head,clearance),distance=Math.hypot(...correction);
      if(distance<=.001)continue;
      mesh.positions.set(add(point,correction),at);
      adjusted++;largest=Math.max(largest,distance);
    }
    // A wide hair card can pass through the scalp between exterior corners.
    // Correct its interior with a small shared movement of the original points.
    const extra=new Float32Array(mesh.positions.length);
    for(let offset=0;offset<mesh.indices.length;offset+=3){
      const triangle=mesh.indices.subarray(offset,offset+3);
      const centre=[0,0,0];
      for(const vertex of triangle)for(let axis=0;axis<3;axis++)centre[axis]+=mesh.positions[vertex*3+axis]/3;
      const correction=scalpCorrection(centre,head,clearance*.67),distance=Math.hypot(...correction);
      if(distance<.004||distance>.15)continue;
      for(const vertex of triangle)for(let axis=0;axis<3;axis++){
        const at=vertex*3+axis;
        if(Math.abs(correction[axis])>Math.abs(extra[at]))extra[at]=correction[axis]*.82;
      }
      largest=Math.max(largest,distance);
    }
    for(let at=0;at<mesh.positions.length;at++)mesh.positions[at]+=extra[at];
    mesh.fitStats.scalpContactVertices=adjusted;
    return largest;
  }
  function enforceSurfaceClearance(mesh,minDistance,maxCorrection,accept=()=>true){
    if(!mesh.bindSurfaceIndices)return 0;let largest=0;
    for(let vertex=0;vertex<mesh.positions.length/3;vertex++){const at=vertex*3,anchor=currentSurfaceAnchor(mesh,at);if(!accept(anchor))continue;const points=[0,1,2].map(corner=>importedRig.worldPoint(mesh.bindSurfaceIndices[at+corner])),frame=boundAttachmentFrame(mesh,at,points,anchor),position=[mesh.positions[at],mesh.positions[at+1],mesh.positions[at+2]],distance=dot(sub(position,anchor),frame.n),correction=clamp(minDistance-distance,0,maxCorrection);if(!correction)continue;for(let axis=0;axis<3;axis++)mesh.positions[at+axis]+=frame.n[axis]*correction;largest=Math.max(largest,correction);}
    return largest;
  }
  function seatFacialHair(mesh){
    const head=groomingHead(),mouth=bodyPrimitiveBounds('mouth');
    if(!head||!mouth)return 0;
    const moustache=/moustache/.test(mesh.id),chin=(head.bounds.min[1]+mouth.min[1])*.5;
    let lift=0,largest=0,adjusted=0;
    const shortMoustache=moustache&&!/dali/.test(mesh.id),source=shortMoustache?positionBounds(mesh.positions):null;
    const lipLine=mouth.max[1]+.005;
    const height=source?boundsSize(source)[1]:0;
    const lipFit=source?clamp(source.max[1]-lipLine+.014,.044,.085)/height:1;
    if(moustache&&!shortMoustache){
      const centre=[];
      const width=boundsSize(mouth)[0];
      for(let at=0;at<mesh.positions.length;at+=3){
        if(Math.abs(mesh.positions[at]-mouth.center[0])<width*.31)centre.push(mesh.positions[at+1]);
      }
      if(centre.length)lift=clamp(lipLine-percentile(centre,.18),-.035,.115);
    }
    for(let at=0;at<mesh.positions.length;at+=3){
      const beforeY=mesh.positions[at+1];
      mesh.positions[at+1]=source?lipLine+(beforeY-source.min[1])*lipFit:beforeY+lift;
      largest=Math.max(largest,Math.abs(mesh.positions[at+1]-beforeY));
      const point=Array.from(mesh.positions.subarray(at,at+3));
      if(!moustache&&point[1]<chin)continue;
      const front=head.depth(point,2,1);
      if(!Number.isFinite(front))continue;
      const gap=point[2]-front;
      const beardTip=step01(chin,mouth.min[1],point[1]);
      const maximum=moustache ? .075 : .042+.055*(1-beardTip);
      const fitted=front+clamp(gap,.008,maximum);
      mesh.positions[at+2]=fitted;
      if(Math.abs(fitted-point[2])>.002)adjusted++;
      largest=Math.max(largest,Math.abs(lift),Math.abs(fitted-point[2]));
    }
    mesh.fitStats.faceContactVertices=adjusted;
    return largest;
  }
  function alignShoesToFeet(mesh){
    let largest=0;
    for(const side of ['left','right']){
      const foot=partById[side+'_foot'];if(!foot)continue;const footBounds=positionBounds(foot.positions),indices=[],sign=side==='left'?-1:1;
      for(let at=0;at<mesh.positions.length;at+=3)if((mesh.restPositions[at]||mesh.positions[at])*sign>=0)indices.push(at);
      if(!indices.length)continue;const values=[];for(const at of indices)values.push(mesh.positions[at],mesh.positions[at+1],mesh.positions[at+2]);const allBounds=positionBounds(values),height=allBounds.max[1]-allBounds.min[1],contactLimit=allBounds.min[1]+Math.min(.36,Math.max(.18,height*.34)),contactIndices=indices.filter(at=>mesh.positions[at+1]<=contactLimit),contactValues=[];for(const at of (contactIndices.length>8?contactIndices:indices))contactValues.push(mesh.positions[at],mesh.positions[at+1],mesh.positions[at+2]);const shoeBounds=positionBounds(contactValues),shoeWidth=Math.max(.001,shoeBounds.max[0]-shoeBounds.min[0]),shoeDepth=Math.max(.001,shoeBounds.max[2]-shoeBounds.min[2]),boot=height>.65,footWidth=footBounds.max[0]-footBounds.min[0],footDepth=footBounds.max[2]-footBounds.min[2],widthAllowance=boot?.068:.056,scaleX=clamp((footWidth+widthAllowance)/shoeWidth,.78,1.38),scaleZ=clamp((footDepth+.105)/shoeDepth,.78,1.40),targetY=footBounds.min[1]-.071,moveY=clamp(targetY-shoeBounds.min[1],-.32,.26),targetX=footBounds.center[0],targetZ=footBounds.center[2]+.008;
      // Register from the footbed/toe portion only. Using the complete boot
      // bounds lets a wide shaft drag the toe box sideways and is the reason
      // otherwise valid tall boots were misaligned.
      for(const at of indices){const weight=1-step01(-3.04,-2.36,mesh.restPositions[at+1]);
        const x=targetX+(mesh.positions[at]-shoeBounds.center[0])*scaleX,z=targetZ+(mesh.positions[at+2]-shoeBounds.center[2])*scaleZ;
        const soleWeight=1-step01(.05,.31,mesh.positions[at+1]-shoeBounds.min[1]);
        const delta=[(x-mesh.positions[at])*weight,moveY*soleWeight,(z-mesh.positions[at+2])*weight];
        for(let axis=0;axis<3;axis++){mesh.positions[at+axis]+=delta[axis];largest=Math.max(largest,Math.abs(delta[axis]));}}
    }
    return largest;
  }
  function alignGlovesToHands(mesh){
    let largest=0;
    for(const side of ['left','right']){
      const limb=partById[side+'_forearm'];if(!limb)continue;const limbBounds=positionBounds(limb.positions),sign=side==='left'?-1:1,targetValues=[],indices=[];
      const distal=side==='left'?limbBounds.max[0]-(limbBounds.max[0]-limbBounds.min[0])*.52:limbBounds.min[0]+(limbBounds.max[0]-limbBounds.min[0])*.52;
      for(let at=0;at<limb.positions.length;at+=3)if(side==='left'?limb.positions[at]<distal:limb.positions[at]>distal)targetValues.push(limb.positions[at],limb.positions[at+1],limb.positions[at+2]);
      for(let at=0;at<mesh.positions.length;at+=3)if((mesh.restPositions[at]||mesh.positions[at])*sign>=0)indices.push(at);
      if(!indices.length||targetValues.length<9)continue;const sourceValues=[];for(const at of indices)sourceValues.push(mesh.positions[at],mesh.positions[at+1],mesh.positions[at+2]);const source=positionBounds(sourceValues),target=positionBounds(targetValues),sourceSize=boundsSize(source),targetSize=boundsSize(target),scales=targetSize.map((value,axis)=>clamp((value+(axis===0?.20:.16))/sourceSize[axis],.82,1.70)),targetCenter=[target.center[0]-sign*.08,target.center[1],target.center[2]];
      for(const at of indices)for(let axis=0;axis<3;axis++){const value=targetCenter[axis]+(mesh.positions[at+axis]-source.center[axis])*scales[axis];largest=Math.max(largest,Math.abs(value-mesh.positions[at+axis]));mesh.positions[at+axis]=value;}
    }
    return largest;
  }
  function fitLowerLegLayer(mesh){
    if(!['Bottoms','Underlayers','Shoes'].includes(mesh.catalog?.category))return 0;const name=`${mesh.id} ${mesh.catalog?.name||''}`;if(mesh.catalog.category==='Underlayers'&&!/sock|stocking|pantyhose|leg.warmer/i.test(name))return 0;let largest=0;
    if(mesh.catalog.category==='Bottoms'&&Math.max(Math.abs(pose.leftHip||0),Math.abs(pose.rightHip||0),Math.abs(pose.leftKnee||0),Math.abs(pose.rightKnee||0))>5)return 0;
    for(const side of ['left','right']){const calf=partById[side+'_calf'];if(!calf)continue;const target=positionBounds(calf.positions),sign=side==='left'?-1:1,indices=[];for(let at=0;at<mesh.positions.length;at+=3)if((mesh.restPositions[at]||mesh.positions[at])*sign>=0&&mesh.positions[at+1]>target.min[1]-.18&&mesh.positions[at+1]<target.max[1]+.18)indices.push(at);if(indices.length<9)continue;const values=[];for(const at of indices)values.push(mesh.positions[at],mesh.positions[at+1],mesh.positions[at+2]);const source=positionBounds(values),sourceSize=boundsSize(source),targetSize=boundsSize(target),scaleX=clamp((targetSize[0]+.07)/sourceSize[0],1,1.34),scaleZ=clamp((targetSize[2]+.07)/sourceSize[2],1,1.34);
      for(const at of indices){const x=target.center[0]+(mesh.positions[at]-source.center[0])*scaleX,z=target.center[2]+(mesh.positions[at+2]-source.center[2])*scaleZ;largest=Math.max(largest,Math.abs(x-mesh.positions[at]),Math.abs(z-mesh.positions[at+2]));mesh.positions[at]=x;mesh.positions[at+2]=z;}}
    return largest;
  }
  function poseBottomsPoint(point){
    const side=point[0]<0?'left':'right',sign=point[0]<0?-1:1,hip=[sign*.42,-.30,0],knee=[sign*.42,-1.54,.06],hipWeight=step01(.16,-.52,point[1])*step01(.02,.28,Math.abs(point[0])),kneeWeight=step01(-1.28,-1.86,point[1]);
    const kneeBent=spinX(point,knee,(pose[side+'Knee']||0)*RAD),legLocal=blendPoint(point,kneeBent,kneeWeight),hipMoved=spinZ(legLocal,hip,sign*(pose[side+'Hip']||0)*RAD);
    return blendPoint(point,hipMoved,hipWeight);
  }
  function bodyPrimitiveBounds(kind){const values=[];for(let vertex=0;vertex<(importedRig?.vertexCount||0);vertex++)if(importedRig.primitiveKind?.(vertex)===kind)values.push(...importedRig.worldPoint(vertex));return values.length?positionBounds(values):null;}
  function transformAppearancePoint(id, point) {
    let p=point.slice(), x=p[0], y=p[1], z=p[2], side=x<0?-1:1, ax=Math.abs(x), isShirt=id.startsWith('shirt_');
    const female=bodySettings.modelType==='female',base=female?{chest:91,waist:74,shoulders:39}:{chest:96,waist:82,shoulders:44},safe=(value,baseline,strength=.64,maximum=1.19)=>clamp(1+(((Number(value)||baseline)/baseline)-1)*strength,.84,maximum);
    if(isShirt){
      const chest=safe(bodySettings.chestCm,base.chest,.68,1.22),waist=safe(bodySettings.waistCm,base.waist,.45,1.14),shoulders=safe(bodySettings.shoulderCm,base.shoulders,.62,1.18),chestW=step01(.72,1.12,y)*(1-step01(2.10,2.42,y)),waistW=step01(.10,.42,y)*(1-step01(.92,1.30,y)),shoulderW=step01(1.36,1.72,y)*(1-step01(2.35,2.66,y));
      p[0]*=1+(chest-1)*chestW+(waist-1)*waistW;p[2]*=1+(chest-1)*chestW*.84+(waist-1)*waistW*.16;p[0]+=side*(shoulders-1)*.56*shoulderW;
      if(female){
        const volume=Number(bodySettings.breastSize);
        const value=Number.isFinite(volume)?volume:50;
        const amount=value<50?clamp((value-50)/50,-1,0):clamp((value-50)/250,0,1.4);
        const offsets=breastVolumeOffset(x,y,z,amount);
        for(let axis=0;axis<3;axis++)p[axis]+=offsets[axis];
      }else{
        const amount=clamp(((finiteNumber(bodySettings.pecSize,50))-50)/170,-.30,1.18),large=Math.max(0,amount),dx=x-side*.34,dy=y-1.68,dz=z-.18,front=step01(-.16,.015,z),outerGate=1-step01(.75,.97,ax),cleft=step01(.018,.066,ax),width=.46+.030*large,height=.36+.020*large,depth=.32+.020*large,field=Math.exp(-Math.pow(dx/width,2)-Math.pow(dy/height,2)-Math.pow(dz/depth,2))*front*outerGate*cleft,plate=amount*field;p[0]+=dx*plate*.38+side*Math.max(0,plate)*.035;p[1]+=dy*plate*.14;p[2]+=dz*plate*.22+plate*(.62+.20*large);
      }
      const sleeve=step01(.54,.94,ax)*step01(.55,1.10,y),shoulder=[side*.86,2.29,0],sideName=side<0?'left':'right';
      let posed=spinX(p,shoulder,-(pose[sideName+'ShoulderForward']||0)*RAD*.72);posed=spinZ(posed,shoulder,side*(pose[sideName+'Shoulder']||0)*RAD*.48);
      const twist=(pose[sideName+'ArmTwist']||0)*RAD*.34,ct=Math.cos(twist),st=Math.sin(twist),dy=p[1]-shoulder[1],dz=p[2]-shoulder[2],twisted=[p[0],shoulder[1]+ct*dy-st*dz,shoulder[2]+st*dy+ct*dz];
      posed=blendPoint(posed,twisted,Math.min(.38,sleeve*.38));p=blendPoint(p,posed,sleeve);
    }
    const heightScale=clamp((Number(bodySettings.heightCm)||178)/178,.78,1.22);p[1]=(p[1]+3.41)*heightScale-3.41;return p;
  }
  function makeHumanProxyCompatibility(mesh){
    if(mesh.proxyCompatibilityRig===importedRig&&mesh.proxyCompatibility)return mesh.proxyCompatibility;
    const map=baseVertexMap();if(!importedRig?.neutralPoint||!map||!mesh.bindIndices||!mesh.bindWeights||!mesh.bindOffsets)return {ok:false,median:Infinity,p95:Infinity,max:Infinity,invalid:mesh.restPositions.length/3};
    const pointAt=baseVertex=>{const mapped=map[baseVertex];return mapped===undefined?null:importedRig.neutralPoint(mapped);},scales=meshProxyScales(mesh,map,index=>importedRig.neutralPoint(index)),errors=[];let invalid=0;
    for(let vertex=0;vertex<mesh.restPositions.length/3;vertex++){const at=vertex*3,weights=meshBindingWeights(mesh,at),anchor=[0,0,0];let valid=true;for(let corner=0;corner<3;corner++){const point=pointAt(mesh.bindIndices[at+corner]);if(!point){valid=false;break;}for(let axis=0;axis<3;axis++)anchor[axis]+=point[axis]*weights[corner];}if(!valid){invalid++;continue;}const dx=anchor[0]+mesh.bindOffsets[at]*scales[0]-mesh.restPositions[at],dy=anchor[1]+mesh.bindOffsets[at+1]*scales[1]-mesh.restPositions[at+1],dz=anchor[2]+mesh.bindOffsets[at+2]*scales[2]-mesh.restPositions[at+2];errors.push(Math.hypot(dx,dy,dz));}
    const result={ok:!invalid&&median(errors)<.19&&percentile(errors,.95)<.26&&(errors.length?Math.max(...errors):Infinity)<.30,median:median([...errors]),p95:percentile([...errors],.95),max:errors.length?Math.max(...errors):Infinity,invalid};mesh.proxyCompatibilityRig=importedRig;mesh.proxyCompatibility=result;return result;
  }
  function updateMakeHumanBoundAsset(mesh){
    // Use the asset's authored MakeHuman proxy equation whenever it exists.
    // This preserves shoe soles, boot shafts and glove finger topology; the
    // former nearest-surface/AABB fallback distorted those disconnected forms.
    if(rigidHeadCategories.has(mesh.catalog?.category))return false;
    // The current trouser proxies are the source of the large waist, thigh and
    // ankle tears: coincident authored vertices carry incompatible proxy
    // anchors.  The older topology-preserving body-displacement path below
    // keeps the actual garment surface connected, so route only Bottoms back
    // through that path instead of layering another corrective shell on top.
    if(mesh.catalog?.category==='Bottoms')return false;
    // The compatibility score measures the neutral distance between the
    // garment and this particular body export.  It is useful diagnostics, but
    // rejecting a valid MakeHuman proxy on that score sends trousers through
    // a nearest-surface fallback that tears their crotch and inseams.  When a
    // supplied proxy is complete, keep it as the deformation source of truth.
    const compatibility=null;
    const map=baseVertexMap();if(!importedRig?.worldPoint||!map||!mesh.bindIndices||!mesh.bindWeights||!mesh.bindOffsets)return false;
    const pointAt=baseVertex=>{const mapped=map[baseVertex];return mapped===undefined?null:importedRig.worldPoint(mapped);},scales=meshProxyScales(mesh,map,index=>importedRig.worldPoint(index));
    let invalid=0,maxMotion=0,maxOffset=0;
    for(let vertex=0;vertex<mesh.restPositions.length/3;vertex++){
      const at=vertex*3,weights=meshBindingWeights(mesh,at),anchor=[0,0,0];let valid=true;
      for(let corner=0;corner<3;corner++){const point=pointAt(mesh.bindIndices[at+corner]);if(!point){valid=false;break;}for(let axis=0;axis<3;axis++)anchor[axis]+=point[axis]*weights[corner];}
      if(!valid){invalid++;continue;}
      for(let axis=0;axis<3;axis++){const offset=mesh.bindOffsets[at+axis]*scales[axis],value=anchor[axis]+offset;mesh.positions[at+axis]=value;maxOffset=Math.max(maxOffset,Math.abs(offset));maxMotion=Math.max(maxMotion,Math.abs(value-mesh.restPositions[at+axis]));if(!Number.isFinite(value))invalid++;}
    }
    mesh.fitStats={bound:true,deformationMode:'MakeHuman proxy binding',maxMotion,maxOffset,maxClearanceCorrection:0,invalidVertices:invalid,sourceError:null,proxyCompatibility:compatibility};return true;
  }
  function regularizeProxyDeformation(mesh,passes=2,strength=.45,weightForVertex=()=>1){
    const neutral=mesh.restPositions;if(!mesh.vertexNeighbours){const neighbours=Array.from({length:mesh.positions.length/3},()=>new Set());for(let at=0;at<mesh.indices.length;at+=3){const a=mesh.indices[at],b=mesh.indices[at+1],c=mesh.indices[at+2];neighbours[a].add(b).add(c);neighbours[b].add(a).add(c);neighbours[c].add(a).add(b);}mesh.vertexNeighbours=neighbours.map(set=>[...set]);}
    let field=new Float32Array(mesh.positions.length);for(let at=0;at<field.length;at++)field[at]=mesh.positions[at]-neutral[at];
    for(let pass=0;pass<passes;pass++){const next=field.slice();for(let vertex=0;vertex<mesh.vertexNeighbours.length;vertex++){const neighbours=mesh.vertexNeighbours[vertex],weight=weightForVertex(vertex);if(neighbours.length<2||!weight)continue;const at=vertex*3;for(let axis=0;axis<3;axis++){let average=0;for(const other of neighbours)average+=field[other*3+axis];average/=neighbours.length;next[at+axis]=field[at+axis]+(average-field[at+axis])*strength*weight;}}field=next;}
    let largest=0;for(let at=0;at<mesh.positions.length;at++){const value=neutral[at]+field[at];largest=Math.max(largest,Math.abs(value-mesh.positions[at]));mesh.positions[at]=value;}return largest;
  }
  function assetSeamGroups(mesh){
    if(!mesh.seamGroups){const groups=new Map();for(let at=0;at<mesh.restPositions.length;at+=3){const key=`${Math.round(mesh.restPositions[at]*1e5)},${Math.round(mesh.restPositions[at+1]*1e5)},${Math.round(mesh.restPositions[at+2]*1e5)}`;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(at);}mesh.seamGroups=[...groups.values()].filter(group=>group.length>1);}
    return mesh.seamGroups;
  }
  function weldCoincidentAssetSeams(mesh){
    // Share coincident positions while preserving UV splits for texturing.
    const groups=assetSeamGroups(mesh);
    let largest=0;for(const group of groups){const mean=[0,0,0];for(const at of group)for(let axis=0;axis<3;axis++)mean[axis]+=mesh.positions[at+axis]/group.length;for(const at of group)for(let axis=0;axis<3;axis++){largest=Math.max(largest,Math.abs(mean[axis]-mesh.positions[at+axis]));mesh.positions[at+axis]=mean[axis];}}
    if(mesh.fitStats){mesh.fitStats.weldedSeams=mesh.seamGroups.length;mesh.fitStats.maxSeamCorrection=largest;}return largest;
  }
  function meshTopologyComponents(mesh){
    if(mesh.topologyComponents)return mesh.topologyComponents;const neighbours=Array.from({length:mesh.positions.length/3},()=>[]);for(let at=0;at<mesh.indices.length;at+=3){const ids=[mesh.indices[at],mesh.indices[at+1],mesh.indices[at+2]];for(let i=0;i<3;i++)for(let j=i+1;j<3;j++){neighbours[ids[i]].push(ids[j]);neighbours[ids[j]].push(ids[i]);}}const seen=new Uint8Array(neighbours.length),components=[];for(let start=0;start<neighbours.length;start++){if(seen[start])continue;const stack=[start],component=[];seen[start]=1;while(stack.length){const vertex=stack.pop();component.push(vertex);for(const other of neighbours[vertex])if(!seen[other]){seen[other]=1;stack.push(other);}}if(component.length>=3)components.push(component);}return mesh.topologyComponents=components;
  }
  function detailComponentFrame(vertices,pointAt,basis=null){
    const origin=[0,0,0];for(const vertex of vertices){const point=pointAt(vertex);for(let axis=0;axis<3;axis++)origin[axis]+=point[axis]/vertices.length;}
    if(!basis){let first=vertices[0],firstDistance=-1;for(const vertex of vertices){const distance=Math.hypot(...sub(pointAt(vertex),origin));if(distance>firstDistance){first=vertex;firstDistance=distance;}}let second=first,secondDistance=-1;for(const vertex of vertices){const distance=Math.hypot(...sub(pointAt(vertex),pointAt(first)));if(distance>secondDistance){second=vertex;secondDistance=distance;}}const primary=normal(sub(pointAt(second),pointAt(first)));let third=first,thirdDistance=-1;for(const vertex of vertices){const delta=sub(pointAt(vertex),origin),perpendicular=sub(delta,scale(primary,dot(delta,primary))),distance=Math.hypot(...perpendicular);if(distance>thirdDistance){third=vertex;thirdDistance=distance;}}basis=[first,second,third];}
    const primary=normal(sub(pointAt(basis[1]),pointAt(basis[0]))),thirdDelta=sub(pointAt(basis[2]),origin),secondary=normal(sub(thirdDelta,scale(primary,dot(thirdDelta,primary)))),tertiary=normal(cross(primary,secondary)),axes=[primary,secondary,tertiary],min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
    for(const vertex of vertices){const delta=sub(pointAt(vertex),origin);for(let axis=0;axis<3;axis++){const value=dot(delta,axes[axis]);min[axis]=Math.min(min[axis],value);max[axis]=Math.max(max[axis],value);}}
    return {origin,axes,extent:max.map((value,axis)=>Math.max(1e-6,value-min[axis])),basis};
  }
  function anatomicalPartFrame(id){
    const part=partById[id];if(!part?.restPositions||!part.positions)return null;const vertices=Array.from({length:part.restPositions.length/3},(_,index)=>index),neutral=detailComponentFrame(vertices,index=>{const at=index*3;return [part.restPositions[at],part.restPositions[at+1],part.restPositions[at+2]];}),current=detailComponentFrame(vertices,index=>{const at=index*3;return [part.positions[at],part.positions[at+1],part.positions[at+2]];},neutral.basis);return {neutral,current,scale:current.extent.map((value,axis)=>clamp(value/neutral.extent[axis],.72,1.38))};
  }
  function pointThroughAnatomicalFrame(point,frame){
    if(!frame)return point.slice();const local=frame.neutral.axes.map(axis=>dot(sub(point,frame.neutral.origin),axis)),result=frame.current.origin.slice();for(let localAxis=0;localAxis<3;localAxis++)for(let axis=0;axis<3;axis++)result[axis]+=frame.current.axes[localAxis][axis]*local[localAxis]*frame.scale[localAxis];return result;
  }
  function pointThroughRigidAnatomicalFrame(point,frame){
    if(!frame)return point.slice();const uniform=clamp(median(frame.scale.slice()),.78,1.24),local=frame.neutral.axes.map(axis=>dot(sub(point,frame.neutral.origin),axis)),result=frame.current.origin.slice();for(let localAxis=0;localAxis<3;localAxis++)for(let axis=0;axis<3;axis++)result[axis]+=frame.current.axes[localAxis][axis]*local[localAxis]*uniform;return result;
  }
  function fitRigidBodyAccessory(mesh,partId,rigid=false){
    const frame=anatomicalPartFrame(partId);if(!frame)return 0;let largest=0;for(let at=0;at<mesh.restPositions.length;at+=3){const source=[mesh.restPositions[at],mesh.restPositions[at+1],mesh.restPositions[at+2]],point=rigid?pointThroughRigidAnatomicalFrame(source,frame):pointThroughAnatomicalFrame(source,frame);for(let axis=0;axis<3;axis++){largest=Math.max(largest,Math.abs(point[axis]-mesh.restPositions[at+axis]));mesh.positions[at+axis]=point[axis];}}return largest;
  }
  function fitPairedRigidAccessory(mesh,partName){
    const frames={left:anatomicalPartFrame(`left_${partName}`),right:anatomicalPartFrame(`right_${partName}`)};let largest=0;for(let at=0;at<mesh.restPositions.length;at+=3){const side=mesh.restPositions[at]<0?'left':'right',point=pointThroughRigidAnatomicalFrame([mesh.restPositions[at],mesh.restPositions[at+1],mesh.restPositions[at+2]],frames[side]);for(let axis=0;axis<3;axis++){largest=Math.max(largest,Math.abs(point[axis]-mesh.restPositions[at+axis]));mesh.positions[at+axis]=point[axis];}}return largest;
  }
  function fitContinuousLimbLayer(mesh,kind){
    const lower=kind==='lower',frames={};for(const side of ['left','right'])frames[side]=lower?{distal:anatomicalPartFrame(`${side}_foot`),middle:anatomicalPartFrame(`${side}_calf`),proximal:anatomicalPartFrame(`${side}_thigh`)}:{distal:anatomicalPartFrame(`${side}_hand`),middle:anatomicalPartFrame(`${side}_forearm`),proximal:anatomicalPartFrame(`${side}_upper_arm`)};
    let largest=0;for(let at=0;at<mesh.restPositions.length;at+=3){const rest=[mesh.restPositions[at],mesh.restPositions[at+1],mesh.restPositions[at+2]],side=rest[0]<0?'left':'right',frame=frames[side];if(!frame.distal||!frame.middle||!frame.proximal)continue;const distal=pointThroughAnatomicalFrame(rest,frame.distal),middle=pointThroughAnatomicalFrame(rest,frame.middle),proximal=pointThroughAnatomicalFrame(rest,frame.proximal);let point;if(lower){const footWeight=step01(-2.94,-3.14,rest[1]),thighWeight=step01(-1.68,-1.40,rest[1]);point=blendPoint(blendPoint(middle,distal,footWeight),proximal,thighWeight);}else{const distance=Math.abs(rest[0]),handWeight=step01(1.43,1.66,distance),upperWeight=step01(1.12,.88,distance);point=blendPoint(blendPoint(middle,distal,handWeight),proximal,upperWeight);}for(let axis=0;axis<3;axis++){largest=Math.max(largest,Math.abs(point[axis]-mesh.positions[at+axis]));mesh.positions[at+axis]=point[axis];}}
    return largest;
  }
  function hosierySurfaceBindings(mesh) {
    if(mesh.hosieryBindings?.rig===importedRig)return mesh.hosieryBindings.vertices;
    const spread=(points,axis,coord,halfWidth)=>{
      const section=points.filter(point=>Math.abs(point[axis]-coord)<halfWidth);
      return positionBounds((section.length>5?section:points).flat());
    };
    const vertices=[],positions=mesh.restPositions,normalAt=ensureDecalSpatial()?.vertexNormals;
    for(const side of ['left','right']){
      const sign=side==='left'?-1:1,source=[],body=[],foot=[],sourceFoot=[];
      for(let at=0;at<positions.length;at+=3){
        if(positions[at]*sign<0)continue;
        const point=Array.from(positions.subarray(at,at+3));
        source.push(point);
        if(point[1]<-2.95)sourceFoot.push(point);
      }
      for(const id of ['foot','calf','thigh']){
        const part=partById[side+'_'+id];
        for(let at=0;at<(part?.restPositions.length||0);at+=3){
          const point=Array.from(part.restPositions.subarray(at,at+3));
          if(id==='foot')foot.push(point);
          body.push(point);
        }
      }
      if(!source.length||!foot.length)continue;
      const shoeBounds=positionBounds(sourceFoot.flat()),footBounds=positionBounds(foot.flat());
      const deltaHeight=footBounds.min[1]-shoeBounds.min[1];
      const range=(values,min,max)=>min+clamp(values,0,1)*(max-min);
      const cache=new Map();
      for(let at=0;at<positions.length;at+=3){
        if(positions[at]*sign<0)continue;
        const point=Array.from(positions.subarray(at,at+3)),[x,y,z]=point;
        const footWeight=1-step01(-3.13,-2.91,y);
        const key=Math.round(y/.035);
        if(!cache.has(key)){
          const height=key*.035,adjusted=height+deltaHeight*(1-step01(-3.02,-1.80,height));
          cache.set(key,[spread(source,1,height,.12),spread(body,1,adjusted,.095)]);
        }
        const [from,to]=cache.get(key);
        const phase=(value,min,max)=>(value-min)/Math.max(.001,max-min);
        const legPoint=[range(phase(x,from.min[0],from.max[0]),to.min[0],to.max[0]),
          y+deltaHeight*(1-step01(-3.02,-1.80,y)),
          range(phase(z,from.min[2],from.max[2]),to.min[2],to.max[2])];
        const footZ=range(phase(z,shoeBounds.min[2],shoeBounds.max[2]),footBounds.min[2],footBounds.max[2]);
        const shoeSection=spread(sourceFoot,2,z,.085),footSection=spread(foot,2,footZ,.060);
        const footPoint=[range(phase(x,shoeSection.min[0],shoeSection.max[0]),footSection.min[0],footSection.max[0]),
          range(phase(y,shoeSection.min[1],shoeSection.max[1]),footSection.min[1],footSection.max[1]),footZ];
        const guide=blendPoint(legPoint,footPoint,footWeight);
        const attachment=importedRig.surfaceAttachment(guide);
        if(!attachment)continue;
        const normal=normalAt&&attachment.ids.reduce((value,id,corner)=>{
          for(let axis=0;axis<3;axis++)value[axis]+=normalAt[id*3+axis]*attachment.weights[corner];
          return value;
        },[0,0,0]);
        vertices[at/3]={...attachment,normal,clearance:.039+.019*footWeight};
      }
    }
    mesh.hosieryBindings={rig:importedRig,vertices};
    return vertices;
  }
  function fitHosiery(mesh,weightForHeight=()=>1,extraClearance=0) {
    const bindings=hosierySurfaceBindings(mesh);
    let largest=0;
    for(let vertex=0;vertex<bindings.length;vertex++){
      const binding=bindings[vertex],weight=weightForHeight(mesh.restPositions[vertex*3+1]);
      if(!binding||!weight)continue;
      const posed=binding.ids.map(id=>importedRig.worldPoint(id));
      const center=posed.reduce((mean,point,i)=>add(mean,scale(point,binding.weights[i])),[0,0,0]);
      const neutralFrame=attachmentFrame(binding.ids.map(id=>importedRig.neutralPoint(id))),posedFrame=attachmentFrame(posed);
      const direction=normal(add(add(scale(posedFrame.x,dot(binding.normal,neutralFrame.x)),scale(posedFrame.y,dot(binding.normal,neutralFrame.y))),scale(posedFrame.n,dot(binding.normal,neutralFrame.n))));
      const at=vertex*3,position=blendPoint(mesh.positions.subarray(at,at+3),add(center,scale(direction,binding.clearance+extraClearance)),weight);
      largest=Math.max(largest,Math.hypot(...sub(position,mesh.positions.subarray(at,at+3))));
      mesh.positions.set(position,at);
    }
    return largest;
  }

  function fitFittedSleeve(mesh,closeFit=true) {
    if(!mesh.sleeveBindings||mesh.sleeveBindings.rig!==importedRig){
      const vertices=[],positions=mesh.restPositions,normalAt=ensureDecalSpatial()?.vertexNormals;
      for(const side of ['left','right']){
        const sign=side==='left'?-1:1,body=[],source=[];
        for(const suffix of ['upper_arm','forearm','hand']){
          const part=partById[side+'_'+suffix];
          for(let at=0;at<(part?.restPositions.length||0);at+=3)body.push(Array.from(part.restPositions.subarray(at,at+3)));
        }
        for(let at=0;at<positions.length;at+=3){
          if(positions[at]*sign>=.70)source.push(Array.from(positions.subarray(at,at+3)));
        }
        if(!body.length||!source.length)continue;
        const sections=new Map(),sample=(points,x,window)=>{
          const inSection=points.filter(point=>Math.abs(point[0]-x)<window);
          return positionBounds((inSection.length>5?inSection:points).flat());
        };
        for(let at=0;at<positions.length;at+=3){
          const x=positions[at],weight=closeFit?step01(.72,.96,x*sign):step01(1.13,1.37,x*sign)*.68;
          if(!weight)continue;
          const key=Math.round(x/.032);
          if(!sections.has(key))sections.set(key,[sample(source,key*.032,.11),sample(body,key*.032,.09)]);
          const [original,target]=sections.get(key);
          const y=positions[at+1];
          if(y<target.min[1]-.24||y>target.max[1]+.24)continue;
          const guide=[x,0,0];
          for(let axis=1;axis<3;axis++){
            const phase=clamp((positions[at+axis]-original.min[axis])/Math.max(.001,original.max[axis]-original.min[axis]),0,1);
            guide[axis]=target.min[axis]+phase*(target.max[axis]-target.min[axis]);
          }
          const anchor=importedRig.surfaceAttachment(guide);
          if(!anchor)continue;
          const normal=anchor.ids.reduce((value,id,corner)=>{
            for(let axis=0;axis<3;axis++)value[axis]+=normalAt[id*3+axis]*anchor.weights[corner];
            return value;
          },[0,0,0]);
          vertices[at/3]={anchor,normal,weight};
        }
      }
      mesh.sleeveBindings={rig:importedRig,vertices};
    }
    let largest=0;
    for(let vertex=0;vertex<mesh.sleeveBindings.vertices.length;vertex++){
      const binding=mesh.sleeveBindings.vertices[vertex];
      if(!binding)continue;
      const {anchor,normal:restNormal,weight}=binding,posed=anchor.ids.map(id=>importedRig.worldPoint(id));
      const center=posed.reduce((mean,point,i)=>add(mean,scale(point,anchor.weights[i])),[0,0,0]);
      const restFrame=attachmentFrame(anchor.ids.map(id=>importedRig.neutralPoint(id))),currentFrame=attachmentFrame(posed);
      const direction=normal(add(add(scale(currentFrame.x,dot(restNormal,restFrame.x)),scale(currentFrame.y,dot(restNormal,restFrame.y))),scale(currentFrame.n,dot(restNormal,restFrame.n))));
      const position=add(center,scale(direction,.052)),at=vertex*3;
      for(let axis=0;axis<3;axis++){
        const change=(position[axis]-mesh.positions[at+axis])*weight;
        largest=Math.max(largest,Math.abs(change));
        mesh.positions[at+axis]+=change;
      }
    }
    return largest;
  }

  function reserveSweaterElbowRoom(mesh) {
    for(let at=0;at<mesh.positions.length;at+=3){
      const x=mesh.restPositions[at],y=mesh.restPositions[at+1],ax=Math.abs(x);
      const aboveHem=step01(.84,1.30,y);
      const elbow=step01(.79,.99,ax)*(1-step01(1.43,1.75,ax))*aboveHem;
      const z=mesh.restPositions[at+2];
      const chest=step01(-.23,-.04,z)*step01(1.28,1.56,y)*(1-step01(1.91,2.18,y))
        *step01(.10,.25,ax)*(1-step01(.57,.74,ax));
      mesh.positions[at+2]+=.018*chest;
      if(elbow<=0)continue;
      const direction=sleeveOutward(mesh.positions.subarray(at,at+3),x<0?'left':'right');
      if(!direction)continue;
      for(let axis=0;axis<3;axis++)mesh.positions[at+axis]+=direction[axis]*elbow*.083;
    }
  }

  function fitGeometryBoundGlove(mesh){
    // Rebuild the attachment from the glove's own neutral-space geometry.
    // Imported proxy indices in several community gloves point across the
    // wrist or at torso vertices; nearest anatomical surface attachments keep
    // every panel on the correct hand/forearm while preserving its topology.
    mesh.bindRig=null;mesh.bindSurfaceIndices=null;if(!prepareSurfaceBindings(mesh))return fitAuthoredExtremity(mesh);let largest=0,invalid=0;
    for(let vertex=0;vertex<mesh.restPositions.length/3;vertex++){const at=vertex*3,anchor=currentSurfaceAnchor(mesh,at),neutral=[mesh.bindNeutralAnchors[at],mesh.bindNeutralAnchors[at+1],mesh.bindNeutralAnchors[at+2]],motion=sub(anchor,neutral),position=[mesh.restPositions[at]+motion[0],mesh.restPositions[at+1]+motion[1],mesh.restPositions[at+2]+motion[2]],points=[0,1,2].map(corner=>importedRig.worldPoint(mesh.bindSurfaceIndices[at+corner])),frame=outwardAttachmentFrame(points,anchor),distance=dot(sub(position,anchor),frame.n),correction=clamp(appearanceClearance('Gloves')-distance,0,.12);for(let axis=0;axis<3;axis++){const value=position[axis]+frame.n[axis]*correction;largest=Math.max(largest,Math.abs(value-mesh.positions[at+axis]));mesh.positions[at+axis]=value;if(!Number.isFinite(value))invalid++;}}
    largest=Math.max(largest,fitCloseFittingLimbEnvelope(mesh));mesh.fitStats={bound:true,deformationMode:'geometry-derived hand and forearm surface attachment + anatomical glove envelope',maxMotion:largest,maxOffset:0,maxClearanceCorrection:largest,invalidVertices:invalid/3,sourceError:mesh.bindSourceError};return largest;
  }
  function expandPairedRigidAccessory(mesh,partName,amount){
    let largest=0;for(const side of ['left','right']){const sign=side==='left'?-1:1,frame=anatomicalPartFrame(`${side}_${partName}`);if(!frame)continue;const selected=[];for(let at=0;at<mesh.positions.length;at+=3)if((mesh.restPositions[at]<0?-1:1)===sign)selected.push(mesh.positions[at],mesh.positions[at+1],mesh.positions[at+2]);if(!selected.length)continue;const center=positionBounds(selected).center,axis=frame.current.axes[0];for(let at=0;at<mesh.positions.length;at+=3){if((mesh.restPositions[at]<0?-1:1)!==sign)continue;const delta=sub([mesh.positions[at],mesh.positions[at+1],mesh.positions[at+2]],center),longitudinal=scale(axis,dot(delta,axis)),radial=sub(delta,longitudinal),next=add(add(center,longitudinal),scale(radial,1+amount));for(let world=0;world<3;world++){largest=Math.max(largest,Math.abs(next[world]-mesh.positions[at+world]));mesh.positions[at+world]=next[world];}}}return largest;
  }
  function shiftRigidAccessory(mesh,delta){let largest=0;for(let at=0;at<mesh.positions.length;at+=3)for(let axis=0;axis<3;axis++){mesh.positions[at+axis]+=delta[axis];largest=Math.max(largest,Math.abs(delta[axis]));}return largest;}
  function installGeneratedAccessoryGeometry(mesh,geometry){
    mesh.positions=new Float32Array(geometry.positions);mesh.restPositions=mesh.positions.slice();mesh.normals=new Float32Array(geometry.normals);mesh.uvs=new Float32Array(geometry.uvs);mesh.indices=geometry.positions.length/3>65535?new Uint32Array(geometry.indices):new Uint16Array(geometry.indices);mesh.count=mesh.indices.length;mesh.indexType=mesh.indices instanceof Uint32Array?gl.UNSIGNED_INT:gl.UNSIGNED_SHORT;mesh.generatedAccessoryGeometry=true;mesh.textureReady=false;gl.bindBuffer(gl.ARRAY_BUFFER,mesh.ub);gl.bufferData(gl.ARRAY_BUFFER,mesh.uvs,gl.STATIC_DRAW);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,mesh.ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,mesh.indices,gl.STATIC_DRAW);
  }
  function closedBandGeometry(center,axis,outward,radius,width,thickness,face=null){
    axis=normal(axis);outward=normal(sub(outward,scale(axis,dot(outward,axis))));const tangent=normal(cross(axis,outward)),positions=[],normals=[],uvs=[],indices=[],segments=40,inner=Math.max(.006,radius-thickness*.5),outer=radius+thickness*.5;
    const point=(along,radial,angle)=>{const direction=add(scale(outward,Math.cos(angle)),scale(tangent,Math.sin(angle)));return add(add(center,scale(axis,along)),scale(direction,radial));};
    const quad=(a,b,c,d,normalHint=null)=>{const start=positions.length/3,n=normalHint?normal(normalHint):normal(cross(sub(b,a),sub(d,a)));positions.push(...a,...b,...c,...d);for(let index=0;index<4;index++)normals.push(...n);uvs.push(0,0,1,0,1,1,0,1);indices.push(start,start+1,start+2,start,start+2,start+3);};
    for(let segment=0;segment<segments;segment++){const a=segment/segments*Math.PI*2,b=(segment+1)/segments*Math.PI*2,directionA=add(scale(outward,Math.cos(a)),scale(tangent,Math.sin(a))),directionB=add(scale(outward,Math.cos(b)),scale(tangent,Math.sin(b)));quad(point(-width*.5,outer,a),point(-width*.5,outer,b),point(width*.5,outer,b),point(width*.5,outer,a),add(directionA,directionB));quad(point(width*.5,inner,a),point(width*.5,inner,b),point(-width*.5,inner,b),point(-width*.5,inner,a),scale(add(directionA,directionB),-1));quad(point(width*.5,outer,a),point(width*.5,outer,b),point(width*.5,inner,b),point(width*.5,inner,a),axis);quad(point(-width*.5,inner,a),point(-width*.5,inner,b),point(-width*.5,outer,b),point(-width*.5,outer,a),scale(axis,-1));}
    if(face){const faceCenter=add(center,scale(outward,outer+face.depth*.5)),halfAxis=face.length*.5,halfTangent=face.width*.5,halfDepth=face.depth*.5,corner=(longitudinal,lateral,depth)=>add(add(add(faceCenter,scale(axis,longitudinal)),scale(tangent,lateral)),scale(outward,depth));const p=[corner(-halfAxis,-halfTangent,-halfDepth),corner(halfAxis,-halfTangent,-halfDepth),corner(halfAxis,halfTangent,-halfDepth),corner(-halfAxis,halfTangent,-halfDepth),corner(-halfAxis,-halfTangent,halfDepth),corner(halfAxis,-halfTangent,halfDepth),corner(halfAxis,halfTangent,halfDepth),corner(-halfAxis,halfTangent,halfDepth)];quad(p[4],p[5],p[6],p[7],outward);quad(p[1],p[0],p[3],p[2],scale(outward,-1));quad(p[0],p[1],p[5],p[4],scale(tangent,-1));quad(p[2],p[3],p[7],p[6],tangent);quad(p[1],p[2],p[6],p[5],axis);quad(p[3],p[0],p[4],p[7],scale(axis,-1));}
    return {positions,normals,uvs,indices};
  }
  function authoredBandFrame(mesh,side){
    const frames=mesh.authoredBandFrames??=new Map();
    if(frames.has(side))return frames.get(side);
    const source=mesh.restPositions,vertices=[],unique=new Map();
    for(let vertex=0;vertex<source.length/3;vertex++){
      const at=vertex*3;
      if(side&&(source[at]<0?'left':'right')!==side)continue;
      vertices.push(vertex);
      const point=Array.from(source.subarray(at,at+3));
      unique.set(point.join(','),point);
    }
    const points=[...unique.values()];
    if(points.length<3)return null;
    const origin=points.reduce((sum,point)=>add(sum,scale(point,1/points.length)),[0,0,0]);
    const deltas=points.map(point=>sub(point,origin));
    const covariance=[0,1,2].map(row=>[0,1,2].map(col=>deltas.reduce((sum,d)=>sum+d[row]*d[col],0)));
    const trace=covariance[0][0]+covariance[1][1]+covariance[2][2];
    // The thin direction of the authored hoop is its axis. It is rarely a
    // world axis, even when the asset looks circular in an orthographic view.
    const multiplier=covariance.map((row,i)=>row.map((value,j)=>(i===j?trace:0)-value));
    const candidates=[[1,0,0],[0,1,0],[0,0,1]].map(start=>{
      let axis=start;
      for(let iteration=0;iteration<36;iteration++)axis=normal(multiplier.map(row=>dot(row,axis)));
      return axis;
    });
    let axis=candidates.reduce((best,candidate)=>dot(candidate,covariance.map(row=>dot(row,candidate)))<dot(best,covariance.map(row=>dot(row,best)))?candidate:best);
    if(dot(axis,[origin[0]<0?-1:1,-1,.6])<0)axis=scale(axis,-1);
    const outward=transverseReference(axis),tangent=normal(cross(axis,outward));
    const local=deltas.map(delta=>[dot(delta,axis),dot(delta,outward),dot(delta,tangent)]);
    const center=[0,1,2].map(component=>{
      const values=local.map(point=>point[component]);
      return (percentile(values,.04)+percentile(values,.96))*.5;
    });
    const radii=local.map(point=>Math.hypot(point[1]-center[1],point[2]-center[2]));
    const opening=Math.max(.0001,percentile(radii,mesh.catalog?.category==='Rings'?.15:.12));
    const frame={vertices,origin,axis,outward,tangent,center,opening};
    frames.set(side,frame);
    return frame;
  }
  function transverseReference(axis){
    const direction=Math.abs(axis[2])<.95?[0,0,1]:[0,1,0];
    return normal(sub(direction,scale(axis,dot(direction,axis))));
  }
  function fitAuthoredBandToLandmark(mesh,landmark,minimumRadius,side=null){
    const frame=authoredBandFrame(mesh,side);
    if(!frame)return 0;
    const {center,axis}=landmark,outward=transverseReference(axis),tangent=normal(cross(axis,outward));
    const uniform=clamp(minimumRadius/frame.opening,.22,14);
    let largest=0;
    for(const vertex of frame.vertices){
      const at=vertex*3,delta=sub(mesh.restPositions.subarray(at,at+3),frame.origin);
      const along=(dot(delta,frame.axis)-frame.center[0])*uniform;
      const out=(dot(delta,frame.outward)-frame.center[1])*uniform;
      const across=(dot(delta,frame.tangent)-frame.center[2])*uniform;
      for(let i=0;i<3;i++){
        const point=center[i]+axis[i]*along+outward[i]*out+tangent[i]*across;
        largest=Math.max(largest,Math.abs(point-mesh.positions[at+i]));
        mesh.positions[at+i]=point;
      }
    }
    const record={sourceAxis:frame.axis,axis:[...axis],uniform,targetRadius:minimumRadius,sourceRadius:frame.opening,center:[...center]};
    (mesh.accessoryRegistration??=[]).push(record);
    return largest;
  }
  function wristLandmark(side) {
    const forearm=partById[side+'_forearm'],hand=partById[side+'_hand'];
    if(!forearm||!hand)return null;
    const handCenter=positionBounds(hand.positions).center,forearmCenter=positionBounds(forearm.positions).center;
    const wrist=importedRig?.accessoryJoint?.(side,'wrist');
    const base=importedRig?.accessoryJoint?.(side,'lowerarm02')||forearmCenter;
    if(!wrist)return null;
    const axis=normal(sub(wrist,base));
    const center=add(wrist,scale(axis,-.055)),section=[];
    for(const part of [forearm,hand]){
      for(let at=0;at<part.positions.length;at+=3){
        const point=Array.from(part.positions.subarray(at,at+3)),delta=sub(point,center);
        if(Math.abs(dot(delta,axis))<.055)section.push(point);
      }
    }
    if(!section.length)return {center:wrist,axis:normal(sub(handCenter,forearmCenter)),points:[],radius:.09};
    const mean=positionBounds(section.flat()).center;
    const radialCenter=add(center,sub(sub(mean,center),scale(axis,dot(sub(mean,center),axis))));
    const radii=section.map(point=>{const delta=sub(point,radialCenter);return Math.hypot(...sub(delta,scale(axis,dot(delta,axis))));});
    return {center:radialCenter,axis,points:section,radius:clamp(percentile(radii,.94)+.012,.045,.22)};
  }
  function fitStandaloneWatch(mesh) {
    const side=mesh.catalog.placement.slice(6),landmark=wristLandmark(side);
    if(!landmark||!mesh.watchParts)return 0;
    const {center,axis,radius}=landmark;
    let outward=sub([0,0,1],scale(axis,axis[2]));
    if(Math.hypot(...outward)<.1)outward=sub([0,1,0],scale(axis,axis[1]));
    outward=normal(outward);
    const tangent=normal(cross(axis,outward)),source=mesh.restPositions,caseBounds=[],strap=[];
    for(let at=0;at<source.length;at+=3)(mesh.watchParts[at/3]===0?caseBounds:strap).push(...source.subarray(at,at+3));
    const face=positionBounds(caseBounds),band=positionBounds(strap),scaleFactor=radius*3/.115,span=face.max[2]-face.min[2];
    let largest=0;
    for(let at=0;at<source.length;at+=3){
      const along=(source[at]-face.center[0])*scaleFactor;
      const above=(source[at+1]-band.center[1])*scaleFactor;
      const across=(source[at+2]-face.center[2])*scaleFactor;
      let out=radius+above,sideways=across;
      if(mesh.watchParts[at/3]===1){
        const direction=Math.sign(source[at+2]-face.center[2])||1;
        const edge=face.center[2]+direction*span*.41;
        const end=direction>0?band.max[2]:band.min[2];
        const fraction=clamp((source[at+2]-edge)/(end-edge),0,1);
        const firstAngle=Math.min(.76,span*.41*scaleFactor/radius);
        const angle=direction*(firstAngle+(Math.PI-firstAngle)*fraction);
        out=(radius+above)*Math.cos(angle);
        sideways=(radius+above)*Math.sin(angle);
      }
      for(let i=0;i<3;i++){
        const point=center[i]+axis[i]*along+outward[i]*out+tangent[i]*sideways;
        largest=Math.max(largest,Math.abs(point-mesh.positions[at+i]));
        mesh.positions[at+i]=point;
      }
    }
    mesh.accessoryRegistration={targetRadius:radius,center:[...center]};
    return largest;
  }
  function fitRigidWristAccessory(mesh){
    const paired=mesh.id==='jewelry02_cc_by_culturalibre_cl_spiral_bracelets';
    const side=positionBounds(mesh.restPositions).center[0]<0?'left':'right';
    mesh.accessoryRegistration=[];
    let motion=0;
    for(const wrist of paired?['left','right']:[side]){
      const landmark=wristLandmark(wrist);
      if(landmark)motion=Math.max(motion,fitAuthoredBandToLandmark(mesh,landmark,landmark.radius,paired?wrist:null));
    }
    return motion;
  }
  function enforceLimbSurfaceEnvelope(mesh,partIds,clearance=.012,filterByNeutralRegion=false,accept=()=>true){
    let largest=0,adjusted=0;
    for(const partId of partIds){
      const part=partById[partId],frame=anatomicalPartFrame(partId);if(!part?.positions||!frame)continue;const localBody=[],axes=frame.current.axes,origin=frame.current.origin;
      for(let at=0;at<part.positions.length;at+=3){const delta=sub([part.positions[at],part.positions[at+1],part.positions[at+2]],origin);localBody.push(axes.map(direction=>dot(delta,direction)));}
      const longitudinal=localBody.map(point=>point[0]),minLong=Math.min(...longitudinal),maxLong=Math.max(...longitudinal),span=Math.max(.001,maxLong-minLong),binCount=18,bins=Array.from({length:binCount},()=>[]);
      for(const point of localBody){const bin=clamp(Math.round((point[0]-minLong)/span*(binCount-1)),0,binCount-1);bins[bin].push(point[1],point[2]);}
      const profiles=bins.map((values,index)=>{if(values.length<8){values=[];for(let radius=1;radius<4&&values.length<8;radius++)for(const neighbour of [index-radius,index+radius])if(neighbour>=0&&neighbour<binCount)values.push(...bins[neighbour]);}if(values.length<4)return null;const a=[],b=[];for(let at=0;at<values.length;at+=2){a.push(values[at]);b.push(values[at+1]);}const minA=Math.min(...a),maxA=Math.max(...a),minB=Math.min(...b),maxB=Math.max(...b);return {ca:(minA+maxA)*.5,cb:(minB+maxB)*.5,ra:Math.max(.018,(maxA-minA)*.5),rb:Math.max(.018,(maxB-minB)*.5)};});
      const nearest=index=>{for(let radius=0;radius<binCount;radius++)for(const candidate of [index-radius,index+radius])if(candidate>=0&&candidate<binCount&&profiles[candidate])return profiles[candidate];return null;};
      for(let at=0;at<mesh.positions.length;at+=3){if(!accept(mesh.restPositions[at+1]))continue;const side=partId.startsWith('left_')?-1:partId.startsWith('right_')?1:0;if(side&&(mesh.restPositions[at]<0?-1:1)!==side)continue;if(filterByNeutralRegion){const group=rigGroupAt(mesh.restPositions[at],mesh.restPositions[at+1],mesh.restPositions[at+2]),partSide=partId.startsWith('left_')?'left':'right',allowed=group===partId||partId.endsWith('_forearm')&&group===`${partSide}_hand`||partId.endsWith('_upper_arm')&&group===`${partSide}_forearm`;if(!allowed)continue;}const position=[mesh.positions[at],mesh.positions[at+1],mesh.positions[at+2]],delta=sub(position,origin),local=axes.map(direction=>dot(delta,direction));if(local[0]<minLong-.035||local[0]>maxLong+.035)continue;const binPosition=clamp((local[0]-minLong)/span*(binCount-1),0,binCount-1),low=Math.floor(binPosition),high=Math.ceil(binPosition),a=nearest(low),b=nearest(high);if(!a||!b)continue;const t=binPosition-low,profile={ca:a.ca+(b.ca-a.ca)*t,cb:a.cb+(b.cb-a.cb)*t,ra:a.ra+(b.ra-a.ra)*t,rb:a.rb+(b.rb-a.rb)*t},da=local[1]-profile.ca,db=local[2]-profile.cb,radius=Math.hypot(da/profile.ra,db/profile.rb),required=1+clearance/Math.max(.018,Math.min(profile.ra,profile.rb));if(radius>=required||radius<.05)continue;const factor=Math.min(1.65,required/radius),nextLocal=[local[0],profile.ca+da*factor,profile.cb+db*factor],next=origin.slice();for(let frameAxis=0;frameAxis<3;frameAxis++)for(let worldAxis=0;worldAxis<3;worldAxis++)next[worldAxis]+=axes[frameAxis][worldAxis]*nextLocal[frameAxis];for(let worldAxis=0;worldAxis<3;worldAxis++){largest=Math.max(largest,Math.abs(next[worldAxis]-mesh.positions[at+worldAxis]));mesh.positions[at+worldAxis]=next[worldAxis];}adjusted++;}
    }
    if(mesh.fitStats)mesh.fitStats.limbEnvelopeAdjusted=(mesh.fitStats.limbEnvelopeAdjusted||0)+adjusted;return largest;
  }
  function registerAuthoredLimbCrossSections(mesh,partIds,clearance=.012){
    // Each longitudinal sleeve ring receives one uniform radial scale.  This
    // keeps front/back panels and UV seam duplicates together; moving vertices
    // independently along body normals opens the underside of a sleeve.
    let largest=0,adjusted=0;const binCount=20;
    for(const partId of partIds){
      const part=partById[partId],frame=anatomicalPartFrame(partId);if(!part?.positions||!frame)continue;
      const side=partId.startsWith('left_')?'left':'right',sign=side==='left'?-1:1,axes=frame.current.axes,origin=frame.current.origin,
        toLocal=point=>{const delta=sub(point,origin);return axes.map(axis=>dot(delta,axis));},
        fromLocal=local=>{const point=origin.slice();for(let axis=0;axis<3;axis++)for(let world=0;world<3;world++)point[world]+=axes[axis][world]*local[axis];return point;},
        body=[];
      for(let at=0;at<part.positions.length;at+=3)body.push(toLocal([part.positions[at],part.positions[at+1],part.positions[at+2]]));
      const indices=[],source=[];
      for(let at=0;at<mesh.positions.length;at+=3){
        if((mesh.restPositions[at]<0?-1:1)!==sign)continue;
        const anchor=[mesh.bindNeutralAnchors?.[at]??mesh.restPositions[at],mesh.bindNeutralAnchors?.[at+1]??mesh.restPositions[at+1],mesh.bindNeutralAnchors?.[at+2]??mesh.restPositions[at+2]],group=rigGroupAt(...anchor);
        if(group!==partId&&!(partId.endsWith('_forearm')&&group===`${side}_hand`))continue;
        indices.push(at);source.push(toLocal([mesh.positions[at],mesh.positions[at+1],mesh.positions[at+2]]));
      }
      if(indices.length<8)continue;
      const limits=points=>{const values=points.map(point=>point[0]);return {min:Math.min(...values),max:Math.max(...values),span:Math.max(.001,Math.max(...values)-Math.min(...values))};},bodyLimits=limits(body),sourceLimits=limits(source),
        makeBins=(points,range)=>{const bins=Array.from({length:binCount},()=>[]);for(const point of points)bins[clamp(Math.round((point[0]-range.min)/range.span*(binCount-1)),0,binCount-1)].push(point);return bins;},
        profile=values=>{if(values.length<3)return null;const a=values.map(point=>point[1]),b=values.map(point=>point[2]),minA=Math.min(...a),maxA=Math.max(...a),minB=Math.min(...b),maxB=Math.max(...b);return {ca:(minA+maxA)*.5,cb:(minB+maxB)*.5,ra:Math.max(.008,(maxA-minA)*.5),rb:Math.max(.008,(maxB-minB)*.5)};},
        bodyProfiles=makeBins(body,bodyLimits).map(profile),sourceProfiles=makeBins(source,sourceLimits).map(profile),
        nearest=(profiles,index)=>{for(let radius=0;radius<binCount;radius++)for(const candidate of [index-radius,index+radius])if(candidate>=0&&candidate<binCount&&profiles[candidate])return profiles[candidate];return null;},
        sample=(profiles,position)=>{const low=Math.floor(position),high=Math.ceil(position),a=nearest(profiles,low),b=nearest(profiles,high);if(!a||!b)return a||b;const t=position-low;return {ca:a.ca+(b.ca-a.ca)*t,cb:a.cb+(b.cb-a.cb)*t,ra:a.ra+(b.ra-a.ra)*t,rb:a.rb+(b.rb-a.rb)*t};};
      for(let index=0;index<indices.length;index++){
        const at=indices[index],local=source[index],sourcePhase=clamp((local[0]-sourceLimits.min)/sourceLimits.span,0,1),sourcePosition=sourcePhase*(binCount-1),bodyPhase=clamp((local[0]-bodyLimits.min)/bodyLimits.span,0,1),bodyPosition=bodyPhase*(binCount-1),bodyProfile=sample(bodyProfiles,bodyPosition),sourceProfile=sample(sourceProfiles,sourcePosition);if(!bodyProfile||!sourceProfile)continue;
        // The proxy fit already puts both surfaces in the same anatomical
        // frame, so the body section must be sampled at the garment vertex's
        // actual longitudinal coordinate.  Mapping both by their independent
        // extents shifts the wrist opening toward the elbow and leaves the
        // underside of the forearm inside the body.
        const uniform=clamp(Math.max(1,(bodyProfile.ra+clearance)/sourceProfile.ra,(bodyProfile.rb+clearance)/sourceProfile.rb),1,1.32),next=fromLocal([local[0],sourceProfile.ca+clamp(bodyProfile.ca-sourceProfile.ca,-.09,.09)*.70+(local[1]-sourceProfile.ca)*uniform,sourceProfile.cb+clamp(bodyProfile.cb-sourceProfile.cb,-.09,.09)*.70+(local[2]-sourceProfile.cb)*uniform]);
        for(let world=0;world<3;world++){largest=Math.max(largest,Math.abs(next[world]-mesh.positions[at+world]));mesh.positions[at+world]=next[world];}adjusted++;
      }
    }
    if(mesh.fitStats)mesh.fitStats.limbCrossSectionVertices=(mesh.fitStats.limbCrossSectionVertices||0)+adjusted;return largest;
  }
  function registerAuthoredSleeveCuffs(mesh,clearance=.008){
    // Imported garment proxies often split the open cuff at UV/material seams.
    // Register that authored boundary to the live wrist plane, then blend the
    // correction through the final section of the supplied sleeve topology.
    // No triangles are added and no body-coloured backing is rendered.
    if(!mesh.boundaryVertices){const edges=new Map(),add=(a,b)=>{const low=Math.min(a,b),high=Math.max(a,b),key=`${low}:${high}`,entry=edges.get(key);if(entry)entry.count++;else edges.set(key,{a:low,b:high,count:1});};for(let at=0;at<mesh.indices.length;at+=3){const a=mesh.indices[at],b=mesh.indices[at+1],c=mesh.indices[at+2];add(a,b);add(b,c);add(c,a);}const boundary=new Uint8Array(mesh.positions.length/3);for(const edge of edges.values())if(edge.count===1){boundary[edge.a]=1;boundary[edge.b]=1;}mesh.boundaryVertices=boundary;}
    let largest=0,adjusted=0;
    for(const side of ['left','right']){const sign=side==='left'?-1:1,landmark=wristLandmark(side);if(!landmark)continue;const boundary=[];let maxAx=0;for(let vertex=0;vertex<mesh.boundaryVertices.length;vertex++){if(!mesh.boundaryVertices[vertex])continue;const at=vertex*3;if((mesh.restPositions[at]<0?-1:1)!==sign)continue;const ax=Math.abs(mesh.restPositions[at]);if(ax<1.24)continue;maxAx=Math.max(maxAx,ax);boundary.push(vertex);}if(boundary.length<6||maxAx<1.34)continue;const cuff=boundary.filter(vertex=>Math.abs(mesh.restPositions[vertex*3])>=maxAx-.10);if(cuff.length<6)continue;let outward=sub([0,0,1],scale(landmark.axis,dot([0,0,1],landmark.axis)));if(Math.hypot(...outward)<.1)outward=sub([0,1,0],scale(landmark.axis,dot([0,1,0],landmark.axis)));outward=normal(outward);const tangent=normal(cross(landmark.axis,outward)),coordinates=point=>{const delta=sub(point,landmark.center);return [dot(delta,landmark.axis),dot(delta,outward),dot(delta,tangent)];},source=cuff.map(vertex=>{const at=vertex*3;return coordinates([mesh.positions[at],mesh.positions[at+1],mesh.positions[at+2]]);}),target=landmark.points.map(coordinates).filter(point=>Math.abs(point[0])<.075);if(target.length<8)continue;const sourceLong=median(source.map(point=>point[0])),sourceA=median(source.map(point=>point[1])),sourceB=median(source.map(point=>point[2])),targetA=median(target.map(point=>point[1])),targetB=median(target.map(point=>point[2])),sourceRadiusA=Math.max(.006,percentile(source.map(point=>Math.abs(point[1]-sourceA)),.92)),sourceRadiusB=Math.max(.006,percentile(source.map(point=>Math.abs(point[2]-sourceB)),.92)),targetRadiusA=Math.max(.012,percentile(target.map(point=>Math.abs(point[1]-targetA)),.92)+clearance),targetRadiusB=Math.max(.012,percentile(target.map(point=>Math.abs(point[2]-targetB)),.92)+clearance),scaleA=clamp(targetRadiusA/sourceRadiusA,.18,1.45),scaleB=clamp(targetRadiusB/sourceRadiusB,.18,1.45),start=maxAx-.42,end=maxAx-.05;
      for(let at=0;at<mesh.positions.length;at+=3){if((mesh.restPositions[at]<0?-1:1)!==sign)continue;const ax=Math.abs(mesh.restPositions[at]);if(ax<start)continue;const weight=step01(start,end,ax);if(weight<=0)continue;const point=[mesh.positions[at],mesh.positions[at+1],mesh.positions[at+2]],local=coordinates(point),nextLocal=[local[0]-sourceLong*weight,local[1]+(targetA+(local[1]-sourceA)*scaleA-local[1])*weight,local[2]+(targetB+(local[2]-sourceB)*scaleB-local[2])*weight],next=landmark.center.slice();for(let axis=0;axis<3;axis++){next[axis]+=landmark.axis[axis]*nextLocal[0]+outward[axis]*nextLocal[1]+tangent[axis]*nextLocal[2];largest=Math.max(largest,Math.abs(next[axis]-mesh.positions[at+axis]));mesh.positions[at+axis]=next[axis];}adjusted++;}
    }
    if(mesh.fitStats)mesh.fitStats.cuffRegisteredVertices=(mesh.fitStats.cuffRegisteredVertices||0)+adjusted;return largest;
  }
  function expandCloseFittingLayer(mesh,partIds,amount=.04){
    const frames=partIds.map(id=>({id,side:id.startsWith('left_')?-1:id.startsWith('right_')?1:0,frame:anatomicalPartFrame(id)})).filter(item=>item.frame);let largest=0,adjusted=0;
    for(let at=0;at<mesh.positions.length;at+=3){const side=mesh.restPositions[at]<0?-1:1,position=[mesh.positions[at],mesh.positions[at+1],mesh.positions[at+2]];let chosen=null,score=Infinity,local=null;
      for(const item of frames){if(item.side&&item.side!==side)continue;const delta=sub(position,item.frame.current.origin),candidate=item.frame.current.axes.map(axis=>dot(delta,axis)),half=Math.max(.02,item.frame.current.extent[0]*.56);if(Math.abs(candidate[0])>half+.055)continue;const candidateScore=Math.abs(candidate[0])/half+Math.hypot(candidate[1],candidate[2])*.10;if(candidateScore<score){chosen=item;score=candidateScore;local=candidate;}}
      if(!chosen)continue;const half=Math.max(.02,chosen.frame.current.extent[0]*.56),phase=clamp((local[0]+half)/(2*half),0,1),radialScale=1+amount*(.55+.45*Math.sin(Math.PI*phase)),next=chosen.frame.current.origin.slice();local=[local[0],local[1]*radialScale,local[2]*radialScale];for(let frameAxis=0;frameAxis<3;frameAxis++)for(let world=0;world<3;world++)next[world]+=chosen.frame.current.axes[frameAxis][world]*local[frameAxis];for(let world=0;world<3;world++){largest=Math.max(largest,Math.abs(next[world]-mesh.positions[at+world]));mesh.positions[at+world]=next[world];}adjusted++;
    }
    if(mesh.fitStats)mesh.fitStats.radialLayerVertices=(mesh.fitStats.radialLayerVertices||0)+adjusted;return largest;
  }
  function garmentCollisionRegion(mesh,at,regions){
    const anchor=[mesh.bindNeutralAnchors?.[at]??mesh.restPositions[at],mesh.bindNeutralAnchors?.[at+1]??mesh.restPositions[at+1],mesh.bindNeutralAnchors?.[at+2]??mesh.restPositions[at+2]],ax=Math.abs(anchor[0]),y=anchor[1];
    if(regions.includes('arms')&&ax>.50&&ax<2.15&&y>.34&&y<2.48)return true;
    if(regions.includes('torso')&&ax<.86&&y>.18&&y<2.38)return true;
    const group=rigGroupAt(...anchor);
    if(regions.includes('legs')&&/(?:_thigh|_calf|_foot)$/.test(group))return true;
    if(regions.includes('pelvis')&&group==='pelvis')return true;
    return false;
  }
  let garmentSurfaceSpatial=null;
  const garmentSurfaceCell=.13;
  function ensureGarmentSurfaceSpatial(){
    // The bundled skin triangles already have outward winding. A region's
    // bounding-box centre cannot tell the inside of a concave joint or fold.
    if(!importedRig?.surfaceTriangles||!importedRig?.worldPoint)return null;
    if(garmentSurfaceSpatial?.rig===importedRig&&garmentSurfaceSpatial.revision===appearanceFitRevision)return garmentSurfaceSpatial;
    const triangles=importedRig.surfaceTriangles,positions=new Float32Array(importedRig.surfaceVertexCount*3),neutral=new Float32Array(importedRig.surfaceVertexCount*3),cells=new Map(),normals=new Float32Array(triangles.length),regions=new Array(triangles.length/3),regionCenters=new Map(),vertexCells=new Map(),vertexNormals=new Float32Array(importedRig.surfaceVertexCount*3),vertexRegions=new Array(importedRig.surfaceVertexCount),vertexTriangles=Array.from({length:importedRig.surfaceVertexCount},()=>[]),key=(x,y,z)=>`${x},${y},${z}`;
    for(let vertex=0;vertex<importedRig.surfaceVertexCount;vertex++){const point=importedRig.worldPoint(vertex),neutralPoint=importedRig.neutralPoint(vertex),at=vertex*3;positions.set(point,at);neutral.set(neutralPoint,at);vertexRegions[vertex]=rigGroupAt(...neutralPoint);const id=key(Math.floor(point[0]/garmentSurfaceCell),Math.floor(point[1]/garmentSurfaceCell),Math.floor(point[2]/garmentSurfaceCell));if(!vertexCells.has(id))vertexCells.set(id,[]);vertexCells.get(id).push(vertex);}
    for(const [id,part] of Object.entries(partById))if(part?.positions?.length)regionCenters.set(id,positionBounds(part.positions).center);
    for(let at=0;at<triangles.length;at+=3){const ids=[triangles[at],triangles[at+1],triangles[at+2]],points=ids.map(vertex=>[positions[vertex*3],positions[vertex*3+1],positions[vertex*3+2]]),anchor=points[0].map((value,axis)=>(value+points[1][axis]+points[2][axis])/3),neutralAnchor=ids.map(vertex=>[neutral[vertex*3],neutral[vertex*3+1],neutral[vertex*3+2]]).reduce((sum,point)=>sum.map((value,axis)=>value+point[axis]/3),[0,0,0]),region=rigGroupAt(...neutralAnchor),center=regionCenters.get(region),outward=center?sub(anchor,center):[anchor[0],0,anchor[2]];let frame=attachmentFrame(points);if(!importedRig.bundledModel&&dot(frame.n,outward)<0)frame={...frame,y:scale(frame.y,-1),n:scale(frame.n,-1)};normals.set(frame.n,at);regions[at/3]=region;for(const vertex of ids){vertexTriangles[vertex].push(at);for(let axis=0;axis<3;axis++)vertexNormals[vertex*3+axis]+=frame.n[axis];}const low=[0,1,2].map(axis=>Math.floor(Math.min(points[0][axis],points[1][axis],points[2][axis])/garmentSurfaceCell)),high=[0,1,2].map(axis=>Math.floor(Math.max(points[0][axis],points[1][axis],points[2][axis])/garmentSurfaceCell));for(let x=low[0];x<=high[0];x++)for(let y=low[1];y<=high[1];y++)for(let z=low[2];z<=high[2];z++){const id=key(x,y,z);if(!cells.has(id))cells.set(id,[]);cells.get(id).push(at);}}
    for(let vertex=0;vertex<importedRig.surfaceVertexCount;vertex++){const at=vertex*3,n=normal([vertexNormals[at],vertexNormals[at+1],vertexNormals[at+2]]);vertexNormals.set(n,at);}
    return garmentSurfaceSpatial={rig:importedRig,revision:appearanceFitRevision,triangles,positions,normals,regions,cells,vertexCells,vertexNormals,vertexRegions,vertexTriangles};
  }
  function garmentSurfaceAllowedRegions(region){
    if(region==='torso')return new Set(['torso','neck','left_upper_arm','right_upper_arm']);
    if(region==='pelvis')return new Set(['pelvis','torso','left_thigh','right_thigh']);
    const [side,...parts]=region?.split('_')||[],section=parts.join('_');
    const adjacent={
      upper_arm:['forearm'],forearm:['upper_arm','hand'],hand:['forearm'],
      thigh:['calf','pelvis'],calf:['thigh','foot'],foot:['calf']
    };
    return new Set([region,...(adjacent[section]||[]).map(part=>part==='pelvis'?part:side+'_'+part)]);
  }
  function nearestCurrentGarmentVertexSurface(point,sourceRegion){
    const spatial=ensureGarmentSurfaceSpatial();if(!spatial)return null;const base=point.map(value=>Math.floor(value/garmentSurfaceCell)),allowed=garmentSurfaceAllowedRegions(sourceRegion);let best=-1,bestSquared=Infinity;
    search:for(let radius=0;radius<=3;radius++){for(let x=-radius;x<=radius;x++)for(let y=-radius;y<=radius;y++)for(let z=-radius;z<=radius;z++){if(Math.max(Math.abs(x),Math.abs(y),Math.abs(z))!==radius)continue;for(const vertex of spatial.vertexCells.get(`${base[0]+x},${base[1]+y},${base[2]+z}`)||[]){if(sourceRegion&&!allowed.has(spatial.vertexRegions[vertex]))continue;const at=vertex*3,dx=point[0]-spatial.positions[at],dy=point[1]-spatial.positions[at+1],dz=point[2]-spatial.positions[at+2],squared=dx*dx+dy*dy+dz*dz;if(squared<bestSquared){bestSquared=squared;best=vertex;}}}if(best>=0&&radius*garmentSurfaceCell>Math.sqrt(bestSquared)+garmentSurfaceCell*.2)break search;}
    if(best<0)return null;const at=best*3;return {anchor:[spatial.positions[at],spatial.positions[at+1],spatial.positions[at+2]],normal:[spatial.vertexNormals[at],spatial.vertexNormals[at+1],spatial.vertexNormals[at+2]],distance:Math.sqrt(bestSquared)};
  }
  function nearestCurrentGarmentLocalSurface(point,sourceRegion,preferredNormal=null){
    // Use the vertex grid only as a broad phase. The distance and normal must
    // come from an actual body triangle: a nearest-vertex normal is not the
    // signed distance field of a curved breast, shoulder, neck or forearm and
    // was the source of the remaining view-dependent intersections.
    const spatial=ensureGarmentSurfaceSpatial();if(!spatial)return null;const base=point.map(value=>Math.floor(value/garmentSurfaceCell)),allowed=garmentSurfaceAllowedRegions(sourceRegion),candidates=[],seenVertices=new Set(),facing=preferredNormal&&Math.hypot(...preferredNormal)>.2?normal(preferredNormal):null;
    search:for(let radius=0;radius<=4;radius++){
      for(let x=-radius;x<=radius;x++)for(let y=-radius;y<=radius;y++)for(let z=-radius;z<=radius;z++){
        if(Math.max(Math.abs(x),Math.abs(y),Math.abs(z))!==radius)continue;
        for(const vertex of spatial.vertexCells.get(`${base[0]+x},${base[1]+y},${base[2]+z}`)||[]){if(seenVertices.has(vertex)||sourceRegion&&!allowed.has(spatial.vertexRegions[vertex]))continue;seenVertices.add(vertex);const at=vertex*3,dx=point[0]-spatial.positions[at],dy=point[1]-spatial.positions[at+1],dz=point[2]-spatial.positions[at+2];candidates.push({vertex,squared:dx*dx+dy*dy+dz*dz});}
      }
      if(candidates.length>=16){candidates.sort((a,b)=>a.squared-b.squared);const boundary=(radius+1)*garmentSurfaceCell;if(boundary*boundary>candidates[Math.min(15,candidates.length-1)].squared)break search;}
    }
    if(!candidates.length)return null;candidates.sort((a,b)=>a.squared-b.squared);const triangleOffsets=new Set();for(const candidate of candidates.slice(0,16))for(const at of spatial.vertexTriangles[candidate.vertex])if(!sourceRegion||allowed.has(spatial.regions[at/3]))triangleOffsets.add(at);
    let best=null,bestDistance=Infinity,fallback=null,fallbackDistance=Infinity;for(const at of triangleOffsets){const triangleNormal=[spatial.normals[at],spatial.normals[at+1],spatial.normals[at+2]],ids=[spatial.triangles[at],spatial.triangles[at+1],spatial.triangles[at+2]],points=ids.map(vertex=>[spatial.positions[vertex*3],spatial.positions[vertex*3+1],spatial.positions[vertex*3+2]]),candidate=closestTrianglePoint(point,...points),distance=Math.hypot(...sub(point,candidate.point)),record={anchor:candidate.point,normal:triangleNormal,distance};if(distance<fallbackDistance){fallbackDistance=distance;fallback=record;}if(facing&&dot(triangleNormal,facing)<.12)continue;if(distance<bestDistance){bestDistance=distance;best=record;}}
    return best||fallback;
  }
  function nearestCurrentGarmentSurface(point,sourceRegion){
    const spatial=ensureGarmentSurfaceSpatial();if(!spatial)return null;const base=point.map(value=>Math.floor(value/garmentSurfaceCell)),allowed=garmentSurfaceAllowedRegions(sourceRegion),visited=new Set();let best=null,bestDistance=Infinity;
    search:for(let radius=0;radius<=4;radius++){for(let x=-radius;x<=radius;x++)for(let y=-radius;y<=radius;y++)for(let z=-radius;z<=radius;z++){if(Math.max(Math.abs(x),Math.abs(y),Math.abs(z))!==radius)continue;for(const at of spatial.cells.get(`${base[0]+x},${base[1]+y},${base[2]+z}`)||[]){if(visited.has(at)||sourceRegion&&!allowed.has(spatial.regions[at/3]))continue;visited.add(at);const ids=[spatial.triangles[at],spatial.triangles[at+1],spatial.triangles[at+2]],points=ids.map(vertex=>[spatial.positions[vertex*3],spatial.positions[vertex*3+1],spatial.positions[vertex*3+2]]),candidate=closestTrianglePoint(point,...points),distance=Math.hypot(...sub(point,candidate.point));if(distance<bestDistance){bestDistance=distance;best={anchor:candidate.point,normal:[spatial.normals[at],spatial.normals[at+1],spatial.normals[at+2]],distance};}}if(best&&radius*garmentSurfaceCell>bestDistance+garmentSurfaceCell)break search;}}
    return best;
  }
  function resolveGarmentSurfacePenetration(mesh,regions=['arms','torso'],options={}){
    // The MakeHuman proxy remains the deformation source of truth.  This pass
    // solves only the residual collision against the *current* anatomical
    // surface.  It replaces the old elliptical arm shell, which could not
    // represent a wrist, elbow, shoulder or enlarged breast and consequently
    // left alternating sleeve panels inside the body.
    if(!prepareSurfaceBindings(mesh))return 0;
    if(!mesh.vertexNeighbours)regularizeProxyDeformation(mesh,0,0);
    const count=mesh.positions.length/3,eligible=new Uint8Array(count),raw=new Float32Array(count),frames=new Array(count),category=mesh.catalog?.category,name=`${mesh.id} ${mesh.catalog?.name||''}`,underArm=category==='Underlayers'&&/armsleeve/i.test(name),torsoOnly=regions.length===1&&regions[0]==='torso'&&['Tops','Dresses'].includes(category),defaultClearance=underArm?.028:category==='Underlayers'?.009:category==='Bottoms'?.020:category==='Dresses'?.019:.017,clearance=Number.isFinite(options.clearance)?options.clearance:defaultClearance,defaultMaximum=torsoOnly?.42:underArm?.18:.24,maxCorrection=Number.isFinite(options.maxCorrection)?options.maxCorrection:defaultMaximum,smoothingPasses=Number.isFinite(options.smoothingPasses)?options.smoothingPasses:3;
    // Treat coincident UV/material copies as one topological vertex while the
    // displacement field is smoothed.  Without this adjacency a sleeve can
    // separate at a supplied panel seam even though every source triangle is
    // still present.
    if(!mesh.seamGroups)weldCoincidentAssetSeams(mesh);
    if(!mesh.seamPeerLists){mesh.seamPeerLists=Array.from({length:count},()=>[]);for(const group of mesh.seamGroups||[])for(const at of group){const vertex=at/3;for(const otherAt of group)if(otherAt!==at)mesh.seamPeerLists[vertex].push(otherAt/3);}}
    let minimumBefore=Infinity,penetratingBefore=0;
    for(let vertex=0;vertex<count;vertex++){
      const at=vertex*3;if(!garmentCollisionRegion(mesh,at,regions))continue;const position=[mesh.positions[at],mesh.positions[at+1],mesh.positions[at+2]],neutralAnchor=[mesh.bindNeutralAnchors?.[at]??mesh.restPositions[at],mesh.bindNeutralAnchors?.[at+1]??mesh.restPositions[at+1],mesh.bindNeutralAnchors?.[at+2]??mesh.restPositions[at+2]],sourceRegion=rigGroupAt(...neutralAnchor),projection=nearestCurrentGarmentSurface(position,sourceRegion);if(!projection)continue;const distance=dot(sub(position,projection.anchor),projection.normal);eligible[vertex]=1;frames[vertex]={anchor:projection.anchor,normal:projection.normal,distance,sourceRegion};minimumBefore=Math.min(minimumBefore,distance);if(distance<clearance){raw[vertex]=clamp(clearance-distance,0,maxCorrection);penetratingBefore++;}
    }
    // A collision correction must remain continuous across UV/material seam
    // duplicates and adjacent triangles. Smooth the scalar displacement over
    // the authored topology, but never cross from one arm to the other or from
    // a sleeve into the torso.
    let field=raw;
    for(let pass=0;pass<smoothingPasses;pass++){
      const next=field.slice();for(let vertex=0;vertex<count;vertex++){if(!eligible[vertex])continue;const at=vertex*3,side=Math.sign(mesh.bindNeutralAnchors?.[at]??mesh.restPositions[at]),neighbours=[...mesh.vertexNeighbours[vertex],...(mesh.seamPeerLists[vertex]||[])].filter(other=>eligible[other]&&Math.sign(mesh.bindNeutralAnchors?.[other*3]??mesh.restPositions[other*3])===side);if(!neighbours.length)continue;let average=field[vertex];for(const other of neighbours)average+=field[other];average/=neighbours.length+1;next[vertex]=Math.max(raw[vertex],field[vertex]+(average-field[vertex])*.48);}field=next;
    }
    let largest=0,adjusted=0,minimumAfter=Infinity;
    for(let vertex=0;vertex<count;vertex++){if(!eligible[vertex])continue;const correction=clamp(field[vertex],0,maxCorrection),frame=frames[vertex];minimumAfter=Math.min(minimumAfter,frame.distance+correction);if(!correction)continue;const at=vertex*3;for(let axis=0;axis<3;axis++)mesh.positions[at+axis]+=frame.normal[axis]*correction;largest=Math.max(largest,correction);adjusted++;}
    if(mesh.fitStats){const record={regions:[...regions],eligible:eligible.reduce((sum,value)=>sum+value,0),penetratingBefore,adjusted,minBefore:Number.isFinite(minimumBefore)?minimumBefore:null,minAfter:Number.isFinite(minimumAfter)?minimumAfter:null,clearance};mesh.fitStats.surfaceCollision=record;mesh.fitStats.surfaceCollisions=[...(mesh.fitStats.surfaceCollisions||[]),record];mesh.fitStats.maxClearanceCorrection=Math.max(mesh.fitStats.maxClearanceCorrection||0,largest);}
    return largest;
  }
  function garmentTriangleRegions(mesh){
    const category=mesh.catalog?.category,name=`${mesh.id} ${mesh.catalog?.name||''}`;
    if(category==='Tops')return ['torso','arms','pelvis'];
    if(category==='Dresses')return ['torso','arms','pelvis','legs'];
    if(['Bottoms','Skirts'].includes(category))return ['pelvis','legs'];
    if(category==='Underlayers')return /armsleeve/i.test(name)?['arms']:['torso','pelvis','legs'];
    return [];
  }
  function garmentRegionMatches(region,regions){
    if(regions.includes('arms')&&/(?:left|right)_(?:upper_arm|forearm|hand)/.test(region))return true;
    if(regions.includes('torso')&&['torso','neck','left_upper_arm','right_upper_arm'].includes(region))return true;
    if(regions.includes('legs')&&/(?:left|right)_(?:thigh|calf|foot)/.test(region))return true;
    if(regions.includes('pelvis')&&['pelvis','torso','left_thigh','right_thigh'].includes(region))return true;
    return false;
  }
  function resolveGarmentTrianglePenetration(mesh,regions=garmentTriangleRegions(mesh),options={}){
    // Vertex-only collision tests are insufficient for a high-resolution body
    // under a coarser garment: a triangle can form a chord through a curved
    // breast, shoulder, forearm, waist or thigh even when all three vertices
    // lie outside the skin.  Constrain edge midpoints and triangle centroids as
    // well, distributing only the required displacement back to the supplied
    // garment vertices.  No faces, backing shell or body-coloured geometry are
    // created.
    if(!regions.length||!prepareSurfaceBindings(mesh))return 0;
    if(!mesh.seamGroups)weldCoincidentAssetSeams(mesh);
    const category=mesh.catalog?.category,clearance=Number.isFinite(options.clearance)?options.clearance:category==='Dresses'?.020:category==='Bottoms'?.020:category==='Skirts'?.020:category==='Tops'?.018:.014,passes=Number.isFinite(options.passes)?options.passes:6,maxStep=Number.isFinite(options.maxStep)?options.maxStep:.045,count=mesh.positions.length/3;
    let largest=0,totalAdjusted=0,minimumBefore=Infinity,minimumAfter=Infinity;
    const sampleDistance=(ids,weights)=>{const point=[0,0,0],neutral=[0,0,0];for(let corner=0;corner<ids.length;corner++){const at=ids[corner]*3,weight=weights[corner];for(let axis=0;axis<3;axis++){point[axis]+=mesh.positions[at+axis]*weight;neutral[axis]+=mesh.bindNeutralAnchors[at+axis]*weight;}}const region=rigGroupAt(...neutral);if(!garmentRegionMatches(region,regions))return null;const projection=nearestCurrentGarmentSurface(point,region);if(!projection)return null;return {distance:dot(sub(point,projection.anchor),projection.normal),normal:projection.normal};};
    for(let pass=0;pass<passes;pass++){
      const corrections=new Float32Array(mesh.positions.length),weightsByVertex=new Float32Array(count);let penetrating=0,passMinimum=Infinity;
      for(let at=0;at<mesh.indices.length;at+=3){const ids=[mesh.indices[at],mesh.indices[at+1],mesh.indices[at+2]],samples=[{ids,weights:[1/3,1/3,1/3],influence:[1,1,1]},{ids:[ids[0],ids[1]],weights:[.5,.5],influence:[1,1]},{ids:[ids[1],ids[2]],weights:[.5,.5],influence:[1,1]},{ids:[ids[2],ids[0]],weights:[.5,.5],influence:[1,1]}];for(const sample of samples){const result=sampleDistance(sample.ids,sample.weights);if(!result)continue;passMinimum=Math.min(passMinimum,result.distance);if(result.distance>=clearance)continue;penetrating++;const correction=clamp(clearance-result.distance,0,maxStep);for(let corner=0;corner<sample.ids.length;corner++){const vertex=sample.ids[corner],weight=sample.influence[corner];weightsByVertex[vertex]+=weight;for(let axis=0;axis<3;axis++)corrections[vertex*3+axis]+=result.normal[axis]*correction*weight;}}}
      if(pass===0)minimumBefore=passMinimum;if(!penetrating)break;
      for(let vertex=0;vertex<count;vertex++){const weight=weightsByVertex[vertex];if(!weight)continue;const at=vertex*3;for(let axis=0;axis<3;axis++){const correction=corrections[at+axis]/weight;mesh.positions[at+axis]+=correction;largest=Math.max(largest,Math.abs(correction));}totalAdjusted++;}
      weldCoincidentAssetSeams(mesh);
    }
    // Record the actual post-solve triangle-interior clearance, not only the
    // displaced vertex values.
    for(let at=0;at<mesh.indices.length;at+=3){const ids=[mesh.indices[at],mesh.indices[at+1],mesh.indices[at+2]],samples=[{ids,weights:[1/3,1/3,1/3]},{ids:[ids[0],ids[1]],weights:[.5,.5]},{ids:[ids[1],ids[2]],weights:[.5,.5]},{ids:[ids[2],ids[0]],weights:[.5,.5]}];for(const sample of samples){const result=sampleDistance(sample.ids,sample.weights);if(result)minimumAfter=Math.min(minimumAfter,result.distance);}}
    if(mesh.fitStats){mesh.fitStats.triangleCollision={regions:[...regions],clearance,minBefore:Number.isFinite(minimumBefore)?minimumBefore:null,minAfter:Number.isFinite(minimumAfter)?minimumAfter:null,adjustedVertices:totalAdjusted,passes};mesh.fitStats.maxClearanceCorrection=Math.max(mesh.fitStats.maxClearanceCorrection||0,largest);}
    return largest;
  }
  function garmentRenderClearance(category){return category==='Dresses'?.026:category==='Tops'?.028:category==='Bottoms'?.038:category==='Skirts'?.020:.014;}
  let limbClearanceRevision,limbClearancePaths;
  function garmentLimbPath(region,neutral=false){
    if(limbClearanceRevision!==appearanceFitRevision){
      limbClearanceRevision=appearanceFitRevision;
      limbClearancePaths={};
    }
    const side=region.startsWith('left_')?'left':'right';
    const arm=/(?:upper_arm|forearm|hand)$/.test(region);
    const joints=arm?['upperarm01','lowerarm01','wrist']:['upperleg01','lowerleg01','foot'];
    return limbClearancePaths[[side,arm,neutral].join(':')]??=joints.map(name=>importedRig.accessoryJoint(side,name,neutral));
  }
  function nearestLimbSegment(point,path,transverse=false){
    if(path.some(value=>!value))return null;
    const projectOnSegment=(first,last)=>{
      const segment=sub(last,first),axis=normal(segment);
      const phase=clamp(dot(sub(point,first),segment)/dot(segment,segment),0,1);
      const center=add(first,scale(segment,phase));
      return {axis,center,radial:sub(point,center)};
    };
    const upper=projectOnSegment(path[0],path[1]),lower=projectOnSegment(path[1],path[2]);
    const nearest=Math.hypot(...upper.radial)<Math.hypot(...lower.radial)?upper:lower;
    if(transverse)nearest.radial=sub(nearest.radial,scale(nearest.axis,dot(nearest.radial,nearest.axis)));
    return nearest;
  }
  function sleeveOutward(point,side){
    const segment=nearestLimbSegment(point,garmentLimbPath(side+'_forearm'));
    return segment&&Math.hypot(...segment.radial)>.025?normal(segment.radial):null;
  }
  function garmentLimbRay(point,neutral,region,useCurrentSide=false){
    const sleeve=/(?:upper_arm|forearm)$/.test(region);
    const current=nearestLimbSegment(point,garmentLimbPath(region),sleeve);
    const rest=nearestLimbSegment(neutral,garmentLimbPath(region,true),sleeve);
    if(!current||!rest||Math.hypot(...rest.radial)<.025)return null;
    // Keep an inside vertex on its authored side. The closest side of a bent
    // knee can be the opposite panel after the cloth crosses the joint axis.
    const restOut=transverseReference(rest.axis),outward=transverseReference(current.axis);
    const restAcross=normal(cross(rest.axis,restOut)),across=normal(cross(current.axis,outward));
    const expected=normal(add(scale(outward,dot(rest.radial,restOut)),scale(across,dot(rest.radial,restAcross))));
    const radial=normal(current.radial);
    const crossed=!sleeve&&!useCurrentSide&&dot(radial,expected)<.50;
    const direction=crossed?expected:radial;
    const inset=crossed?dot(current.radial,direction)+.07:.18;
    return garmentClearanceRay(point,region,direction,inset,clamp(inset+.30,.36,.83));
  }
  function garmentClearanceRay(point,region,direction,inset,reach){
    const spatial=ensureGarmentSurfaceSpatial();
    if(!spatial)return null;
    const origin=add(point,scale(direction,-inset));
    const cell=origin.map(value=>Math.floor(value/garmentSurfaceCell));
    const step=direction.map(Math.sign);
    const next=cell.map((value,axis)=>step[axis]?((value+(step[axis]>0?1:0))*garmentSurfaceCell-origin[axis])/direction[axis]:Infinity);
    const stride=direction.map(value=>value?garmentSurfaceCell/Math.abs(value):Infinity);
    const seen=new Set(),allowed=garmentSurfaceAllowedRegions(region);
    let farthest=-Infinity,hitAt=null,distance=0;
    while(distance<=reach){
      for(const at of spatial.cells.get(cell.join(','))||[]){
        if(seen.has(at))continue;
        seen.add(at);
        const bodyRegion=spatial.regions[at/3];
        if(!allowed.has(bodyRegion)||bodyRegion==='pelvis'||dot(direction,spatial.normals.subarray(at,at+3))<.25)continue;
        const hit=rayTriangle(origin,direction,spatial.positions,spatial.triangles[at],spatial.triangles[at+1],spatial.triangles[at+2]);
        if(hit&&hit.dist>farthest&&hit.dist<reach){farthest=hit.dist;hitAt=at;}
      }
      const axis=next.indexOf(Math.min(...next));
      distance=next[axis];
      next[axis]+=stride[axis];
      cell[axis]+=step[axis];
    }
    if(hitAt===null)return null;
    const normalAt=Array.from(spatial.normals.subarray(hitAt,hitAt+3));
    return {direction,normal:normalAt,anchor:add(origin,scale(direction,farthest)),distance:(inset-farthest)*dot(direction,normalAt)};
  }
  function lowerGarmentSections(mesh){
    // Separate the supplied front and back panels using their own cross
    // sections so the rear knee cannot be fitted to the front of the leg.
    if(mesh.lowerGarmentSections)return mesh.lowerGarmentSections;
    const sections=new Map(),rest=mesh.restPositions,spacing=.12;
    for(let at=0;at<rest.length;at+=3){
      const bin=Math.round(rest[at+1]/spacing),side=rest[at]<0?-1:1;
      const key=side+':'+bin,section=sections.get(key)||[];
      section.push(rest[at+2]);
      sections.set(key,section);
    }
    const profiles=new Map();
    return mesh.lowerGarmentSections=point=>{
      const side=point[0]<0?-1:1,bin=Math.round(point[1]/spacing),key=side+':'+bin;
      if(!profiles.has(key)){
        const values=[];
        for(let offset=-1;offset<=1;offset++)values.push(...(sections.get(side+':'+(bin+offset))||[]));
        if(values.length<5)profiles.set(key,null);
        else {
          const back=percentile(values,.04),front=percentile(values,.96);
          profiles.set(key,{center:(back+front)*.5,radius:Math.max(.015,(front-back)*.5)});
        }
      }
      const profile=profiles.get(key);
      return profile?clamp((point[2]-profile.center)/profile.radius,-1,1):0;
    };
  }
  function lowerGarmentDepth(point,region,direction){
    const spatial=ensureGarmentSurfaceSpatial(),reach=.70;
    const {triangles,positions,cells,regions}=spatial;
    const [x,y,z]=point,origin=[x,y,z+direction*reach],ray=[0,0,-direction];
    const column=Math.floor(x/garmentSurfaceCell),row=Math.floor(y/garmentSurfaceCell);
    const low=Math.floor((z-reach*.7)/garmentSurfaceCell),high=Math.floor((z+reach*.7)/garmentSurfaceCell);
    const allowed=garmentSurfaceAllowedRegions(region),seen=new Set();
    let depth=Infinity;
    for(let index=low;index<=high;index++){
      for(const at of cells.get([column,row,index].join(','))||[]){
        if(seen.has(at)||!allowed.has(regions[at/3]))continue;
        seen.add(at);
        const hit=rayTriangle(origin,ray,positions,triangles[at],triangles[at+1],triangles[at+2]);
        if(hit)depth=Math.min(depth,hit.dist);
      }
    }
    return Number.isFinite(depth)?reach-depth:null;
  }
  function garmentRenderRegion(source,neutral,options){
    // The texture region changes to 'hand' before the anatomical wrist.
    // Cuff triangles still need a full forearm cross-section in that range.
    if(!options.armFit)return rigGroupAt(...neutral);
    const authored=rigGroupAt(...source);
    if(!/(?:upper_arm|forearm|hand)$/.test(authored))return rigGroupAt(...neutral);
    if(authored.endsWith('_hand'))return authored.replace('_hand','_forearm');
    return authored;
  }
  function projectGarmentRenderPoint(point,neutral,garmentNormal,regions,clearance,authoredDepth=0,useCurrentSide=false,region=rigGroupAt(...neutral)){
    if(!garmentRegionMatches(region,regions))return {point:[...point],distance:null,correction:0};
    const facing=Math.abs(authoredDepth);
    if(facing>(useCurrentSide?.24:.45)){
      const direction=Math.sign(authoredDepth),distance=lowerGarmentDepth(point,region,direction);
      if(distance!==null){
        const correction=Math.max(0,distance+clearance+.021)*(useCurrentSide?step01(.24,.54,facing):step01(.39,.75,facing));
        if(correction>0)return {point:add(point,[0,0,direction*correction]),distance:-distance+correction,correction};
      }
    }
    const rayFit=/(?:upper_arm|forearm|hand|thigh|calf)$/.test(region)&&garmentLimbRay(point,neutral,region,useCurrentSide);
    if(rayFit){
      const correction=Math.max(0,clearance-rayFit.distance)/dot(rayFit.direction,rayFit.normal);
      return {point:add(point,scale(rayFit.direction,correction)),distance:Math.max(clearance,rayFit.distance),correction};
    }
    const fitted=[...point];let largest=0,distance=null;
    const tolerance=.00001;
    for(let pass=0;pass<=6;pass++){
      const projection=nearestCurrentGarmentLocalSurface(fitted,region,garmentNormal);
      if(!projection)break;
      distance=dot(sub(fitted,projection.anchor),projection.normal);
      if(distance>=clearance-tolerance||pass===6)break;
      const correction=clamp(clearance-distance,0,.08);
      largest=Math.max(largest,correction);
      for(let axis=0;axis<3;axis++)fitted[axis]+=projection.normal[axis]*correction;
    }
    return {point:fitted,distance,correction:largest};
  }
  function* rebuildGarmentRenderSurface(mesh,options={}){
    const regions=options.regions||garmentTriangleRegions(mesh);
    if(!regions.length||(!options.gloveFit&&!mesh.bindNeutralAnchors&&!prepareSurfaceBindings(mesh)))return null;
    const neutralAnchors=options.gloveFit?mesh.restPositions:mesh.bindNeutralAnchors;
    // The MakeHuman garment may be much coarser than the anatomical body. A
    // flat source triangle then forms a chord through a curved body surface,
    // even when all three source vertices have valid clearance. Uniformly
    // subdivide the garment's own triangles and fit the new samples to
    // the live surface. UVs and material remain interpolated from the authored
    // triangle; no backing, replacement panel or body mask is introduced.
    // Uniform refinement also avoids T-junction cracks between neighbours.
    const depth=Number.isFinite(options.depth)?options.depth:1,clearance=Number.isFinite(options.clearance)?options.clearance:garmentRenderClearance(mesh.catalog?.category),positions=[],normals=[],uvs=[],neutralPositions=[],indices=[],sourceCache=new Map(),projectionCache=new Map(),canonicalSources=new Map();let minimum=Infinity,maximumCorrection=0,projectedSamples=0;
    // The asset builder must duplicate an OBJ vertex whenever a UV or material
    // seam uses a different texture coordinate.  Those copies have different
    // array indices and may have different shading normals, but geometrically
    // they are the same vertex.  Build that identity from the immutable rest
    // position and average the values used by the collision projection.  The
    // emitted copy keeps its own UV and authored normal.
    const sourceGeometryKey=id=>{const at=id*3;return `v:${Math.round(mesh.restPositions[at]*1e5)},${Math.round(mesh.restPositions[at+1]*1e5)},${Math.round(mesh.restPositions[at+2]*1e5)}`;};
    for(let id=0;id<mesh.positions.length/3;id++){if(id%128===0)yield;const at=id*3,key=sourceGeometryKey(id),entry=canonicalSources.get(key)||{point:[0,0,0],neutral:[0,0,0],normal:[0,0,0],count:0};for(let axis=0;axis<3;axis++){entry.point[axis]+=mesh.positions[at+axis];entry.neutral[axis]+=neutralAnchors[at+axis];entry.normal[axis]+=mesh.normals[at+axis];}entry.count++;canonicalSources.set(key,entry);}
    for(const entry of canonicalSources.values()){for(let axis=0;axis<3;axis++){entry.point[axis]/=entry.count;entry.neutral[axis]/=entry.count;}entry.normal=normal(entry.normal);}
    const sourceDepth=options.fitLowerPanels?lowerGarmentSections(mesh):null;
    const handLengthGlove=mesh.id==='gloves01_cc0_toigo_gloves_short';
    const gloveContact=(point,source,preferred)=>{
      const side=source[0]<0?'left':'right';
      const part=rigGroupAt(...source).endsWith('_hand')?'hand':'forearm';
      if(part==='hand'&&preferred&&handLengthGlove){
        // Keep the search on this face of a finger. The closest skin triangle
        // alone can be on the adjacent finger or across the narrow joint.
        const contact=garmentClearanceRay(point,side+'_hand',preferred,.085,.23);
        if(contact&&contact.distance<.030){
          const alignment=dot(preferred,contact.normal);
          const correction=clamp((.030-contact.distance)/alignment,0,.065);
          return {point:add(point,scale(preferred,correction)),distance:contact.distance+alignment*correction,correction};
        }
      }
      const surface=nearestCurrentGarmentLocalSurface(point,side+'_'+part,preferred);
      if(!surface||surface.distance>.11)return {point,distance:null,correction:0};
      const distance=dot(sub(point,surface.anchor),surface.normal);
      const correction=clamp(.042-distance,0,.068);
      return {point:add(point,scale(surface.normal,correction)),distance:distance+correction,correction};
    };
    const projectVertex=(point,source,neutral,preferred)=>{
      if(options.gloveFit)return gloveContact(point,source,preferred);
      const chest=options.fitChestPanels&&Math.abs(source[0])<.77&&source[1]>1.14&&source[1]<2.21&&source[2]>-.27&&preferred?.[2]>.14;
      if(chest){
        // The middle of a panel needs forward clearance, while an outer cup
        // needs a sideways component to stay outside the chest in profile.
        const lateral=Math.sign(source[0])*step01(.26,.65,Math.abs(source[0]));
        const direction=normal([lateral*Math.abs(preferred[0])*1.9,0,Math.max(.38,preferred[2])]);
        const clearanceRay=garmentClearanceRay(point,'torso',direction,.54,.91);
        if(clearanceRay){
          const correction=Math.max(0,clearance-clearanceRay.distance)/dot(direction,clearanceRay.normal);
          if(correction>0)return {point:add(point,scale(direction,correction)),distance:clearance,correction};
        }
      }
      const region=garmentRenderRegion(source,neutral,options);
      const limb=options.armFit&&/(?:upper_arm|forearm|hand)$/.test(region);
      return projectGarmentRenderPoint(point,limb?source:neutral,limb&&region.endsWith('_forearm')?null:preferred,regions,clearance,sourceDepth?.(source),options.useCurrentSide,region);
    };
    const sourceVertex=id=>{if(sourceCache.has(id))return sourceCache.get(id);const at=id*3,uv=id*2,geometryKey=sourceGeometryKey(id),canonical=canonicalSources.get(geometryKey),vertex={geometryKey,source:Array.from(mesh.restPositions.subarray(at,at+3)),point:[...canonical.point],projectionNormal:[...canonical.normal],normal:normal([mesh.normals[at],mesh.normals[at+1],mesh.normals[at+2]]),neutral:[...canonical.neutral],uv:[mesh.uvs[uv]||0,mesh.uvs[uv+1]||0]};sourceCache.set(id,vertex);return vertex;};
    // Projection identity follows topology, not floating-point proximity.  A
    // shared source vertex and every subdivision point on a shared edge now
    // receive exactly one fitted position even when the OBJ duplicated the
    // edge for UVs/materials.  This prevents refinement from reopening sleeve,
    // shoulder and side seams while preserving the authored texture split.
    const fittedVertex=vertex=>{const cached=projectionCache.get(vertex.geometryKey);if(cached)return {...vertex,point:cached.point};
      // A trouser panel can legitimately face inward at the inseam or rear of
      // the knee. Filtering body candidates by the cloth normal then rejects
      // the correct anatomical surface and leaves that panel inside the leg.
      // Side-specific neutral regions already prevent a left/right crossover,
      // so choose the nearest permitted body face for bottoms.
      const preferred=mesh.catalog?.category==='Bottoms'?null:(vertex.projectionNormal||vertex.normal),fitted=projectVertex(vertex.point,vertex.source,vertex.neutral,preferred);projectionCache.set(vertex.geometryKey,fitted);if(Number.isFinite(fitted.distance))minimum=Math.min(minimum,fitted.distance);if(fitted.correction){maximumCorrection=Math.max(maximumCorrection,fitted.correction);projectedSamples++;}return {...vertex,point:fitted.point};};
    const midpoint=(first,second)=>{const keys=[first.geometryKey,second.geometryKey].sort(),geometryKey=`e:${keys[0]}|${keys[1]}`;return fittedVertex({geometryKey,source:blendPoint(first.source,second.source,.5),point:first.point.map((value,axis)=>(value+second.point[axis])*.5),projectionNormal:normal((first.projectionNormal||first.normal).map((value,axis)=>value+(second.projectionNormal||second.normal)[axis])),normal:normal(first.normal.map((value,axis)=>value+second.normal[axis])),neutral:first.neutral.map((value,axis)=>(value+second.neutral[axis])*.5),uv:first.uv.map((value,axis)=>(value+second.uv[axis])*.5)});};
    let triangles=[];
    const split=(a,b,c,level)=>{if(level>0){const ab=midpoint(a,b),bc=midpoint(b,c),ca=midpoint(c,a);split(a,ab,ca,level-1);split(ab,b,bc,level-1);split(ca,bc,c,level-1);split(ab,bc,ca,level-1);return;}triangles.push([a,b,c]);};
    for(let at=0;at<mesh.indices.length;at+=3){
      if(at%24===0)yield;
      split(fittedVertex(sourceVertex(mesh.indices[at])),fittedVertex(sourceVertex(mesh.indices[at+1])),fittedVertex(sourceVertex(mesh.indices[at+2])),depth);
    }
    // Refine only triangles whose interiors still form a chord through the
    // current anatomical surface. A projected face-centre is an interior
    // vertex, so each affected triangle can be split without changing any
    // shared boundary edge. This is conforming by construction and avoids the
    // very long, thin triangles produced when marked-edge propagation forced a
    // split into an otherwise valid neighbouring face.
    const triangleProjections=new WeakMap();
    const triangleProjection=triangle=>{
      if(triangleProjections.has(triangle))return triangleProjections.get(triangle);
      const average=key=>[0,1,2].map(axis=>(triangle[0][key][axis]+triangle[1][key][axis]+triangle[2][key][axis])/3);
      const neutral=average('neutral'),source=average('source'),region=garmentRenderRegion(source,neutral,options);
      let result=null;
      if(garmentRegionMatches(region,regions)){
        const point=average('point'),preferred=mesh.catalog?.category==='Bottoms'?null:normal(average('projectionNormal'));
        if(sourceDepth||options.fitChestPanels){
          const fit=projectVertex(point,source,neutral,preferred);
          if(fit.correction>0){
            const displacement=sub(fit.point,point),normalAt=normal(displacement);
            result={point,neutral,region,preferred,anchor:fit.point,normal:normalAt,distance:sourceDepth?fit.distance-fit.correction:clearance-Math.hypot(...displacement)};
            triangleProjections.set(triangle,result);
            return result;
          }
        }
        const rayFit=!options.gloveFit&&/(?:upper_arm|forearm|hand|thigh|calf)$/.test(region)&&garmentLimbRay(point,options.armFit?source:neutral,region,options.useCurrentSide);
        const projection=rayFit||nearestCurrentGarmentLocalSurface(point,region,preferred);
        if(projection)result={point,neutral,region,preferred,anchor:projection.anchor,normal:projection.normal,
          distance:dot(sub(point,projection.anchor),projection.normal)};
      }
      triangleProjections.set(triangle,result);
      return result;
    };
    const faceCenter=triangle=>{
      const keys=triangle.map(vertex=>vertex.geometryKey).sort();
      const average=name=>[0,1,2].map(axis=>(triangle[0][name][axis]+triangle[1][name][axis]+triangle[2][name][axis])/3);
      return fittedVertex({geometryKey:`f:${keys.join('|')}`,source:average('source'),point:average('point'),projectionNormal:normal(average('projectionNormal')),
        normal:normal(average('normal')),neutral:average('neutral'),uv:[0,1].map(axis=>(triangle[0].uv[axis]+triangle[1].uv[axis]+triangle[2].uv[axis])/3)});
    };
    if(sourceDepth||options.refineClothSeams){
      // A face-centre split cannot lift a shared edge that crosses the skin.
      // Split those edges on both panels using the same cached midpoint.
      const subdivided=[],edges=new Set();
      const edgeKey=(first,second)=>[first.geometryKey,second.geometryKey].sort().join('|');
      if(!sourceDepth){
        for(let index=0;index<triangles.length;index++){
          if(index%24===0)yield;
          const triangle=triangles[index];
          if((triangleProjection(triangle)?.distance??Infinity)>.008)continue;
          for(let edge=0;edge<3;edge++)edges.add(edgeKey(triangle[edge],triangle[(edge+1)%3]));
        }
      }
      for(let index=0;index<triangles.length;index++){
        if(index%24===0)yield;
        const triangle=triangles[index],boundary=[];
        for(let edge=0;edge<3;edge++){
          const first=triangle[edge],second=triangle[(edge+1)%3];
          boundary.push(first);
          if(!sourceDepth&&!edges.has(edgeKey(first,second)))continue;
          const middle=midpoint(first,second);
          if(Math.hypot(...sub(middle.point,blendPoint(first.point,second.point,.5)))>.008)boundary.push(middle);
        }
        if(boundary.length===3){subdivided.push(triangle);continue;}
        const center=faceCenter(triangle);
        for(let edge=0;edge<boundary.length;edge++)subdivided.push([boundary[edge],boundary[(edge+1)%boundary.length],center]);
      }
      triangles=subdivided;
    }
    let adaptivePasses=0,adaptiveSourceTriangles=0,interiorMinimum=Infinity;
    for(let pass=0;pass<2;pass++){
      interiorMinimum=Infinity;let penetrating=0;const refined=[];
      let checked=0;
      for(const triangle of triangles){if(checked++%24===0)yield;const distance=triangleProjection(triangle)?.distance;if(Number.isFinite(distance))interiorMinimum=Math.min(interiorMinimum,distance);if(!Number.isFinite(distance)||distance>=clearance*.96){refined.push(triangle);continue;}const center=faceCenter(triangle);refined.push([triangle[0],triangle[1],center],[triangle[1],triangle[2],center],[triangle[2],triangle[0],center]);penetrating++;}
      if(!penetrating)break;adaptivePasses++;adaptiveSourceTriangles+=penetrating;triangles=refined;
    }
    let interiorWorst=null;
    interiorMinimum=Infinity;
    let checked=0;
    for(const triangle of triangles){
      if(checked++%24===0)yield;
      const projection=triangleProjection(triangle);
      if(!projection||projection.distance>=interiorMinimum)continue;
      const points=triangle.map(vertex=>vertex.point);
      const edgeLengths=points.map((point,index)=>Math.hypot(...sub(point,points[(index+1)%3])));
      interiorMinimum=projection.distance;
      interiorWorst={...projection,points,edgeLengths};
    }
    for(const triangle of triangles)for(const vertex of triangle){indices.push(indices.length);positions.push(...vertex.point);normals.push(...vertex.normal);uvs.push(...vertex.uv);neutralPositions.push(...vertex.neutral);}
    const geometry=mesh.renderSurface||{pb:gl.createBuffer(),nb:gl.createBuffer(),ub:gl.createBuffer(),ib:gl.createBuffer()},positionArray=new Float32Array(positions),uvArray=new Float32Array(uvs),normalArray=new Float32Array(normals),indexArray=indices.length>65535?new Uint32Array(indices):new Uint16Array(indices),neutralArray=new Float32Array(neutralPositions);const renderEnvelopeMotion=0;
    // Do not run a second limb-envelope deformation on the refined render
    // mesh. Upper arm, forearm and hand are separate anatomical parts, so a
    // per-part radial pass gives neighbouring sleeve vertices different local
    // frames. That discontinuity produced the jagged elbow/cuff and apparently
    // missing panels in close views. The garment proxy remains the continuous
    // deformation field; refined samples receive only surface projection.
    geometry.positions=positionArray;geometry.uvs=uvArray;geometry.normals=normalArray;geometry.indices=indexArray;geometry.neutralPositions=neutralArray;geometry.count=indexArray.length;geometry.revision=appearanceFitRevision;geometry.indexType=indexArray instanceof Uint32Array?gl.UNSIGNED_INT:gl.UNSIGNED_SHORT;
    gl.bindBuffer(gl.ARRAY_BUFFER,geometry.pb);gl.bufferData(gl.ARRAY_BUFFER,geometry.positions,gl.DYNAMIC_DRAW);gl.bindBuffer(gl.ARRAY_BUFFER,geometry.nb);gl.bufferData(gl.ARRAY_BUFFER,geometry.normals,gl.DYNAMIC_DRAW);gl.bindBuffer(gl.ARRAY_BUFFER,geometry.ub);gl.bufferData(gl.ARRAY_BUFFER,geometry.uvs,gl.DYNAMIC_DRAW);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,geometry.ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,geometry.indices,gl.DYNAMIC_DRAW);mesh.renderSurface=geometry;
    if(mesh.fitStats){mesh.fitStats.refinedTriangles=geometry.count/3;mesh.fitStats.refinedVertices=geometry.positions.length/3;mesh.fitStats.refinedCanonicalVertices=canonicalSources.size;mesh.fitStats.refinedSharedProjectionPoints=projectionCache.size;mesh.fitStats.refinedAdaptivePasses=adaptivePasses;mesh.fitStats.refinedAdaptiveSourceTriangles=adaptiveSourceTriangles;mesh.fitStats.refinedMinimumClearance=Math.min(Number.isFinite(minimum)?minimum:Infinity,Number.isFinite(interiorMinimum)?interiorMinimum:Infinity);if(!Number.isFinite(mesh.fitStats.refinedMinimumClearance))mesh.fitStats.refinedMinimumClearance=null;mesh.fitStats.refinedWorstClearance=interiorWorst;mesh.fitStats.refinedProjectedSamples=projectedSamples;mesh.fitStats.refinedEnvelopeMotion=renderEnvelopeMotion;mesh.fitStats.maxClearanceCorrection=Math.max(mesh.fitStats.maxClearanceCorrection||0,maximumCorrection,renderEnvelopeMotion);}return geometry;
  }
  function fitCloseFittingLimbEnvelope(mesh){
    const item=mesh.catalog,name=`${item?.id||''} ${item?.name||''}`,upperGarment=['Tops','Dresses'].includes(item?.category),sleevedUpper=upperGarment&&!/sleeveless|strap|halter|bandeau|apron|tank/i.test(name);let partIds=[],radialIds=[],clearance=.012,radial=.0;
    // Upper garments are handled once, after every proxy and seam operation,
    // by resolveGarmentTrianglePenetration.  Running the older per-vertex
    // collar/cuff passes first can open the neckline and still miss triangle
    // interiors, so do not layer those incompatible solvers.
    if(upperGarment)return 0;
    if(item?.category==='Underlayers'&&/armsleeve/i.test(name)){
      return registerAuthoredLimbCrossSections(mesh,['left_forearm','right_forearm','left_upper_arm','right_upper_arm'],.024);
    }
    if(item?.category==='Bottoms')return resolveGarmentSurfacePenetration(mesh,['legs','pelvis']);
    else if(item?.category==='Shoes'&&/boot|over.?knee|wellington|riding|high|sock/i.test(name)){partIds=['left_foot','right_foot','left_calf','right_calf','left_thigh','right_thigh'];radialIds=['left_calf','right_calf'];clearance=.034;radial=.085;}
    else if(item?.category==='Underlayers'&&/sock|stocking|pantyhose|leg.warmer/i.test(name)){partIds=['left_foot','right_foot','left_calf','right_calf','left_thigh','right_thigh'];radialIds=['left_calf','right_calf'];clearance=.014;radial=.045;}
    else if(item?.category==='Underlayers'&&/armsleeve/i.test(name))return 0;
    else if(upperGarment)return 0;
    else if(item?.category==='Gloves'){partIds=['left_hand','right_hand','left_forearm','right_forearm'];radialIds=['left_forearm','right_forearm'];clearance=.018;radial=.055;}
    if(!partIds.length)return 0;
    // Sleeves and opaque torso garments must be separated from the *current*
    // posed/morphed body surface, not scaled from a limb bounding box.  A
    // section-wise radial scale exaggerated loose sleeves and still left the
    // breast and forearm intersections view-dependent.  Move only authored
    // vertices that are actually inside the live anatomical surface; topology,
    // UVs and supplied material remain untouched.
    const garmentRegions=radial<0&&upperGarment?['torso']:null,
      collision=garmentRegions?resolveGarmentSurfacePenetration(mesh,garmentRegions):0,
      armExpansion=radial<0&&partIds[0]!=='torso'?registerAuthoredLimbCrossSections(mesh,partIds,sleevedUpper?.024:.018):0,
      cuffs=radial<0&&sleevedUpper?registerAuthoredSleeveCuffs(mesh,.010):0,
      armCollision=radial<0&&partIds[0]!=='torso'?resolveGarmentSurfacePenetration(mesh,['arms'],{clearance:sleevedUpper?.018:.014,maxCorrection:.10,smoothingPasses:6}):0,
      envelope=radial<0?0:enforceLimbSurfaceEnvelope(mesh,partIds,clearance),
      expanded=radialIds.length?expandCloseFittingLayer(mesh,radialIds,radial):0;
    return Math.max(collision,armExpansion,cuffs,armCollision,envelope,expanded);
  }
  function alignShortGloveToHand(mesh){
    const referenced=new Uint8Array(mesh.positions.length/3);for(const vertex of mesh.indices)referenced[vertex]=1;let largest=0;
    for(const side of ['left','right']){const hand=partById[`${side}_hand`];if(!hand)continue;const sign=side==='left'?-1:1,values=[];for(let vertex=0;vertex<referenced.length;vertex++){const at=vertex*3;if(referenced[vertex]&&(mesh.restPositions[at]<0?-1:1)===sign)values.push(mesh.positions[at],mesh.positions[at+1],mesh.positions[at+2]);}if(values.length<9)continue;const source=positionBounds(values),target=positionBounds(hand.positions),translation=target.center.map((value,axis)=>clamp(value-source.center[axis],-.24,.24));for(let at=0;at<mesh.positions.length;at+=3){if((mesh.restPositions[at]<0?-1:1)!==sign)continue;for(let axis=0;axis<3;axis++)mesh.positions[at+axis]+=translation[axis];}largest=Math.max(largest,...translation.map(Math.abs));}
    return largest;
  }
  function shiftGlovesDistally(mesh,distance=.055){
    let largest=0;for(const side of ['left','right']){const hand=partById[`${side}_hand`],forearm=partById[`${side}_forearm`];if(!hand||!forearm)continue;const handCenter=positionBounds(hand.positions).center,forearmCenter=positionBounds(forearm.positions).center,direction=sub(handCenter,forearmCenter),length=Math.hypot(...direction)||1,delta=direction.map(value=>value/length*distance),sign=side==='left'?-1:1;for(let at=0;at<mesh.positions.length;at+=3){if((mesh.restPositions[at]<0?-1:1)!==sign)continue;for(let axis=0;axis<3;axis++)mesh.positions[at+axis]+=delta[axis];}largest=Math.max(largest,...delta.map(Math.abs));}return largest;
  }
  function centerGloveAtWrist(mesh) {
    let motion=0;
    const sharedHand=/_toigo_gloves_(?:short|medium|long)$/.test(mesh.id);
    for(const side of ['left','right']){
      const landmark=wristLandmark(side);
      if(!landmark)continue;
      const sign=side==='left'?-1:1,section=[];
      for(let at=0;at<mesh.positions.length;at+=3){
        if(mesh.restPositions[at]*sign<0)continue;
        if(sharedHand&&mesh.restPositions[at+1]>.73)continue;
        const point=Array.from(mesh.positions.subarray(at,at+3));
        if(Math.abs(dot(sub(point,landmark.center),landmark.axis))<(sharedHand?.10:.055))section.push(...point);
      }
      if(section.length<24)continue;
      const difference=sub(landmark.center,positionBounds(section).center);
      const radial=sub(difference,scale(landmark.axis,dot(difference,landmark.axis)));
      if(Math.hypot(...radial)>.19)continue;
      for(let at=0;at<mesh.positions.length;at+=3){
        if(mesh.restPositions[at]*sign<0)continue;
        for(let axis=0;axis<3;axis++)mesh.positions[at+axis]+=radial[axis]*.78;
      }
      motion=Math.max(motion,Math.hypot(...radial)*.78);
    }
    return motion;
  }
  function clearClosedGloveSkin(mesh) {
    if(!prepareSurfaceBindings(mesh))return 0;
    let motion=0;
    for(let at=0;at<mesh.positions.length;at+=3){
      const region=rigGroupAt(...mesh.bindNeutralAnchors.subarray(at,at+3));
      if(!/(?:hand|forearm)$/.test(region))continue;
      const point=Array.from(mesh.positions.subarray(at,at+3));
      const surface=nearestCurrentGarmentLocalSurface(point,region);
      if(!surface||surface.distance>.10)continue;
      const signed=dot(sub(point,surface.anchor),surface.normal);
      const offset=clamp(.043-signed,0,.070);
      for(let axis=0;axis<3;axis++)mesh.positions[at+axis]+=surface.normal[axis]*offset;
      motion=Math.max(motion,offset);
    }
    return motion;
  }
  const glovePalmOffsets={
    gloves01_cc0_culturalibre_hero_heroine_gloves_3:[.017,-.017,.055],
    gloves01_cc0_culturalibre_hero_heroine_gloves_4:[0,.042,-.030]
  };
  function registerGlovePalm(mesh){
    const offset=glovePalmOffsets[mesh.id];
    if(!offset)return 0;
    let motion=0;
    for(const side of ['left','right']){
      const wrist=importedRig?.accessoryJoint(side,'wrist');
      const knuckle=importedRig?.accessoryJoint(side,'finger31');
      if(!wrist||!knuckle)continue;
      const sign=side==='left'?-1:1,axis=normal(sub(knuckle,wrist));
      const front=transverseReference(axis),across=normal(cross(axis,front));
      const translation=add(add(scale(across,offset[0]*sign),scale(front,offset[1])),scale(axis,offset[2]));
      for(let at=0;at<mesh.positions.length;at+=3){
        if(mesh.restPositions[at]*sign<0)continue;
        const point=mesh.positions.subarray(at,at+3),weight=step01(-.16,.22,dot(sub(point,wrist),axis));
        mesh.positions.set(add(point,scale(translation,weight)),at);
        motion=Math.max(motion,Math.hypot(...translation)*weight);
      }
    }
    return motion;
  }
  function fitAuthoredExtremity(mesh){
    const shoes=mesh.catalog?.category==='Shoes',shortGlove=!shoes&&/mma|fingerless|open/i.test(`${mesh.id} ${mesh.catalog?.name||''}`),frames={};for(const side of ['left','right']){frames[side]={distal:anatomicalPartFrame(`${side}_${shoes?'foot':'hand'}`),proximal:anatomicalPartFrame(`${side}_${shoes?'calf':'forearm'}`)};}
    const gloveFits={};
    const sharedHand=/_toigo_gloves_(?:short|medium|long)$/.test(mesh.id);
    if(!shoes&&!shortGlove){
      const referenced=new Uint8Array(mesh.restPositions.length/3);
      for(const index of mesh.indices)referenced[index]=1;
      for(const side of ['left','right']){
        const sign=side==='left'?-1:1,sourceValues=[],targetValues=[];
        const hand=partById[side+'_hand'],forearm=partById[side+'_forearm'];
        for(let vertex=0;vertex<referenced.length;vertex++){
          const at=vertex*3;
          if(referenced[vertex]&&(mesh.restPositions[at]<0?-1:1)===sign){
            sourceValues.push(...mesh.restPositions.subarray(at,at+3));
          }
        }
        if(hand)targetValues.push(...hand.restPositions);
        if(forearm){
          const positions=forearm.restPositions,absolute=[];
          for(let at=0;at<positions.length;at+=3)absolute.push(Math.abs(positions[at]));
          const threshold=percentile(absolute,.72);
          for(let at=0;at<positions.length;at+=3){
            if(Math.abs(positions[at])>=threshold)targetValues.push(...positions.subarray(at,at+3));
          }
        }
        if(!sourceValues.length||!targetValues.length)continue;
        const source=positionBounds(sourceValues),target=positionBounds(targetValues);
        const targetSize=boundsSize(target);
        const scaleTo=size=>targetSize.map((value,axis)=>clamp((value+(axis===0?.025:.018))/size[axis],.25,1.35));
        gloveFits[side]={source,target,scaleByAxis:scaleTo(boundsSize(source))};
        if(sharedHand){
          // Use the forearm pattern's authored registration for the fingers
          // shared by these three patterns. Their cuffs have different lengths.
          gloveFits[side].handCenter=[sign*1.605,.680,.2093];
          gloveFits[side].handScale=scaleTo([.779,1.005,1.112]);
        }
      }
    }
    let largest=0;
    for(let at=0;at<mesh.restPositions.length;at+=3){
      const rest=Array.from(mesh.restPositions.subarray(at,at+3)),side=rest[0]<0?'left':'right',fit=gloveFits[side];
      let point=rest;
      if(fit){
        point=fit.target.center.map((value,axis)=>value+(rest[axis]-fit.source.center[axis])*fit.scaleByAxis[axis]);
        if(sharedHand){
          const handPoint=fit.target.center.map((value,axis)=>value+(rest[axis]-fit.handCenter[axis])*fit.handScale[axis]);
          point=blendPoint(handPoint,point,step01(.84,1.15,rest[1]));
        }
      }
      const distal=pointThroughAnatomicalFrame(point,frames[side].distal),proximal=pointThroughAnatomicalFrame(point,frames[side].proximal);
      const weight=shoes?1-step01(-3.18,-2.92,point[1]):step01(1.05,1.24,Math.abs(point[0]));
      const value=blendPoint(proximal,distal,weight);
      for(let axis=0;axis<3;axis++){
        largest=Math.max(largest,Math.abs(value[axis]-rest[axis]));
        mesh.positions[at+axis]=value[axis];
      }
    }
    if(shoes)largest=Math.max(largest,alignShoesToFeet(mesh),fitCloseFittingLimbEnvelope(mesh));else {if(shortGlove)largest=Math.max(largest,alignShortGloveToHand(mesh));largest=Math.max(largest,shiftGlovesDistally(mesh,shortGlove?.135:.049),centerGloveAtWrist(mesh),fitCloseFittingLimbEnvelope(mesh));if(!shortGlove)largest=Math.max(largest,clearClosedGloveSkin(mesh),registerGlovePalm(mesh));}return largest;
  }
  const nativeDetailComponentCache=new Map();
  function nativeDetailComponents(kind){
    let cached=nativeDetailComponentCache.get(kind),components=cached?.rig===importedRig?cached.components:null;
    if(!components){
      const selected=new Uint8Array(importedRig.vertexCount),neighbours=new Map();for(let vertex=0;vertex<selected.length;vertex++)if(importedRig.primitiveKind(vertex)===kind){selected[vertex]=1;neighbours.set(vertex,[]);}
      // Nail primitives live outside the tattoo-projectable surface vertex
      // range. Reconstruct their topology from the rendered body parts rather
      // than from surfaceTriangles, which intentionally excludes them.
      for(const part of parts){if(!part.sourceIndices)continue;const triangles=part.appearanceBaseIndices||part.indices;for(let at=0;at<triangles.length;at+=3){const ids=[part.sourceIndices[triangles[at]],part.sourceIndices[triangles[at+1]],part.sourceIndices[triangles[at+2]]].filter(id=>selected[id]);for(let i=0;i<ids.length;i++)for(let j=i+1;j<ids.length;j++){neighbours.get(ids[i]).push(ids[j]);neighbours.get(ids[j]).push(ids[i]);}}}
      const seen=new Uint8Array(selected.length);components=[];for(const start of neighbours.keys()){if(seen[start])continue;const stack=[start],component=[];seen[start]=1;while(stack.length){const vertex=stack.pop();component.push(vertex);for(const other of neighbours.get(vertex))if(!seen[other]){seen[other]=1;stack.push(other);}}if(component.length>=3)components.push(component);}nativeDetailComponentCache.set(kind,{rig:importedRig,components});
    }
    return components.map(vertices=>{const neutralFrame=detailComponentFrame(vertices,index=>importedRig.neutralPoint(index)),currentFrame=detailComponentFrame(vertices,index=>importedRig.worldPoint(index),neutralFrame.basis);return {vertices,neutralFrame,currentFrame};});
  }
  function fitRingToRingFinger(mesh){
    const side=positionBounds(mesh.restPositions).center[0]<0?'left':'right';
    const hand=partById[side+'_hand'];
    const proximal=importedRig?.accessoryJoint?.(side,'finger41');
    const next=importedRig?.accessoryJoint?.(side,'finger42');
    if(!hand||!proximal||!next)return 0;
    const axis=normal(sub(next,proximal)),center=blendPoint(proximal,next,.30),points=[];
    for(let at=0;at<hand.positions.length;at+=3){
      const point=Array.from(hand.positions.subarray(at,at+3));
      const delta=sub(point,center),along=dot(delta,axis);
      const distance=Math.hypot(...sub(delta,scale(axis,along)));
      if(Math.abs(along)<.020&&distance<.050)points.push(point);
    }
    const mean=points.length?positionBounds(points.flat()).center:center;
    const correction=sub(mean,center),radial=add(center,sub(correction,scale(axis,dot(correction,axis))));
    const radii=points.map(point=>{const delta=sub(point,radial);return Math.hypot(...sub(delta,scale(axis,dot(delta,axis))));});
    const radius=clamp((radii.length?percentile(radii,.80):.028)+.003,.022,.041);
    mesh.accessoryRegistration=[];
    return fitAuthoredBandToLandmark(mesh,{center:radial,axis},radius);
  }
  function alignDetailToNative(mesh,kind){
    const sourceComponents=meshTopologyComponents(mesh),allTargets=nativeDetailComponents(kind);if(!sourceComponents.length||!allTargets.length)return 0;
    const componentRecords=sourceComponents.map(vertices=>{const values=[];for(const vertex of vertices){const at=vertex*3;values.push(mesh.restPositions[at],mesh.restPositions[at+1],mesh.restPositions[at+2]);}return {vertices,rest:positionBounds(values),componentCount:1};}),targetCount=Math.min(10,allTargets.length);
    // Some MakeHuman toenail assets export the visible plate and its thin
    // underside as disconnected objects.  Matching those twenty shells one by
    // one can pair halves from neighbouring toes.  Cluster the nearest shells
    // on each foot first, so registration always moves one complete nail.
    const sourceRecords=[];
    for(const side of [-1,1]){
      const groups=componentRecords.filter(record=>(Math.sign(record.rest.center[0])||1)===side).map(record=>[record]),desired=Math.max(1,Math.round(targetCount/2));
      while(groups.length>desired){let pair=[0,1],distance=Infinity;for(let first=0;first<groups.length;first++)for(let second=first+1;second<groups.length;second++){const a=groups[first].reduce((sum,item)=>sum+item.rest.center[0],0)/groups[first].length,b=groups[second].reduce((sum,item)=>sum+item.rest.center[0],0)/groups[second].length,c=groups[first].reduce((sum,item)=>sum+item.rest.center[1],0)/groups[first].length,d=groups[second].reduce((sum,item)=>sum+item.rest.center[1],0)/groups[second].length,e=groups[first].reduce((sum,item)=>sum+item.rest.center[2],0)/groups[first].length,f=groups[second].reduce((sum,item)=>sum+item.rest.center[2],0)/groups[second].length,current=Math.hypot(a-b,c-d,e-f);if(current<distance){distance=current;pair=[first,second];}}groups[pair[0]].push(...groups[pair[1]]);groups.splice(pair[1],1);}
      for(const group of groups){const vertices=group.flatMap(record=>record.vertices),values=[];for(const vertex of vertices){const at=vertex*3;values.push(mesh.restPositions[at],mesh.restPositions[at+1],mesh.restPositions[at+2]);}sourceRecords.push({vertices,rest:positionBounds(values),componentCount:group.reduce((sum,item)=>sum+item.componentCount,0)});}
    }
    const usage=new Set(),assigned=[];let largest=0,matched=0;
    for(const side of [-1,1]){
      const sideSources=sourceRecords.filter(record=>(Math.sign(record.rest.center[0])||1)===side),sideTargets=allTargets.filter(target=>(Math.sign(target.neutralFrame.origin[0])||1)===side).sort((a,b)=>b.vertices.length-a.vertices.length).slice(0,sideSources.length);
      if(kind==='toeNails'){
        // Across different base bodies the spacing changes enough that a
        // nearest-centre assignment can swap the hallux and second toe.  Toe
        // order itself is invariant: nearest the body centre is the big toe,
        // then the remaining plates progress laterally.
        sideSources.sort((a,b)=>Math.abs(a.rest.center[0])-Math.abs(b.rest.center[0]));sideTargets.sort((a,b)=>Math.abs(a.neutralFrame.origin[0])-Math.abs(b.neutralFrame.origin[0]));
        for(let index=0;index<Math.min(sideSources.length,sideTargets.length);index++){const record=sideSources[index],target=sideTargets[index];usage.add(target);assigned.push({record,target});matched+=record.componentCount;}
      }else for(const record of sideSources){let targetRecord=null,bestDistance=Infinity;for(const target of sideTargets){if(usage.has(target))continue;const distance=Math.hypot(...sub(record.rest.center,target.neutralFrame.origin));if(distance<bestDistance){bestDistance=distance;targetRecord=target;}}if(!targetRecord)continue;usage.add(targetRecord);assigned.push({record,target:targetRecord});matched+=record.componentCount;}
    }
    for(const {record,target} of assigned){const neutral=target.neutralFrame,current=target.currentFrame,axisScale=current.extent.map((value,axis)=>clamp(value/neutral.extent[axis],.65,1.55));for(const vertex of record.vertices){const at=vertex*3,rest=[mesh.restPositions[at],mesh.restPositions[at+1],mesh.restPositions[at+2]],delta=sub(rest,record.rest.center),local=neutral.axes.map(axis=>dot(delta,axis)),value=current.origin.slice();for(let frameAxis=0;frameAxis<3;frameAxis++)for(let axis=0;axis<3;axis++)value[axis]+=current.axes[frameAxis][axis]*local[frameAxis]*axisScale[frameAxis];for(let axis=0;axis<3;axis++){largest=Math.max(largest,Math.abs(value[axis]-mesh.positions[at+axis]));mesh.positions[at+axis]=value[axis];}}}
    if(mesh.fitStats)mesh.fitStats.detailRegistration={sourceComponents:sourceComponents.length,sourceGroups:sourceRecords.length,targetComponents:allTargets.length,matched,targetMatched:assigned.length};
    return largest;
  }
  function fitFacialHairToMouth(mesh){
    const mouth=bodyPrimitiveBounds('mouth');if(!mouth||!mesh.bindSurfaceIndices||!mesh.vertexNeighbours)return 0;const count=mesh.positions.length/3,seeds=new Uint8Array(count),influence=new Float32Array(count);let seedCount=0;
    // Bindings that touch the lip surface are reliable anatomical landmarks.
    // Use topology rings around them so the moustache, mouth surround and
    // adjoining beard move as one continuous sheet instead of opening seams.
    for(let vertex=0;vertex<count;vertex++){const at=vertex*3;let hits=0;for(let corner=0;corner<3;corner++)if(importedRig.primitiveKind?.(mesh.bindSurfaceIndices[at+corner])==='mouth')hits++;if(hits){seeds[vertex]=1;influence[vertex]=1;seedCount++;}}
    if(seedCount<4)return 0;let frontier=seeds;
    for(let ring=1;ring<=3;ring++){const next=new Uint8Array(count),weight=1-ring*.22;for(let vertex=0;vertex<count;vertex++)if(frontier[vertex])for(const neighbour of mesh.vertexNeighbours[vertex])if(!influence[neighbour]){next[neighbour]=1;influence[neighbour]=Math.max(influence[neighbour],weight);}frontier=next;}
    const sourceValues=[];for(let vertex=0;vertex<count;vertex++)if(seeds[vertex]){const at=vertex*3;sourceValues.push(mesh.positions[at],mesh.positions[at+1],mesh.positions[at+2]);}if(sourceValues.length<12)return 0;
    const source=positionBounds(sourceValues),sourceSize=boundsSize(source),mouthSize=boundsSize(mouth),beard=/beard/i.test(mesh.id),desiredWidth=mouthSize[0]*(beard?1.64:1.48)+.008,desiredHeight=mouthSize[1]*(beard?1.62:.72)+.008,scaleX=clamp(desiredWidth/sourceSize[0],.88,1.18),scaleY=clamp(desiredHeight/sourceSize[1],.86,1.16),targetY=mouth.center[1]+(beard ? .006 : mouthSize[1]*.58),targetFront=mouth.max[2]+.004,moveX=clamp(mouth.center[0]-source.center[0],-.035,.035),moveY=clamp(targetY-source.center[1],-.045,.045),scaledFront=source.center[2]+(source.max[2]-source.center[2]),moveZ=clamp(targetFront-scaledFront,-.024,.025);let largest=0;
    for(let vertex=0;vertex<count;vertex++){const weight=influence[vertex];if(!weight)continue;const at=vertex*3,desired=[source.center[0]+(mesh.positions[at]-source.center[0])*scaleX+moveX,source.center[1]+(mesh.positions[at+1]-source.center[1])*scaleY+moveY,mesh.positions[at+2]+moveZ];for(let axis=0;axis<3;axis++){const change=(desired[axis]-mesh.positions[at+axis])*weight;mesh.positions[at+axis]+=change;largest=Math.max(largest,Math.abs(change));}}
    return largest;
  }
  function clearBeardLipContour(mesh) {
    if(!/beard/i.test(mesh.id))return 0;
    const mouth=bodyPrimitiveBounds('mouth');
    if(!mouth)return 0;
    const [width,height]=boundsSize(mouth);
    const halfWidth=width*.53,halfHeight=height*.55;
    let largest=0;
    for(let at=0;at<mesh.positions.length;at+=3){
      const x=mesh.positions[at]-mouth.center[0],y=mesh.positions[at+1]-mouth.center[1];
      if(mesh.positions[at+2]<mouth.min[2]-.028||Math.abs(y)>=halfHeight||Math.abs(x)<halfWidth*.30)continue;
      const lipEdge=halfWidth*Math.sqrt(1-(y/halfHeight)**2);
      const shift=clamp(lipEdge+.006-Math.abs(x),0,.032);
      mesh.positions[at]+=Math.sign(x)*shift;
      largest=Math.max(largest,shift);
    }
    return largest;
  }
  function sealCenteredGarment(mesh){
    if(!['Tops','Dresses','Bottoms','Skirts'].includes(mesh.catalog?.category)||/open|cardigan|jacket|coat|vest/i.test(mesh.id))return 0;
    let largest=0,count=0;
    // Closed garments often export the front centre as two coincident UV
    // borders. Independent proxy weights can pull those borders apart on wide
    // chests or hips. Preserve the authored centreline contact without
    // changing genuinely open-front garments.
    for(let at=0;at<mesh.positions.length;at+=3){if(Math.abs(mesh.restPositions[at])>.012)continue;const change=-mesh.positions[at];mesh.positions[at]=0;largest=Math.max(largest,Math.abs(change));count++;}
    if(mesh.fitStats)mesh.fitStats.centerlineVertices=count;
    return largest;
  }
  function fitCrochetDressSkirt(mesh){
    // Fit the skirt from its waistband so adjacent lace vertices cannot
    // inherit unrelated thigh movements from the imported proxy.
    const source=mesh.restPositions,restWaist=[],fittedWaist=[];
    for(let at=0;at<source.length;at+=3){
      if(source[at+1]<.37||source[at+1]>.62)continue;
      restWaist.push(...source.subarray(at,at+3));
      fittedWaist.push(...mesh.positions.subarray(at,at+3));
    }
    if(!restWaist.length)return;
    const rest=positionBounds(restWaist),fitted=positionBounds(fittedWaist);
    const restSize=boundsSize(rest),size=boundsSize(fitted);
    const fitScale=[clamp(size[0]/restSize[0],.84,1.31),bodySettings.heightCm/178,
      clamp(size[2]/restSize[2],.83,1.30)];
    for(let at=0;at<source.length;at+=3){
      const blend=1-step01(-.05,.48,source[at+1]);
      if(!blend)continue;
      for(let axis=0;axis<3;axis++){
        const fittedPoint=fitted.center[axis]+(source[at+axis]-rest.center[axis])*fitScale[axis];
        mesh.positions[at+axis]+=(fittedPoint-mesh.positions[at+axis])*blend;
      }
    }
  }
  function constrainDressToBodyHeight(mesh){
    if(mesh.catalog?.category!=='Dresses'||!partById.left_foot||!partById.right_foot)return 0;
    const bounds=positionBounds(mesh.positions),footFloor=Math.min(positionBounds(partById.left_foot.positions).min[1],positionBounds(partById.right_foot.positions).min[1])-.08;
    if(bounds.min[1]>=footFloor)return 0;
    // Full-length MakeHuman garments sometimes inherit a cumulative vertical
    // proxy error from every leg section. Keep the neckline fixed and compress
    // only the longitudinal span so the authored hem finishes at the feet.
    const span=Math.max(.001,bounds.max[1]-bounds.min[1]),targetSpan=Math.max(.001,bounds.max[1]-footFloor),scale=clamp(targetSpan/span,.45,1);let largest=0;
    for(let at=1;at<mesh.positions.length;at+=3){const value=bounds.max[1]-(bounds.max[1]-mesh.positions[at])*scale;largest=Math.max(largest,Math.abs(value-mesh.positions[at]));mesh.positions[at]=value;}
    if(mesh.fitStats){mesh.fitStats.bodyHeightScale=scale;mesh.fitStats.maxMotion=Math.max(mesh.fitStats.maxMotion||0,largest);}return largest;
  }
  function fitTrouserWaist(mesh){
    const navel=bundledNavels[importedRig?.bundledModel];
    if(!navel)return;
    // Use the garment's front rim to preserve its front-to-back rise. Only
    // high openings can end up beyond the current body's natural waist.
    const source=mesh.restPositions,frontHeights=[],rim=[];
    for(let at=0;at<source.length;at+=3){
      if(source[at+2]>-.25&&Math.abs(source[at])>.13)frontHeights.push(source[at+1]);
    }
    if(!frontHeights.length)return;
    const edge=Math.max(...frontHeights);
    const sourceTop=percentile(frontHeights.filter(height=>height>=edge-.18),.90);
    const highRise=sourceTop>=.80;
    let drop=0;
    if(highRise){
      for(let at=0;at<source.length;at+=3){
        if(source[at+1]>=sourceTop-.065&&source[at+2]>-.25&&Math.abs(source[at])>.13)rim.push(mesh.positions[at+1]);
      }
      const landmark=importedRig.surfaceAttachment([0,navel[0],navel[3]]);
      if(landmark&&rim.length){
        const navelHeight=landmark.ids.reduce((value,id,corner)=>value+importedRig.worldPoint(id)[1]*landmark.weights[corner],0);
        drop=clamp(percentile(rim,.78)-navelHeight+.025,0,.24);
      }
    }
    let largest=0;
    for(let at=0;at<source.length;at+=3){
      const blend=step01(sourceTop-.45,sourceTop-.035,source[at+1]);
      if(!blend)continue;
      mesh.positions[at+1]-=blend*drop;
      const point=Array.from(mesh.positions.subarray(at,at+3));
      const surface=nearestCurrentGarmentLocalSurface(point,'pelvis');
      if(!surface||Math.abs(surface.normal[1])>.70)continue;
      const gap=dot(sub(point,surface.anchor),surface.normal);
      const buckle=source[at+2]>-.25&&Math.abs(source[at])<.115;
      const ease=buckle?.075:highRise?.044:.067;
      const correction=clamp(gap-ease,0,.085)*blend;
      mesh.positions[at]-=surface.normal[0]*correction;
      mesh.positions[at+2]-=surface.normal[2]*correction;
      largest=Math.max(largest,correction);
    }
    if(mesh.fitStats)mesh.fitStats.waistRegistration={drop,maxThicknessCorrection:largest};
  }

  function preserveDressSleeveDrape(mesh){
    // This dress has an open drape joined to the skirt and bodice. Its distal
    // panel has no fitted cuff; preserve that panel across body forms.
    const frames={};
    for(const side of ['left','right']){
      frames[side]={upper:anatomicalPartFrame(side+'_upper_arm'),lower:anatomicalPartFrame(side+'_forearm')};
    }
    for(let at=0;at<mesh.positions.length;at+=3){
      const rest=mesh.restPositions.subarray(at,at+3),[x,y]=rest;
      const breadth=Math.abs(x),side=x<0?'left':'right';
      const weight=step01(.77,1.20,breadth)*step01(.20,.61,y)*.72;
      if(!weight)continue;
      const frame=frames[side];
      const proximal=pointThroughAnatomicalFrame(rest,frame.upper),distal=pointThroughAnatomicalFrame(rest,frame.lower);
      const draped=blendPoint(proximal,distal,step01(1.05,1.38,breadth));
      const fitted=blendPoint(mesh.positions.subarray(at,at+3),draped,weight);
      const outward=sleeveOutward(fitted,side);
      if(outward){
        const edgeWeight=step01(.96,1.28,breadth)*(1-step01(1.38,1.69,breadth));
        // Ease the folded inner drape off the elbow while keeping the open edge.
        for(let axis=0;axis<3;axis++)fitted[axis]+=outward[axis]*edgeWeight*weight*.07;
      }
      mesh.positions.set(fitted,at);
    }
  }

  function allowSkirtHipEase(mesh){
    // Leave room over both hip crests before fitting individual triangles.
    // The local contact solver alone can push neighboring side panels in
    // different directions when a tight skirt sits inside the hip surface.
    for(let at=0;at<mesh.positions.length;at+=3){
      const x=mesh.restPositions[at],y=mesh.restPositions[at+1],z=mesh.restPositions[at+2];
      const hip=step01(-1.20,-.61,y)*(1-step01(.18,.67,y));
      const side=step01(.35,.68,Math.abs(x))*(1-step01(.27,.53,Math.abs(z+.32)));
      mesh.positions[at]+=Math.sign(x)*hip*side*.085;
    }
  }

  function shouldRefineBottoms(mesh){
    // Full drapes already carry their own folds and dense authored geometry.
    // Refining them spends most of its time searching open space around the legs.
    return mesh.count<18000&&!/ruffle|harem|gored|flared|wide.leg/i.test(mesh.id);
  }

  const garmentRefinements=new Map();
  let garmentRefinementFrame=0;
  function scheduleGarmentRefinement(mesh,options){
    garmentRefinements.set(mesh.id,{mesh,revision:appearanceFitRevision,work:rebuildGarmentRenderSurface(mesh,options)});
    if(!garmentRefinementFrame)garmentRefinementFrame=requestAnimationFrame(runGarmentRefinements);
  }

  function runGarmentRefinements(){
    garmentRefinementFrame=0;
    const deadline=performance.now()+7;
    for(const [id,job] of garmentRefinements){
      if(job.revision!==appearanceFitRevision||!bodySettings.equippedAssets.includes(id)||meshAppearanceCache.get(id)!==job.mesh){
        garmentRefinements.delete(id);
        // Re-equipping an item at the same body revision must restart an
        // incomplete fit. Finished garments can still reuse their buffers.
        if(job.mesh.fitRevision===job.revision)job.mesh.fitRevision=-1;
        continue;
      }
      try{
        let complete=false;
        while(!complete&&performance.now()<deadline)complete=job.work.next().done;
        if(!complete){
          garmentRefinements.delete(id);
          garmentRefinements.set(id,job);
          break;
        }
        requestDraw();
      }catch(error){console.warn('Could not refine garment',id,error);}
      garmentRefinements.delete(id);
    }
    if(garmentRefinements.size)garmentRefinementFrame=requestAnimationFrame(runGarmentRefinements);
  }

  const classicPantyhoseId='underwear01_cc0_kwnet_at_pantyhose01';
  function updateMeshAppearanceAsset(mesh) {
    if(mesh.catalog?.category==='Hats'){
      // Hats are manufactured rigid objects. Never replay a per-vertex
      // MakeHuman proxy on them: that is what tore brims, squeezed crowns and
      // produced different shapes for the two body models. A single uniform
      // head-frame scale plus a scalp-contact translation preserves every
      // authored seam and decorative component.
      cleanAuthoredHatGeometry(mesh);mesh.positions.set(mesh.restPositions);prepareSurfaceBindings(mesh);const fitted=fitRigidHatToHead(mesh),contact=seatRigidHatOnScalp(mesh);mesh.fitStats={bound:!!fitted,deformationMode:'rigid head fit',maxMotion:Math.max(fitted?.maxMotion||0,contact),maxOffset:0,maxClearanceCorrection:contact,invalidVertices:fitted?.invalid||0,uniformScale:(fitted?.uniform||1)*(mesh.hatUniformScale||1),placementCalibration:mesh.hatPlacementCalibration||[0,0,0],sourceError:mesh.bindSourceError};
      weldCoincidentAssetSeams(mesh);recomputeNormals(mesh);gl.bindBuffer(gl.ARRAY_BUFFER,mesh.pb);gl.bufferData(gl.ARRAY_BUFFER,mesh.positions,gl.DYNAMIC_DRAW);gl.bindBuffer(gl.ARRAY_BUFFER,mesh.nb);gl.bufferData(gl.ARRAY_BUFFER,mesh.normals,gl.DYNAMIC_DRAW);return;
    }
    if(mesh.catalog?.category==='Shoes'){
      mesh.positions.set(mesh.restPositions);const motion=fitAuthoredExtremity(mesh);mesh.fitStats={bound:true,deformationMode:'authored per-foot frame transfer + anatomical footwear envelope',maxMotion:motion,maxOffset:0,maxClearanceCorrection:0,invalidVertices:0,sourceError:null};weldCoincidentAssetSeams(mesh);recomputeNormals(mesh);gl.bindBuffer(gl.ARRAY_BUFFER,mesh.pb);gl.bufferData(gl.ARRAY_BUFFER,mesh.positions,gl.DYNAMIC_DRAW);gl.bindBuffer(gl.ARRAY_BUFFER,mesh.nb);gl.bufferData(gl.ARRAY_BUFFER,mesh.normals,gl.DYNAMIC_DRAW);return;
    }
    if(mesh.catalog?.category==='Gloves'){
      // Several glove proxies in the community packs reference unrelated torso
      // or opposite-arm vertices. Smoothing that bad displacement merely turns
      // the glove into a coloured smear. Register the authored glove itself to
      // the current hand/forearm frames, preserving every cuff and finger shell.
      mesh.positions.set(mesh.restPositions);const motion=fitAuthoredExtremity(mesh);
      mesh.fitStats={bound:true,deformationMode:'authored per-hand and forearm frame transfer + anatomical glove envelope',maxMotion:motion,maxOffset:0,maxClearanceCorrection:0,invalidVertices:0,sourceError:null};weldCoincidentAssetSeams(mesh);recomputeNormals(mesh);if(/toigo_gloves_(?:short|medium|long)$|hero_heroine_gloves_4$/.test(mesh.id))scheduleGarmentRefinement(mesh,{regions:['arms'],gloveFit:true,clearance:.018,depth:0});gl.bindBuffer(gl.ARRAY_BUFFER,mesh.pb);gl.bufferData(gl.ARRAY_BUFFER,mesh.positions,gl.DYNAMIC_DRAW);gl.bindBuffer(gl.ARRAY_BUFFER,mesh.nb);gl.bufferData(gl.ARRAY_BUFFER,mesh.normals,gl.DYNAMIC_DRAW);return;
    }
    if(mesh.catalog?.placement?.startsWith('watch-')){
      mesh.positions.set(mesh.restPositions);const motion=fitStandaloneWatch(mesh);mesh.fitStats={bound:true,deformationMode:'rigid articulated wristwatch fit',maxMotion:motion,maxOffset:0,maxClearanceCorrection:0,invalidVertices:0,sourceError:null};weldCoincidentAssetSeams(mesh);recomputeNormals(mesh);gl.bindBuffer(gl.ARRAY_BUFFER,mesh.pb);gl.bufferData(gl.ARRAY_BUFFER,mesh.positions,gl.DYNAMIC_DRAW);gl.bindBuffer(gl.ARRAY_BUFFER,mesh.nb);gl.bufferData(gl.ARRAY_BUFFER,mesh.normals,gl.DYNAMIC_DRAW);return;
    }
    if(mesh.catalog?.category==='Rings'){
      mesh.positions.set(mesh.restPositions);const motion=fitRingToRingFinger(mesh);mesh.fitStats={bound:true,deformationMode:'native ring-finger registration',maxMotion:motion,maxOffset:0,maxClearanceCorrection:motion,invalidVertices:0,sourceError:null,accessoryRegistration:mesh.accessoryRegistration};weldCoincidentAssetSeams(mesh);recomputeNormals(mesh);gl.bindBuffer(gl.ARRAY_BUFFER,mesh.pb);gl.bufferData(gl.ARRAY_BUFFER,mesh.positions,gl.DYNAMIC_DRAW);gl.bindBuffer(gl.ARRAY_BUFFER,mesh.nb);gl.bufferData(gl.ARRAY_BUFFER,mesh.normals,gl.DYNAMIC_DRAW);return;
    }
    if(mesh.catalog?.category==='Wrist accessories'){
      mesh.positions.set(mesh.restPositions);const motion=fitRigidWristAccessory(mesh);mesh.fitStats={bound:true,deformationMode:'rigid anatomical wrist registration',maxMotion:motion,maxOffset:0,maxClearanceCorrection:0,invalidVertices:0,sourceError:null,accessoryRegistration:mesh.accessoryRegistration};weldCoincidentAssetSeams(mesh);recomputeNormals(mesh);gl.bindBuffer(gl.ARRAY_BUFFER,mesh.pb);gl.bufferData(gl.ARRAY_BUFFER,mesh.positions,gl.DYNAMIC_DRAW);gl.bindBuffer(gl.ARRAY_BUFFER,mesh.nb);gl.bufferData(gl.ARRAY_BUFFER,mesh.normals,gl.DYNAMIC_DRAW);return;
    }
    if(mesh.catalog?.category==='Underlayers'&&/sock|stocking|pantyhose|leg.warmer/i.test(`${mesh.id} ${mesh.catalog?.name||''}`)){
      mesh.positions.set(mesh.restPositions);let motion=0,bound=updateMakeHumanBoundAsset(mesh);
      const closed=!/pantyhose|leg.warmer/i.test(mesh.id)&&mesh.restPositions.some((value,at)=>at%3===1&&value<-3.10);
      const classicPantyhose=mesh.id===classicPantyhoseId;
      if(classicPantyhose){
        motion=bound?mesh.fitStats.maxMotion:fitContinuousLimbLayer(mesh,'lower');
        // Keep the waist and seat attached to the pantyhose proxy. From the
        // knee down, transfer to the same calf and foot anchors as stockings.
        motion=Math.max(motion,fitHosiery(mesh,y=>1-step01(-1.84,-1.30,y),.021));
        // The leg mesh covers individual toes. Keep the fabric bridging the
        // toe gaps smoothly while retaining the ankle's fitted contour.
        regularizeProxyDeformation(mesh,4,.58,vertex=>1-step01(-3.23,-3.04,mesh.restPositions[vertex*3+1]));
      }else if(closed)motion=fitHosiery(mesh);
      else {
        motion=bound?mesh.fitStats.maxMotion||0:fitContinuousLimbLayer(mesh,'lower');
        motion=Math.max(motion,fitCloseFittingLimbEnvelope(mesh));
      }mesh.fitStats={...(mesh.fitStats||{}),bound:!!bound,deformationMode:bound?'MakeHuman hosiery proxy binding + anatomical limb envelope':'continuous authored foot-calf-thigh frame transfer + anatomical limb envelope',maxMotion:motion,maxOffset:mesh.fitStats?.maxOffset||0,maxClearanceCorrection:motion,invalidVertices:mesh.fitStats?.invalidVertices||0,sourceError:mesh.fitStats?.sourceError||null};
      weldCoincidentAssetSeams(mesh);
      recomputeNormals(mesh);
      if(classicPantyhose)scheduleGarmentRefinement(mesh,{regions:['pelvis','legs'],clearance:.034,useCurrentSide:true});
      gl.bindBuffer(gl.ARRAY_BUFFER,mesh.pb);gl.bufferData(gl.ARRAY_BUFFER,mesh.positions,gl.DYNAMIC_DRAW);gl.bindBuffer(gl.ARRAY_BUFFER,mesh.nb);gl.bufferData(gl.ARRAY_BUFFER,mesh.normals,gl.DYNAMIC_DRAW);return;
    }
    if(mesh.catalog?.category==='Hair'){
      const proxyBound=!!importedRig.bundledModel&&updateMakeHumanBoundAsset(mesh);
      if(!proxyBound){mesh.positions.set(mesh.restPositions);mesh.fitStats={bound:false,invalidVertices:0};}
      mesh.fitStats.maxMotion=fitAuthoredHair(mesh,proxyBound);
      mesh.fitStats.deformationMode='authored scalp fit';
      mesh.fitStats.bound=true;
      weldCoincidentAssetSeams(mesh);recomputeNormals(mesh);
      gl.bindBuffer(gl.ARRAY_BUFFER,mesh.pb);gl.bufferData(gl.ARRAY_BUFFER,mesh.positions,gl.DYNAMIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER,mesh.nb);gl.bufferData(gl.ARRAY_BUFFER,mesh.normals,gl.DYNAMIC_DRAW);
      return;
    }
    if(updateMakeHumanBoundAsset(mesh)){
      // MakeHuman's authored proxy equation is the source of truth. It fits
      // each asset vertex to the same base vertices used by MakeHuman itself,
      // so body morphs and poses cannot detach footwear, hair or face details.
      if(mesh.catalog?.category==='Necklaces'){mesh.fitStats.deformationMode+=' + authored jewelry surface fit';}
      else if(mesh.catalog?.category==='Eyewear'){
        // A valid MakeHuman proxy is a good first-stage attachment, but its
        // source head is not guaranteed to share this model's eye spacing or
        // ear width. Apply the same rigid eye/ear registration used by
        // proxy-less frames so every lens sits over an eye and the temples
        // remain bounded by the head.
        mesh.fitStats.maxMotion=Math.max(mesh.fitStats.maxMotion,alignEyewearToFace(mesh));mesh.fitStats.deformationMode+=' + anatomical head frame registration';
      }
      else if(mesh.catalog?.category==='Facial hair'){
        // MakeHuman facial hair already carries the same proxy binding as the
        // face. Preserve that authored mouth opening, and only prevent the mesh
        // from sinking through the skin. Radially reshaping the opening creates
        // broken moustache ends and angular holes on full beards.
        prepareSurfaceBindings(mesh);mesh.fitStats.maxMotion=Math.max(mesh.fitStats.maxMotion,regularizeProxyDeformation(mesh,4,.55),fitFacialHairToMouth(mesh),clearBeardLipContour(mesh),seatFacialHair(mesh));mesh.fitStats.deformationMode+=' + topology-regularized landmark face fit';
      }
      else if(['Finger nails','Toe nails'].includes(mesh.catalog?.category)){prepareSurfaceBindings(mesh);const kind=mesh.catalog.category==='Finger nails'?'fingerNails':'toeNails';mesh.fitStats.maxMotion=Math.max(mesh.fitStats.maxMotion,alignDetailToNative(mesh,kind));mesh.fitStats.deformationMode+=' + native nail-surface registration';}
      else if(mesh.catalog?.category==='Shoes')mesh.fitStats.deformationMode+=' + per-foot authored proxy fit';
      else if(mesh.catalog?.category==='Gloves')mesh.fitStats.deformationMode+=' + per-hand authored proxy fit';
      else if(['Tops','Dresses','Bottoms','Skirts','Underlayers'].includes(mesh.catalog?.category)){
        // The proxy already maps every garment vertex to its intended body
        // neighbourhood.  Nearest-limb envelopes and world-space leg shells
        // applied after that mapping pulled disconnected panels across the
        // crotch, shoulder, forearm and ankle.  Preserve the authored field;
        // only reunite export duplicates in weldCoincidentAssetSeams below.
        // The authored proxy already provides a closed, continuous garment.
        // A second nearest-surface correction displaced UV/material duplicates
        // along different body normals, opening the forearms, waist, crotch
        // and inseams. Preserve the proxy deformation and reunite duplicates
        // once in weldCoincidentAssetSeams below.
        const category=mesh.catalog?.category,sleeveLayer=category==='Underlayers'&&/armsleeve/i.test(`${mesh.id} ${mesh.catalog?.name||''}`)||['Tops','Dresses'].includes(category);
        if(category==='Bottoms'){
          mesh.fitStats.maxMotion=Math.max(mesh.fitStats.maxMotion,regularizeProxyDeformation(mesh,2,.28));
          mesh.fitStats.deformationMode+=' + topology-regularized proxy field';
        }
        if(sleeveLayer&&/armsleeve|knitted_sweater|fisherman_sweater/.test(mesh.id)){
          mesh.fitStats.maxMotion=Math.max(mesh.fitStats.maxMotion,fitFittedSleeve(mesh,category==='Underlayers'));
          if(/sweater/.test(mesh.id))reserveSweaterElbowRoom(mesh);
        }
        if(category==='Dresses')constrainDressToBodyHeight(mesh);
        mesh.fitStats.deformationMode+=sleeveLayer?' + authored garment topology preserved + anatomical sleeve envelope':' + authored garment topology preserved';
        // Solve after the proxy field, topology regularisation and any height
        // constraint have reached their final state.  This ordering prevents a
        // later seam weld from pulling corrected vertices back through skin.
        weldCoincidentAssetSeams(mesh);mesh.fitStats.deformationMode+=' + coincident export seams welded';
      }
    }else if(rigidHeadCategories.has(mesh.catalog?.category)&&prepareSurfaceBindings(mesh)){
      const paired=pairedHeadCategories.has(mesh.catalog.category),groups={all:[[],[],[]],left:[[],[],[]],right:[[],[],[]]},count=mesh.restPositions.length/3,stride=Math.max(1,Math.floor(count/900));let invalid=0,maxMotion=0;
      for(let vertex=0;vertex<count;vertex+=stride){const at=vertex*3,ids=[mesh.bindSurfaceIndices[at],mesh.bindSurfaceIndices[at+1],mesh.bindSurfaceIndices[at+2]],weights=[mesh.bindSurfaceWeights[at],mesh.bindSurfaceWeights[at+1],mesh.bindSurfaceWeights[at+2]],anchor=[0,0,0];for(let corner=0;corner<3;corner++){const point=importedRig.worldPoint(ids[corner]);for(let axis=0;axis<3;axis++)anchor[axis]+=point[axis]*weights[corner];}const group=paired?(mesh.restPositions[at]<0?groups.left:groups.right):groups.all;for(let axis=0;axis<3;axis++)group[axis].push(anchor[axis]-mesh.bindGuidePositions[at+axis]);}
      const translations={};for(const [name,axes] of Object.entries(groups))translations[name]=axes.map(median);
      for(let vertex=0;vertex<count;vertex++){const at=vertex*3,translation=translations[paired?(mesh.restPositions[at]<0?'left':'right'):'all'];for(let axis=0;axis<3;axis++){const value=mesh.restPositions[at+axis]+translation[axis];mesh.positions[at+axis]=value;if(!Number.isFinite(value))invalid++;maxMotion=Math.max(maxMotion,Math.abs(translation[axis]));}}
      if(mesh.catalog.category==='Eyes')maxMotion=Math.max(maxMotion,alignEyesToSockets(mesh));
      else if(['Eyebrows','Eyelashes'].includes(mesh.catalog.category))maxMotion=Math.max(maxMotion,alignPeriocularAsset(mesh));
      else if(mesh.catalog.category==='Eyewear')maxMotion=Math.max(maxMotion,alignEyewearToFace(mesh));
      mesh.fitStats={bound:true,deformationMode:mesh.lidRootCount?'paired anatomical head frames + eyelid skin anchors':paired?'paired anatomical head frames':'rigid anatomical head frame',lidRootCount:mesh.lidRootCount||undefined,maxMotion,maxOffset:0,maxClearanceCorrection:0,invalidVertices:invalid/3,sourceError:mesh.bindSourceError};
    }else if(prepareSurfaceBindings(mesh)){
      let maxMotion=0,maxOffset=0,maxClearanceCorrection=0,invalid=0;const preserveAuthoredShape=['Tops','Dresses','Bottoms','Skirts','Underlayers','Shoes','Gloves'].includes(mesh.catalog?.category),clearance=appearanceClearance(mesh.catalog?.category);
      for(let vertex=0;vertex<mesh.restPositions.length/3;vertex++){
        const at=vertex*3,ids=[mesh.bindSurfaceIndices[at],mesh.bindSurfaceIndices[at+1],mesh.bindSurfaceIndices[at+2]],weights=[mesh.bindSurfaceWeights[at],mesh.bindSurfaceWeights[at+1],mesh.bindSurfaceWeights[at+2]],points=ids.map(index=>importedRig.worldPoint(index)),anchor=[0,0,0];
        for(let corner=0;corner<3;corner++)for(let axis=0;axis<3;axis++)anchor[axis]+=points[corner][axis]*weights[corner];const motion=[anchor[0]-mesh.bindNeutralAnchors[at],anchor[1]-mesh.bindNeutralAnchors[at+1],anchor[2]-mesh.bindNeutralAnchors[at+2]],local=[mesh.bindLocalOffsets[at],mesh.bindLocalOffsets[at+1],mesh.bindLocalOffsets[at+2]],rest=preserveAuthoredShape?mesh.restPositions:mesh.bindRestPositions;let position;
        if(mesh.catalog?.category==='Bottoms'){
          // Move the authored trouser topology through a continuous hip/knee
          // field first. The residual between that field and the body's actual
          // skinned attachment carries measurements and model-specific joint
          // corrections without letting neighbouring cloth vertices inherit
          // unrelated triangle frames at the crotch or knee.
          const neutralAnchor=[mesh.bindNeutralAnchors[at],mesh.bindNeutralAnchors[at+1],mesh.bindNeutralAnchors[at+2]],posedRest=poseBottomsPoint([mesh.restPositions[at],mesh.restPositions[at+1],mesh.restPositions[at+2]]),posedAnchor=poseBottomsPoint(neutralAnchor);position=posedRest.map((value,axis)=>value+anchor[axis]-posedAnchor[axis]);
        }else position=[rest[at]+motion[0],rest[at+1]+motion[1],rest[at+2]+motion[2]];
        if(preserveAuthoredShape){const frame=boundAttachmentFrame(mesh,at,points,anchor),distance=dot(sub(position,anchor),frame.n),correction=Math.min(.025,Math.max(0,clearance-distance));if(correction){for(let axis=0;axis<3;axis++)position[axis]+=frame.n[axis]*correction;maxClearanceCorrection=Math.max(maxClearanceCorrection,correction);}}maxMotion=Math.max(maxMotion,Math.hypot(...motion));maxOffset=Math.max(maxOffset,Math.hypot(...local));for(let axis=0;axis<3;axis++){const value=position[axis];mesh.positions[at+axis]=value;if(!Number.isFinite(value))invalid++;}
      }
      if(mesh.catalog?.category==='Shoes')maxMotion=Math.max(maxMotion,alignShoesToFeet(mesh),fitLowerLegLayer(mesh),enforceSurfaceClearance(mesh,appearanceClearance('Shoes'),.080));
      else if(mesh.catalog?.category==='Gloves')maxMotion=Math.max(maxMotion,alignGlovesToHands(mesh),enforceSurfaceClearance(mesh,appearanceClearance('Gloves'),.080));
      else if(mesh.catalog?.category==='Bottoms'){
        const legPose=Math.max(Math.abs(pose.leftHip||0),Math.abs(pose.rightHip||0),Math.abs(pose.leftKnee||0),Math.abs(pose.rightKnee||0));
        // Preserve the authored two-leg topology. The retired radial
        // `fitBottomsOutsideLegSurface` pass treated the crotch as two
        // independent cylindrical shells and pulled the inner panels apart,
        // producing the long triangular holes visible from close camera
        // positions. Surface clearance and seam welding are sufficient once
        // the continuous garment displacement field has been regularized.
        maxMotion=Math.max(maxMotion,shouldRefineBottoms(mesh)?resolveGarmentSurfacePenetration(mesh,['legs','pelvis']):0,sealCenteredGarment(mesh));
      }
      else maxMotion=Math.max(maxMotion,sealCenteredGarment(mesh));
      mesh.fitStats={bound:true,deformationMode:mesh.catalog?.category==='Shoes'?'topology-preserving body displacement field + per-foot contact alignment':mesh.catalog?.category==='Gloves'?'topology-preserving body displacement field + per-hand contact alignment':preserveAuthoredShape?'topology-preserving body displacement field':'surface-fitted detail displacement field',maxMotion,maxOffset,maxClearanceCorrection,invalidVertices:invalid/3,sourceError:mesh.bindSourceError,proxyCompatibility:mesh.proxyCompatibility||null};
    }else {for(let i=0;i<mesh.restPositions.length;i+=3){const transformed=transformAppearancePoint(mesh.id,[mesh.restPositions[i],mesh.restPositions[i+1],mesh.restPositions[i+2]]);mesh.positions.set(transformed,i);}if(mesh.catalog?.category==='Eyewear'){const correction=alignEyewearToFace(mesh);mesh.fitStats={bound:true,deformationMode:'fallback rigid anatomical head frame',maxMotion:correction,minScale:1,maxScale:1,maxOffset:0,maxClearanceCorrection:0,invalidVertices:0,sourceError:null};}else mesh.fitStats={bound:false,minScale:1,maxScale:1,maxOffset:0,invalidVertices:0,sourceError:null};}
    if(mesh.id==='dress02_cc_by_elvs_crochet_baby_doll')fitCrochetDressSkirt(mesh);
    if(mesh.id==='dress02_cc_by_elvs_goddess_dress6')preserveDressSleeveDrape(mesh);
    if(mesh.catalog?.category==='Bottoms'){
      const knees=Object.fromEntries(['left','right'].map(side=>[side,importedRig.accessoryJoint(side,'lowerleg01')]));
      const kneeClearance=.040;
      for(let at=0;at<mesh.positions.length;at+=3){
        const y=mesh.restPositions[at+1],x=mesh.positions[at],z=mesh.positions[at+2];
        const seat=step01(-1.38,-.50,y);
        const side=step01(.10,.39,Math.abs(x));
        mesh.positions[at]+=Math.sign(x)*seat*side*.075;
        mesh.positions[at+2]+=(z+.32)*seat*.12;
        const knee=knees[mesh.restPositions[at]<0?'left':'right'];
        const weight=step01(-1.94,-1.62,y)*(1-step01(-1.37,-1.13,y));
        if(!knee||!weight)continue;
        const outward=normal([x-knee[0],0,z-knee[2]]);
        mesh.positions[at]+=outward[0]*weight*kneeClearance;
        mesh.positions[at+2]+=outward[2]*weight*kneeClearance;
      }
      if(!shouldRefineBottoms(mesh)){
        const legs=['left_thigh','right_thigh','left_calf','right_calf'];
        enforceLimbSurfaceEnvelope(mesh,legs,.046,true,y=>y<-.52&&y>-3.0);
      }
      if(importedRig.bundledModel==='male'&&mesh.id==='pants02_ccby_elvs_disco_pants_skinny'){
        // The narrow calf needs the fitted leg contour, while the
        // open hem keeps its authored height and stays above the foot.
        const heights=mesh.positions.filter((_,index)=>index%3===1);
        fitHosiery(mesh,y=>step01(-3.14,-3.02,y)*(1-step01(-1.95,-1.62,y)),.028);
        for(let vertex=0;vertex<heights.length;vertex++)mesh.positions[vertex*3+1]=heights[vertex];
      }
      fitTrouserWaist(mesh);
    }
    if(mesh.catalog?.category==='Skirts')allowSkirtHipEase(mesh);
    weldCoincidentAssetSeams(mesh);recomputeNormals(mesh);
    // A broad fabric triangle can cross the skin even when its vertices
    // clear the body. Fit the shared edges and face interiors after sewing
    // coincident seams, retaining the supplied UVs and materials.
    const regions=garmentTriangleRegions(mesh);
    if(regions.length){
      const bottoms=mesh.catalog.category==='Bottoms';
      const depth=mesh.count<18000&&(!bottoms||shouldRefineBottoms(mesh))?1:0;
      const discoFit=importedRig.bundledModel==='male'&&mesh.id.startsWith('pants02_ccby_elvs_disco_pants_');
      const fitLowerPanels=discoFit||mesh.id==='pants02_ccby_mindfront_female_trousers_1';
      const armFit=regions.includes('arms');
      const refineClothSeams=armFit||mesh.catalog.category==='Skirts'||/male_trouser_with_chain|gored_elephant_pants/.test(mesh.id);
      const fitChestPanels=armFit&&importedRig.bundledModel==='female'&&bodySettings.breastSize>180;
      scheduleGarmentRefinement(mesh,{regions,depth,fitLowerPanels,refineClothSeams,armFit,fitChestPanels,useCurrentSide:discoFit});
    }else delete mesh.renderSurface;
    gl.bindBuffer(gl.ARRAY_BUFFER,mesh.pb);gl.bufferData(gl.ARRAY_BUFFER,mesh.positions,gl.DYNAMIC_DRAW);gl.bindBuffer(gl.ARRAY_BUFFER,mesh.nb);gl.bufferData(gl.ARRAY_BUFFER,mesh.normals,gl.DYNAMIC_DRAW);
  }
  function hatRequiresBareScalp(item){return item?.category==='Hats'&&/(?:swim|patrol|flat).?cap|beanie|knitted|sherpa|close.?fit/i.test(`${item.id} ${item.name||''}`);}
  function activeMeshAppearanceAssets(){
    const result=[],equipped=(bodySettings.equippedAssets||[]).map(id=>appearanceById.get(id)).filter(Boolean),hasGloves=equipped.some(item=>item.category==='Gloves'),closedFootwear=equipped.some(item=>item.category==='Shoes'&&!/sandal|flip|open|peep|barefoot/i.test(`${item.id} ${item.name||''}`)),tightHat=equipped.some(hatRequiresBareScalp);
    for(const item of equipped){const {id}=item;if((item.category==='Finger nails'&&hasGloves)||(item.category==='Toe nails'&&closedFootwear)||(item.category==='Hair'&&tightHat))continue;const hair=['Hair','Facial hair','Eyebrows','Eyelashes'].includes(item.category),dark=['Eyewear'].includes(item.category),eyes=item.category==='Eyes',groomingColour={'Facial hair':bodySettings.facialHairColor||'#3b2a22',Eyebrows:bodySettings.eyebrowColor||'#3b2a22',Eyelashes:bodySettings.eyelashColor||'#171412',Hair:bodySettings.hairColor||'#35261f'}[item.category];result.push({id,colour:eyes?(bodySettings.eyeColor||'#514c48'):(groomingColour||(dark?'#20262d':'#2e4551')),fabric:hair?0:.85,category:item.category});}
    const layer={'Finger nails':5,'Toe nails':5,Underlayers:10,Tops:20,Dresses:20,Bottoms:30,Skirts:30,Shoes:40,Gloves:40,'Body accessories':45,'Wrist accessories':46,Rings:47,Necklaces:48,Eyes:50,Eyebrows:51,Eyelashes:52,'Facial hair':53,Hair:54,Hats:55,Eyewear:56};return result.sort((a,b)=>(layer[a.category]||0)-(layer[b.category]||0));
  }
  let appearanceBodyMaskState={hiddenVertices:0,hiddenTriangles:0,totalTriangles:0};
  let bodyMaskRig;
  function updateAppearanceBodyMask(){
    if(software||!importedRig||bodyMaskRig===importedRig)return;
    bodyMaskRig=importedRig;
    appearanceBodyMaskState={
      hiddenVertices:0,hiddenTriangles:0,
      totalTriangles:parts.reduce((sum,part)=>sum+part.indices.length/3,0),
      explicitAssets:0,derivedAssets:0,replacedPrimitives:[]
    };
  }
  // Never delete body triangles to make a garment appear opaque. MakeHuman's
  // delete_verts metadata belongs to its source mesh and is not reliable after
  // this app's model conversion, vertex splitting and body morphs: at cuffs,
  // hems and waistbands it can remove skin beyond the garment and reveal the
  // scene background. Physical depth plus fitted garment clearance is the
  // source of truth here, so the anatomical surface always remains continuous.
  const opaqueAppearanceCategories=new Set(['Tops','Dresses','Bottoms','Skirts','Underlayers','Shoes','Gloves']);
  function appearanceUsesTextureTransparency(mesh){const opacity=Number(mesh?.material?.opacity);if(Number.isFinite(opacity)&&opacity<.985)return true;return mesh?.id===classicPantyhoseId||/fishnet|transparent|sheer|lace|mesh|netting|tulle|veil/i.test(mesh?.id||'');}
  function renderMeshAppearanceAssets(){
    if(software||!importedRig)return;const active=activeMeshAppearanceAssets();if(!active.length)return;ensureMeshAppearanceProgram();const pgr=meshAppearanceProgram;gl.useProgram(pgr.instance);gl.uniformMatrix4fv(pgr.vp,false,viewProjection);gl.uniform3fv(pgr.cameraEye,cam.eye);gl.enable(gl.DEPTH_TEST);gl.depthMask(true);gl.disable(gl.CULL_FACE);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    for(const entry of active){
      const mesh=ensureMeshAppearanceAsset(entry.id);if(!mesh)continue;if(mesh.fitRevision!==appearanceFitRevision){updateMeshAppearanceAsset(mesh);mesh.fitRevision=appearanceFitRevision;appearanceRefits++;}
      const eyes=entry.category==='Eyes',grooming=['Hair','Facial hair','Eyebrows','Eyelashes'].includes(entry.category);
      const source=grooming?colour4(entry.colour||'#35261f'):eyes?[1,1,1,1]:mesh.material.diffuseColor;
      const colour=source?.length>=3?[...source.slice(0,3),Number.isFinite(mesh.material.opacity)?mesh.material.opacity:1]:colour4(entry.colour||'#2e4551');
      const accent=eyes?colour4(bodySettings.eyeColor||'#514c48'):colour4('#d0a36f'),fallback=mesh.textureAverage||colour;
      const forceOpaque=opaqueAppearanceCategories.has(entry.category)&&!appearanceUsesTextureTransparency(mesh);
      const depthBias={'Finger nails':.00016,'Toe nails':.00016,Hair:.00008,'Facial hair':.00005,Eyebrows:.00006,Eyelashes:.00007,Eyewear:.00004}[entry.category]||0;
      const fibers=entry.category==='Hair'||entry.category==='Facial hair';
      const translucentStrands=grooming&&mesh.textureReady&&(fibers||mesh.alphaMap?.opaqueFraction<.99);
      gl.uniform4fv(pgr.colour,colour);gl.uniform3fv(pgr.accent,accent.slice(0,3));gl.uniform3fv(pgr.atlasFallback,fallback.slice(0,3));gl.uniform1f(pgr.fabric,entry.fabric);gl.uniform1f(pgr.useTexture,mesh.textureReady?1:0);gl.uniform1f(pgr.forceOpaque,forceOpaque?1:0);gl.uniform1f(pgr.alphaCutout,translucentStrands?2:grooming?1:0);gl.uniform1f(pgr.depthBias,depthBias);gl.uniform1f(pgr.shininess,clamp(Number(mesh.material.shininess)||0,0,1));gl.uniform1f(pgr.eye,eyes?1:0);gl.uniform1f(pgr.fiber,fibers?1:0);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,mesh.texture);gl.uniform1i(pgr.texture,0);const draw=geometry=>{gl.bindBuffer(gl.ARRAY_BUFFER,geometry.pb);gl.vertexAttribPointer(pgr.pos,3,gl.FLOAT,false,0,0);gl.enableVertexAttribArray(pgr.pos);gl.bindBuffer(gl.ARRAY_BUFFER,geometry.nb);gl.vertexAttribPointer(pgr.norm,3,gl.FLOAT,false,0,0);gl.enableVertexAttribArray(pgr.norm);gl.bindBuffer(gl.ARRAY_BUFFER,geometry.ub);gl.vertexAttribPointer(pgr.uv,2,gl.FLOAT,false,0,0);gl.enableVertexAttribArray(pgr.uv);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,geometry.ib);gl.drawElements(gl.TRIANGLES,geometry.count,geometry.indexType,0);};
      const surface=mesh.renderSurface?.revision===appearanceFitRevision?mesh.renderSurface:mesh;
      draw(surface);
      if(translucentStrands){
        // Keep the solid strands in the depth buffer while allowing their finer
        // edges to blend with the layers behind them.
        gl.uniform1f(pgr.alphaCutout,3);gl.depthMask(false);draw(surface);gl.depthMask(true);
      }
    }gl.disable(gl.BLEND);
  }

  function nippleSurfaceUVs(part,female) {
    // The feminine UVs are the existing authored anchors. Both bundled bodies
    // have the same topology and authored UVs on the nipple detail triangles.
    if(female)return [[.37260722827911374,.5782814906747],[.6273927717208863,.5782814906747]];
    if(importedRig?.bundledModel==='male'){
      const landmarks=[
        {vertices:[63753,64003,64160],weights:[.1524039518,.4592088263,.3883872219]},
        {vertices:[63828,64199,64018],weights:[.1523954284,.3883629584,.4592416132]}
      ];
      return landmarks.map(({vertices,weights})=>{
        const uv=[0,0];
        vertices.forEach((source,index)=>{
          const vertex=part.sourceIndices.indexOf(source);
          uv[0]+=part.uvs[vertex*2]*weights[index];
          uv[1]+=part.uvs[vertex*2+1]*weights[index];
        });
        return uv;
      });
    }
    const result=[];
    for(const side of [-1,1]){
      let best=-1,score=Infinity;
      for(let vertex=0;vertex<part.sourceIndices.length;vertex++){
        const [x,y,z]=part.restPositions.subarray(vertex*3,vertex*3+3);
        if(x*side<.22||x*side>.52||y<1.48||y>1.88)continue;
        const distance=(x-side*.34)**2+(y-1.68)**2+(z-.18)**2*.15;
        if(distance<score){score=distance;best=vertex;}
      }
      if(best>=0)result.push([part.uvs[best*2],part.uvs[best*2+1]]);
    }
    return result;
  }

  const bodyHairSamples=new WeakMap();
  function sampleBodyHair(part,male){
    if(bodyHairSamples.has(part))return bodyHairSamples.get(part);
    const samples=[],id=part.id,upper=id.endsWith('_upper_arm'),thigh=id.endsWith('_thigh');
    const onArm=upper||id.endsWith('_forearm')||id.endsWith('_hand'),onLeg=thigh||id.endsWith('_calf');
    const trunk=id==='torso'||id==='pelvis'||thigh,nearAxilla=id==='torso'||upper;
    const positions=part.restPositions,normals=part.restNormals,uvs=part.uvs,indices=part.indices;
    if(!positions||!normals||!(onArm||onLeg||trunk)){return samples;}
    const sides=Object.fromEntries(['left','right'].map(side=>{
      const shoulder=importedRig?.accessoryJoint(side,'upperarm01',true);
      const wrist=importedRig?.accessoryJoint(side,'wrist',true);
      const arm=shoulder&&wrist?sub(wrist,shoulder):null;
      return [side,{shoulder,arm,armLengthSquared:arm?dot(arm,arm):0}];
    }));
    let state=(indices.length|1)^0x91E10DA5;
    const random=()=>{
      state^=state<<13;state^=state>>>17;state^=state<<5;
      return (state>>>0)/4294967296;
    };
    const envelope=(value,start,end,fade)=>step01(start,start+fade,value)*(1-step01(end-fade,end,value));
    const falloff=(value,center,width)=>Math.exp(-(((value-center)/width)**2));
    const depth=male?-.49:-.35;
    for(let offset=0;offset<indices.length;offset+=3){
      const ids=[indices[offset],indices[offset+1],indices[offset+2]];
      const vertices=ids.map(index=>positions.subarray(index*3,index*3+3));
      const edge=sub(vertices[1],vertices[0]),other=sub(vertices[2],vertices[0]);
      const first=dot(edge,edge),second=dot(other,other),shared=dot(edge,other),det=first*second-shared*shared;
      if(det<1e-13)continue;
      const centerY=(vertices[0][1]+vertices[1][1]+vertices[2][1])/3;
      const pelvisFace=importedRig?.bundledModel&&trunk&&centerY<.39&&centerY>-.27;
      const morePelvisSamples=pelvisFace&&vertices.every(v=>v[2]>depth+.20&&Math.abs(v[0])<.31);
      const expected=Math.sqrt(det)*(morePelvisSamples?1450:650);
      const count=Math.floor(expected+random());
      if(!count)continue;
      const us=ids.map(index=>uvs[index*2]),vs=ids.map(index=>1-uvs[index*2+1]);
      if(Math.max(...us)-Math.min(...us)>.5){for(let index=0;index<3;index++)if(us[index]<.5)us[index]+=1;}
      const side=vertices[0][0]<0?'left':'right',joints=sides[side];
      const armInfluences=onArm||nearAxilla?ids.map(index=>importedRig?.armWeight(side,part.sourceIndices[index])??0):null;
      const toUV=direction=>{
        const along=dot(direction,edge),across=dot(direction,other);
        const a=(second*along-shared*across)/det,b=(first*across-shared*along)/det;
        return [a*(us[1]-us[0])+b*(us[2]-us[0]),a*(vs[1]-vs[0])+b*(vs[2]-vs[0])];
      };
      for(let index=0;index<count;index++){
        const radius=Math.sqrt(random()),angle=random(),weights=[1-radius,radius*(1-angle),radius*angle];
        const [x,y,z]=[0,1,2].map(axis=>vertices.reduce((sum,point,vertex)=>sum+point[axis]*weights[vertex],0));
        const [nx,ny,nz]=[0,1,2].map(axis=>ids.reduce((sum,vertex,index)=>sum+normals[vertex*3+axis]*weights[index],0));
        const ax=Math.abs(x),front=step01(depth+.04,depth+.22,z)*step01(.10,.51,nz);
        const back=step01(.08,.27,depth-z)*step01(.10,.51,-nz);
        const armInfluence=armInfluences?.reduce((sum,value,corner)=>sum+value*weights[corner],0)??0;
        const shoulder=joints.shoulder;
        const axilla=nearAxilla&&shoulder
          ?1.40*falloff(ax,Math.abs(shoulder[0])-(male?.08:.01),.105)
            *falloff(y,shoulder[1]-.31,.115)*falloff(z,shoulder[2]+.025,.18)
            *envelope(armInfluence,.09,.96,.20)*(.42+.58*step01(.08,.72,Math.max(-ny,-nx*Math.sign(x))))
            *(1-step01(.42,.88,Math.abs(nz)))
          :0;
        const chest=trunk
          ?front*(.78*envelope(y,1.12,male?2.19:2.08,.25)*falloff(ax,.18,.43)
            +.47*envelope(y,.25,1.55,.25)*falloff(ax,.02,.17+.16*step01(.7,1.45,y)))
          :0;
        const backWeight=trunk
          ?back*envelope(y,.47,2.38,.36)*falloff(ax,.15,.37)*(.47+.25*step01(.9,1.8,y))
          :0;
        const glute=trunk
          ?back*.55*falloff(y,male?.22:.12,.31)*falloff(ax,.29,.26)*envelope(y,-.45,.68,.19)*step01(.03,.13,ax)
          :0;
        const armPosition=onArm&&joints.armLengthSquared
          ?dot(sub([x,y,z],shoulder),joints.arm)/joints.armLengthSquared:0;
        const arm=onArm
          ?.77*envelope(armPosition,.06,1.02,.16)*step01(.30,.80,armInfluence)*(.75+.25*step01(-.25,.65,nz))
          :0;
        const leg=onLeg?(thigh?.61*(1-step01(-.79,-.29,y)):.77)*(.67+.33*step01(-.49,.49,nz)):0;
        const pubicWidth=.060+.144*step01(-.24,.21,y);
        const pubic=pelvisFace?front*.98*envelope(y,male?-.22:-.25,male?.35:.28,.095)
          *(1-step01(pubicWidth,pubicWidth+.072,ax)):0;
        const coverage=[axilla,chest,backWeight,glute,arm,leg,pubic];
        const threshold=random();
        if(Math.max(...coverage)<threshold)continue;
        const u=us.reduce((sum,value,index)=>sum+value*weights[index],0)%1;
        const v=vs.reduce((sum,value,index)=>sum+value*weights[index],0);
        const facing=normal([nx,ny,nz]);
        const flow=arm>Math.max(chest,backWeight,glute,axilla)&&joints.arm
          ?normal(joints.arm)
          :[Math.sign(x)*(glute>.14?.27:front>.25?-.20:.12),-1,0];
        let tangent=normal(sub(flow,scale(facing,dot(flow,facing))));
        if(Math.hypot(...tangent)<.5)tangent=normal(cross([0,0,1],facing));
        const forward=toUV(tangent),crosswise=toUV(cross(facing,tangent));
        samples.push({u,v,coverage,threshold,forward,crosswise,length:random(),tilt:random()-.5,bend:random()-.5,opacity:random()});
      }
    }
    bodyHairSamples.set(part,samples);
    return samples;
  }

  refreshTexture = function refreshTextureV6(p) {
    const ctx = p.ctx, W = p.canvas.width, H = p.canvas.height;
    ctx.clearRect(0, 0, W, H);
    const baseColour = ({
      skin: bodySettings.skinTone || '#dfc8b3', cloth: '#82909c', areola: '#c29a88', nipple: '#ae8172',
      navel: '#8e6c5b', shadow: '#9d796a', eyewhite: '#f2eee8', iris: '#514c48', brow: '#8e7064', lip: bodySettings.lipColor || '#ba9485'
    }[p.color] || '#dfc8b3');
    ctx.fillStyle=baseColour;
    if(software)p.softwareColour=colour4(baseColour).slice(0,3).map(value=>value*255);
    ctx.fillRect(0, 0, W, H);
    if(p.id==='torso'&&p.restPositions&&p.uvs){
      const female=bodySettings.modelType==='female';
      p.nippleUVs??=nippleSurfaceUVs(p,female);
      const skin=colour4(bodySettings.skinTone||'#dfc8b3').slice(0,3);
      const tint=(shade,rose,opacity)=>`rgba(${skin.map((value,index)=>Math.round(clamp(value*shade+rose[index],0,1)*255)).join(',')},${opacity})`;
      const size=.55+clamp(finiteNumber(bodySettings.nippleSize,50),0,200)*.007;
      const areolaWidth=(female?.011:.012)*size,areolaHeight=(female?.024:.017)*size;
      const nippleWidth=(female?.004:.0045)*size,nippleHeight=(female?.0085:.0065)*size;
      const areola=[
        [0,tint(.70,[.095,.025,.022],1)],
        [.69,tint(.74,[.085,.024,.021],.95)],
        [.87,tint(.79,[.074,.020,.019],.67)],
        [1,'transparent']
      ];
      const nipple=[
        [0,tint(.59,[.12,.036,.034],1)],
        [.62,tint(.54,[.12,.03,.028],1)],
        [1,'transparent']
      ];
      const blend=(x,y,width,height,stops)=>{
        ctx.save();ctx.translate(x,y);ctx.scale(width,height);
        const gradient=ctx.createRadialGradient(0,0,0,0,0,1);
        for(const [offset,color] of stops)gradient.addColorStop(offset,color);
        ctx.fillStyle=gradient;
        ctx.fillRect(-1,-1,2,2);
        ctx.restore();
      };
      // Keep both pigments centered on the same anatomical landmark UV.
      for(const uv of p.nippleUVs||[])for(const wrap of [-1,0,1]){
        const x=(uv[0]+wrap)*W,y=(1-uv[1])*H;
        blend(x,y,W*areolaWidth,H*areolaHeight,areola);
        blend(x,y,W*nippleWidth,H*nippleHeight,nipple);
      }
    }
    if(p.color==='skin'&&p.restPositions&&p.uvs){
      const switches=['armpitHair','torsoHair','backHair','buttHair','armHair','legHair','pubicHair'].map(key=>bodySettings[key]);
      const density=clamp(finiteNumber(bodySettings.bodyHairDensity,50),0,100)/100;
      if(density>0&&switches.some(Boolean)){
        const height=.45+clamp(finiteNumber(bodySettings.bodyHairHeight,50),0,100)/100*1.35;
        const hair=colour4(bodySettings.hairColor||'#35261f').slice(0,3).map(value=>Math.round(clamp(value*.70,0,1)*255));
        const samples=sampleBodyHair(p,bodySettings.modelType==='male');
        ctx.save();ctx.strokeStyle=`rgb(${hair.join(',')})`;ctx.lineCap='round';
        for(const sample of samples){
          const coverage=Math.max(...sample.coverage.map((value,index)=>switches[index]?value:0));
          if(sample.threshold>density*coverage)continue;
          const underarm=switches[0]&&sample.coverage[0]>.24;
          const pubic=switches[6]&&sample.coverage[6]>.24;
          const length=(pubic?.015+sample.length*.026:underarm?.028+sample.length*.049:.011+sample.length*.028)*height;
          const direction=sample.tilt*(pubic?2.45:underarm?1.9:1.25);
          const size=[W,H];
          const tip=size.map((pixels,axis)=>
            clamp((sample.forward[axis]*Math.cos(direction)+sample.crosswise[axis]*Math.sin(direction))*length,-.024,.024)*pixels);
          const control=size.map((pixels,axis)=>tip[axis]*.46+
            clamp(sample.crosswise[axis]*sample.bend*length*.52,-.009,.009)*pixels);
          const [dx,dy]=tip,x=sample.u*W,y=sample.v*H;
          const reach=Math.max(Math.abs(dx),Math.abs(control[0]));
          const pixelsPerUnit=Math.abs(sample.crosswise[0]*W*dy-sample.crosswise[1]*H*dx)/Math.max(.15,Math.hypot(dx,dy));
          // The same strand diameter should not become a wide mark where the
          // atlas compresses the skin around the armpit or a joint.
          const brush=pixelsPerUnit*(pubic?.0036:underarm?.0038:.0031);
          ctx.globalAlpha=(.28+sample.opacity*.48)*clamp(brush/.50,.28,1);
          ctx.lineWidth=clamp(brush,.24,1.14);
          const wraps=x<reach?[x,x+W]:x>W-reach?[x,x-W]:[x];
          for(const origin of wraps){
            ctx.beginPath();ctx.moveTo(origin,y);
            ctx.quadraticCurveTo(origin+control[0],y+control[1],origin+dx,y+dy);
            ctx.stroke();
          }
        }
        ctx.restore();
      }
    }
    if(p.id==='head')paintEyeMakeup(p,importedRig?.eyelids,bodySettings);
    for (const copy of (importedRig ? [] : decalsForPart(p))) {
      const tattoo = copy.tattoo;
      const asset = assetMap()[tattoo.asset];
      const image = imgCache[tattoo.asset];
      if (!asset || !image || !image.complete || !image.naturalWidth) continue;
      const u = copy.u * W, v = (1 - copy.v) * H, w = copy.size * W, ratio = asset.ratio || 1;
      const h = clamp(copy.size * p.circumference / (p.length * ratio), .006, 1.25) * H;
      const source = tattoo.colorMode === 'mono' ? tintedImage(image, tattoo.inkColor || '#171717') : image;
      for (const offset of [-W, 0, W]) {
        ctx.save();
        ctx.translate(u + offset, v);
        ctx.rotate(tattoo.rotation * Math.PI / 180);
        ctx.globalAlpha = tattoo.opacity ?? .91;
        ctx.filter = `saturate(${tattoo.saturation ?? 100}%) hue-rotate(${tattoo.hue ?? 0}deg)`;
        ctx.drawImage(source, -w / 2, -h / 2, w, h);
        ctx.restore();
      }
    }
    gl.bindTexture(gl.TEXTURE_2D, p.texture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, p.canvas);
    p.dirty = false;
  };

  nearestTattoo = function nearestTattooAcrossSeams(hit) {
    if (!hit) return null;
    const part = partById[hit.part];
    if (!part) return null;
    for(let index=tattoos.length-1;index>=0;index--){
      const tattoo=tattoos[index],mesh=decalMeshes.get(tattoo.id);
      if(tattoo.hidden||tattoo.opacity===0||!mesh?.exactSurface)continue;
      const triangle=mesh.hitUVs.get(hit.part)?.get(hit.triangle);
      if(!triangle)continue;
      const [u,v]=[0,1].map(axis=>triangle.reduce((sum,uv,index)=>sum+uv[axis]*hit.weights[index],0));
      if(u<0||u>1||v<0||v>1)continue;
      if(mesh.armBoundary>0&&triangle.reduce((sum,uv,index)=>sum+uv[2]*hit.weights[index],0)<mesh.armBoundary)continue;
      const x=Math.min(127,Math.floor(u*128)),y=Math.min(127,Math.floor((1-v)*128));
      if(mesh.hitAlpha?.[(y*128+x)*4+3]>=7)return tattoo;
    }
    let best = null, bestDistance = Infinity;
    const assets=assetMap();
    for (const copy of decalsForPart(part)) {
      const tattoo=copy.tattoo;
      if(tattoo.hidden||tattoo.opacity===0||decalMeshes.get(tattoo.id)?.exactSurface)continue;
      const ratio=assets[tattoo.asset]?.ratio||1,angle=tattoo.rotation*RAD;
      let du=hit.u-copy.u;du-=Math.round(du);
      const dv=(hit.v-copy.v)*part.length/part.circumference;
      const width=copy.size/2+.01,height=copy.size/(2*ratio)+.012;
      const score=Math.hypot((du*Math.cos(angle)+dv*Math.sin(angle))/width,
        (dv*Math.cos(angle)-du*Math.sin(angle))/height);
      if(score<bestDistance){bestDistance=score;best=tattoo;}
    }
    return bestDistance < 1.6 ? best : null;
  };

  /* Projected decal meshes replace the region texture atlas on the imported body.
     Each grid point is bound barycentrically to the closest neutral-pose triangle,
     so artwork crosses atlas seams and follows the actual skinned surface. */
  const decalMeshes = new Map();
  let decalSpatial = null, decalSpatialSerial = 0;
  const decalCell = .17;
  const cellKey = (x, y, z) => `${Math.floor(x / decalCell)},${Math.floor(y / decalCell)},${Math.floor(z / decalCell)}`;

  function closestTrianglePoint(point, a, b, c) {
    const ab = sub(b, a), ac = sub(c, a), ap = sub(point, a), d1 = dot(ab, ap), d2 = dot(ac, ap);
    if (d1 <= 0 && d2 <= 0) return { point: a, weights: [1, 0, 0] };
    const bp = sub(point, b), d3 = dot(ab, bp), d4 = dot(ac, bp);
    if (d3 >= 0 && d4 <= d3) return { point: b, weights: [0, 1, 0] };
    const vc = d1 * d4 - d3 * d2;
    if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); return { point: add(a, scale(ab, v)), weights: [1 - v, v, 0] }; }
    const cp = sub(point, c), d5 = dot(ab, cp), d6 = dot(ac, cp);
    if (d6 >= 0 && d5 <= d6) return { point: c, weights: [0, 0, 1] };
    const vb = d5 * d2 - d1 * d6;
    if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); return { point: add(a, scale(ac, w)), weights: [1 - w, 0, w] }; }
    const va = d3 * d6 - d5 * d4;
    if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / ((d4 - d3) + (d5 - d6)); return { point: add(b, scale(sub(c, b), w)), weights: [0, 1 - w, w] }; }
    const denom = 1 / (va + vb + vc), v = vb * denom, w = vc * denom;
    return { point: add(a, add(scale(ab, v), scale(ac, w))), weights: [1 - v - w, v, w] };
  }

  function ensureDecalSpatial() {
    if (!importedRig || decalSpatial?.rig === importedRig) return decalSpatial;
    const positions = importedRig.geometry.v, triangles = importedRig.geometry.tri;
    const vertexNormals = new Float32Array(positions.length), triNormals = new Float32Array(triangles.length), triRegions = new Array(triangles.length / 3);
    const cells = new Map();
    for (let k = 0; k < triangles.length; k += 3) {
      const ia = triangles[k], ib = triangles[k + 1], ic = triangles[k + 2];
      const a = [positions[ia * 3], positions[ia * 3 + 1], positions[ia * 3 + 2]], b = [positions[ib * 3], positions[ib * 3 + 1], positions[ib * 3 + 2]], c = [positions[ic * 3], positions[ic * 3 + 1], positions[ic * 3 + 2]];
      const n = normal(cross(sub(b, a), sub(c, a))); triNormals.set(n, k);
      triRegions[k / 3] = rigGroupAt((a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3);
      for (const i of [ia, ib, ic]) { vertexNormals[i * 3] += n[0]; vertexNormals[i * 3 + 1] += n[1]; vertexNormals[i * 3 + 2] += n[2]; }
      const keys = new Set([cellKey(...a), cellKey(...b), cellKey(...c), cellKey((a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3)]);
      for (const key of keys) { if (!cells.has(key)) cells.set(key, []); cells.get(key).push(k); }
    }
    for (let i = 0; i < vertexNormals.length; i += 3) { const n = normal([vertexNormals[i], vertexNormals[i + 1], vertexNormals[i + 2]]); vertexNormals.set(n, i); }
    decalSpatial = { rig: importedRig, positions, triangles, triNormals, vertexNormals, triRegions, cells, serial: ++decalSpatialSerial };
    for (const mesh of decalMeshes.values()) mesh.signature = '';
    return decalSpatial;
  }

  function neutralSurfaceAt(part, u, v) {
    const spatial = ensureDecalSpatial();
    if (!spatial || !part?.sourceIndices) return null;
    let best = Infinity, local = 0;
    for (let i = 0; i < part.uvs.length; i += 2) {
      let du = Math.abs(u - part.uvs[i]); du = Math.min(du, Math.abs(du - 1));
      const dv = (v - part.uvs[i + 1]) * 1.15, distance = du * du + dv * dv;
      if (distance < best) { best = distance; local = i / 2; }
    }
    const source = part.sourceIndices[local], p = [spatial.positions[source * 3], spatial.positions[source * 3 + 1], spatial.positions[source * 3 + 2]], n = [spatial.vertexNormals[source * 3], spatial.vertexNormals[source * 3 + 1], spatial.vertexNormals[source * 3 + 2]];
    return { source, point: p, normal: n };
  }

  const adjacentDecalRegions = {
    torso: ['torso', 'pelvis', 'neck', 'left_upper_arm', 'right_upper_arm'], pelvis: ['pelvis', 'torso', 'left_thigh', 'right_thigh'],
    neck: ['neck', 'head', 'torso'], head: ['head', 'neck'],
    left_upper_arm: ['left_upper_arm', 'torso', 'left_forearm'], right_upper_arm: ['right_upper_arm', 'torso', 'right_forearm'],
    left_forearm: ['left_forearm', 'left_upper_arm', 'left_hand'], right_forearm: ['right_forearm', 'right_upper_arm', 'right_hand'],
    left_hand: ['left_hand', 'left_forearm'], right_hand: ['right_hand', 'right_forearm'],
    left_thigh: ['left_thigh', 'pelvis', 'left_calf'], right_thigh: ['right_thigh', 'pelvis', 'right_calf'],
    left_calf: ['left_calf', 'left_thigh', 'left_foot'], right_calf: ['right_calf', 'right_thigh', 'right_foot'],
    left_foot: ['left_foot', 'left_calf'], right_foot: ['right_foot', 'right_calf']
  };

  function closestSurfaceBinding(point, facing, maximumDistance, sourceRegion) {
    const spatial = decalSpatial, base = point.map(value => Math.floor(value / decalCell)), visited = new Set();
    // A decal belongs to the body region on which it was placed. Searching an
    // adjacent region lets a wide arm decal jump across open space onto the
    // torso, or a calf decal onto the opposite side of the leg. Anatomical
    // joint crossings are handled explicitly by bindingAcrossRegion instead.
    const radiusLimit = Math.min(6, Math.max(2, Math.ceil(maximumDistance / decalCell) + 1)), allowed = new Set([sourceRegion]);
    let best = null, bestScore = Infinity;
    search: for (let radius = 0; radius <= radiusLimit; radius++) {
      for (let x = -radius; x <= radius; x++) for (let y = -radius; y <= radius; y++) for (let z = -radius; z <= radius; z++) {
        if (Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) !== radius) continue;
        for (const k of spatial.cells.get(`${base[0] + x},${base[1] + y},${base[2] + z}`) || []) {
          if (visited.has(k)) continue; visited.add(k);
          const triangle = spatial.triangles, positions = spatial.positions, ids = [triangle[k], triangle[k + 1], triangle[k + 2]];
          const n = [spatial.triNormals[k], spatial.triNormals[k + 1], spatial.triNormals[k + 2]], alignment = dot(n, facing);
          if (alignment < .04 || !allowed.has(spatial.triRegions[k / 3])) continue;
          const pts = ids.map(i => [positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]]), closest = closestTrianglePoint(point, pts[0], pts[1], pts[2]);
          const distance = Math.hypot(...sub(closest.point, point)), regionPenalty = spatial.triRegions[k / 3] === sourceRegion ? 0 : .018, score = distance + (1 - alignment) * .065 + regionPenalty;
          if (distance <= maximumDistance && score < bestScore) { bestScore = score; best = { ids, weights: closest.weights }; }
        }
      }
      if (best && radius >= 1 && (bestScore < .14 || radius * decalCell > bestScore + decalCell * 1.35)) break search;
    }
    return best;
  }

  function bindingPosition(binding) {
    if (!binding) return null; const spatial = ensureDecalSpatial(), point = [0, 0, 0];
    for (let j = 0; j < 3; j++) for (let q = 0; q < 3; q++) point[q] += spatial.positions[binding.ids[j] * 3 + q] * binding.weights[j];
    return point;
  }

  function bindingNormal(binding) {
    if (!binding) return null; const spatial = ensureDecalSpatial(), result = [0, 0, 0];
    for (let j = 0; j < 3; j++) for (let q = 0; q < 3; q++) result[q] += spatial.vertexNormals[binding.ids[j] * 3 + q] * binding.weights[j];
    return normal(result);
  }

  const decalUVMaps = new WeakMap();
  function ensurePartUVMap(part) {
    let map = decalUVMaps.get(part); if (map) return map;
    const cells = new Map(), resolution = 32, triangles = [];
    const put = (x, y, index) => { const key = `${x},${y}`; if (!cells.has(key)) cells.set(key, []); cells.get(key).push(index); };
    for (let k = 0; k < part.indices.length; k += 3) {
      const local = [part.indices[k], part.indices[k + 1], part.indices[k + 2]], uv = local.map(i => [part.uvs[i * 2], part.uvs[i * 2 + 1]]);
      let minU = Math.min(...uv.map(q => q[0])), maxU = Math.max(...uv.map(q => q[0]));
      if (maxU - minU > .5) { for (const q of uv) if (q[0] < .5) q[0] += 1; minU = Math.min(...uv.map(q => q[0])); maxU = Math.max(...uv.map(q => q[0])); }
      const index = triangles.length;
      triangles.push({ local, ids: local.map(i => part.sourceIndices[i]), uv });
      const minV = Math.max(0, Math.min(...uv.map(q => q[1]))), maxV = Math.min(1, Math.max(...uv.map(q => q[1])));
      for (let x = Math.floor(minU * resolution); x <= Math.floor(maxU * resolution); x++) for (let y = Math.floor(minV * resolution); y <= Math.floor(maxV * resolution); y++) put(x, y, index);
    }
    map = { cells, triangles, resolution }; decalUVMaps.set(part, map); return map;
  }

  function uvBinding(part, u, v) {
    if (!part?.sourceIndices || v < -.0001 || v > 1.0001) return null;
    const map = ensurePartUVMap(part), eps = 1e-5;
    for (const queryU of [u, u + 1, u - 1]) {
      const key = `${Math.floor(queryU * map.resolution)},${Math.floor(clamp(v, 0, 1) * map.resolution)}`;
      for (const index of map.cells.get(key) || []) {
        const tri = map.triangles[index], [a, b, c] = tri.uv;
        const denom = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]); if (Math.abs(denom) < 1e-10) continue;
        const w0 = ((b[1] - c[1]) * (queryU - c[0]) + (c[0] - b[0]) * (v - c[1])) / denom;
        const w1 = ((c[1] - a[1]) * (queryU - c[0]) + (a[0] - c[0]) * (v - c[1])) / denom, w2 = 1 - w0 - w1;
        if (w0 >= -eps && w1 >= -eps && w2 >= -eps) return { ids: tri.ids, weights: [w0, w1, w2] };
      }
    }
    return null;
  }

  function exactSurfaceBinding(part,u,v,surface){
    if(!surface||!importedRig||surface.part!==part.id||surface.u!==u||surface.v!==v)return null;
    const matchesRig=importedRig.bundledModel?surface.model===importedRig.bundledModel:tattooSurfaceRigs.get(surface)===importedRig;
    if(!matchesRig)return null;
    const {triangle,weights}=surface;
    if(!Number.isInteger(triangle)||triangle<0||triangle%3||triangle+2>=part.indices.length||
      !Array.isArray(weights)||weights.length!==3||!weights.every(value=>Number.isFinite(value)&&value>=0&&value<=1)||
      Math.abs(weights.reduce((sum,value)=>sum+value,0)-1)>1e-5)return null;
    return {ids:Array.from(part.indices.subarray(triangle,triangle+3),index=>part.sourceIndices[index]),weights};
  }

  function placementBinding(part,u,v,surface){
    const direct=exactSurfaceBinding(part,u,v,surface)||uvBinding(part,u,v);
    if(direct)return direct;
    const chart=getLimbChart(part);
    return chart?.nearestAtlasPoint(part,u,v)||bindingAcrossRegion(part,u,v);
  }

  function canSnapTattoo(tattoo,u,v){
    const part=partById[tattoo.part];
    const anchor=part&&exactSurfaceBinding(part,tattoo.u,tattoo.v,tattoo.surface);
    if(!anchor)return true;
    const snapped=uvBinding(part,u,v);
    if(!snapped)return false;
    const du=Math.abs(u-tattoo.u),dv=v-tattoo.v;
    const intended=Math.hypot(Math.min(du,1-du)*part.circumference,dv*part.length);
    return Math.hypot(...sub(bindingPosition(anchor),bindingPosition(snapped)))<=intended*2+.025
      &&dot(bindingNormal(anchor),bindingNormal(snapped))>.5;
  }

  window.INK_ATLAS_SURFACE_WORLD_AT=(part,u,v,surface)=>{
    const binding=importedRig&&placementBinding(part,u,v,surface);
    if(!binding)return null;
    const point=[0,0,0];
    binding.ids.forEach((id,index)=>{
      const vertex=importedRig.worldPoint(id);
      for(let axis=0;axis<3;axis++)point[axis]+=vertex[axis]*binding.weights[index];
    });
    return point;
  };

  function nearestUVBinding(part, u, v) {
    if (!part?.sourceIndices) return null;
    const map = ensurePartUVMap(part), queryV = clamp(v, 0, 1); let best = null, bestDistance = Infinity;
    for (const queryU of [u, u + 1, u - 1]) {
      const cx = Math.floor(queryU * map.resolution), cy = Math.floor(queryV * map.resolution), visited = new Set();
      for (let radius = 0; radius <= 4; radius++) for (let x = -radius; x <= radius; x++) for (let y = -radius; y <= radius; y++) {
        if (Math.max(Math.abs(x), Math.abs(y)) !== radius) continue;
        for (const index of map.cells.get(`${cx + x},${cy + y}`) || []) {
          if (visited.has(index)) continue; visited.add(index); const tri = map.triangles[index];
          const closest = closestTrianglePoint([queryU, queryV, 0], [tri.uv[0][0], tri.uv[0][1], 0], [tri.uv[1][0], tri.uv[1][1], 0], [tri.uv[2][0], tri.uv[2][1], 0]);
          const distance = Math.hypot(closest.point[0] - queryU, closest.point[1] - queryV);
          if (distance < bestDistance) { bestDistance = distance; best = { ids: tri.ids, weights: closest.weights }; }
        }
        if (best && bestDistance < (radius + 1) / map.resolution) break;
      }
    }
    return bestDistance < .19 ? best : null;
  }

  function bindingAcrossRegion(part, u, v) {
    const direct = uvBinding(part, u, v); if (direct) return direct;
    if (v >= 0 && v <= 1) return nearestUVBinding(part, u, v);
    const edge = v < 0 ? 'low' : 'high', overshoot = v < 0 ? -v : v - 1;
    const candidates = seamLinks.filter(link => link[0] === part.id && link[1] === edge).map(link => {
      const target = partById[link[2]]; if (!target) return null;
      const mapped = overshoot * part.length / target.length, targetV = link[3] === 'high' ? 1 - mapped : mapped;
      return { target, targetV, binding: uvBinding(target, u, targetV) || nearestUVBinding(target, u, targetV) };
    }).filter(candidate => candidate?.binding);
    if (candidates.length <= 1) return candidates[0]?.binding || null;
    const sourceEdge = neutralSurfaceAt(part, u, edge === 'low' ? .001 : .999)?.point;
    candidates.sort((a, b) => {
      const ap = neutralSurfaceAt(a.target, u, a.targetV)?.point, bp = neutralSurfaceAt(b.target, u, b.targetV)?.point;
      return Math.hypot(...sub(ap || [99, 99, 99], sourceEdge || [0, 0, 0])) - Math.hypot(...sub(bp || [99, 99, 99], sourceEdge || [0, 0, 0]));
    });
    return candidates[0].binding;
  }

  const limbPartPattern=/^(left|right)_(upper_arm|forearm|hand|thigh|calf|foot)$/;
  const limbCharts=new WeakMap();
  function getLimbChart(part){
    const match=limbPartPattern.exec(part.id);
    if(!match)return null;
    const [,side,section]=match,arm=/arm|hand/.test(section);
    if(!limbCharts.has(importedRig))limbCharts.set(importedRig,new Map());
    const charts=limbCharts.get(importedRig),key=side+(arm?'Arm':'Leg');
    if(charts.has(key))return charts.get(key);
    const names=arm?['wrist','lowerarm01','upperarm01']:['foot','lowerleg01','upperleg01'];
    const joints=names.map(name=>importedRig.accessoryJoint(side,name,true));
    if(joints.some(point=>!point)){
      charts.set(key,null);
      return null;
    }
    const [distal,,proximal]=joints,up=normal(sub(proximal,distal));
    const forward=normal(sub([0,0,1],scale(up,up[2]))),across=normal(cross(up,forward));
    const distance=joints.map(point=>dot(sub(point,distal),up)),cache=new Map();
    const coordinate=vertex=>{
      if(!cache.has(vertex)){
        const point=importedRig.neutralPoint(vertex),along=dot(sub(point,distal),up);
        const segment=along<distance[1]?0:1;
        const t=(along-distance[segment])/Math.max(.001,distance[segment+1]-distance[segment]);
        const center=blendPoint(joints[segment],joints[segment+1],clamp(t,-.28,1.28));
        const radial=sub(point,center);
        const armInfluence=arm?(importedRig.armWeight(side,vertex)??1):1;
        cache.set(vertex,{angle:Math.atan2(dot(radial,across),dot(radial,forward)),along,armInfluence});
      }
      return cache.get(vertex);
    };
    const regions=(arm?['upper_arm','forearm','hand']:['thigh','calf','foot']).map(name=>side+'_'+name);
    // Anatomical region boundaries are atlas cuts. Weld source peers to find
    // the connected piece while excluding any disconnected faces with the same label.
    const parents=new Map(),canonical=vertex=>importedRig.peerIndices(vertex)[0];
    const root=vertex=>{
      let component=parents.get(vertex)??vertex;
      while(parents.has(component))component=parents.get(component);
      if(component!==vertex)parents.set(vertex,component);
      return component;
    };
    const faces=[],radiusSamples=[];
    for(const region of regions){
      const target=partById[region];
      if(!target)continue;
      let minAlong=Infinity,maxAlong=-Infinity;
      for(let offset=0;offset<target.indices.length;offset+=3){
        const local=target.indices.subarray(offset,offset+3);
        const ids=Array.from(local,index=>target.sourceIndices[index]);
        const [first,second,third]=ids.map(vertex=>root(canonical(vertex)));
        if(second!==first)parents.set(second,first);
        if(third!==first&&third!==second)parents.set(third,first);
        const coordinates=ids.map(coordinate);
        for(const {along} of coordinates){
          minAlong=Math.min(minAlong,along);
          maxAlong=Math.max(maxAlong,along);
        }
        faces.push({region,offset,ids,local,coordinates});
      }
      radiusSamples.push({along:(minAlong+maxAlong)*.5,radius:target.circumference/(Math.PI*2)});
    }
    radiusSamples.sort((a,b)=>a.along-b.along);
    function radiusAt(along){
      const upper=radiusSamples.findIndex(sample=>sample.along>=along);
      if(upper<0)return radiusSamples.at(-1).radius;
      if(upper===0)return radiusSamples[0].radius;
      const a=radiusSamples[upper-1],b=radiusSamples[upper];
      const blend=(along-a.along)/(b.along-a.along);
      return a.radius+(b.radius-a.radius)*blend;
    }
    const components=new Map();
    for(const face of faces){
      const component=root(canonical(face.ids[0]));
      if(!components.has(component))components.set(component,[]);
      components.get(component).push(face);
    }
    const primary=[...components.values()].reduce((largest,entry)=>entry.length>largest.length?entry:largest,[]);
    const fallbackByPart=new Map();
    function nearestAtlasPoint(target,u,v){
      const previous=fallbackByPart.get(target.id);
      if(previous?.u===u&&previous.v===v)return previous.binding;
      const map=ensurePartUVMap(target);
      let nearest=null,distance=Infinity;
      for(const face of primary){
        if(face.region!==target.id)continue;
        const triangle=map.triangles[face.offset/3];
        const meanU=triangle.uv.reduce((sum,point)=>sum+point[0]/3,0);
        const query=[u+Math.round(meanU-u),v,0];
        const [a,b,c]=triangle.uv.map(point=>[...point,0]);
        const point=closestTrianglePoint(query,a,b,c);
        const gap=Math.hypot(point.point[0]-query[0],point.point[1]-query[1]);
        if(!Number.isFinite(gap)||gap>=distance)continue;
        distance=gap;
        nearest={ids:triangle.ids,weights:point.weights};
      }
      fallbackByPart.set(target.id,{u,v,binding:nearest});
      return nearest;
    }
    const chart={arm,coordinate,radiusAt,component:vertex=>components.get(root(canonical(vertex)))||[],nearestAtlasPoint};
    charts.set(key,chart);
    return chart;
  }

  function clipArtworkPolygon(vertices,axis,bound,sign){
    const result=[];
    let previous=vertices.at(-1),distance=(previous.uv[axis]-bound)*sign;
    for(const vertex of vertices){
      const nextDistance=(vertex.uv[axis]-bound)*sign;
      if((distance<0)!==(nextDistance<0)){
        const fraction=distance/(distance-nextDistance);
        const mix=(from,to)=>from.map((value,index)=>value+(to[index]-value)*fraction);
        result.push({uv:mix(previous.uv,vertex.uv),weights:mix(previous.weights,vertex.weights)});
      }
      if(nextDistance>=0)result.push(vertex);
      previous=vertex;distance=nextDistance;
    }
    return result;
  }

  // Paintable faces meet across render/UV splits. Use their welded skin
  // vertices for connectivity, and retain the original face for skinning.
  const decalTopologies=new WeakMap();
  function decalTopology(rig){
    if(decalTopologies.has(rig))return decalTopologies.get(rig);
    const vertices=new Map(),canonical=id=>rig.peerIndices(id)[0];
    const getVertex=id=>{
      const key=canonical(id);
      if(!vertices.has(key))vertices.set(key,{point:rig.neutralPoint(key),normal:[0,0,0],edges:new Map(),faces:[]});
      return vertices.get(key);
    };
    for(const part of parts.filter(part=>part.paintable)){
      for(let offset=0;offset<part.indices.length;offset+=3){
        const local=part.indices.subarray(offset,offset+3);
        const ids=Array.from(local,index=>part.sourceIndices[index]);
        const corners=ids.map(getVertex);
        if(new Set(corners).size!==3)continue;
        const face={region:part.id,offset,ids,local,corners};
        const [a,b,c]=corners.map(vertex=>vertex.point);
        const faceNormal=cross(sub(b,a),sub(c,a));
        for(let index=0;index<3;index++){
          const from=corners[index],to=corners[(index+1)%3];
          from.faces.push(face);
          from.normal=add(from.normal,faceNormal);
          if(!from.edges.has(to)){
            const length=Math.hypot(...sub(from.point,to.point));
            from.edges.set(to,length);
            to.edges.set(from,length);
          }
        }
      }
    }
    const rootBoundaries=new Map();
    for(const vertex of vertices.values()){
      vertex.normal=normal(vertex.normal);
      const regions=new Set(vertex.faces.map(face=>face.region));
      for(const region of regions){
        if(!region.endsWith('_upper_arm')||!regions.has('torso'))continue;
        if(!rootBoundaries.has(region))rootBoundaries.set(region,[]);
        rootBoundaries.get(region).push(vertex.point);
      }
    }
    const topology={vertex:id=>vertices.get(canonical(id)),rootBoundaries};
    decalTopologies.set(rig,topology);
    return topology;
  }

  function transportTangent(tangent,from,to){
    return normal(sub(tangent,scale(add(from,to),dot(tangent,to)/Math.max(.001,1+dot(from,to)))));
  }

  function buildConnectedDecal(tattoo,asset,topology,anchor,width,armBoundary){
    const seeds=anchor.ids.map(topology.vertex);
    if(seeds.some(vertex=>!vertex))return null;
    const center=bindingPosition(anchor),facing=bindingNormal(anchor);
    const up=Math.abs(facing[1])<.95?[0,1,0]:[0,0,-1];
    const vertical=normal(sub(up,scale(facing,dot(up,facing))));
    const horizontal=normal(cross(vertical,facing));
    const height=width/(asset.ratio||1);
    // Walk outward over skin edges, transporting the artwork axes over the
    // curvature. Nearby geometry across an air gap is never a candidate.
    const limit=Math.min(7,Math.hypot(width,height)*.72+.1),step=.015;
    const queue=Array.from({length:Math.floor(limit/step)+1},()=>[]);
    const mapped=new Map(),faces=new Set();
    function visit(vertex,distance,x,y,axis){
      if(distance>limit||distance>=(mapped.get(vertex)?.distance??Infinity))return;
      const entry={vertex,distance,x,y,axis};
      mapped.set(vertex,entry);
      queue[Math.floor(distance/step)].push(entry);
    }
    for(const vertex of seeds){
      const offset=sub(vertex.point,center);
      visit(vertex,Math.hypot(...offset),dot(offset,horizontal),dot(offset,vertical),transportTangent(horizontal,facing,vertex.normal));
    }
    for(const bucket of queue)for(const entry of bucket){
      const {vertex,distance,x,y,axis}=entry;
      if(mapped.get(vertex)!==entry)continue;
      for(const face of vertex.faces)faces.add(face);
      const localUp=cross(vertex.normal,axis);
      for(const [next,length] of vertex.edges){
        if(dot(vertex.normal,next.normal)<-.25||distance+length>=(mapped.get(next)?.distance??Infinity)||distance+length>limit)continue;
        const edge=sub(next.point,vertex.point);
        const nextAxis=transportTangent(axis,vertex.normal,next.normal),nextUp=cross(next.normal,nextAxis);
        visit(next,distance+length,x+dot(edge,add(axis,nextAxis))*.5,y+dot(edge,add(localUp,nextUp))*.5,nextAxis);
      }
    }
    const c=Math.cos(tattoo.rotation*RAD),s=Math.sin(tattoo.rotation*RAD);
    const armSide=tattoo.part.split('_',1)[0];
    const mesh={nodes:[],uvs:[],indices:[],hitUVs:new Map(),grid:0,exactSurface:true,armBoundary,
      clipFoldedUVs:limbPartPattern.test(tattoo.part)};
    for(const face of faces){
      const coords=face.corners.map(vertex=>mapped.get(vertex));
      if(coords.some(point=>!point))continue;
      const artwork=coords.map(({x,y},index)=>[
        .5+(x*c+y*s)/width,.5+(-x*s+y*c)/height,
        armBoundary>0?(importedRig.armWeight(armSide,face.ids[index])??1):1
      ]);
      addDecalFace(mesh,face,artwork);
    }
    return mesh.indices.length?finishDecalFaces(mesh):null;
  }

  function addDecalFace(mesh,{region,offset,ids,local},artwork){
    if([0,1].some(axis=>artwork.every(uv=>uv[axis]<0)||artwork.every(uv=>uv[axis]>1)))return;
    if(mesh.clipFoldedUVs){
      // Round limb ends can turn a chart back over itself. Skip reversed UV
      // faces so the same patch of ink is not mirrored onto another fold.
      const [a,b,c]=artwork;
      if((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])<=0)return;
    }
    const weights=[[1,0,0],[0,1,0],[0,0,1]];
    let polygon=artwork.map((uv,index)=>({uv,weights:weights[index]}));
    for(const [axis,bound,sign] of [[0,0,1],[0,1,-1],[1,0,1],[1,1,-1]]){
      polygon=clipArtworkPolygon(polygon,axis,bound,sign);
      if(polygon.length<3)return;
    }
    if(mesh.armBoundary>0)polygon=clipArtworkPolygon(polygon,2,mesh.armBoundary,1);
    if(polygon.length<3)return;
    const start=mesh.nodes.length;
    if(!mesh.hitUVs.has(region))mesh.hitUVs.set(region,new Map());
    mesh.hitUVs.get(region).set(offset,artwork);
    for(const vertex of polygon){
      mesh.nodes.push({ids,local,weights:vertex.weights,region});
      mesh.uvs.push(vertex.uv[0],vertex.uv[1]);
    }
    for(let vertex=1;vertex+1<polygon.length;vertex++)mesh.indices.push(start,start+vertex,start+vertex+1);
  }

  function finishDecalFaces(mesh){
    mesh.uvs=new Float32Array(mesh.uvs);
    mesh.indices=mesh.nodes.length>65535?new Uint32Array(mesh.indices):new Uint16Array(mesh.indices);
    return mesh;
  }

  function buildLimbDecal(tattoo,part,asset,chart,anchor){
    const turn=Math.PI*2,unwrap=(angle,reference)=>angle+turn*Math.round((reference-angle)/turn);
    const anchorPoints=anchor.ids.map(chart.coordinate),reference=anchorPoints[0].angle;
    const originAngle=anchorPoints.reduce((sum,point,index)=>sum+unwrap(point.angle,reference)*anchor.weights[index],0);
    const originHeight=anchorPoints.reduce((sum,point,index)=>sum+point.along*anchor.weights[index],0);
    // Faces in the shoulder atlas can include the side of the chest.
    // The rig's arm influence distinguishes those faces from the moving
    // arm, even if they share vertices in the underarm.
    const influence=anchorPoints.reduce((sum,point,index)=>sum+point.armInfluence*anchor.weights[index],0);
    const armBoundary=chart.arm?clamp(influence-.12,0,.62):0;
    const width=Math.max(.025,tattoo.size*part.circumference),height=width/(asset.ratio||1);
    const angle=(tattoo.rotation||0)*RAD,c=Math.cos(angle),s=Math.sin(angle);
    const radius=chart.radiusAt(originHeight);
    const mesh={nodes:[],uvs:[],indices:[],hitUVs:new Map(),grid:0,exactSurface:true,armBoundary,clipFoldedUVs:true};
    for(const face of chart.component(anchor.ids[0])){
      const angles=face.coordinates.map(point=>unwrap(point.angle,face.coordinates[0].angle));
      const midpoint=(angles[0]+angles[1]+angles[2])/3;
      const longitudeShift=unwrap(midpoint,originAngle)-midpoint;
      const artwork=face.coordinates.map((point,index)=>{
        const x=(angles[index]+longitudeShift-originAngle)*radius,y=point.along-originHeight;
        return [.5+(x*c+y*s)/width,.5+(-x*s+y*c)/height,point.armInfluence];
      });
      addDecalFace(mesh,face,artwork);
    }
    return finishDecalFaces(mesh);
  }

  // Count image samples with exactly one surface location. A clipped chart
  // leaves samples empty, while a folded chart can paint the same ink twice.
  function decalCoverage(mesh){
    const side=16,samples=new Uint8Array(side*side);
    if(!mesh)return 0;
    for(let offset=0;offset<mesh.indices.length;offset+=3){
      const a=mesh.indices[offset]*2,b=mesh.indices[offset+1]*2,c=mesh.indices[offset+2]*2;
      const uv=mesh.uvs,ax=uv[a],ay=uv[a+1];
      const bx=uv[b]-ax,by=uv[b+1]-ay,cx=uv[c]-ax,cy=uv[c+1]-ay;
      const determinant=bx*cy-by*cx;
      if(Math.abs(determinant)<1e-10)continue;
      const x0=Math.max(0,Math.ceil(Math.min(ax,uv[b],uv[c])*side-.5));
      const x1=Math.min(side-1,Math.floor(Math.max(ax,uv[b],uv[c])*side-.5));
      const y0=Math.max(0,Math.ceil(Math.min(ay,uv[b+1],uv[c+1])*side-.5));
      const y1=Math.min(side-1,Math.floor(Math.max(ay,uv[b+1],uv[c+1])*side-.5));
      for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
        const dx=(x+.5)/side-ax,dy=(y+.5)/side-ay;
        const s=(dx*cy-dy*cx)/determinant,t=(dy*bx-dx*by)/determinant;
        if(s>=0&&t>=0&&s+t<1&&samples[y*side+x]<2)samples[y*side+x]++;
      }
    }
    return samples.reduce((count,value)=>count+Number(value===1),0)/samples.length;
  }

  function buildDecalBinding(tattoo, part, asset) {
    const centerBinding=placementBinding(part,tattoo.u,tattoo.v,tattoo.surface);
    if(!centerBinding)return null;
    const chart=getLimbChart(part);
    const width=Math.max(.025,tattoo.size*part.circumference);
    const alwaysFollowSkin=!chart||part.id.endsWith('_thigh');
    const limbEnd=/_(hand|foot)$/.test(part.id);
    const center=bindingPosition(centerBinding);
    const connectedDecal=(armBoundary=0)=>buildConnectedDecal(tattoo,asset,decalTopology(importedRig),centerBinding,width,armBoundary);
    const nearShoulder=part.id.endsWith('_upper_arm')&&decalTopology(importedRig).rootBoundaries.get(part.id)?.some(point=>
      Math.hypot(...sub(point,center))<=Math.min(.23,.05+width*.28));
    if(alwaysFollowSkin||nearShoulder){
      // The cylindrical chart ends at the hip and shoulder joins.
      const connected=connectedDecal();
      if(connected)return connected;
      if(chart)return buildLimbDecal(tattoo,part,asset,chart,centerBinding);
    }else if(limbEnd){
      // The limb axis can pinch the chart on fingers and toes. Start with
      // their actual surface and keep the cylinder as an alternative wrap.
      const connected=connectedDecal(),coverage=decalCoverage(connected);
      if(coverage>.98)return connected;
      const wrapped=buildLimbDecal(tattoo,part,asset,chart,centerBinding);
      return decalCoverage(wrapped)>coverage+.025?wrapped:connected||wrapped;
    }else{
      const wrapped=buildLimbDecal(tattoo,part,asset,chart,centerBinding);
      const coverage=decalCoverage(wrapped);
      if(coverage>.98)return wrapped;
      // A low-influence shoulder face or an oblique footprint can hit the
      // edge of a cylindrical chart even when its centre is far from a join.
      const connected=connectedDecal(wrapped.armBoundary);
      return decalCoverage(connected)>coverage+.025?connected:wrapped;
    }
    const angle = tattoo.rotation * Math.PI / 180, c = Math.cos(angle), s = Math.sin(angle);
    const height = width / (asset.ratio || 1);
    const limb = limbPartPattern.test(part.id);
    // Keep triangles short over the curvature of a wrapped limb decal.
    const wrap = (Math.abs(width * c) + Math.abs(height * s)) / part.circumference;
    const grid = limb ? clamp(Math.ceil(wrap * 17) * 2 + 1, 15, 41) : 15;
    const nodes = [], uvs = new Float32Array(grid * grid * 2);
    // The nearest-triangle fallback keeps every valid point on sparse calf and
    // forearm UV islands placeable, including points close to their atlas seam.
    const facing = bindingNormal(centerBinding); if (!facing) return null;
    const du = .014, dv = .014, uBefore = bindingPosition(uvBinding(part, tattoo.u - du, tattoo.v)), uAfter = bindingPosition(uvBinding(part, tattoo.u + du, tattoo.v));
    const vBefore = bindingPosition(uvBinding(part, tattoo.u, clamp(tattoo.v - dv, 0, 1))), vAfter = bindingPosition(uvBinding(part, tattoo.u, clamp(tattoo.v + dv, 0, 1)));
    let vertical = vBefore && vAfter ? sub(vAfter, vBefore) : [0, 1, 0]; vertical = sub(vertical, scale(facing, dot(vertical, facing)));
    if (Math.hypot(...vertical) < 1e-5) vertical = sub([0, 1, 0], scale(facing, facing[1])); vertical = normal(vertical);
    let horizontal = normal(cross(vertical, facing));
    if (uBefore && uAfter) { const uDirection = sub(uAfter, uBefore); if (dot(horizontal, uDirection) < 0) horizontal = scale(horizontal, -1); }
    const maximumDistance = clamp(Math.max(width, height) * .72, .20, .82);
    for (let row = 0; row < grid; row++) for (let col = 0; col < grid; col++) {
      const u = col / (grid - 1), v = row / (grid - 1), x = (u - .5) * width, y = (v - .5) * height;
      const rotatedX = x * c - y * s, rotatedY = x * s + y * c;
      const target = add(center, add(scale(horizontal, rotatedX), scale(vertical, rotatedY))),localU=tattoo.u+rotatedX/part.circumference,localV=tattoo.v+rotatedY/part.length,surfaceBinding=bindingAcrossRegion(part,localU,localV);
      // Limb UVs are cylindrical and already encode a continuous wrap. Binding
      // them directly prevents the planar projector from clipping at u=0/1,
      // tunnelling through the limb, or landing on the nearby torso. Broader
      // torso/head surfaces retain the local tangent-plane projection.
      const projected=limb?null:closestSurfaceBinding(target, facing, maximumDistance, part.id);
      nodes.push(limb?surfaceBinding:projected||surfaceBinding); uvs.set([u, v], (row * grid + col) * 2);
    }
    const indices = [];
    for (let row = 0; row < grid - 1; row++) for (let col = 0; col < grid - 1; col++) {
      const a = row * grid + col, b = a + 1, d = (row + 1) * grid + col, cidx = d + 1;
      if (nodes[a] && nodes[b] && nodes[cidx]) indices.push(a, b, cidx);
      if (nodes[a] && nodes[cidx] && nodes[d]) indices.push(a, cidx, d);
    }
    return { nodes, uvs, indices: new Uint16Array(indices), grid,hitUVs:null,exactSurface:false };
  }

  let decalProgram = null;
  function ensureDecalProgram() {
    if (software || decalProgram) return;
    const vertex = `attribute vec3 aPosition;attribute vec3 aNormal;attribute vec2 aUV;uniform mat4 uViewProjection;varying vec3 vNormal;varying vec2 vUV;void main(){vNormal=aNormal;vUV=aUV;gl_Position=uViewProjection*vec4(aPosition,1.);}`;
    const fragment = `precision mediump float;uniform sampler2D uTexture;uniform float uOpacity;uniform float uSkinMark;uniform float uAnalysis;uniform vec3 uAnalysisColor;varying vec3 vNormal;varying vec2 vUV;${studioLighting}
void main(){vec4 ink=texture2D(uTexture,vUV);if(ink.a<.025)discard;vec3 base=ink.rgb*mix(vec3(1.),studioLight(normalize(vNormal)),mix(.64,1.,uSkinMark));gl_FragColor=vec4(mix(base,uAnalysisColor,uAnalysis*.48),ink.a*uOpacity);}`;
    decalProgram = gl.createProgram(); gl.attachShader(decalProgram, shader(gl.VERTEX_SHADER, vertex)); gl.attachShader(decalProgram, shader(gl.FRAGMENT_SHADER, fragment)); gl.linkProgram(decalProgram);
    decalProgram.locations = { pos: gl.getAttribLocation(decalProgram, 'aPosition'), norm: gl.getAttribLocation(decalProgram, 'aNormal'), uv: gl.getAttribLocation(decalProgram, 'aUV'), vp: gl.getUniformLocation(decalProgram, 'uViewProjection'), opacity: gl.getUniformLocation(decalProgram, 'uOpacity'), skinMark: gl.getUniformLocation(decalProgram, 'uSkinMark'), analysis: gl.getUniformLocation(decalProgram, 'uAnalysis'), analysisColor: gl.getUniformLocation(decalProgram, 'uAnalysisColor') };
  }

  function uploadDecalTexture(mesh, tattoo, asset, image) {
    const skinTone=asset.skinMark?(bodySettings.skinTone||'#dfc8b3'):'';
    const signature = `${skinTone}|${tattoo.colorMode}|${tattoo.inkColor}|${tattoo.saturation}|${tattoo.hue}|${tattoo.healing || 'healed'}|${tattoo.inkDensity ?? 88}|${tattoo.mask || 'none'}|${asset.src.length}|${image.naturalWidth}x${image.naturalHeight}`;
    if(mesh.textureSignature===signature&&mesh.image===image&&(!mesh.exactSurface||mesh.hitAlpha))return;
    if (!mesh.texture) mesh.texture = gl.createTexture();
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 512; const ctx = canvas.getContext('2d');
    const source = tattoo.colorMode === 'mono' ? tintedImage(image, tattoo.inkColor || '#171717') : image;
    const healing = tattoo.healing || 'healed', healingFilter = healing === 'fresh' ? 'saturate(112%) contrast(108%)' : healing === 'aged' ? 'saturate(58%) contrast(88%) brightness(108%) blur(.35px)' : healing === 'faded' ? 'saturate(42%) contrast(76%) brightness(114%) blur(.55px)' : 'saturate(94%) contrast(96%)';
    const density=clamp((tattoo.inkDensity??88)/100,.45,1.15);
    const opacity=Math.min(1,(healing==='fresh'?1:healing==='aged'?.72:healing==='faded'?.52:.88)*density);
    if(asset.skinMark){
      ctx.drawImage(skinMarkImage(asset,skinTone),0,0,512,512);
    }else{
      ctx.filter=`saturate(${tattoo.saturation??100}%) hue-rotate(${tattoo.hue??0}deg) ${healingFilter}`;
      ctx.globalAlpha=opacity;
      ctx.drawImage(source,0,0,512,512);
      ctx.globalAlpha=1;
    }
    if(asset.reference&&tattoo.colorMode!=='mono'){
      const pixels=ctx.getImageData(0,0,512,512),data=pixels.data;
      const corners=[[2,2],[509,2],[2,509],[509,509]].map(([x,y])=>(y*512+x)*4);
      const background=[0,1,2].map(channel=>corners.reduce((sum,at)=>sum+data[at+channel],0)/corners.length);
      const neutral=Math.max(...background)-Math.min(...background)<18;
      const backing=Math.min(...background)>215||Math.max(...background)<40;
      const uniform=corners.every(at=>data[at+3]>=opacity*255*.95
        &&background.every((value,channel)=>Math.abs(data[at+channel]-value)<18));
      // Preserve the supplied alpha and coloured artwork. Only remove the
      // uniform white or black backing found in opaque reference images.
      if(neutral&&backing&&uniform){
        let inkRemains=false;
        for(let index=0;index<data.length;index+=4){
          const distance=Math.hypot(data[index]-background[0],data[index+1]-background[1],data[index+2]-background[2]);
          data[index+3]=Math.round(data[index+3]*clamp((distance-9)/42,0,1));
          inkRemains||=data[index+3]>16;
        }
        if(inkRemains)ctx.putImageData(pixels,0,0);
      }
    }
    if (tattoo.mask && tattoo.mask !== 'none') {
      ctx.globalCompositeOperation = 'destination-in'; ctx.filter = 'none';
      if (tattoo.mask === 'ellipse') { ctx.beginPath(); ctx.ellipse(256, 256, 230, 246, 0, 0, Math.PI * 2); ctx.fill(); }
      else { const gradient = ctx.createLinearGradient(0, 64, 0, 480); gradient.addColorStop(0, 'rgba(0,0,0,0)'); gradient.addColorStop(.22, '#000'); gradient.addColorStop(.78, '#000'); gradient.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = gradient; ctx.fillRect(0, 0, 512, 512); }
      ctx.globalCompositeOperation = 'source-over';
    }
    gl.bindTexture(gl.TEXTURE_2D, mesh.texture); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    if(mesh.exactSurface){
      const mask=document.createElement('canvas');
      mask.width=mask.height=128;
      const maskContext=mask.getContext('2d',{willReadFrequently:true});
      maskContext.drawImage(canvas,0,0,128,128);
      mesh.hitAlpha=maskContext.getImageData(0,0,128,128).data;
    }
    mesh.textureSignature=signature;mesh.image=image;
  }

  function ensureDecalMesh(tattoo) {
    const part = partById[tattoo.part], asset = assetMap()[tattoo.asset], image = imgCache[tattoo.asset], spatial = ensureDecalSpatial();
    if (!part || !asset || !spatial || !image?.complete || !image.naturalWidth) return null;
    let mesh = decalMeshes.get(tattoo.id); if (!mesh) { mesh = {}; decalMeshes.set(tattoo.id, mesh); }
    const signature = `${spatial.serial}|${JSON.stringify(tattoo.surface||null)}|${tattoo.part}|${tattoo.u.toFixed(5)}|${tattoo.v.toFixed(5)}|${tattoo.size.toFixed(5)}|${tattoo.rotation.toFixed(2)}|${asset.ratio}`;
    if (mesh.signature !== signature) {
      const binding = buildDecalBinding(tattoo, part, asset); if (!binding) return null;
      Object.assign(mesh, binding); mesh.signature = signature; mesh.poseRevision = null; mesh.neutralPositions = null; mesh.positions = new Float32Array(binding.nodes.length * 3); mesh.normals = new Float32Array(binding.nodes.length * 3);
      mesh.pb ||= gl.createBuffer(); mesh.nb ||= gl.createBuffer(); mesh.ub ||= gl.createBuffer(); mesh.ib ||= gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.ub); gl.bufferData(gl.ARRAY_BUFFER, mesh.uvs, gl.STATIC_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);
    }
    mesh.skinMark=!!asset.skinMark;
    uploadDecalTexture(mesh, tattoo, asset, image); return mesh;
  }

  function sampleDecalSurface(mesh,rig,positions,normalsOut){
    let face,points;
    for(let i=0;i<mesh.nodes.length;i++){
      const node=mesh.nodes[i];
      if(!node)continue;
      if(face!==node.ids){
        face=node.ids;
        points=face.map(index=>rig.worldPoint(index));
      }
      const point=[0,0,0],surfaceNormal=[0,0,0];
      const normals=normalsOut&&node.local&&partById[node.region].normals;
      for(let corner=0;corner<3;corner++){
        const weight=node.weights[corner];
        for(let axis=0;axis<3;axis++){
          point[axis]+=points[corner][axis]*weight;
          if(normals)surfaceNormal[axis]+=normals[node.local[corner]*3+axis]*weight;
        }
      }
      if(normalsOut){
        const direction=normal(normals?surfaceNormal:cross(sub(points[1],points[0]),sub(points[2],points[0])));
        positions.set(mesh.exactSurface?point:add(point,scale(direction,.008)),i*3);
        normalsOut.set(direction,i*3);
      }else positions.set(point,i*3);
    }
  }

  function updateDecalPose(mesh) {
    if(mesh.poseRevision===appearanceFitRevision&&mesh.neutralPositions)return;
    mesh.poseRevision=appearanceFitRevision;
    sampleDecalSurface(mesh,importedRig,mesh.positions,mesh.normals);
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.pb); gl.bufferData(gl.ARRAY_BUFFER, mesh.positions, gl.DYNAMIC_DRAW); gl.bindBuffer(gl.ARRAY_BUFFER, mesh.nb); gl.bufferData(gl.ARRAY_BUFFER, mesh.normals, gl.DYNAMIC_DRAW);
    mesh.analysis = measureMeshDistortion(mesh);
  }

  function measureMeshDistortion(mesh,positions=mesh.positions,baseline=mesh.neutralPositions) {
    if(!mesh.nodes.length)return {max:0,average:0,percent:0,grade:'good'};
    const restPositions=baseline||(mesh.neutralPositions=positions.slice());
    const changes=[],edge=(a,b)=>{
      if(!mesh.nodes[a]||!mesh.nodes[b])return;
      const distance=array=>Math.hypot(array[a*3]-array[b*3],array[a*3+1]-array[b*3+1],array[a*3+2]-array[b*3+2]);
      const rest=distance(restPositions);
      if(rest>1e-5)changes.push(Math.abs(distance(positions)/rest-1));
    };
    if(mesh.exactSurface){
      const visited=new Set();
      for(let at=0;at<mesh.indices.length;at+=3){
        const triangle=mesh.indices.subarray(at,at+3);
        for(let corner=0;corner<3;corner++){
          const a=triangle[corner],b=triangle[(corner+1)%3],key=Math.min(a,b)+','+Math.max(a,b);
          if(!visited.has(key)){visited.add(key);edge(a,b);}
        }
      }
    }
    for (let row = 0; row < mesh.grid; row++) for (let col = 0; col < mesh.grid; col++) { const i = row * mesh.grid + col; if (col + 1 < mesh.grid) edge(i, i + 1); if (row + 1 < mesh.grid) edge(i, i + mesh.grid); }
    changes.sort((a, b) => a - b); const max = changes[Math.floor(Math.max(0, changes.length - 1) * .92)] || 0, average = changes.reduce((sum, value) => sum + value, 0) / (changes.length || 1);
    return { max, average, percent: Math.round(max * 100), grade: max > .24 ? 'high' : max > .11 ? 'moderate' : 'good' };
  }

  function measureTattooDistortion(tattoo) { const mesh = ensureDecalMesh(tattoo); if (!mesh) return null; updateDecalPose(mesh); return mesh.analysis; }

  function createTattooPoseSampler(tattoo){
    const rig=importedRig,mesh=rig&&ensureDecalMesh(tattoo);
    if(!mesh?.indices.length)return null;
    const binding={nodes:mesh.nodes,indices:mesh.indices,grid:mesh.grid,exactSurface:mesh.exactSurface};
    const baseline=new Float32Array(mesh.positions.length),sample=new Float32Array(baseline.length);
    // Analysis changes the rig only within a synchronous sample. The live
    // pose, rendered buffers, and autosave never see the test pose.
    function samplePose(angles,output){
      if(rig!==importedRig)throw Error('The active body model changed');
      try{rig.poseUpdate(angles);sampleDecalSurface(binding,rig,output);}
      finally{rig.poseUpdate(pose);}
    }
    samplePose(rig.neutralPose,baseline);
    return angles=>{
      samplePose({...rig.neutralPose,...angles},sample);
      return measureMeshDistortion(binding,sample,baseline);
    };
  }

  function decalMeshStats(id) {
    const tattoo=tattoos.find(item=>item.id===id),mesh=tattoo&&ensureDecalMesh(tattoo),spatial=ensureDecalSpatial();if(!mesh||!spatial)return null;
    const regions={},bindings=new Set();
    for(const node of mesh.nodes){if(!node)continue;const center=[0,0,0];for(const vertex of node.ids)for(let axis=0;axis<3;axis++)center[axis]+=spatial.positions[vertex*3+axis]/node.ids.length;const region=node.region||rigGroupAt(...center);regions[region]=(regions[region]||0)+1;bindings.add(node.ids.join(',')+'|'+node.weights.map(value=>value.toFixed(4)).join(','));}
    return {grid:mesh.grid,nodes:mesh.nodes.length,triangles:mesh.indices.length/3,uniqueBindings:bindings.size,regions,exactSurface:mesh.exactSurface};
  }

  function renderProjectedDecals(xray=false) {
    if (software || !importedRig) return;
    ensureDecalProgram(); const live = new Set(tattoos.map(t => t.id));
    for (const [id, mesh] of decalMeshes) if (!live.has(id)) { for (const buffer of [mesh.pb, mesh.nb, mesh.ub, mesh.ib]) if (buffer) gl.deleteBuffer(buffer); if (mesh.texture) gl.deleteTexture(mesh.texture); decalMeshes.delete(id); }
    gl.useProgram(decalProgram); gl.uniformMatrix4fv(decalProgram.locations.vp, false, viewProjection); if(xray)gl.disable(gl.DEPTH_TEST);else gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL); gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-1, -1);
    for (const tattoo of tattoos) {
      if (tattoo.hidden) continue;
      const mesh = ensureDecalMesh(tattoo); if (!mesh || !mesh.indices.length) continue; updateDecalPose(mesh);
      gl.uniform1f(decalProgram.locations.skinMark,mesh.skinMark?1:0);
      const risk = mesh.analysis?.grade || 'good', riskColour = risk === 'high' ? [.92, .23, .25] : risk === 'moderate' ? [1, .64, .16] : [.28, .78, .48];
      gl.uniform1f(decalProgram.locations.opacity, (tattoo.opacity ?? .92)*(xray&&clothingCoverage(tattoo.part,tattoo.v)?.38:1)); gl.uniform1f(decalProgram.locations.analysis, window.INK_ATLAS_ANALYSIS_ON ? 1 : 0); gl.uniform3fv(decalProgram.locations.analysisColor, riskColour); gl.bindBuffer(gl.ARRAY_BUFFER, mesh.pb); gl.vertexAttribPointer(decalProgram.locations.pos, 3, gl.FLOAT, false, 0, 0); gl.enableVertexAttribArray(decalProgram.locations.pos);
      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.nb); gl.vertexAttribPointer(decalProgram.locations.norm, 3, gl.FLOAT, false, 0, 0); gl.enableVertexAttribArray(decalProgram.locations.norm); gl.bindBuffer(gl.ARRAY_BUFFER, mesh.ub); gl.vertexAttribPointer(decalProgram.locations.uv, 2, gl.FLOAT, false, 0, 0); gl.enableVertexAttribArray(decalProgram.locations.uv);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.ib); gl.bindTexture(gl.TEXTURE_2D, mesh.texture); gl.drawElements(gl.TRIANGLES,mesh.indices.length,mesh.indices instanceof Uint32Array?gl.UNSIGNED_INT:gl.UNSIGNED_SHORT,0);
    }
    gl.disable(gl.POLYGON_OFFSET_FILL); gl.disable(gl.BLEND); gl.depthMask(true);gl.depthFunc(gl.LESS);gl.enable(gl.DEPTH_TEST);
  }

  window.INK_ATLAS_RESTORE_GRAPHICS=()=>{
    meshAppearanceProgram=null;
    meshAppearanceCache.clear();
    garmentRefinements.clear();
    decalProgram=null;
    decalMeshes.clear();
  };

  const drawSceneBase = drawScene;
  drawScene = function drawSceneWithProjectedDecals() {
    if(dirtyScene)window.INK_ATLAS_BODY_CLIP_BOXES=appearanceBodyClipBoxes();
    if(drawSceneBase()) {
      // Ink is painted on the skin first. The depth buffer then lets every
      // garment hide precisely the pixels it physically covers.
      renderProjectedDecals();renderMeshAppearanceAssets();
    }
  };

  const originalRenderInspector = renderInspector;
  function hslToHex(h, s, l) {
    s /= 100; l /= 100;
    const k = n => (n + h / 30) % 12;
    const a = s * Math.min(l, 1 - l);
    const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
    return `#${[f(0), f(8), f(4)].map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join('')}`;
  }

  function tattooDimensions(tattoo){
    const part=partById[tattoo.part],art=assetMap()[tattoo.asset];
    if(!part||!art)return null;
    const width=Math.max(.025,tattoo.size*part.circumference)*bodySettings.heightCm/6.88;
    return {width,height:width/(art.ratio||1)};
  }

  renderInspector = function renderInspectorV6() {
    originalRenderInspector();
    const tattoo = tattoos.find(t => t.id === selectedId);
    if (!tattoo || tattoo.locked) return;
    const bodyPart=partById[tattoo.part],mark=assetMap()[tattoo.asset]?.skinMark;
    if(!bodyPart)return;
    const sizeLine = document.createElement('div');
    sizeLine.className = 'size-estimate';
    sizeLine.innerHTML = `<span>Calibrated ${mark?'mark':'tattoo'} width</span><label class="cm-entry"><input id="tattooWidthCm" aria-label="${mark?'Mark':'Tattoo'} width in centimetres" type="number" min="1" max="95" step="0.1"><b>cm</b></label><small id="tattooMetricDetail"></small>`;
    const scale=bodySettings.heightCm/6.88*bodyPart.circumference;
    const input=sizeLine.querySelector('#tattooWidthCm'),detail=sizeLine.querySelector('#tattooMetricDetail');
    const bounds=tattooSizeBounds(tattoo);
    input.min=(bounds.min*scale).toFixed(1);
    input.max=(bounds.max*scale).toFixed(1);
    const updateSizeEstimate=(commit=false)=>{
      const {width,height}=tattooDimensions(tattoo);
      if(commit||document.activeElement!==input)input.value=width.toFixed(1);
      detail.textContent=`${height.toFixed(1)} cm high · scale calibrated to a ${bodySettings.heightCm} cm body`;
    };
    updateSizeEstimate();
    $('inspector').appendChild(sizeLine);
    input.oninput=()=>{
      if(!input.value||!Number.isFinite(input.valueAsNumber))return;
      tattoo.size=clamp(input.valueAsNumber/scale,bounds.min,bounds.max);
      $('sizeRange').value=tattoo.size;
      $('sizeOut').textContent=`${Math.round(tattoo.size*100)}%`;
      updateSizeEstimate();
      markDirty(tattoo.part);
    };
    input.onchange=()=>{updateSizeEstimate(true);saveLayout(false);};
    $('sizeRange')?.addEventListener('input',()=>updateSizeEstimate());
    if (tattoo.protected||mark) return;
    const panel = document.createElement('div');
    panel.className = 'ink-panel';
    panel.innerHTML = `
      <div class="ink-panel-head"><span>Colour &amp; ink</span><select class="ink-mode" id="inkMode"><option value="original" ${tattoo.colorMode !== 'mono' ? 'selected' : ''}>Original colours</option><option value="mono" ${tattoo.colorMode === 'mono' ? 'selected' : ''}>Single ink</option></select></div>
      <div class="colour-wheel-control">
        <div class="colour-wheel" id="inkColourWheel" role="slider" aria-label="Ink colour wheel" aria-valuetext="${tattoo.inkColor || '#171717'}" tabindex="0"><i></i></div>
        <div class="colour-wheel-copy"><strong>Full colour wheel</strong><span>Drag around the wheel, or choose an exact colour.</span><label>Exact ink <input id="inkColourNative" type="color" value="${tattoo.inkColor || '#171717'}"></label></div>
      </div>
      <div class="control"><label for="saturationRange">Saturation</label><input id="saturationRange" type="range" min="0" max="180" step="1" value="${tattoo.saturation ?? 100}"><output id="saturationOut">${tattoo.saturation ?? 100}%</output></div>
      <div class="control"><label for="hueRange">Hue</label><input id="hueRange" type="range" min="-180" max="180" step="1" value="${tattoo.hue ?? 0}"><output id="hueOut">${tattoo.hue ?? 0}°</output></div>`;
    $('inspector').appendChild(panel);
    $('inkMode').onchange = e => { tattoo.colorMode = e.target.value; markDirty(tattoo.part); renderInspector(); saveLayout(false); };
    const wheel = $('inkColourWheel');
    const applyWheelColour = (colour, x = 50, y = 50) => {
      tattoo.colorMode = 'mono'; tattoo.inkColor = colour;
      wheel.style.setProperty('--wheel-x', `${x}%`); wheel.style.setProperty('--wheel-y', `${y}%`);
      wheel.style.setProperty('--ink-colour', colour); wheel.setAttribute('aria-valuetext', colour);
      $('inkColourNative').value = colour; $('inkMode').value = 'mono'; markDirty(tattoo.part); requestDraw();
    };
    const pickFromWheel = event => {
      const rect = wheel.getBoundingClientRect(), radius = rect.width / 2;
      let dx = event.clientX - rect.left - radius, dy = event.clientY - rect.top - radius;
      const distance = Math.hypot(dx, dy), scale = distance > radius ? radius / distance : 1; dx *= scale; dy *= scale;
      const hue = (Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360, saturation = Math.min(100, Math.hypot(dx, dy) / radius * 100);
      applyWheelColour(hslToHex(hue, saturation, 43), 50 + dx / radius * 50, 50 + dy / radius * 50);
    };
    wheel.addEventListener('pointerdown', event => { wheel.setPointerCapture(event.pointerId); pickFromWheel(event); });
    wheel.addEventListener('pointermove', event => { if (wheel.hasPointerCapture(event.pointerId)) pickFromWheel(event); });
    wheel.addEventListener('pointerup', event => { if (wheel.hasPointerCapture(event.pointerId)) wheel.releasePointerCapture(event.pointerId); saveLayout(false); });
    $('inkColourNative').oninput = event => applyWheelColour(event.target.value);
    $('inkColourNative').onchange = () => saveLayout(false);
    wheel.style.setProperty('--ink-colour', tattoo.inkColor || '#171717');
    const bindInk = (id, prop, out, suffix) => {
      $(id).oninput = e => { tattoo[prop] = Number(e.target.value); $(out).textContent = `${tattoo[prop]}${suffix}`; markDirty(tattoo.part); };
      $(id).onchange = () => saveLayout(false);
    };
    bindInk('saturationRange', 'saturation', 'saturationOut', '%');
    bindInk('hueRange', 'hue', 'hueOut', '°');
  };

  let initialLayoutReady,initialRestoreComplete=false,lastSavedLayout=null;
  function layoutFingerprint(contents) {
    return JSON.stringify([contents.pose,contents.tattoos,contents.bodySettings,
      contents.customAssets.map(({src,...details})=>details)]);
  }
  function rememberSavedLayout(contents) {
    lastSavedLayout={fingerprint:layoutFingerprint(contents),sources:contents.customAssets.map(asset=>asset.src)};
  }
  saveLayout = function saveLayoutV6(showToast = true) {
    if(!initialRestoreComplete)return false;
    try {
      const customAssets = ASSETS.filter(a => a.cat === 'Uploads' || a.cat === 'Generated');
      const savedAt = new Date();
      const layout={version:7,date:savedAt.toISOString(),pose,tattoos,customAssets,bodySettings};
      if(!showToast&&lastSavedLayout?.fingerprint===layoutFingerprint(layout)
          &&customAssets.every((asset,index)=>asset.src===lastSavedLayout.sources[index]))return true;
      const obj=writeStoredLayout(layout);
      rememberSavedLayout(obj);
      if (obj.tattoos !== tattoos) { tattoos = obj.tattoos; updateUI(); }
      const status = $('saveStatus');
      const commit=layoutCommit;
      commit.then(saved=>{
        if(commit!==layoutCommit)return;
        if(!saved)lastSavedLayout=null;
        if(status){
          status.textContent=saved?`Saved · ${savedAt.toLocaleTimeString([], { hour:'2-digit', minute:'2-digit' })}`:'Save failed · export a backup';
          status.dataset.saved=String(saved);
        }
        if(showToast)toast(saved?'Layout saved in this browser':'Browser storage unavailable. Export a JSON backup.');
      });
      return true;
    } catch (error) {
      if (showToast) toast('Browser storage unavailable. Export a JSON backup.');
      return false;
    }
  };

  function installProgressSaving() {
    const saveButton = $('saveBtn');
    const status = document.createElement('span');
    status.id = 'saveStatus';
    status.className = 'save-status';
    status.textContent = stateRestored ? 'Restored' : 'Autosave on';
    saveButton.before(status);
    saveButton.textContent = 'Save progress';
    document.addEventListener('change', event => {
      if (event.target.matches('input, select, textarea')) saveLayout(false);
    });
    window.addEventListener('pagehide', () => saveLayout(false));
    document.addEventListener('visibilitychange', () => { if (document.hidden) saveLayout(false); });
    setInterval(() => saveLayout(false), 30000);
    initialLayoutReady=restoreDurableLayoutIntoSession().then(restored=>{
      if(restored)status.textContent='Restored from durable storage';
    }).catch(error=>console.warn('Could not restore durable layout',error)).finally(()=>{
      initialRestoreComplete=true;
      if(stateRestored)rememberSavedLayout({pose,tattoos,bodySettings,
        customAssets:ASSETS.filter(asset=>asset.cat==='Uploads'||asset.cat==='Generated')});
    });
  }

  window.INK_ATLAS_IMPORT_BODY=settings=>{
    if(!settings||typeof settings!=='object'||Array.isArray(settings))return null;
    Object.assign(bodySettings,cleanDetailSettings(settings));
    const importedModel = settings.modelType === 'female' ? 'female' : settings.modelType === 'male' ? 'male' : null;
    const switchModel = importedModel && importedModel !== bodySettings.modelType;
    if (importedModel) bodySettings.modelType = importedModel;
    if (['balanced', 'athletic', 'broad', 'lean'].includes(settings.profile)) bodySettings.profile = settings.profile;
    if (['balanced', 'soft', 'angular', 'androgynous'].includes(settings.frame)) bodySettings.frame = settings.frame;
    if (/^#[0-9a-f]{6}$/i.test(settings.skinTone || '')) bodySettings.skinTone = settings.skinTone;
    if (Number.isFinite(settings.heightCm)) bodySettings.heightCm = Math.max(130, Math.min(220, settings.heightCm));
    for (const key of ['chestCm', 'waistCm', 'hipsCm', 'bicepsCm', 'thighsCm', 'shoulderCm', 'breastSize', 'pecSize', 'buttSize', 'muscleDefinition']) if (Number.isFinite(settings[key])) bodySettings[key] = settings[key];
    { const importedBreastSize=Number(bodySettings.breastSize); bodySettings.breastSize=Number.isFinite(importedBreastSize)?Math.max(0,Math.min(400,importedBreastSize)):50; bodySettings.pecSize=clamp(finiteNumber(bodySettings.pecSize,50),0,250);bodySettings.buttSize=clamp(finiteNumber(bodySettings.buttSize,50),0,200);bodySettings.muscleDefinition=clamp(Number(bodySettings.muscleDefinition)||0,0,100); }
    if (Number.isFinite(settings.cheekBlush)) bodySettings.cheekBlush = clamp(settings.cheekBlush,0,100);
    for (const key of ['lipColor', 'lipTonePosition', 'hairColor', 'hairTonePosition', 'facialHairColor', 'facialHairTonePosition', 'eyebrowColor', 'eyebrowTonePosition', 'eyelashColor', 'eyelashTonePosition', 'nippleSize', 'bodyHairDensity', 'bodyHairHeight', 'armpitHair', 'torsoHair', 'backHair', 'buttHair', 'armHair', 'legHair', 'eyeStyle', 'eyebrowStyle', 'eyelashStyle', 'fingerNailStyle', 'toeNailStyle', 'noseShape', 'earShape', 'cheekShape', 'eyeColor', 'renderQuality']) if (settings[key] !== undefined) bodySettings[key] = settings[key];
    bodySettings.equippedAssets = Array.isArray(settings.equippedAssets) ? settings.equippedAssets.filter(id => appearanceById.has(id)).slice(0,20) : [];
    bodySettings.equippedAssets.forEach(id => loadAppearanceAsset(id).catch(error => console.warn(error)));
    window.INK_ATLAS_BODY_PROFILE = bodySettings.profile;
    if ($('bodyProfile')) $('bodyProfile').value = bodySettings.profile;
    if ($('bodyHeight')) $('bodyHeight').value = bodySettings.heightCm;
    if ($('bodyHeightOut')) $('bodyHeightOut').textContent = `${bodySettings.heightCm} cm`;
    syncNativeEyeVisibility();
    window.InkAtlasV7Bridge?.updateRenderQuality(bodySettings.renderQuality);
    return switchModel?importedModel:null;
  };

  const setPoseBase = setPose;
  let poseSaveTimer = 0;
  setPose = function setPoseWithAutosave(next,autosave=true) {
    setPoseBase(next);
    clearTimeout(poseSaveTimer);
    if(autosave)poseSaveTimer = setTimeout(() => saveLayout(false), 350);
  };

  $('exportBtn').onclick = () => {
    const obj = {
      format: 'InkAtlas/3', created: new Date().toISOString(), pose, tattoos, bodySettings,
      customAssets: ASSETS.filter(a => a.cat === 'Uploads' || a.cat === 'Generated')
    };
    const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob), anchor = document.createElement('a');
    anchor.href = url; anchor.download = 'ink-atlas-v7-layout.json'; anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast('Tattoo layout exported');
  };

  const originalCanvasTexture = canvasTexture;
  canvasTexture = function canvasTextureV6(p) {
    originalCanvasTexture(p);
    if (matchMedia('(max-width: 780px)').matches && p.paintable && p.canvas.width > 512) {
      p.canvas.width = 512;
      p.canvas.height = 512;
      p.ctx = p.canvas.getContext('2d');
      p.dirty = true;
    }
  };

  function installModelUI() {
    const modelHeading = [...leftRail.querySelectorAll('h2')].find(h => h.textContent.trim() === 'Anatomical body');
    if (modelHeading) modelHeading.textContent = 'Anatomical body';
    const uploadBox = $('bodyModelUpload').closest('.uploadbox');
    const controls = document.createElement('div');
    controls.className = 'body-settings';
    controls.innerHTML = `
      <label>Body model
        <select id="bodyModelType"><option value="male">Masculine body</option><option value="female">Feminine body</option></select>
      </label>
      <label>Body profile
        <select id="bodyProfile">
          <option value="balanced">Balanced</option><option value="athletic">Athletic definition</option><option value="broad">Broad build</option><option value="lean">Lean build</option>
        </select>
      </label>
      <label>Height calibration
        <span class="body-height-row"><input id="bodyHeight" type="range" min="140" max="210" step="1" value="${bodySettings.heightCm}"><output id="bodyHeightOut">${bodySettings.heightCm} cm</output></span>
      </label>
      <p class="calibration-copy">Rescales the planning mannequin from the feet upward and recalibrates tattoo dimensions in centimetres.</p>`;
    uploadBox.before(controls);
    $('bodyModelType').value = bodySettings.modelType;
    $('bodyModelType').onchange = event => {
      const next = event.target.value === 'female' ? 'female' : 'male';
      if (next === bodySettings.modelType) return;
      const defaults = next === 'female' ? {heightCm:165,chestCm:91,waistCm:74,hipsCm:99,bicepsCm:28,thighsCm:58,shoulderCm:39,breastSize:50,pecSize:50,buttSize:50} : {heightCm:178,chestCm:96,waistCm:82,hipsCm:96,bicepsCm:32,thighsCm:56,shoulderCm:44,breastSize:50,pecSize:50,buttSize:50};
      Object.assign(bodySettings, defaults, { modelType: next });
      localStorage.setItem('inkAtlas_body_model', next); saveLayout(false);
      modelStatus.textContent = `Switching to the ${next === 'female' ? 'feminine' : 'masculine'} body…`;
      setTimeout(() => location.reload(), 120);
    };
    $('bodyProfile').value = bodySettings.profile;
    $('bodyProfile').onchange = event => { bodySettings.profile = event.target.value; window.INK_ATLAS_BODY_PROFILE = bodySettings.profile; applyPose(); for (const mesh of decalMeshes.values()) mesh.neutralPositions = null; saveLayout(false); toast(`${event.target.selectedOptions[0].text} body profile applied`); };
    $('bodyHeight').oninput = event => { const previous = bodySettings.heightCm; bodySettings.heightCm = Number(event.target.value); if (camDist > 9) { const ratio = bodySettings.heightCm / previous; camDist = clamp(camDist * ratio, 9.5, 18.5); camTarget[1] += 3.41 * (bodySettings.heightCm - previous) / 178; } $('bodyHeightOut').textContent = `${bodySettings.heightCm} cm`; applyPose(); for (const mesh of decalMeshes.values()) mesh.neutralPositions = null; parts.forEach(part => part.dirty = true); renderInspector(); updateHeightRuler(); requestDraw(); };
    $('bodyHeight').onchange = () => { saveLayout(false); toast(`Body height and measurement scale set to ${bodySettings.heightCm} cm`); };
    const button = document.createElement('button');
    button.id = 'loadBundledModelBtn';
    button.className = 'btn gold';
    button.style.cssText = 'width:100%;margin:0 0 8px';
    button.textContent = 'Reload high-definition body';
    uploadBox.before(button);
    button.onclick = loadBundledModel;
    const note = document.querySelector('.model-note');
    if (note) {
      note.classList.add('collapsed');
      note.innerHTML = '<button type="button" class="model-note-toggle" aria-expanded="false"><span>Model details</span><b aria-hidden="true">＋</b></button><div class="model-note-body">Adjustable anatomical model · pose-aware movement · seam-aware tattoo projection.</div>';
      const toggle = note.querySelector('.model-note-toggle'), body = note.querySelector('.model-note-body');
      toggle.onclick = () => { const open = note.classList.toggle('open'); toggle.setAttribute('aria-expanded', String(open)); toggle.querySelector('b').textContent = open ? '−' : '＋'; body.hidden = !open; };
      body.hidden = true;
    }

    const overlay = document.createElement('div');
    overlay.className = 'model-loading';
    overlay.id = 'modelLoading';
    overlay.innerHTML = '<div class="model-loading-card"><strong>Preparing anatomical body</strong><span>Loading the model and fitting its movement controls.</span><div class="model-loading-line"></div></div>';
    canvasWrapV6.appendChild(overlay);
  }

  let heightRuler = null;
  function updateHeightRuler() {
    if (!heightRuler) return;
    heightRuler.querySelector('strong').textContent = `${bodySettings.heightCm} cm`;
    heightRuler.querySelector('span').textContent = `${(bodySettings.heightCm / 100).toFixed(2)} m body scale`;
  }

  function focusBodyRegion(region) {
    const heightScale = bodySettings.heightCm / 178, armFactor = Math.max(pose.leftShoulder || 0, pose.rightShoulder || 0) / 155, legFactor=Math.max(Math.abs(pose.leftHip||0),Math.abs(pose.rightHip||0))/55, scaledY = y => (y + 3.41) * heightScale - 3.41;
    const presets = {
      full: { target: [0, scaledY(.08 + armFactor * .32), 0], distance: clamp((matchMedia('(max-width: 780px)').matches ? 13.8 : 12.7) * heightScale + armFactor * 3.2 + legFactor * 1.4, 11, 18.5), label: 'Full body' },
      head: { target: [0, scaledY(2.82), 0], distance: 3.25, label: 'Head' },
      upper: { target: [0, scaledY(1.92), 0], distance: 5.25, label: 'Upper body' },
      hands: { target: [0, scaledY(.67), .34], distance: 8.0, label: 'Hands' },
      torso: { target: [0, scaledY(.92), 0], distance: 4.55, label: 'Torso' },
      pelvis: { target: [0, scaledY(-.16), 0], distance: 3.8, label: 'Pelvis' },
      legs: { target: [0, scaledY(-1.73), 0], distance: 6.1, label: 'Legs' },
      feet: { target: [0, scaledY(-3.18), .12], distance: 3.35, label: 'Feet' }
    };
    for(const [key,side] of [['leftHand','left'],['rightHand','right']]){const limb=partById[side+'_forearm'];if(!limb)continue;const bounds=positionBounds(limb.positions),threshold=side==='left'?bounds.max[0]-(bounds.max[0]-bounds.min[0])*.38:bounds.min[0]+(bounds.max[0]-bounds.min[0])*.38,values=[];for(let at=0;at<limb.positions.length;at+=3)if(side==='left'?limb.positions[at]<threshold:limb.positions[at]>threshold)values.push(limb.positions[at],limb.positions[at+1],limb.positions[at+2]);if(values.length){const hand=positionBounds(values);presets[key]={target:hand.center,distance:1.85,label:`${side==='left'?'Left':'Right'} hand`};}}
    let next = presets[region];
    if (region === 'selected') {
      const tattoo = tattoos.find(t => t.id === selectedId), part = tattoo && partById[tattoo.part];
      if (!part) { toast('Select a tattoo first, then choose Focus selected'); return; }
      next = { target: worldAt(part,tattoo.u,tattoo.v,tattoo.surface), distance: 3.35, label: 'Selected tattoo' };
    }
    if (!next) return;
    camTarget = [...next.target]; camDist = next.distance; $('bodyFocus').value=region; $('viewTitle').textContent = `${next.label} · focused view`; requestDraw();
  }

  function installViewingTools() {
    heightRuler = document.createElement('div');
    heightRuler.className = 'height-ruler';
    heightRuler.innerHTML = '<i></i><div><strong></strong><span></span></div>';
    canvasWrapV6.appendChild(heightRuler); updateHeightRuler();

    const tools = document.createElement('div');
    tools.className = 'focus-tools';
    tools.innerHTML = `<label for="bodyFocus">Focus</label><select id="bodyFocus" aria-label="Focus the camera on a body region"><option value="full">Full body</option><option value="head">Head</option><option value="upper">Upper body</option><option value="hands">Hands</option><option value="leftHand">Left hand</option><option value="rightHand">Right hand</option><option value="torso">Torso</option><option value="pelvis">Pelvis</option><option value="legs">Legs</option><option value="feet">Feet</option><option value="selected">Selected tattoo</option></select>`;
    canvasWrapV6.appendChild(tools);
    $('bodyFocus').onchange = event => focusBodyRegion(event.target.value);
    $('hint').textContent = 'Wheel over a body part to zoom there · Shift-drag to pan · Double-click to focus';

    canvas.addEventListener('wheel', event => {
      event.preventDefault(); event.stopImmediatePropagation();
      const rect = canvas.getBoundingClientRect(), px = (event.clientX - rect.left) * canvas.width / rect.width, py = (event.clientY - rect.top) * canvas.height / rect.height;
      if (event.deltaY < 0) {
        const hit = hitModel(px, py);
        if (hit) { const point = hit.point, amount = clamp(.16 + Math.abs(event.deltaY) * .00045, .16, .58); camTarget = camTarget.map((value, i) => value + (point[i] - value) * amount); }
      }
      camDist = clamp(camDist * Math.exp(event.deltaY * .0011), 2.15, 18.5); $('viewTitle').textContent = 'Free orbit · zoom to pointer'; requestDraw();
    }, { capture: true, passive: false });

    canvas.addEventListener('dblclick', event => {
      const rect = canvas.getBoundingClientRect(), hit = hitModel((event.clientX - rect.left) * canvas.width / rect.width, (event.clientY - rect.top) * canvas.height / rect.height);
      if (!hit) return; event.preventDefault(); event.stopImmediatePropagation(); camTarget = hit.point; camDist = Math.min(camDist, 3.5); $('viewTitle').textContent = `${nameOf(hit.part)} · focused view`; requestDraw();
    }, true);

    let pan = null;
    canvas.addEventListener('pointerdown', event => {
      if (!(event.shiftKey || event.button === 1)) return;
      event.preventDefault(); event.stopImmediatePropagation(); canvas.setPointerCapture(event.pointerId); pan = { id: event.pointerId, x: event.clientX, y: event.clientY }; canvas.classList.add('grabbing');
    }, true);
    canvas.addEventListener('pointermove', event => {
      if (!pan || pan.id !== event.pointerId) return;
      event.preventDefault(); event.stopImmediatePropagation(); const dx = event.clientX - pan.x, dy = event.clientY - pan.y, sensitivity = camDist * .00145;
      camTarget = add(camTarget, add(scale(cam.right, -dx * sensitivity), scale(cam.up, dy * sensitivity))); camTarget[1] = clamp(camTarget[1], -3.55, 3.55); pan.x = event.clientX; pan.y = event.clientY; $('viewTitle').textContent = 'Free orbit · panned view'; requestDraw();
    }, true);
    const endPan = event => { if (!pan || pan.id !== event.pointerId) return; event.preventDefault(); event.stopImmediatePropagation(); pan = null; canvas.classList.remove('grabbing'); };
    canvas.addEventListener('pointerup', endPan, true); canvas.addEventListener('pointercancel', endPan, true); canvas.addEventListener('contextmenu', event => event.preventDefault());
  }

  let bundledModelLoadGeneration=0;
  let fileBodyPayload;
  function loadFileBodyPayload() {
    if(window.INK_ATLAS_MODEL_BASE64)return Promise.resolve();
    if(!fileBodyPayload)fileBodyPayload=new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      script.src=selectedBodyModel==='female'?'female-model-data.js':'model-data.js';
      script.onload=resolve;
      script.onerror=()=>{script.remove();fileBodyPayload=null;reject(new Error('Could not load the local body file'));};
      document.head.append(script);
    });
    return fileBodyPayload;
  }

  async function loadBundledModel() {
    const generation=++bundledModelLoadGeneration;
    const overlay = $('modelLoading');
    const button = $('loadBundledModelBtn');
    overlay.classList.add('on');
    button.disabled = true;
    modelStatus.textContent = 'Loading bundled realistic body…';
    try {
      let blob;
      if(location.protocol==='file:')await loadFileBodyPayload();
      if (window.INK_ATLAS_MODEL_BASE64) {
        const encoded = window.INK_ATLAS_MODEL_BASE64;
        const chunks = [];
        for (let offset = 0; offset < encoded.length; offset += 0x8000) {
          const binary = atob(encoded.slice(offset, offset + 0x8000));
          const bytes = new Uint8Array(binary.length);
          for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
          chunks.push(bytes);
        }
        blob = new Blob(chunks, { type: 'model/gltf-binary' });
      } else {
        const response = await fetch(V6.modelURL, { cache: 'force-cache' });
        if (!response.ok) throw new Error(`Model request failed (${response.status})`);
        blob = await response.blob();
      }
      await initialLayoutReady;
      const restoredPose = stateRestored || importedRig ? { ...pose } : null;
      const file = new File([blob], V6.modelFile, { type: 'model/gltf-binary' });
      const loaded=await loadAnatomicalGLB(file,()=>generation===bundledModelLoadGeneration,selectedBodyModel,restoredPose);
      if(!loaded||generation!==bundledModelLoadGeneration)return;
      updateAppearanceBodyMask();
      $('glCanvas').style.visibility = 'visible';
      const heightScale = bodySettings.heightCm / 178, armFactor = Math.max(pose.leftShoulder || 0, pose.rightShoulder || 0) / 155, legFactor=Math.max(Math.abs(pose.leftHip||0),Math.abs(pose.rightHip||0))/55;
      camTarget = [0, (.08 + armFactor * .32 + 3.41) * heightScale - 3.41, 0];
      camDist = clamp((matchMedia('(max-width: 780px)').matches ? 13.8 : 12.7) * heightScale + armFactor * 3.2 + legFactor * 1.4, 11, 18.5);
      requestDraw();
      modelStatus.textContent = `Anatomical body · ${importedRig.vertexCount.toLocaleString()} vertices · ready to pose.`;
      try { localStorage.removeItem('inkAtlas_model_load_error'); } catch (_) {}
      button.textContent = 'Reload realistic body';
    } catch (error) {
      modelStatus.textContent = error.message;
      $('glCanvas').style.visibility = 'hidden';
      try { localStorage.setItem('inkAtlas_model_load_error', JSON.stringify({
        release: '1.6.81', at: new Date().toISOString(), model: window.INK_ATLAS_SELECTED_BODY_MODEL,
        payloadLength: window.INK_ATLAS_MODEL_BASE64?.length || 0, message: error.message, stack: error.stack || '',
        webgl2: typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext,
        userAgent: navigator.userAgent
      })); } catch (_) {}
      toast('The high-definition body could not load. Use Reload to try again.');
      console.error(error);
    } finally {
      if(generation!==bundledModelLoadGeneration)return;
      overlay.classList.remove('on');
      button.disabled = false;
    }
  }

  function installMobileShell() {
    const scrim = document.createElement('button');
    scrim.className = 'mobile-scrim';
    scrim.type = 'button';
    scrim.setAttribute('aria-label', 'Close tools');
    document.querySelector('.layout').appendChild(scrim);
    scrim.onclick = () => setMobilePanel('body');
    const nav = document.createElement('nav');
    nav.className = 'mobile-nav';
    nav.setAttribute('aria-label', 'Mobile workspace');
    nav.innerHTML = `
      <button type="button" data-mobile-target="library">${svgIcon('<path d="M4 5.5h16M4 12h16M4 18.5h10"/><circle cx="18" cy="18.5" r="2.5"/>')}Design</button>
      <button type="button" data-mobile-target="body" class="on">${svgIcon('<circle cx="12" cy="5" r="2.3"/><path d="M8.5 21l.8-7-2.3-4.2 2.3-2.1h5.4l2.3 2.1-2.3 4.2.8 7M9.4 8.2L6 13m8.6-4.8L18 13"/>')}Body</button>
      <button type="button" data-mobile-target="edit">${svgIcon('<path d="M4 6h10M18 6h2M4 12h2m4 0h10M4 18h8m4 0h4"/><circle cx="16" cy="6" r="2"/><circle cx="8" cy="12" r="2"/><circle cx="14" cy="18" r="2"/>')}Edit</button>`;
    app.appendChild(nav);
    for (const button of nav.querySelectorAll('button')) button.onclick = () => setMobilePanel(button.dataset.mobileTarget);
    const updateViewport = () => document.documentElement.style.setProperty('--app-vh', `${(window.visualViewport?.height || window.innerHeight) / 100}px`);
    updateViewport();
    addEventListener('resize', updateViewport, { passive: true });
    window.visualViewport?.addEventListener('resize', updateViewport, { passive: true });
    setMobilePanel('body');
  }

  function setMobilePanel(panel) {
    app.dataset.mobilePanel = panel;
    for (const button of document.querySelectorAll('[data-mobile-target]')) button.classList.toggle('on', button.dataset.mobileTarget === panel);
    if (panel === 'body') requestDraw();
  }

  installGenerator();
  installModelUI();
  installViewingTools();
  installMobileShell();
  installProgressSaving();
  const protectedAsset = ASSETS.find(asset => asset.id === 'wrist_reserved');
  if (protectedAsset) {
    protectedAsset.name = 'Existing tattoo / protected area';
    protectedAsset.protected = true;
    protectedAsset.locked = false;
  }
  for (const tattoo of tattoos) {
    if (tattoo.asset === 'wrist_reserved' || tattoo.locked) tattoo.protected = true;
    tattoo.locked = false;
  }
  renderLibrary();
  updateUI();
  async function equipAppearanceAsset(id,isCurrent=()=>true) {
    const item=appearanceById.get(id);if(!item)throw new Error('Unknown MakeHuman asset');
    await loadAppearanceAsset(id);
    if(!isCurrent())return null;
    ensureMeshAppearanceAsset(id);
    const multi=new Set(['Body accessories','Underlayers']);
    bodySettings.equippedAssets=(bodySettings.equippedAssets||[]).filter(current=>current!==id&&(multi.has(item.category)||appearanceById.get(current)?.category!==item.category));
    bodySettings.equippedAssets.push(id);syncNativeEyeVisibility();updateAppearanceBodyMask();parts.forEach(part=>part.dirty=true);requestDraw();return item;
  }
  function removeAppearanceAsset(id){bodySettings.equippedAssets=(bodySettings.equippedAssets||[]).filter(current=>current!==id);syncNativeEyeVisibility();updateAppearanceBodyMask();parts.forEach(part=>part.dirty=true);requestDraw();}
  function appearanceAssetStats(id){const mesh=meshAppearanceCache.get(id);if(!mesh)return null;const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity],restMin=[Infinity,Infinity,Infinity],restMax=[-Infinity,-Infinity,-Infinity],referenced=new Uint8Array(mesh.positions.length/3);for(const vertex of mesh.indices)referenced[vertex]=1;for(let vertex=0;vertex<referenced.length;vertex++){if(!referenced[vertex])continue;const i=vertex*3;for(let axis=0;axis<3;axis++){min[axis]=Math.min(min[axis],mesh.positions[i+axis]);max[axis]=Math.max(max[axis],mesh.positions[i+axis]);restMin[axis]=Math.min(restMin[axis],mesh.restPositions[i+axis]);restMax[axis]=Math.max(restMax[axis],mesh.restPositions[i+axis]);}}return {vertices:mesh.positions.length/3,renderedVertices:referenced.reduce((sum,value)=>sum+value,0),min,max,restMin,restMax,finite:[...min,...max].every(Number.isFinite)&&!mesh.fitStats?.invalidVertices,backingTriangles:(mesh.backing?.count||0)/3,authoredGeometryOnly:!mesh.generatedAccessoryGeometry,materialOpacity:mesh.material?.opacity,alphaCoverage:mesh.alphaMap?{opaqueFraction:mesh.alphaMap.opaqueFraction,sampledOpaqueFraction:mesh.alphaMap.sampledOpaqueFraction,sampledLowFraction:mesh.alphaMap.sampledLowFraction,sampledMean:mesh.alphaMap.sampledMean}:null,textureTransparent:appearanceUsesTextureTransparency(mesh),...mesh.fitStats};}
  function appearanceAssetTopologyStats(id){
    const mesh=meshAppearanceCache.get(id);if(!mesh)return null;const triangleRatios=[],edgeRatios=[],area=(a,b,c)=>Math.hypot(...cross(sub(b,a),sub(c,a)))*.5,edge=(a,b)=>Math.hypot(...sub(a,b)),point=(source,vertex)=>[source[vertex*3],source[vertex*3+1],source[vertex*3+2]];
    for(let at=0;at<mesh.indices.length;at+=3){const ids=[mesh.indices[at],mesh.indices[at+1],mesh.indices[at+2]],a=point(mesh.positions,ids[0]),b=point(mesh.positions,ids[1]),c=point(mesh.positions,ids[2]),ra=point(mesh.restPositions,ids[0]),rb=point(mesh.restPositions,ids[1]),rc=point(mesh.restPositions,ids[2]);triangleRatios.push(area(a,b,c)/Math.max(1e-8,area(ra,rb,rc)));for(const [p,q,rp,rq] of [[a,b,ra,rb],[b,c,rb,rc],[c,a,rc,ra]])edgeRatios.push(edge(p,q)/Math.max(1e-8,edge(rp,rq)));}
    const summarize=values=>values.length?{min:Math.min(...values),max:Math.max(...values),low:values.filter(value=>value<.25).length,high:values.filter(value=>value>2.5).length}:null;return {triangles:summarize(triangleRatios),edges:summarize(edgeRatios)};
  }
  function garmentTriangleClearanceStats(id){
    const mesh=meshAppearanceCache.get(id);if(!mesh?.bindNeutralAnchors)return null;const geometry=mesh.renderSurface?.revision===appearanceFitRevision?mesh.renderSurface:mesh,neutralPositions=geometry.neutralPositions||mesh.bindNeutralAnchors,result={renderSurface:!!mesh.renderSurface,vertices:{count:0,inside:0,near:0,min:Infinity},edges:{count:0,inside:0,near:0,min:Infinity},centroids:{count:0,inside:0,near:0,min:Infinity}},measure=(point,neutral,target)=>{const projection=nearestCurrentGarmentSurface(point,rigGroupAt(...neutral));if(!projection)return;const distance=dot(sub(point,projection.anchor),projection.normal);target.count++;if(distance<0)target.inside++;if(distance<.008)target.near++;target.min=Math.min(target.min,distance);};
    for(let vertex=0;vertex<geometry.positions.length/3;vertex++){const at=vertex*3;measure([geometry.positions[at],geometry.positions[at+1],geometry.positions[at+2]],[neutralPositions[at],neutralPositions[at+1],neutralPositions[at+2]],result.vertices);}
    for(let at=0;at<geometry.indices.length;at+=3){const ids=[geometry.indices[at],geometry.indices[at+1],geometry.indices[at+2]],points=ids.map(vertex=>[geometry.positions[vertex*3],geometry.positions[vertex*3+1],geometry.positions[vertex*3+2]]),neutral=ids.map(vertex=>[neutralPositions[vertex*3],neutralPositions[vertex*3+1],neutralPositions[vertex*3+2]]);measure(points[0].map((value,axis)=>(value+points[1][axis]+points[2][axis])/3),neutral[0].map((value,axis)=>(value+neutral[1][axis]+neutral[2][axis])/3),result.centroids);for(const [first,second] of [[0,1],[1,2],[2,0]])measure(points[first].map((value,axis)=>(value+points[second][axis])/2),neutral[first].map((value,axis)=>(value+neutral[second][axis])/2),result.edges);}
    for(const name of ['vertices','edges','centroids'])if(!Number.isFinite(result[name].min))result[name].min=null;return result;
  }
  function footwearRegistrationStats(id){const mesh=meshAppearanceCache.get(id);if(!mesh||mesh.catalog?.category!=='Shoes')return null;const result={};for(const side of ['left','right']){const foot=partById[`${side}_foot`],sign=side==='left'?-1:1;if(!foot)continue;const footBounds=positionBounds(foot.positions),values=[];for(let at=0;at<mesh.positions.length;at+=3)if((mesh.restPositions[at]||mesh.positions[at])*sign>=0)values.push(mesh.positions[at],mesh.positions[at+1],mesh.positions[at+2]);if(values.length<9)continue;const all=positionBounds(values),height=all.max[1]-all.min[1],limit=all.min[1]+Math.min(.36,Math.max(.18,height*.34)),contact=[];for(let at=0;at<values.length;at+=3)if(values[at+1]<=limit)contact.push(values[at],values[at+1],values[at+2]);const bed=positionBounds(contact.length>=9?contact:values);result[side]={centerDelta:[bed.center[0]-footBounds.center[0],bed.center[2]-footBounds.center[2]],soleDelta:bed.min[1]-footBounds.min[1],contactVertices:(contact.length||values.length)/3};}return result;}
  function bodyMorphRegionStats(){
    if(!importedRig?.neutralPoint||!importedRig?.worldPoint)return null;
    const regions={
      sternum:point=>Math.abs(point[0])<.010&&point[1]>1.38&&point[1]<2.02&&point[2]>.05,
      breastLobes:point=>Math.abs(Math.abs(point[0])-.285)<.19&&point[1]>1.35&&point[1]<2.10&&point[2]>.05,
      lowerChest:point=>Math.abs(point[0])>.05&&Math.abs(point[0])<.72&&point[1]>1.02&&point[1]<1.32&&point[2]>.05&&point[2]<.175,
      pecPlate:point=>Math.abs(point[0])>.09&&Math.abs(point[0])<.68&&point[1]>1.42&&point[1]<2.08&&point[2]>-.15,
      pecSternum:point=>Math.abs(point[0])<.025&&point[1]>1.45&&point[1]<2.04&&point[2]>-.15,
      centralPelvis:point=>Math.abs(point[0])<.10&&point[1]>-.68&&point[1]<.10&&point[2]<-.08,
      gluteLobes:point=>Math.abs(Math.abs(point[0])-.29)<.19&&point[1]>-.10&&point[1]<.53&&point[2]<-.72,
      lowerHamstrings:point=>Math.abs(Math.abs(point[0])-.43)<.22&&point[1]>-1.10&&point[1]<-.72&&point[2]<-.58
    },result={};
    for(const [name,accept] of Object.entries(regions)){const sum=[0,0,0];let count=0;for(let vertex=0;vertex<importedRig.surfaceVertexCount;vertex++){const neutral=importedRig.neutralPoint(vertex);if(!accept(neutral))continue;const point=importedRig.worldPoint(vertex);for(let axis=0;axis<3;axis++)sum[axis]+=point[axis];count++;}result[name]={count,mean:count?sum.map(value=>value/count):[0,0,0]};}
    return result;
  }
  window.InkAtlasV7Bridge = {
    bodySettings, loadAppearanceAsset, layoutReady:initialLayoutReady, appearanceCatalog, tattooDimensions, measureTattooDistortion, createTattooPoseSampler, decalMeshStats, decalMeshes, focusBodyRegion, updateHeightRuler, canSnapTattoo,
    equipAppearanceAsset, removeAppearanceAsset, appearanceAssetStats, appearanceAssetTopologyStats, garmentTriangleClearanceStats, footwearRegistrationStats, bodyMorphRegionStats, bodyPartStats:id=>{const part=partById[id];return part?positionBounds(part.positions):null;}, visibleAppearanceAssetIds:()=>activeMeshAppearanceAssets().map(entry=>entry.id), appearanceBodyMaskStats:()=>({...appearanceBodyMaskState}), appearancePassStats:()=>appearancePasses().map(({part,bounds,worldMin,worldMax,offset})=>({part,bounds,worldMin,worldMax,offset})), appearanceClipStats:()=>appearanceBodyClipBoxes(), appearancePerformanceStats:()=>({fitRevision:appearanceFitRevision,refits:appearanceRefits}), isAppearanceAssetEquipped:id=>(bodySettings.equippedAssets||[]).includes(id),
    resetAnalysisBaselines: () => { for (const mesh of decalMeshes.values()) mesh.neutralPositions = null; },
    markAllDirty: () => { parts.forEach(part => part.dirty = true); requestDraw(); },
    updateClothing: () => { syncNativeEyeVisibility();parts.forEach(part => part.dirty = true); requestDraw(); },
    updateRenderQuality: quality => {
      bodySettings.renderQuality = quality;
      const automatic = matchMedia('(max-width: 780px)').matches || (navigator.deviceMemory && navigator.deviceMemory <= 4) ? 1.15 : 1.75;
      window.INK_ATLAS_DPR_CAP = quality === 'high' ? 2 : quality === 'battery' ? 1 : automatic;
      requestDraw();
    }
  };
  bodySettings.equippedAssets.forEach(id => loadAppearanceAsset(id).catch(error => console.warn(error)));
  loadBundledModel();
})();
