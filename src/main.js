import { inject } from '@vercel/analytics';
import { towerTrim } from './tower-trim.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
import { sunsetGLSL } from './atmosphere.js';
import { roofFinish, streetMaterials, footShadow } from './surfaces.js';
import { createSkyline } from './skyline.js';
import { createAmbience, addAtmosphere } from './ambience.js';
import { createFacades } from './architecture.js';
import { addBeacon, launchPoint } from './beacon.js';
import { createCityDetails } from './city-details.js';
import { AirMotion, aimArm } from './hero-motion.js';
import { swingStep, anchorCost } from './traversal.js';
import { addWaterfront, BRIDGES, SOUTH_BANK, NORTH_BANK, DISTRICT_END, onRiver, bridgeHeight } from './waterfront.js';
import * as THREE from 'three';
import { createLens, flightView } from './cinema.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ChaseCamera } from './chase-camera.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { SSAOPass } from 'three/addons/postprocessing/SSAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import './style.css';
import './realism.css';
import './sound.css';

inject();

const app = document.querySelector('#app');
const speedEl = document.querySelector('#speed');
const statusEl = document.querySelector('#status');
const startScreen = document.querySelector('#startScreen');
const startBtn = document.querySelector('#startBtn');
const leftWebBtn = document.querySelector('#leftWeb');
const rightWebBtn = document.querySelector('#rightWeb');
const speedFrame = document.querySelector('.speedFrame');
const soundToggle = document.querySelector('#soundToggle');

// Procedural Web Audio keeps traversal responsive without external assets.
let audioContext=null,masterGain=null,windGain=null,windFilter=null;
let soundMuted=false,lastImpactSound=0;
let ambience,nearestVehicle=null,vehicleRange=Infinity;
function initAudio(){
  if(audioContext){if(audioContext.state==='suspended')audioContext.resume();return;}
  audioContext=new (window.AudioContext||window.webkitAudioContext)();
  masterGain=audioContext.createGain();masterGain.gain.value=.48;masterGain.connect(audioContext.destination);
  const frames=audioContext.sampleRate*2;
  const buffer=audioContext.createBuffer(1,frames,audioContext.sampleRate);
  const data=buffer.getChannelData(0);
  let smooth=0;
  for(let i=0;i<frames;i++){smooth=smooth*.88+(Math.random()*2-1)*.12;data[i]=smooth;}
  ambience=createAmbience(audioContext,masterGain,buffer);
  const wind=audioContext.createBufferSource();wind.buffer=buffer;wind.loop=true;
  windFilter=audioContext.createBiquadFilter();windFilter.type='bandpass';windFilter.frequency.value=700;windFilter.Q.value=.65;
  windGain=audioContext.createGain();windGain.gain.value=0;
  wind.connect(windFilter).connect(windGain).connect(masterGain);wind.start();
}
function tone(from,to,duration=.12,volume=.13,type='sine'){
  if(!audioContext||soundMuted)return;
  const now=audioContext.currentTime;
  const osc=audioContext.createOscillator(),gain=audioContext.createGain();
  osc.type=type;osc.frequency.setValueAtTime(from,now);osc.frequency.exponentialRampToValueAtTime(Math.max(25,to),now+duration);
  gain.gain.setValueAtTime(.0001,now);gain.gain.exponentialRampToValueAtTime(volume,now+.012);gain.gain.exponentialRampToValueAtTime(.0001,now+duration);
  osc.connect(gain).connect(masterGain);osc.start(now);osc.stop(now+duration+.02);
}
function noiseBurst(duration=.1,volume=.1,frequency=500){
  if(!audioContext||soundMuted)return;
  const frames=Math.ceil(audioContext.sampleRate*duration);
  const buffer=audioContext.createBuffer(1,frames,audioContext.sampleRate),data=buffer.getChannelData(0);
  for(let i=0;i<frames;i++)data[i]=(Math.random()*2-1)*(1-i/frames);
  const source=audioContext.createBufferSource(),filter=audioContext.createBiquadFilter(),gain=audioContext.createGain();
  source.buffer=buffer;filter.type='bandpass';filter.frequency.value=frequency;filter.Q.value=.8;gain.gain.value=volume;
  source.connect(filter).connect(gain).connect(masterGain);source.start();
}
function playWebShot(which){tone(which==='left'?740:860,165,.16,.11,'sawtooth');noiseBurst(.1,.08,1500);}
function playWebRelease(which){tone(which==='left'?260:310,120,.08,.055,'triangle');}
function playJump(){tone(150,390,.13,.11,'triangle');noiseBurst(.07,.04,650);}
function playLanding(impact){
  const strength=THREE.MathUtils.clamp((impact-4)/24,.15,1);
  tone(90,42,.16,.16*strength,'sine');noiseBurst(.13,.13*strength,170);
}
function playWallImpact(impact){
  const now=performance.now();if(now-lastImpactSound<180)return;lastImpactSound=now;
  const strength=THREE.MathUtils.clamp(impact/30,.18,.75);
  tone(120,58,.1,.1*strength,'square');noiseBurst(.08,.08*strength,260);
}
const nightMusic=new Audio('/assets/audio/whats-up-danger.mp3');
nightMusic.loop=true;
nightMusic.volume=.42;
const musicStatus=document.querySelector('#musicStatus');
const tutorialCard=document.querySelector('#tutorialCard');
const helpToggle=document.querySelector('#helpToggle');
const closeTutorial=document.querySelector('#closeTutorial');
function setTutorialOpen(open){
  if(!tutorialCard)return;
  tutorialCard.hidden=!open;
  if(helpToggle)helpToggle.setAttribute('aria-pressed',String(open));
}
if(helpToggle)helpToggle.addEventListener('click',e=>{e.stopPropagation();setTutorialOpen(tutorialCard.hidden);});
if(closeTutorial)closeTutorial.addEventListener('click',e=>{e.stopPropagation();setTutorialOpen(false);});
document.querySelector('#nightTrack').addEventListener('change',event=>{
  const file=event.target.files[0];
  if(!file)return;
  const previous=nightMusic.src;
  nightMusic.src=URL.createObjectURL(file);
  if(previous)URL.revokeObjectURL(previous);
  musicStatus.textContent='';
});
function syncNightMusic(){
  if(!nightMusic.src)return;
  if(!nightMode || soundMuted){
    nightMusic.pause();
    musicStatus.textContent='';
    return;
  }
  nightMusic.play().catch(error=>{
    if(error.name!=='AbortError')musicStatus.textContent='Night soundtrack could not play.';
  });
}
function toggleSound(){
  initAudio();soundMuted=!soundMuted;
  masterGain.gain.setTargetAtTime(soundMuted?0:.48,audioContext.currentTime,.025);
  syncNightMusic();
  soundToggle.textContent=soundMuted?'SOUND OFF':'SOUND ON';
  soundToggle.setAttribute('aria-pressed',String(soundMuted));
  soundToggle.setAttribute('aria-label',soundMuted?'Unmute sound':'Mute sound');
}
function updateAudio(speed,swinging,dt){
  if(!audioContext||!windGain)return;
  ambience(state.pos,camera,nearestVehicle,vehicleRange);
  const target=soundMuted?0:THREE.MathUtils.clamp((speed-4)/62,0,.38)*(swinging?1.18:1);
  windGain.gain.setTargetAtTime(target,audioContext.currentTime,Math.max(.035,dt*3));
  windFilter.frequency.setTargetAtTime(380+Math.min(speed,80)*20,audioContext.currentTime,.08);
}

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x70b9e3);
scene.fog = new THREE.FogExp2(0x977a9f, 0.0009);
const crowdScene=new THREE.Scene();
crowdScene.fog=scene.fog;

const camera = new THREE.PerspectiveCamera(82, innerWidth / innerHeight, 0.1, 2400);
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.65));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
// A second normals-only pass (Ultra) can reuse the scene shadow map.
renderer.shadowMap.autoUpdate=false;
scene.onBeforeRender=(renderer,scene,activeCamera)=>{
  if(!scene.overrideMaterial&&activeCamera===camera)renderer.shadowMap.needsUpdate=true;
};
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = .86;
app.appendChild(renderer.domElement);

const composer=new EffectComposer(renderer);
composer.setPixelRatio(Math.min(devicePixelRatio,1.1));
composer.addPass(new RenderPass(scene,camera));
const ssaoPass=new SSAOPass(scene,camera,innerWidth,innerHeight,16);
ssaoPass.kernelRadius=8;
ssaoPass.minDistance=.0015;
ssaoPass.maxDistance=.085;
composer.addPass(ssaoPass);
const crowdPass=new RenderPass(crowdScene,camera);
crowdPass.clear=false;
composer.addPass(crowdPass);
const bloom=new UnrealBloomPass(new THREE.Vector2(innerWidth,innerHeight),.28,.51,.72);
const lens=createLens();
composer.addPass(bloom);
composer.addPass(lens);
composer.addPass(new OutputPass());
const antialias=new ShaderPass(FXAAShader);
antialias.setSize=(w,h)=>antialias.uniforms.resolution.value.set(1/w,1/h);
composer.addPass(antialias);

const graphics = document.querySelector('#graphics');
let scenePixelRatio=1;
let timingSeconds=0,timingFrames=0;
function applyGraphics(){
  const performanceMode = ['performance','low'].includes(graphics.value);
  renderer.setPixelRatio(Math.min(devicePixelRatio, performanceMode ? 1 : 1.1));
  scenePixelRatio=Math.min(devicePixelRatio,graphics.value==='low'?.65:performanceMode?.85:1.1);
  composer.setPixelRatio(scenePixelRatio);
  if(graphics.value==='ultra')ssaoPass.setSize(Math.round(innerWidth*.65),Math.round(innerHeight*.65));
  timingFrames=0; timingSeconds=0;
  ssaoPass.enabled = graphics.value==='ultra';
  bloom.enabled = !performanceMode;
  antialias.enabled = !performanceMode;
  lens.enabled = graphics.value!=='low';
  renderer.shadowMap.enabled = !performanceMode;
}
graphics.addEventListener('change', applyGraphics);
applyGraphics();

// Procedural day/night sky with cloud cover, stars, and a moon disc.
const skyMaterial=new THREE.ShaderMaterial({
    side:THREE.BackSide,depthWrite:false,
    uniforms:{nightMix:{value:0},time:{value:0},flightSpeed:{value:0}},
    vertexShader:`varying vec3 vP; void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`
      varying vec3 vP;
      uniform float nightMix;
      uniform float time;
      uniform float flightSpeed;
      ${sunsetGLSL}
      float cloud(vec3 p){
        return sin(p.x*7.4+sin(p.z*5.1))*sin(p.z*8.2-p.x*2.7)*.5+.5;
      }
      float hash(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
      float starLayer(vec3 d,float scale,float threshold,float seed){
        vec3 cell=floor(d*scale+seed);
        float star=smoothstep(threshold,1.0,hash(cell));
        float twinkle=.82+.18*sin(time*(1.4+hash(cell+9.0)*2.8)+hash(cell+21.0)*6.283);
        return star*twinkle;
      }
      void main(){
        vec3 d=normalize(vP);
        float horizon=smoothstep(-.12,.55,d.y);
        vec3 dayCol=sunset(d,time);
        float c=smoothstep(.34,.76,cloud(d*2.8)+cloud(d.zxy*5.3)*.28);
        if(nightMix==0.){gl_FragColor=vec4(dayCol,1.);return;}
        vec3 nightCol=mix(vec3(.035,.135,.275),vec3(.003,.012,.052),horizon);
        nightCol+=vec3(.025,.075,.15)*pow(1.0-horizon,3.0);
        float starMask=smoothstep(-.04,.18,d.y)*(1.0-c*.18);
        float stars=max(starLayer(d,650.0,.982,0.0),starLayer(d.yzx,1080.0,.991,43.0)*.82)*starMask;
        stars+=starLayer(d.zxy,1550.0,.996,87.0)*.65*starMask;
        stars*=1.0+flightSpeed*.22;
        float moon=smoothstep(.9984,.9995,dot(d,normalize(vec3(-.42,.72,.28))));
        nightCol+=stars*vec3(.78,.9,1.0)*1.35+moon*vec3(.78,.87,1.0)*1.5;
        vec3 col=mix(dayCol,nightCol,nightMix);
        gl_FragColor=vec4(col,1.);
      }`,
  });
const sky = new THREE.Mesh(
  new THREE.SphereGeometry(2200,32,18),
  skyMaterial
);
// Draw the expensive sky only where opaque geometry left depth empty.
sky.renderOrder=100;
scene.add(sky);
const atmosphere=addAtmosphere(scene,seeded);

const ambientLight=new THREE.HemisphereLight(0xc2c6ff, 0x7c739b, 2.55);
scene.add(ambientLight);
const sun = new THREE.DirectionalLight(0xffb079, 2.15);
sun.position.set(191, 95, -125);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -150; sun.shadow.camera.right = 150;
sun.shadow.camera.top = 150; sun.shadow.camera.bottom = -150;
sun.shadow.camera.near = 1; sun.shadow.camera.far = 450;
sun.shadow.bias = -.00012;
sun.shadow.normalBias = .045;
scene.add(sun);
scene.add(sun.target);
const sunOffset=sun.position.clone();

const world = new THREE.Group();
scene.add(world);
const colliders = [];
const doorInstances = [];
const balconyInstances = [];
const railingInstances = [];
const corniceInstances = [];
const ROAD = 15;
const BLOCK = 45;
const CELL = ROAD + BLOCK;
const HALF_CITY = 13;
const CITY_EDGE = (HALF_CITY + .5) * CELL;
const BUILDING_HEIGHT_SCALE = .46;
const UP = new THREE.Vector3(0, 1, 0);
const COLLIDER_GRID_SIZE=60;
const colliderGrid=new Map();

function colliderGridKey(x,z){return `${x},${z}`;}
function buildColliderGrid(){
  colliderGrid.clear();
  for(const collider of colliders){
    const minGX=Math.floor(collider.minX/COLLIDER_GRID_SIZE),maxGX=Math.floor(collider.maxX/COLLIDER_GRID_SIZE);
    const minGZ=Math.floor(collider.minZ/COLLIDER_GRID_SIZE),maxGZ=Math.floor(collider.maxZ/COLLIDER_GRID_SIZE);
    for(let gx=minGX;gx<=maxGX;gx++)for(let gz=minGZ;gz<=maxGZ;gz++){
      const key=colliderGridKey(gx,gz);
      if(!colliderGrid.has(key))colliderGrid.set(key,[]);
      colliderGrid.get(key).push(collider);
    }
  }
}

function nearbyColliders(start,end,padding=3){
  const minGX=Math.floor((Math.min(start.x,end.x)-padding)/COLLIDER_GRID_SIZE);
  const maxGX=Math.floor((Math.max(start.x,end.x)+padding)/COLLIDER_GRID_SIZE);
  const minGZ=Math.floor((Math.min(start.z,end.z)-padding)/COLLIDER_GRID_SIZE);
  const maxGZ=Math.floor((Math.max(start.z,end.z)+padding)/COLLIDER_GRID_SIZE);
  const nearby=new Set();
  for(let gx=minGX;gx<=maxGX;gx++)for(let gz=minGZ;gz<=maxGZ;gz++){
    for(const collider of colliderGrid.get(colliderGridKey(gx,gz))??[])nearby.add(collider);
  }
  return nearby;
}



const mats = {
  ...streetMaterials(seeded,skyMaterial.uniforms.nightMix),
  roof:roofFinish(seeded),
  copper:new THREE.MeshStandardMaterial({color:0x637485,roughness:.56,metalness:.22}),
};

const textureLoader=new THREE.TextureLoader();
const facades=createFacades(seeded,skyMaterial.uniforms.nightMix);

// UV offsets and tint belong to the facade vertices, so an entire block can
// share a draw call without losing each tower's material variation.
const buildingBatches=new Map();
const skyline=createSkyline(world,CELL*3,facades.distant);
function batchBuilding(geometry,material,x,z){
  const key=colliderGridKey(Math.floor(x/(CELL*3)),Math.floor(z/(CELL*3)))+','+material.id;
  if(!buildingBatches.has(key))buildingBatches.set(key,{material,parts:[],block:skyline.block(x,z)});
  buildingBatches.get(key).parts.push(geometry);
}
// One continuous surface avoids competing depth values at intersections.
const ground = new THREE.Mesh(new THREE.PlaneGeometry(1700,1700),mats.road);
ground.position.y=.014;
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
world.add(ground);
addWaterfront(world,skyMaterial.uniforms,seeded,colliders,skyline);
const northRoad=new THREE.Mesh(new THREE.PlaneGeometry(1700,NORTH_BANK-DISTRICT_END),mats.road);
northRoad.rotation.x=-Math.PI/2;
northRoad.position.set(0,.014,(NORTH_BANK+DISTRICT_END)/2);
northRoad.receiveShadow=true;
world.add(northRoad);
ground.scale.y=(850-SOUTH_BANK)/1700;
ground.position.z=(850+SOUTH_BANK)/2;

function seeded(x, z, salt = 0) {
  const s = Math.sin(x * 127.1 + z * 311.7 + salt * 74.7) * 43758.5453123;
  return s - Math.floor(s);
}

function instancePart(list,x,y,z,sx,sy,sz){
  list.push({position:new THREE.Vector3(x,y,z),scale:new THREE.Vector3(sx,sy,sz)});
}

function addFacadeFeatures(cx,cz,w,d,h){
  const doorSide=seeded(cx,cz,21)>.5?1:-1;
  instancePart(doorInstances,cx,1.7,cz+doorSide*(d/2+.065),Math.min(2.2,w*.16),3.4,.13);

  // A covered shopfront on the street side of the block.
  const outward=cx>=Math.round(cx/CELL)*CELL?1:-1;
  const face=cx+outward*w/2;
  details.shop(face,.42,cz,outward,seeded(cx,cz,69));
  colliders.push({minX:Math.min(face,face+outward*1.12),maxX:Math.max(face,face+outward*1.12),
    minZ:cz-4.2,maxZ:cz+4.2,bottom:3.44,top:3.64});

  // Two usable balconies per tower, alternating between perpendicular faces.
  for(let i=0;i<2;i++){
    const level=Math.min(h-4,Math.max(7,h*(i===0?.38:.67)));
    const side=seeded(cx,cz,24+i)>.5?1:-1;
    const onZ=(i+Math.floor(seeded(cx,cz,26)*2))%2===0;
    const width=Math.min(4.6,Math.max(3.2,(onZ?w:d)*.18));
    const depth=.95;
    if(onZ){
      const innerZ=cz+side*d/2,centerZ=innerZ+side*depth/2;
      instancePart(balconyInstances,cx,level-.12,centerZ,width,.24,depth);
      instancePart(railingInstances,cx,level+.43,innerZ+side*(depth-.05),width,.9,.08);
      colliders.push({minX:cx-width/2,maxX:cx+width/2,minZ:Math.min(innerZ,innerZ+side*depth),maxZ:Math.max(innerZ,innerZ+side*depth),bottom:level-.24,top:level});
    }else{
      const innerX=cx+side*w/2,centerX=innerX+side*depth/2;
      instancePart(balconyInstances,centerX,level-.12,cz,depth,.24,width);
      instancePart(railingInstances,innerX+side*(depth-.05),level+.43,cz,.08,.9,width);
      colliders.push({minX:Math.min(innerX,innerX+side*depth),maxX:Math.max(innerX,innerX+side*depth),minZ:cz-width/2,maxZ:cz+width/2,bottom:level-.24,top:level});
    }
  }
}

const detailSectors=new Map();
const cityMeshes=[];
const ranges={
  low:{detail:105,facade:130,traffic:105},
  performance:{detail:170,facade:225,traffic:145},
  quality:{detail:295,facade:350,traffic:225},
  ultra:{detail:395,facade:525,traffic:290}
};
function detailSector(x,z){
  const size=CELL*2;
  const gx=Math.floor(x/size),gz=Math.floor(z/size);
  const key=colliderGridKey(gx,gz);
  if(!detailSectors.has(key)){
    const group=new THREE.Group();
    world.add(group);
    detailSectors.set(key,{group,x:(gx+.5)*size,z:(gz+.5)*size});
  }
  return detailSectors.get(key).group;
}
function updateDetailVisibility(){
  const {detail:radius,facade}=ranges[graphics.value];
  skyline.update(state.pos,facade+205);
  for(const {mesh,center,material} of cityMeshes){
    const range=(center.x-state.pos.x)**2+(center.z-state.pos.z)**2;
    mesh.castShadow=range<420**2 && material!==mats.sidewalk;
  }
  for(const {group,x,z} of detailSectors.values()){
    group.visible=(x-state.pos.x)**2+(z-state.pos.z)**2<(radius+CELL*1.42)**2;
  }
}
function addInstancedParts(items,material,castShadow=false){
  if(!items.length)return;
  const geometry=new THREE.BoxGeometry(1,1,1);
  const dummy=new THREE.Object3D();
  // Give the renderer neighborhood-sized bounds for facade-detail culling.
  const groups=new Map();
  for(const item of items){
    const key=colliderGridKey(Math.floor(item.position.x/(CELL*2)),Math.floor(item.position.z/(CELL*2)));
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(item);
  }
  for(const group of groups.values()){
    const mesh=new THREE.InstancedMesh(geometry,material,group.length);
    group.forEach((item,index)=>{
      dummy.position.copy(item.position);
      dummy.scale.copy(item.scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(index,dummy.matrix);
    });
    mesh.computeBoundingSphere();
    mesh.castShadow=castShadow;mesh.receiveShadow=true;
    detailSector(group[0].position.x,group[0].position.z).add(mesh);
  }
  items.length=0;
}

function addTowerMass(cx,cz,w,d,bottom,height,surface){
  const tint=surface.tint??surface.color;
  skyline.mass(cx,cz,w,d,bottom,height,tint);
  const geometry=new THREE.BoxGeometry(w,height,d).translate(cx,bottom+height/2,cz);
  if(surface.material){
    trim.dress(cx,cz,w,d,bottom,height,surface.style);
    // Keep the reflective window texture off horizontal roof surfaces.
    const top=geometry.groups[2]; // BoxGeometry +Y face
    const indices=Array.from(geometry.index.array);
    indices.splice(top.start,top.count);
    geometry.setIndex(indices);
    geometry.clearGroups();
    const roof=new THREE.PlaneGeometry(w,d).rotateX(-Math.PI/2).translate(cx,bottom+height,cz);
    batchBuilding(roof,mats.roof,cx,cz);
    const uv=geometry.attributes.uv;
    const colors=[];
    for(let i=0;i<uv.count;i++){
      const width=Math.abs(geometry.attributes.normal.getX(i))>.5?d:w;
      const bays=Math.max(1,Math.round(width/surface.bay));
      const floors=Math.max(1,Math.round(height/3.56));
      uv.setXY(i,(uv.getX(i)*bays+surface.offsetX)/surface.cols,(uv.getY(i)*floors+surface.offsetY)/surface.rows);
      colors.push(surface.tint.r,surface.tint.g,surface.tint.b);
    }
    geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  }
  batchBuilding(geometry,surface.material??surface,cx,cz);
  colliders.push({minX:cx-w/2,maxX:cx+w/2,minZ:cz-d/2,maxZ:cz+d/2,bottom,top:bottom+height});
  return bottom+height;
}

function addCornice(cx,cz,w,d,y){
  const overhang=.42,height=.3;
  for(const side of [-1,1]){
    instancePart(corniceInstances,cx,y+height/2,cz+side*(d/2+.05),w+.84,height,.74);
    instancePart(corniceInstances,cx+side*(w/2+.05),y+height/2,cz,.74,height,d);
  }
  colliders.push({
    minX:cx-w/2-overhang,maxX:cx+w/2+overhang,
    minZ:cz-d/2-overhang,maxZ:cz+d/2+overhang,
    bottom:y,top:y+height,
  });
}

function addRooftopUnits(cx,cz,w,d,y,seed){
  const count=w>12&&d>12?1+Math.floor(seeded(cx,cz,9)*2):1;
  for(let i=0;i<count;i++){
    const unitW=Math.min(3.8,w*(i? .18:.24));
    const unitD=Math.min(3.3,d*(i? .22:.17));
    const unitH=1.5+seeded(seed,i,34)*1.8;
    const x=cx+(i?-.16:.14+seeded(cx,cz,59)*.1)*w;
    const z=cz+(i?.13:-.1-seeded(cx,cz,68)*.14)*d;
    details.hvac(x,y+unitH/2,z,unitW,unitH,unitD);
    colliders.push({minX:x-unitW/2,maxX:x+unitW/2,minZ:z-unitD/2,maxZ:z+unitD/2,bottom:y,top:y+unitH});
  }
}

const details=createCityDetails(detailSector);
const trim=towerTrim(detailSector,seeded);
const launchHeight=208;
function addBuilding(cx, cz, w, d, h, tone, glassy = false) {
  const profile=seeded(cx,cz,12);
  const modern=profile<.33 || (glassy&&w>22);
  const brick=!modern && (w<22 || profile<.56);
  const style=modern?1:brick?2:profile>.78?3:0;
  const mat={
    ...facades.walls[style],style,
    tint:new THREE.Color(tone).lerp(new THREE.Color(0xfff3ef),modern?.7:.56),
    bay:modern?1.97:brick?2.58:2.37,
    offsetX:Math.floor(seeded(cx,cz,78)*10),offsetY:Math.floor(seeded(cx,cz,47)*8)
  };

  if(cx===0 && cz===0){
    const lower=addTowerMass(cx,cz,w,d,0,launchHeight-74,mat);
    addCornice(cx,cz,w,d,lower);
    const upper=addTowerMass(10,-11,20,20,lower,28,mat);
    addCornice(10,-11,20,20,upper);
    const base=addTowerMass(14,-17,9,9,upper,17,mat);
    addBeacon(world,colliders,launchHeight+.4,base);
    return;
  }
  if(glassy && profile > .45 && w > 22){
    const podium = addTowerMass(cx,cz,w,d,0,h*.28,mat);
    addFacadeFeatures(cx,cz,w,d,podium);
    for(const side of [-1,1]){
      const wingX = cx + side*w*.29;
      const roof = addTowerMass(wingX,cz,w*.38,d*.78,podium,h*(side>0?.72:.55),mat);
      addRooftopUnits(wingX,cz,w*.38,d*.78,roof,wingX);
    }
    return;
  }
  if(modern){
    addTowerMass(cx,cz,w,d,0,h,mat);
    addFacadeFeatures(cx,cz,w,d,h);
    const roofW=w*.3,roofD=d*.28,roofH=2.2;
    const top=addTowerMass(cx,cz,roofW,roofD,h,roofH,mats.roof);
    if(h>60 && w>24)trim.mast(cx+w*.28,h,cz-d*.29,5+profile*12);
    addRooftopUnits(cx,cz,roofW,roofD,top,cx+cz);
    return;
  }

  if(brick){
    addTowerMass(cx,cz,w,d,0,h,mat);
    addCornice(cx,cz,w,d,h);
    addFacadeFeatures(cx,cz,w,d,h);
    const side=seeded(cx,cz,30)>.5?1:-1;
    const x=cx+w*.26,z=cz+side*d/2;
    if(profile>.48){
      for(let y=4.8;y<Math.min(h-3.6,22);y+=3.55){
        details.stairs(x,y,z,side);
        colliders.push({minX:x-2.2,maxX:x+2.2,minZ:Math.min(z,z+side*1.08),
          maxZ:Math.max(z,z+side*1.08),bottom:y-.065,top:y+.065});
      }
    }
    addRooftopUnits(cx,cz,w,d,h+.3,cx+cz);
    if(seeded(cx,cz,78)>.54){
      const tx=cx-w*.28,tz=cz+d*.28;
      details.tank(tx,h+.3,tz);
      colliders.push({minX:tx-1.73,maxX:tx+1.73,minZ:tz-1.73,maxZ:tz+1.73,bottom:h+.3,top:h+6.3});
    }
    return;
  }

  // Classic Manhattan zoning envelope: broad masonry base followed by a
  // sequence of narrower setbacks and an articulated crown.
  const landmark=profile>.88&&h>85;
  const baseH=h*(landmark?.58:.64);
  const middleH=h*.2;
  const upperH=h*(landmark?.15:.12);
  let top=addTowerMass(cx,cz,w,d,0,baseH,mat);
  addFacadeFeatures(cx,cz,w,d,baseH);
  addCornice(cx,cz,w,d,top);
  top=addTowerMass(cx,cz,w*.82,d*.82,top,middleH,mat);
  addCornice(cx,cz,w*.82,d*.82,top);
  top=addTowerMass(cx,cz,w*.62,d*.62,top,upperH,mat);
  addCornice(cx,cz,w*.62,d*.62,top);

  if(landmark){
    // Taper the crown in five stages, each with its own illuminated cornice.
    const roofHeight=Math.max(9,h*.17);
    for(let step=0;step<5;step++){
      const stepH=roofHeight/5;
      trim.crown(cx,top,cz,w*(.5-step*.075),d*(.5-step*.075),stepH);
      const scale=.5-step*.075;
      top=addTowerMass(cx,cz,w*scale,d*scale,top,stepH,mats.copper);
    }
    trim.mast(cx,top,cz,12);
    const finialH=Math.max(4,h*.035);
    top=addTowerMass(cx,cz,.55,.55,top,finialH,mats.copper);
  }else{
    const capH=Math.max(2.4,h*.04);
    top=addTowerMass(cx,cz,w*.42,d*.42,top,capH,mat);
    if(h>70){
      const plantH=2.1;
      top=addTowerMass(cx,cz,w*.2,d*.18,top,plantH,mats.roof);
    }
    addRooftopUnits(cx,cz,w*.42,d*.42,top,cx-cz);
  }
}

for (let gx=-HALF_CITY; gx<=HALF_CITY; gx++) {
  for (let gz=-24; gz<=HALF_CITY; gz++) {
    if(gz>-21 && gz< -HALF_CITY)continue;
    const cx = gx * CELL, cz = gz * CELL;
    batchBuilding(new THREE.BoxGeometry(BLOCK,.42,BLOCK).translate(cx,.21,cz),mats.sidewalk,cx,cz);

    // Keep trunks between the pedestrian paths and the curb.
    for(const side of [-1,1]){
      for(const offset of [-12,12]){
        const seed=seeded(gx+offset,gz,side+90);
        if(seed>.2)details.tree(cx+side*22,cz+offset,seed);
        if(seed<.48)details.tree(cx+offset,cz+side*22,1-seed);
      }
    }
    if(gz<=-21){
      const height=24+54*seeded(gx,gz,115)+110*seeded(gx,gz,118)**4;
      addBuilding(cx,cz,38,38,height,0xb29887,seeded(gx,gz,143)>.7);
      continue;
    }
    const downtown = Math.max(0, 1 - Math.hypot(gx,gz)/(HALF_CITY*1.28));
    const skylineOutlier=(gx===0&&gz===0)||(gx===-3&&gz===2)||(gx===4&&gz===-2)||(gx===1&&gz===4)||(gx===-4&&gz===-3);
    const launchCorridor=(gx===0||gx===1)&&gz>=-5&&gz<=0;
    const split = !skylineOutlier&&seeded(gx,gz,1) > (launchCorridor ? .62:.44);
    if (!split) {
      const inset=2.7;
      const h=(48 + seeded(gx,gz,2)*125 + downtown*105)*BUILDING_HEIGHT_SCALE*(skylineOutlier?2.35:launchCorridor?1:.87+seeded(gx,gz,11)*.69);
      const palette=[0xd2c39f,0xe1d5b7,0xb9aa85,0xc8b78f,0x9e8d6d,0x766b58,0x3d3a34];
      const glassy=seeded(gx,gz,7)>.78;
      addBuilding(cx,cz,BLOCK-inset*2,BLOCK-inset*2,h,palette[Math.floor(seeded(gx,gz,5)*palette.length)],glassy);
    } else {
      const gap=3, w=(BLOCK-gap*3)/2;
      for (let ix=-1; ix<=1; ix+=2) for (let iz=-1; iz<=1; iz+=2) {
        const bx=cx+ix*(w+gap)/2, bz=cz+iz*(w+gap)/2;
        const h=(34+seeded(gx*3+ix,gz*3+iz,8)*105+downtown*58)*BUILDING_HEIGHT_SCALE*(launchCorridor?1:1+seeded(bx,bz,33)**4*1.36);
        const palette=[0xd8caab,0xc1b18d,0xe4dac1,0xa69574,0x675f50];
        addBuilding(bx,bz,w,w,h,palette[Math.floor(seeded(bx,bz,4)*palette.length)],seeded(bx,bz,3)>.82);
      }
    }
  }
}

for(const {material,parts,block} of buildingBatches.values()){
  const mesh=new THREE.Mesh(mergeGeometries(parts),material);
  mesh.castShadow=material!==mats.sidewalk;
  mesh.receiveShadow=true;
  mesh.geometry.computeBoundingSphere();
  block.near.push(mesh);
  cityMeshes.push({mesh,center:mesh.geometry.boundingSphere.center,material});
  world.add(mesh);
}
buildingBatches.clear();
skyline.finish();
details.finish();
trim.finish();

addInstancedParts(doorInstances,new THREE.MeshStandardMaterial({color:0x252321,emissive:0x0b0a09,roughness:.3,metalness:.5}),true);
addInstancedParts(balconyInstances,new THREE.MeshStandardMaterial({color:0xb9aa89,roughness:.86,metalness:.02}),true);
addInstancedParts(railingInstances,new THREE.MeshStandardMaterial({color:0x403d36,roughness:.38,metalness:.62}),false);
addInstancedParts(corniceInstances,new THREE.MeshStandardMaterial({color:0x746877,roughness:.94,metalness:0}),true);
buildColliderGrid();

// Crossings and lane lines are painted into the asphalt tile.
const benches=[],streetlightPoles=[],streetlightHeads=[];
for(let gx=-HALF_CITY;gx<=HALF_CITY;gx++)for(let gz=-HALF_CITY;gz<=HALF_CITY;gz++){
  const x=gx*CELL+CELL/2,z=gz*CELL+CELL/2;
  if((gx+gz)%3===0){
    const bx=gx*CELL+BLOCK/2-1,bz=gz*CELL;
    instancePart(benches,bx,.99,bz,.85,.22,2.4);
    for(const side of [-1,1]) instancePart(benches,bx,.67,bz+side*.85,.55,.5,.18);
  }
  {
    for(const corner of [[-1,-1],[1,1]]){
      const lx=gx*CELL+corner[0]*21,lz=gz*CELL+corner[1]*21;
      instancePart(streetlightPoles,lx,2.65,lz,.11,5.3,.11);
      instancePart(streetlightHeads,lx,5.28,lz,.55,.18,.3);
    }
  }
}
addInstancedParts(benches,mats.roof,true);
addInstancedParts(streetlightPoles,new THREE.MeshStandardMaterial({color:0x202321,roughness:.42,metalness:.72}),true);
const streetlightMaterial=new THREE.MeshStandardMaterial({color:0xf5db9d,emissive:0xffb43b,emissiveIntensity:.18,roughness:.3});
addInstancedParts(streetlightHeads,streetlightMaterial,false);

// Moving traffic uses a few instanced parts, keeping a flooded road network to
// a handful of draw calls. Yellow cabs dominate, with private cars and buses mixed in.
const ROUTES_PER_AXIS=HALF_CITY*2;
const ROUTE_COUNT=ROUTES_PER_AXIS*2;
const TRAFFIC_COUNT=1200;
const trafficVehicles=[];
const trafficBodyMesh=new THREE.InstancedMesh(new RoundedBoxGeometry(1,1,1,1,.12),new THREE.MeshStandardMaterial({roughness:.38,metalness:.22}),TRAFFIC_COUNT);
const cabinGeometry=new THREE.BoxGeometry(1,1,1);
const cabinVertices=cabinGeometry.attributes.position;
for(let i=0;i<cabinVertices.count;i++){
  if(cabinVertices.getY(i)>0){
    cabinVertices.setX(i,cabinVertices.getX(i)*.84);
    cabinVertices.setZ(i,cabinVertices.getZ(i)*.70);
  }
}
cabinGeometry.computeVertexNormals();
const trafficCabinMesh=new THREE.InstancedMesh(cabinGeometry,new THREE.MeshStandardMaterial({color:0x476575,roughness:.27,metalness:.25}),TRAFFIC_COUNT);
const headlightMaterial=new THREE.MeshStandardMaterial({color:0xfff1bf,emissive:0xffd36a,emissiveIntensity:.8,roughness:.2});
const trafficLightMesh=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),headlightMaterial,TRAFFIC_COUNT*2);
const taxiSignMaterial=new THREE.MeshStandardMaterial({color:0xffd43b,emissive:0xe39300,emissiveIntensity:.12,roughness:.45});
const taxiSignMesh=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),taxiSignMaterial,TRAFFIC_COUNT);
trafficBodyMesh.castShadow=true;trafficBodyMesh.receiveShadow=true;trafficCabinMesh.castShadow=true;
// Four tires share one instance transform per vehicle.
const tires=[];
for(const x of [-.84,.84])for(const z of [-1.32,1.32]){
  tires.push(new THREE.CylinderGeometry(.32,.32,.23,12).rotateZ(Math.PI/2).translate(x,.32,z));
}
const wheelMesh=new THREE.InstancedMesh(mergeGeometries(tires),new THREE.MeshStandardMaterial({color:0x212124,roughness:.91}),TRAFFIC_COUNT);
for(const mesh of [wheelMesh,trafficBodyMesh,trafficCabinMesh,trafficLightMesh,taxiSignMesh]){
  mesh.frustumCulled=false; // The compacted instances move with the visible neighborhood.
  world.add(mesh);
}
const trafficPalette=[0xf2c319,0xf2c319,0xf2c319,0xd8d8d3,0x22282c,0x8a1f1d,0x243f64];
for(let i=0;i<TRAFFIC_COUNT;i++){
  const route=i%ROUTE_COUNT;
  const axis=route<ROUTES_PER_AXIS?'z':'x';
  const direction=seeded(i,31,2)>.5?1:-1;
  const roadIndex=route%ROUTES_PER_AXIS-HALF_CITY;
  const roadCenter=roadIndex*CELL+CELL/2;
  const routeSlot=Math.floor(i/ROUTE_COUNT),routeSlots=Math.ceil(TRAFFIC_COUNT/ROUTE_COUNT);
  const bus=i%17===0;
  const taxi=!bus&&i%7<3;
  trafficVehicles.push({
    axis,direction,roadCenter,
    travel:-CITY_EDGE+(routeSlot+seeded(i,41,7)*.72)*(2*CITY_EDGE/routeSlots),
    speed:bus?7.5+seeded(i,5,1)*2.5:10+seeded(i,7,3)*8,
    width:bus?2.35:1.78,length:bus?9.5:4.25,height:.78,
    bus,taxi,color:new THREE.Color(bus?0x2e5d86:taxi?0xf2c319:trafficPalette[i%trafficPalette.length]),
  });
  trafficBodyMesh.setColorAt(i,trafficVehicles[i].color);
}
trafficBodyMesh.instanceColor.needsUpdate=true;

// Thousands of photographic pedestrians render in one draw call as camera-
// facing instanced planes using the transparent four-person atlas.
const PEDESTRIAN_COUNT=3200;
const pedestrianAtlas=textureLoader.load('/assets/sprites/pedestrians/pedestrian-atlas.png');
pedestrianAtlas.colorSpace=THREE.SRGBColorSpace;
const pedestrianPositions=new Float32Array(PEDESTRIAN_COUNT*3);
const pedestrianVariants=new Float32Array(PEDESTRIAN_COUNT);
const pedestrianScales=new Float32Array(PEDESTRIAN_COUNT);
const pedestrianGeometry=new THREE.InstancedBufferGeometry();
const pedestrianPlane=new THREE.PlaneGeometry(1,1);
pedestrianGeometry.index=pedestrianPlane.index;
pedestrianGeometry.setAttribute('position',pedestrianPlane.attributes.position);
pedestrianGeometry.setAttribute('uv',pedestrianPlane.attributes.uv);
const pedestrianPositionAttribute=new THREE.InstancedBufferAttribute(pedestrianPositions,3);
pedestrianPositionAttribute.setUsage(THREE.DynamicDrawUsage);
pedestrianGeometry.setAttribute('instancePosition',pedestrianPositionAttribute);
pedestrianGeometry.setAttribute('instanceVariant',new THREE.InstancedBufferAttribute(pedestrianVariants,1));
pedestrianGeometry.setAttribute('instanceScale',new THREE.InstancedBufferAttribute(pedestrianScales,1));
pedestrianGeometry.instanceCount=PEDESTRIAN_COUNT;
const pedestrianMaterial=new THREE.ShaderMaterial({
  uniforms:{map:{value:pedestrianAtlas},...THREE.UniformsLib.fog},
  transparent:true,depthWrite:false,fog:true,
  vertexShader:`
    attribute vec3 instancePosition;
    attribute float instanceVariant;
    attribute float instanceScale;
    varying vec2 vUv;
    #include <fog_pars_vertex>
    void main(){
      float column=mod(instanceVariant,2.0);
      float row=1.0-floor(instanceVariant/2.0);
      vUv=uv*.5+vec2(column,row)*.5;
      vec4 mvPosition=modelViewMatrix*vec4(instancePosition,1.0);
      mvPosition.xy+=position.xy*instanceScale;
      gl_Position=projectionMatrix*mvPosition;
      #include <fog_vertex>
    }`,
  fragmentShader:`
    uniform sampler2D map;
    varying vec2 vUv;
    #include <fog_pars_fragment>
    void main(){
      vec4 person=texture2D(map,vUv);
      if(person.a<.2)discard;
      gl_FragColor=person;
      #include <fog_fragment>
    }`,
});
const pedestrianCrowd=new THREE.Mesh(pedestrianGeometry,pedestrianMaterial);
pedestrianCrowd.frustumCulled=false;
crowdScene.add(pedestrianCrowd);
const pedestrians=[];
for(let i=0;i<PEDESTRIAN_COUNT;i++){
  const route=i%ROUTE_COUNT;
  const axis=route<ROUTES_PER_AXIS?'z':'x';
  const direction=seeded(i,71,4)>.5?1:-1;
  const roadIndex=route%ROUTES_PER_AXIS-HALF_CITY;
  const roadCenter=roadIndex*CELL+CELL/2;
  const side=(Math.floor(i/ROUTE_COUNT)%2)*2-1;
  const routeSlot=Math.floor(i/ROUTE_COUNT),routeSlots=Math.ceil(PEDESTRIAN_COUNT/ROUTE_COUNT);
  pedestrianVariants[i]=i%4;
  pedestrianScales[i]=2.25+seeded(i,101,2)*.25;
  pedestrians.push({index:i,scale:pedestrianScales[i],axis,direction,roadCenter,side,travel:-CITY_EDGE+(routeSlot+seeded(i,83,8)*.8)*(2*CITY_EDGE/routeSlots),speed:.72+seeded(i,89,2)*.72,phase:seeded(i,97,5)*Math.PI*2});
}

const trafficDummy=new THREE.Object3D();
function updateCityLife(dt){
  const now=performance.now()*.001;
  let visibleVehicles=0;
  nearestVehicle=null;
  let nearestSquared=24*24;
  const trafficRange=ranges[graphics.value].traffic;
  let visibleWheels=0;
  for(let i=0;i<trafficVehicles.length;i++){
    const v=trafficVehicles[i];
    v.travel+=v.direction*v.speed*dt;
    if(v.travel>CITY_EDGE)v.travel=-CITY_EDGE;if(v.travel<-CITY_EDGE)v.travel=CITY_EDGE;
    const lane=v.roadCenter+(v.direction>0?-2.7:2.7);
    const x=v.axis==='x'?v.travel:lane,z=v.axis==='z'?v.travel:lane;
    const yaw=v.axis==='z'?(v.direction>0?0:Math.PI):(v.direction>0?Math.PI/2:-Math.PI/2);
    v.x=x;v.z=z;

    const distanceSquared=(x-state.pos.x)**2+(z-state.pos.z)**2+state.pos.y**2;
    if(distanceSquared>trafficRange*trafficRange)continue;
    if(distanceSquared<nearestSquared){
      nearestSquared=distanceSquared;
      nearestVehicle=v;
    }
    const slot=visibleVehicles++;
    trafficBodyMesh.setColorAt(slot,v.color);
    trafficDummy.position.set(x,0,z);
    trafficDummy.rotation.set(0,yaw,0);
    trafficDummy.scale.set(v.width/1.78,1,v.bus?1.95:1);
    trafficDummy.updateMatrix();
    if(distanceSquared<85*85)wheelMesh.setMatrixAt(visibleWheels++,trafficDummy.matrix);
    trafficDummy.position.set(x,v.height/2+.28,z);trafficDummy.rotation.set(0,yaw,0);trafficDummy.scale.set(v.width,v.height,v.length);trafficDummy.updateMatrix();trafficBodyMesh.setMatrixAt(slot,trafficDummy.matrix);
    const cabinH=v.bus?2.05:.64;
    trafficDummy.position.y=v.height+cabiny(cabinH);trafficDummy.scale.set(v.width*.82,cabinH,v.length*(v.bus?.82:.48));trafficDummy.updateMatrix();trafficCabinMesh.setMatrixAt(slot,trafficDummy.matrix);
    for(let side=0;side<2;side++){
      const lateral=(side?1:-1)*v.width*.32;
      const forward=v.direction*v.length*.505;
      const lx=x+(v.axis==='z'?lateral:forward),lz=z+(v.axis==='z'?forward:-lateral);
      trafficDummy.position.set(lx,v.bus?1.25:.62,lz);trafficDummy.rotation.set(0,yaw,0);trafficDummy.scale.set(.22,.16,.08);trafficDummy.updateMatrix();trafficLightMesh.setMatrixAt(slot*2+side,trafficDummy.matrix);
    }
    trafficDummy.position.set(x,v.height+(v.bus?2.43:1.03),z);trafficDummy.rotation.set(0,yaw,0);trafficDummy.scale.set(v.taxi?.72:0,v.taxi?.22:0,v.taxi?.38:0);trafficDummy.updateMatrix();taxiSignMesh.setMatrixAt(slot,trafficDummy.matrix);
  }
  vehicleRange=Math.sqrt(nearestSquared);
  wheelMesh.count=visibleWheels;
  trafficBodyMesh.count=trafficCabinMesh.count=taxiSignMesh.count=visibleVehicles;
  trafficLightMesh.count=visibleVehicles*2;
  trafficBodyMesh.instanceColor.needsUpdate=true;
  wheelMesh.instanceMatrix.needsUpdate=true;
  trafficBodyMesh.instanceMatrix.needsUpdate=true;trafficCabinMesh.instanceMatrix.needsUpdate=true;trafficLightMesh.instanceMatrix.needsUpdate=true;taxiSignMesh.instanceMatrix.needsUpdate=true;
  let visiblePeople=0;
  const crowdRange=Math.min(180,trafficRange);
  for(const p of pedestrians){
    p.travel+=p.direction*p.speed*dt;
    if(p.travel>CITY_EDGE)p.travel=-CITY_EDGE;if(p.travel<-CITY_EDGE)p.travel=CITY_EDGE;
    const curb=p.roadCenter+p.side*(ROAD/2+1.25);
    const x=p.axis==='x'?p.travel:curb,z=p.axis==='z'?p.travel:curb;
    if((x-state.pos.x)**2+(z-state.pos.z)**2+state.pos.y**2>crowdRange*crowdRange)continue;
    const offset=visiblePeople*3;
    pedestrianVariants[visiblePeople]=p.index%4;
    pedestrianScales[visiblePeople++]=p.scale;
    pedestrianPositions[offset]=x;
    pedestrianPositions[offset+1]=1.18+Math.sin(now*7+p.phase)*.025;
    pedestrianPositions[offset+2]=z;
  }
  pedestrianGeometry.instanceCount=visiblePeople;
  crowdPass.enabled=visiblePeople>0;
  pedestrianGeometry.attributes.instanceVariant.needsUpdate=true;
  pedestrianGeometry.attributes.instanceScale.needsUpdate=true;
  pedestrianPositionAttribute.needsUpdate=true;
}

function cabiny(height){return height*.5+.28;}

let nightMode=true;
let nightBlend=1;
document.body.classList.add('nightMode');
const dayBackground=new THREE.Color(0x70b9e3),nightBackground=new THREE.Color(0x060b1f);
const dayFog=new THREE.Color(0x977a9f),nightFog=new THREE.Color(0x160d2c);
const dayAmbientSky=new THREE.Color(0xc2c6ff),nightAmbientSky=new THREE.Color(0x5b8cff);
const dayAmbientGround=new THREE.Color(0x7c739b),nightAmbientGround=new THREE.Color(0x3d1828);
const daySun=new THREE.Color(0xffb079),nightMoon=new THREE.Color(0xdbe6ff);
const daySidewalk=new THREE.Color(0xffefed),nightSidewalk=new THREE.Color(0x97a0cc);

function toggleNightMode(){
  nightMode=!nightMode;
  document.body.classList.toggle('nightMode',nightMode);
  syncNightMusic();
}

let appliedNightBlend=-1;
function updateDayNight(dt){
  const target=nightMode?1:0;
  nightBlend=THREE.MathUtils.damp(nightBlend,target,2.25,dt);
  skyMaterial.uniforms.time.value=performance.now()*.001;
  if(Math.abs(target-nightBlend)<.001)nightBlend=target;
  if(nightBlend===appliedNightBlend)return;
  appliedNightBlend=nightBlend;
  skyMaterial.uniforms.nightMix.value=nightBlend;
  scene.background.copy(dayBackground).lerp(nightBackground,nightBlend);
  scene.fog.color.copy(dayFog).lerp(nightFog,nightBlend);
  scene.fog.density=THREE.MathUtils.lerp(.0009,.00072,nightBlend);
  ambientLight.color.copy(dayAmbientSky).lerp(nightAmbientSky,nightBlend);
  ambientLight.groundColor.copy(dayAmbientGround).lerp(nightAmbientGround,nightBlend);
  ambientLight.intensity=THREE.MathUtils.lerp(2.07,1.35,nightBlend);
  sun.color.copy(daySun).lerp(nightMoon,nightBlend);
  sun.intensity=THREE.MathUtils.lerp(3.2,.97,nightBlend);
  renderer.toneMappingExposure=THREE.MathUtils.lerp(.86,.93,nightBlend);
  mats.sidewalk.color.copy(daySidewalk).lerp(nightSidewalk,nightBlend);
  mats.sidewalk.roughness=THREE.MathUtils.lerp(.92,.98,nightBlend);
  mats.road.roughness=THREE.MathUtils.lerp(.9,.28,nightBlend);
  mats.road.metalness=THREE.MathUtils.lerp(0,.35,nightBlend);
  heroRimLight.intensity=.48+1.25*nightBlend;
  heroMagentaRim.intensity=1.2+1.2*nightBlend;
  if(!soundMuted&&nightMusic.src&&!nightMusic.paused){
    nightMusic.volume=.42*nightBlend;
  }
  streetlightMaterial.emissiveIntensity=THREE.MathUtils.lerp(1.35,4.1,nightBlend);
  headlightMaterial.emissiveIntensity=THREE.MathUtils.lerp(.75,4.2,nightBlend);
  taxiSignMaterial.emissiveIntensity=THREE.MathUtils.lerp(.12,2.8,nightBlend);

}

// Articulated red-and-blue web hero, designed to read clearly through the close FPV chase camera.
const hero = new THREE.Group();
const heroRimLight=new THREE.PointLight(0x00f0ff,0,14);
heroRimLight.position.set(0,1.6,-1.6);
hero.add(heroRimLight);
const heroMagentaRim=new THREE.PointLight(0xff2a85,0,12);
heroMagentaRim.position.set(1.2,1.1,1.4);
hero.add(heroMagentaRim);
const navy = new THREE.MeshStandardMaterial({color:0x172947,emissive:0x101832,roughness:.55});
const white = new THREE.MeshStandardMaterial({color:0xf2f5f8,roughness:.45});
const red = new THREE.MeshStandardMaterial({color:0xc71f2b,emissive:0x600f1c,roughness:.48,metalness:.08});

// Cloth catches a thin, cool rim in the shadow of a building. Keep the
// character geometry, colors and articulation independent from this finish.
for(const material of [navy,red]){
  material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      float rim=pow(1.-max(0.,dot(normal,normalize(vViewPosition))),3.);
      vec3 edgeColor=mix(vec3(.18,.32,.75),vec3(1.,.4,.21),smoothstep(-.35,.55,normal.x));
      outgoingLight+=edgeColor*rim*(.27+.45*max(normal.y,0.));
      #include <opaque_fragment>`);
  };
}

const torsoProfile=[[-1.05,.22],[-.91,.42],[-.60,.45],[-.31,.39],[.05,.49],[.44,.64],[.68,.61],[.84,.39],[.91,.22]];
const torsoGeometry=new THREE.LatheGeometry(torsoProfile.map(([y,r])=>new THREE.Vector2(r,y)),24);
const torso = new THREE.Mesh(torsoGeometry,navy); torso.castShadow=true; hero.add(torso);
const chest = new THREE.Mesh(new THREE.BoxGeometry(.98,.62,.13),red); chest.position.set(0,.36,.58); hero.add(chest);
const head = new THREE.Mesh(new THREE.SphereGeometry(.46,18,14),red); head.position.y=1.38; head.castShadow=true; hero.add(head);
for (const sx of [-1,1]) { const eye=new THREE.Mesh(new THREE.SphereGeometry(.105,10,6),white); eye.scale.set(.55,1.35,.22); eye.position.set(sx*.16,1.46,.36); hero.add(eye); }
function joint(parent,x,y,z=0){
  const bone=new THREE.Bone();
  bone.position.set(x,y,z);
  parent.add(bone);
  return bone;
}
const motion=new AirMotion();
const flipPivot=joint(hero,0,0);
const hips=joint(flipPivot,0,-.65);
const spine=joint(hips,0,.65);
spine.add(torso,chest);
const neck=joint(spine,0,1.06);
neck.attach(head);
for(const eye of [...hero.children].filter(part=>part.material===white)) neck.attach(eye);
torso.scale.set(1,1,.74);
head.scale.set(.86,1.09,.89);
chest.position.z=.36;
function segment(parent,length,radius,material){
  const mesh=new THREE.Mesh(new THREE.CapsuleGeometry(radius,length-2*radius,5,9),material);
  mesh.position.y=-length/2;
  mesh.castShadow=true;
  parent.add(mesh);
}
function makeLimb(side,arm){
  const upper=arm?joint(spine,side*.58,.74):joint(hips,side*.29,-.12);
  const length=arm?.68:.78;
  segment(upper,length,arm?.19:.23,navy);
  const lower=joint(upper,0,-length);
  segment(lower,length,arm?.15:.18,red);
  const end=joint(lower,0,-length);
  const tip=new THREE.Mesh(new THREE.SphereGeometry(arm?.15:.19,10,8),red);
  tip.scale.set(.86,.8,arm?1:1.65);
  tip.position.z=arm?0:.09;
  end.add(tip);
  return {upper,lower,end};
}
// Planar two-link IK in hero-local space. Alternating holds stay on the
// contacted facade while the torso rises between them.
function wallLimbPose(length,height,elbowSign){
  const reach=(HERO_RADIUS+.015)/HERO_SCALE-(elbowSign<0?.19:.38);
  const distance=Math.min(2*length-.001,Math.hypot(reach,height));
  const bend=elbowSign*2*Math.acos(distance/(2*length));
  return {upper:Math.atan2(-reach,-height)-bend/2,lower:bend};
}
const arms=[makeLimb(-1,true),makeLimb(1,true)];
const legs=[makeLimb(-1,false),makeLimb(1,false)];
const backMark=new THREE.Group(); backMark.position.set(0,.25,-.61); backMark.rotation.y=Math.PI;
const markBody=new THREE.Mesh(new THREE.CapsuleGeometry(.09,.34,4,7),white); markBody.rotation.z=Math.PI/2; backMark.add(markBody);
for(const sy of [-1,1]) for(const side of [-1,1]){
  const leg=new THREE.Mesh(new THREE.BoxGeometry(.42,.055,.045),white);
  leg.position.set(side*.25,sy*.18,0); leg.rotation.z=side*sy*.55; backMark.add(leg);
}
backMark.position.z=-.425;
backMark.scale.setScalar(.73);
spine.add(backMark);
scene.add(hero);
const contactShadow=footShadow();
scene.add(contactShadow);

// Collision dimensions match the visible character, including the arms,
// head, and the full length of the legs.
const HERO_SCALE=1.8/(2.48+1.9);
hero.scale.setScalar(HERO_SCALE);
const HERO_RADIUS=.82*HERO_SCALE;
const HERO_FOOT_OFFSET=2.48*HERO_SCALE;
const HERO_HEAD_OFFSET=1.9*HERO_SCALE;

// During a blended wall pose a bent knee or elbow can extend past its IK
// target. Project each mesh's local bounds onto the contact normal and keep
// the animated silhouette on the playable side of the surface.
const bodyMeshes=[];
hero.traverse(mesh=>{
  if(mesh.isMesh){
    mesh.geometry.computeBoundingBox();
    bodyMeshes.push(mesh);
  }
});
function separateWallPose(){
  hero.updateWorldMatrix(true,true);
  const normal=state.wallNormal;
  const plane=state.pos.dot(normal)-HERO_RADIUS-.015;
  let correction=0;
  for(const mesh of bodyMeshes){
    const m=mesh.matrixWorld.elements;
    const {min,max}=mesh.geometry.boundingBox;
    const x=m[0]*normal.x+m[2]*normal.z;
    const y=m[4]*normal.x+m[6]*normal.z;
    const z=m[8]*normal.x+m[10]*normal.z;
    const closest=m[12]*normal.x+m[14]*normal.z+
      x*(x>=0?min.x:max.x)+y*(y>=0?min.y:max.y)+z*(z>=0?min.z:max.z);
    correction=Math.max(correction,plane+.005-closest);
  }
  hero.position.addScaledVector(normal,correction);
}


function streetSurfaceY(x,z){
  const gx=Math.round(x/CELL),gz=Math.round(z/CELL);
  if(onRiver(z))return bridgeHeight(x,z)??-Infinity;
  const onBlock=Math.abs(gx)<=HALF_CITY && (Math.abs(gz)<=HALF_CITY || (gz<=-21&&gz>=-24))
    && Math.abs(x-gx*CELL)<=BLOCK/2 && Math.abs(z-gz*CELL)<=BLOCK/2;
  return onBlock?.42:.014;
}

const state={
  pos:new THREE.Vector3(), vel:new THREE.Vector3(),
  heading:Math.PI, grounded:false, started:false,
  rooftop:false, phase:0, zipTarget:null, launchWindow:0,
  wallNormal:new THREE.Vector3(), wallContact:false, mode:"air", landingBlend:0,
  coyote:0, jumpBuffer:0, boost:100, distance:0,
};
const keys=new Set();
const touchPointers = new Map();
function held(code){
  return keys.has(code) || touchPointers.has(code);
}
const waitForWebRelease=new Set();
const webs={
  left:{active:false,anchor:new THREE.Vector3(),rope:0,line:null},
  right:{active:false,anchor:new THREE.Vector3(),rope:0,line:null}
};

function makeWebLine(){
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(21*3),3));
  const l=new THREE.Line(g,new THREE.LineBasicMaterial({color:0xf4f8ff,transparent:true,opacity:.95}));
  scene.add(l); l.frustumCulled=false; l.visible=false; return l;
}
webs.left.line=makeWebLine(); webs.right.line=makeWebLine();

const tmp=new THREE.Vector3(), tmp2=new THREE.Vector3(), tmp3=new THREE.Vector3();
function headingForward(out=new THREE.Vector3()){ return out.set(Math.sin(state.heading),0,Math.cos(state.heading)).normalize(); }
function headingRight(out=new THREE.Vector3()){ const f=headingForward(tmp3); return out.set(-f.z,0,f.x).normalize(); }

// Aim at the selected architecture, then attach to the first solid surface
// along that sightline. The preview and both input paths use this same query.
function findAnchor(which){
  const forward=headingForward(new THREE.Vector3());
  const side=headingRight(new THREE.Vector3()).multiplyScalar(which==='left'?-1:1);
  const floor=Math.max(0,streetSurfaceY(state.pos.x,state.pos.z));
  const desired=state.pos.clone().addScaledVector(forward,43).addScaledVector(side,17)
    .addScaledVector(state.vel,.29);
  desired.y=state.pos.y+46+Math.max(0,state.vel.y)*.25;
  let best=null,score=Infinity;
  const candidates=nearbyColliders(state.pos,state.pos,180);
  const point=new THREE.Vector3();
  for(const b of candidates){
    point.set(THREE.MathUtils.clamp(desired.x,b.minX,b.maxX),
      THREE.MathUtils.clamp(desired.y,b.bottom,b.top),
      THREE.MathUtils.clamp(desired.z,b.minZ,b.maxZ));
    const rank=anchorCost(point,state.pos,forward,side,desired,floor);
    if(rank<score){score=rank;best=point.clone();}
  }
  if(!best)return null;
  const ray=new THREE.Ray(state.pos,best.clone().sub(state.pos).normalize());
  const box=new THREE.Box3();
  let nearest=Infinity,anchor=null;
  for(const b of nearbyColliders(state.pos,best,1)){
    box.min.set(b.minX,b.bottom,b.minZ);
    box.max.set(b.maxX,b.top,b.maxZ);
    if(!ray.intersectBox(box,point))continue;
    const distance=point.distanceTo(state.pos);
    if(distance<nearest){nearest=distance;anchor=point.clone();}
  }
  return nearest>=4 && nearest<=180 && anchor.y>=state.pos.y-3 ? anchor : null;
}
function attachWeb(which){
  const web=webs[which];
  if(web.active || state.zipTarget || waitForWebRelease.has(which))return;
  if(web.retry>0)return;
  const best=findAnchor(which);
  if(!best){web.retry=.055;return;}
  web.tension=0;
  web.retract=0;
  web.anchor.copy(best);
  web.rope=state.pos.distanceTo(best);
  web.age=0; web.active=true; web.line.visible=true;
  playWebShot(which);
  (which==='left'?leftWebBtn:rightWebBtn).classList.add('active');
}
function detachWeb(which){
  const w=webs[which];
  (which==='left'?leftWebBtn:rightWebBtn).classList.remove('active');
  if(!w.active)return;
  playWebRelease(which);
  w.active=false;
  w.retract=Math.min(1,w.age/.09);
  w.retry=0;
  if(!webs.left.active&&!webs.right.active){
    motion.release=1;
    state.coast=.48;
  }
}
function updateWebLine(web,wrist,dt){
  if(!web.active){
    web.retract=Math.max(0,(web.retract||0)-dt/.13);
    web.line.visible=web.retract>0;
    if(!web.line.visible)return;
  }
  web.age+=dt;
  const hand=wrist.getWorldPosition(tmp);
  const positions=web.line.geometry.attributes.position;
  const slack=Math.min(5,Math.max(0,web.rope-hand.distanceTo(web.anchor))*.32)*(1-web.tension);
  const reach=web.active?Math.min(1,web.age/.09):web.retract;
  web.line.material.opacity=web.active ? .8+.19*web.tension : .86*reach;
  for(let i=0;i<positions.count;i++){
    const t=i/(positions.count-1)*reach;
    const bend=Math.sin(Math.PI*t);
    const wave=Math.sin(t*18-web.age*24)*Math.exp(-web.age*7)*bend;
    positions.setXYZ(i,THREE.MathUtils.lerp(hand.x,web.anchor.x,t)+wave,
      THREE.MathUtils.lerp(hand.y,web.anchor.y,t)-slack*bend,
      THREE.MathUtils.lerp(hand.z,web.anchor.z,t)+wave*.5);
  }
  positions.needsUpdate=true;
}
function sweptWallHit(start,end,b){
  const minX=b.minX-HERO_RADIUS,maxX=b.maxX+HERO_RADIUS;
  const minZ=b.minZ-HERO_RADIUS,maxZ=b.maxZ+HERO_RADIUS;
  const dx=end.x-start.x,dz=end.z-start.z;
  let enter=0,exit=1,nx=0,nz=0;

  for(const axis of ['x','z']){
    const origin=axis==='x'?start.x:start.z;
    const delta=axis==='x'?dx:dz;
    const min=axis==='x'?minX:minZ;
    const max=axis==='x'?maxX:maxZ;
    if(Math.abs(delta)<1e-7){
      if(origin<min||origin>max)return null;
      continue;
    }
    let near=(min-origin)/delta,far=(max-origin)/delta;
    let normal=delta>0?-1:1;
    if(near>far)[near,far]=[far,near];
    if(near>=enter){enter=near;nx=axis==='x'?normal:0;nz=axis==='z'?normal:0;}
    exit=Math.min(exit,far);
    if(enter>exit)return null;
  }
  if(enter<0||enter>1||(nx===0&&nz===0))return null;
  return {time:enter,nx,nz};
}

function collideBuildings(previousPos){
  state.wallContact=false;
  state.rooftop=false;
  const localColliders=nearbyColliders(previousPos,state.pos,HERO_RADIUS+2);

  // Resolve the highest crossed surface first. A fast descent can cross both
  // a rooftop crown and the main roof in one frame, and array order should not
  // decide which one catches the hero.
  let landing=null;
  for(const b of localColliders){
    if(state.pos.x>b.minX-HERO_RADIUS&&state.pos.x<b.maxX+HERO_RADIUS&&state.pos.z>b.minZ-HERO_RADIUS&&state.pos.z<b.maxZ+HERO_RADIUS){
      if(previousPos.y+HERO_HEAD_OFFSET<=b.bottom && state.pos.y+HERO_HEAD_OFFSET>b.bottom){
        const n=state.wallNormal;
        const x=n.x<0?b.minX-HERO_RADIUS-.015:n.x>0?b.maxX+HERO_RADIUS+.015:state.pos.x;
        const z=n.z<0?b.minZ-HERO_RADIUS-.015:n.z>0?b.maxZ+HERO_RADIUS+.015:state.pos.z;
        if(state.mode==='climb' && Math.hypot(x-state.pos.x,z-state.pos.z)<.65 &&
          ![...localColliders].some(other=>other!==b && x>other.minX-HERO_RADIUS && x<other.maxX+HERO_RADIUS &&
            z>other.minZ-HERO_RADIUS && z<other.maxZ+HERO_RADIUS && state.pos.y-HERO_FOOT_OFFSET<other.top && state.pos.y+HERO_HEAD_OFFSET>other.bottom)){
          state.pos.x=x;state.pos.z=z;state.wallContact=true;
        }else{
          state.pos.y=b.bottom-HERO_HEAD_OFFSET-.001;state.vel.y=0;
        }
        continue;
      }
      const standingY=b.top+HERO_FOOT_OFFSET;
      const crossedRoof=previousPos.y>=standingY-.05&&state.pos.y<=standingY;
      const restingOnRoof=Math.abs(state.pos.y-standingY)<=.38;
      if(state.vel.y<=0&&(crossedRoof||restingOnRoof)&&(!landing||b.top>landing.top)) landing=b;
    }
  }
  if(landing){
    state.pos.y=landing.top+HERO_FOOT_OFFSET;
    state.vel.y=0;
    state.grounded=true;
    state.rooftop=true;
  }

  // Sweep the whole movement segment against expanded building bounds. This
  // catches impacts even when a web correction or a fast frame would move the
  // character from one side of a wall to the other.
  let firstHit=null;
  for(const b of localColliders){
    const bodyBottom=Math.min(previousPos.y,state.pos.y)-HERO_FOOT_OFFSET;
    const bodyTop=Math.max(previousPos.y,state.pos.y)+HERO_HEAD_OFFSET;
    if(bodyTop<=(b.bottom??0)||bodyBottom>=b.top)continue;
    const hit=sweptWallHit(previousPos,state.pos,b);
    if(!hit)continue;
    const contactY=THREE.MathUtils.lerp(previousPos.y,state.pos.y,hit.time);
    if(contactY-HERO_FOOT_OFFSET>=b.top || contactY+HERO_HEAD_OFFSET<=b.bottom)continue;
    if(!firstHit||hit.time<firstHit.time)firstHit={...hit,building:b};
  }
  if(firstHit){
    const dx=state.pos.x-previousPos.x,dz=state.pos.z-previousPos.z;
    const contact=previousPos.clone().lerp(state.pos,firstHit.time);
    if(firstHit.nx)state.pos.x=previousPos.x+dx*firstHit.time+firstHit.nx*.015;
    if(firstHit.nz)state.pos.z=previousPos.z+dz*firstHit.time+firstHit.nz*.015;
    contact.x+=firstHit.nx*.015;
    contact.z+=firstHit.nz*.015;
    // Sweep the remaining slide as well, so inside corners stop both axes.
    for(const b of localColliders){
      if(state.pos.y-HERO_FOOT_OFFSET>=b.top || state.pos.y+HERO_HEAD_OFFSET<=b.bottom)continue;
      const slide=sweptWallHit(contact,state.pos,b);
      if(!slide)continue;
      if(slide.nx){state.pos.x=contact.x+(state.pos.x-contact.x)*slide.time+slide.nx*.015;state.vel.x=0;}
      if(slide.nz){state.pos.z=contact.z+(state.pos.z-contact.z)*slide.time+slide.nz*.015;state.vel.z=0;}
    }
    state.wallNormal.set(firstHit.nx,0,firstHit.nz);
    state.wallContact=true;
    const lip=firstHit.building.top+HERO_FOOT_OFFSET-state.pos.y;
    if(held('ArrowUp') && lip>0 && lip<1.35){
      const roof=firstHit.building;
      const x=THREE.MathUtils.clamp(state.pos.x,roof.minX+.1,roof.maxX-.1);
      const z=THREE.MathUtils.clamp(state.pos.z,roof.minZ+.1,roof.maxZ-.1);
      const blocked=[...localColliders].some(b=>b!==roof && b.top>roof.top && b.bottom<roof.top+HERO_FOOT_OFFSET+HERO_HEAD_OFFSET && x>b.minX-HERO_RADIUS && x<b.maxX+HERO_RADIUS && z>b.minZ-HERO_RADIUS && z<b.maxZ+HERO_RADIUS);
      if(!blocked){
        state.pos.set(x,roof.top+HERO_FOOT_OFFSET,z);
        state.vel.y=3;
        state.vel.addScaledVector(state.wallNormal,-4);
        state.wallContact=false;
        return;
      }
    }
    const inward=state.vel.dot(state.wallNormal);
    if(inward<0){
      state.vel.addScaledVector(state.wallNormal,-inward);
      // Let a glancing swing carry on down the street. Never push through
      // a corner that has already cancelled the remaining slide.
      if(webs.left.active||webs.right.active){
        const axis=firstHit.nx?'z':'x';
        const slide=state.vel[axis];
        if(Math.abs(slide)>6){
          state.vel[axis]=Math.sign(slide)*Math.hypot(slide,inward*.65);
        }
      }
    }
  }
}

function collideTraffic(){
  if(state.pos.y-HERO_FOOT_OFFSET>3.4)return;
  for(const vehicle of trafficVehicles){
    if(vehicle.x===undefined)continue;
    const halfX=(vehicle.axis==='x'?vehicle.length:vehicle.width)/2+HERO_RADIUS;
    const halfZ=(vehicle.axis==='z'?vehicle.length:vehicle.width)/2+HERO_RADIUS;
    const dx=state.pos.x-vehicle.x,dz=state.pos.z-vehicle.z;
    if(Math.abs(dx)>=halfX||Math.abs(dz)>=halfZ)continue;
    const pushX=halfX-Math.abs(dx),pushZ=halfZ-Math.abs(dz);
    if(pushX<pushZ){
      const sign=dx>=0?1:-1;state.pos.x+=sign*pushX;state.wallNormal.set(sign,0,0);
    }else{
      const sign=dz>=0?1:-1;state.pos.z+=sign*pushZ;state.wallNormal.set(0,0,sign);
    }
    state.wallContact=true;
    const inward=state.vel.dot(state.wallNormal);
    if(inward<0)state.vel.addScaledVector(state.wallNormal,-inward);
    const trafficVelocity=vehicle.direction*vehicle.speed;
    if(vehicle.axis==='x')state.vel.x+=trafficVelocity*.12;else state.vel.z+=trafficVelocity*.12;
    return;
  }
}

function startZip(){
  if(!state.started || state.zipTarget)return;
  const forward=headingForward(new THREE.Vector3());
  let best=null,bestRoof=null,score=Infinity;
  const nearby=nearbyColliders(state.pos,state.pos,95);
  const ray=new THREE.Ray();
  const box=new THREE.Box3();
  const intersection=new THREE.Vector3();
  for(const b of nearby){
    const target=new THREE.Vector3(THREE.MathUtils.clamp(state.pos.x,b.minX+.25,b.maxX-.25),
      b.top+HERO_FOOT_OFFSET+.25,THREE.MathUtils.clamp(state.pos.z,b.minZ+.25,b.maxZ-.25));
    const offset=target.clone().sub(state.pos);
    const distance=offset.length(),ahead=offset.dot(forward);
    if(distance<5 || distance>95 || ahead<distance*.45)continue;
    const rank=distance+(distance-ahead)*2;
    // Aim just outside the near edge so an ascending zip clears the facade.
    if(state.pos.y<target.y){
      if(state.pos.x<b.minX)target.x=b.minX-HERO_RADIUS-.25;
      else if(state.pos.x>b.maxX)target.x=b.maxX+HERO_RADIUS+.25;
      if(state.pos.z<b.minZ)target.z=b.minZ-HERO_RADIUS-.25;
      else if(state.pos.z>b.maxZ)target.z=b.maxZ+HERO_RADIUS+.25;
      offset.copy(target).sub(state.pos);
    }
    if(rank>=score)continue;
    ray.set(state.pos,offset.normalize());
    let obstructed=false;
    for(const obstacle of nearby){
      box.min.set(obstacle.minX-HERO_RADIUS,obstacle.bottom-HERO_HEAD_OFFSET,obstacle.minZ-HERO_RADIUS);
      box.max.set(obstacle.maxX+HERO_RADIUS,obstacle.top+HERO_FOOT_OFFSET-.05,obstacle.maxZ+HERO_RADIUS);
      if(ray.intersectBox(box,intersection) && intersection.distanceTo(state.pos)<state.pos.distanceTo(target)-.01){
        obstructed=true;break;
      }
    }
    if(!obstructed){best=target;bestRoof=b;score=rank;}
  }
  if(!best)return;
  detachWeb('left');detachWeb('right');
  state.zipTarget=best;
  webs.left.active=true;
  webs.left.anchor.copy(best);
  webs.left.anchor.y-=HERO_FOOT_OFFSET+.25;
  webs.left.anchor.x=THREE.MathUtils.clamp(best.x,bestRoof.minX,bestRoof.maxX);
  webs.left.anchor.z=THREE.MathUtils.clamp(best.z,bestRoof.minZ,bestRoof.maxZ);
  webs.left.age=0;
  webs.left.rope=0;
  webs.left.tension=1;
  webs.left.line.visible=true;
  playWebShot('left');
}
function endZip(){
  if(!state.zipTarget)return;
  state.zipTarget=null;
  detachWeb('left');
}
const startLocation=document.querySelector('#startLocation');
function reset(location=startLocation.value){
  if(held('KeyZ'))waitForWebRelease.add('left');
  if(held('KeyX'))waitForWebRelease.add('right');
  endZip();state.launchWindow=0;state.wallContact=false;state.jumpBuffer=0;
  state.pos.set(launchPoint.x,launchHeight+.4+HERO_FOOT_OFFSET,launchPoint.z);
  state.heading=Math.PI-.09;
  state.grounded=true;state.rooftop=true;state.boost=100;state.distance=0;
  if(location!=='tower'){
    const north=location.startsWith('north');
    state.pos.set(location==='west'||location==='north-west'?BRIDGES[0]:BRIDGES[1],
      .014+HERO_FOOT_OFFSET,north?NORTH_BANK-12:SOUTH_BANK+12);
    state.heading=north?0:Math.PI;
    state.rooftop=false;
  }
  detachWeb('left');detachWeb('right');
  motion.reset();
  state.coast=0;
  for(const web of Object.values(webs)){
    web.line.visible=false;web.retract=0;web.retry=0;
  }
  flipPivot.rotation.x=0;
  state.vel.set(0,0,0);
  camYawOffset=camYawTarget=camBank=camLift=camRelease=camDrift=0;
  camPitchOffset=camPitchTarget=.12;
  state.coyote=0; state.mode="ground"; state.phase=0; state.landingBlend=0;
  swingTargetMarker.visible=false; previewTimer=0;
  alignSpawnCamera();
}
function queueJump(){ state.jumpBuffer=.14; }
function onLaunchDeck(){
  return state.grounded && Math.abs(state.pos.y-launchHeight-.4-HERO_FOOT_OFFSET)<.05 &&
    Math.hypot(state.pos.x-launchPoint.x,state.pos.z-launchPoint.z)<launchPoint.radius+.24;
}
function doJump(){
  if(onLaunchDeck()){
    state.vel.copy(headingForward(tmp2)).multiplyScalar(28);
    state.vel.y=8;
    state.grounded=false;
    state.coyote=0;
    playJump();
    return;
  }
  if(state.launchWindow>0){
    state.launchWindow=0;state.grounded=false;
    state.vel.copy(headingForward(tmp2)).multiplyScalar(38);state.vel.y=18;
    playJump();return;
  }
  if(state.grounded||state.coyote>0){ state.vel.y=12.5; state.grounded=false; state.coyote=0; playJump(); }
  else if(state.wallContact){ state.wallContact=false; state.mode="air"; state.vel.addScaledVector(state.wallNormal,9); state.vel.y=Math.max(state.vel.y,11); playJump(); }
  else if(webs.left.active||webs.right.active){ state.vel.y+=2.2; state.vel.addScaledVector(headingForward(tmp2),2.0); playJump(); }
}

const blocked=['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','KeyZ','KeyX'];
addEventListener('keydown',e=>{
  if(!state.started || e.target === graphics) return;
  if(blocked.includes(e.code))e.preventDefault();
  if(e.code==='KeyZ')attachWeb('left');
  if(e.code==='KeyX')attachWeb('right');
  if(!keys.has(e.code)){
    if(e.code==='Space')queueJump();
    if(e.code==='KeyC')startZip();
    if(e.code==='KeyF')motion.flip(state);
    if(e.code==='KeyR')reset();
    if(e.code==='KeyN')toggleNightMode();
    if(e.code==='KeyM')toggleSound();
    if(e.code==='KeyP')frameReadout.hidden=!frameReadout.hidden;
    if(e.code==='KeyU')document.body.classList.toggle('cleanView');
    if(e.code==='KeyH'&&tutorialCard)setTutorialOpen(tutorialCard.hidden);
    if(e.code==='KeyV'){camYawTarget=0;camPitchTarget=.12;}
  }
  keys.add(e.code);
});
addEventListener('keyup',e=>{
  keys.delete(e.code);
  releaseWeb(e.code);
});

const swingTargetMarker=new THREE.Group();
swingTargetMarker.add(
  new THREE.Mesh(new THREE.RingGeometry(.65,.92,24),new THREE.MeshBasicMaterial({color:0x5ceeff,side:THREE.DoubleSide,transparent:true,opacity:.88,depthTest:false})),
  new THREE.Mesh(new THREE.CircleGeometry(.22,16),new THREE.MeshBasicMaterial({color:0xffffff,side:THREE.DoubleSide,transparent:true,opacity:.92,depthTest:false}))
);
swingTargetMarker.visible=false;
swingTargetMarker.renderOrder=999;
scene.add(swingTargetMarker);

const chaseCamera=new ChaseCamera();
const camLookSmoothed=new THREE.Vector3();
const cameraOffset=new THREE.Vector3();
let previewTimer=0;
let camBank=0,camLift=0,camRelease=0,camDrift=0;
let camYawOffset=0,camPitchOffset=.12,camYawTarget=0,camPitchTarget=.12,camPointerId=null,camLastX=0,camLastY=0;
renderer.domElement.addEventListener('pointerdown',e=>{
  if(e.target!==renderer.domElement||camPointerId!==null)return;
  camPointerId=e.pointerId;camLastX=e.clientX;camLastY=e.clientY;
});
window.addEventListener('pointermove',e=>{
  if(e.pointerId!==camPointerId)return;
  const dx=e.clientX-camLastX,dy=e.clientY-camLastY;
  camLastX=e.clientX;camLastY=e.clientY;
  camYawTarget-=dx*.0075;
  camPitchTarget=THREE.MathUtils.clamp(camPitchTarget+dy*.0055,-.45,.85);
});
function endCamDrag(e){if(e.pointerId===camPointerId)camPointerId=null;}
window.addEventListener('pointerup',endCamDrag);
window.addEventListener('pointercancel',endCamDrag);

function keepCameraOutsideBuildings(dt){
  const obstacles=nearbyColliders(state.pos,state.pos,cameraOffset.length()+1);
  chaseCamera.place(camera,state.pos,cameraOffset,obstacles,dt,
    HERO_FOOT_OFFSET-.08,HERO_HEAD_OFFSET-.04,HERO_RADIUS-.045);
}
function alignSpawnCamera(){
  hero.position.copy(state.pos);
  hero.rotation.set(0,state.heading,0);
  const forward=headingForward(tmp);
  const onDeck=onLaunchDeck();
  if(onDeck)forward.applyAxisAngle(UP,.54);
  camera.position.copy(state.pos).addScaledVector(forward,onDeck?-5.28*Math.cos(.6):-5);
  camera.position.y+=onDeck ? .34+5.28*Math.sin(.6):1.6;
  cameraOffset.subVectors(camera.position,state.pos);
  chaseCamera.reset(cameraOffset);
  camLookSmoothed.set(0,onDeck ? .08:.35,0);
  camera.fov=onDeck?54:70; camera.updateProjectionMatrix();
  camera.lookAt(tmp2.copy(state.pos).add(camLookSmoothed));
}
startBtn.addEventListener('click',()=>{
  initAudio();
  syncNightMusic();
  reset();
  state.started=true;
  setTutorialOpen(false);
  startScreen.style.display='none';
});
soundToggle.addEventListener('click',e=>{e.stopPropagation();toggleSound();});

for(const button of document.querySelectorAll('[data-control]')){
  const code = button.dataset.control;
  button.addEventListener('pointerdown', event => {
    if(touchPointers.has(code)) return;
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    touchPointers.set(code, event.pointerId);
    button.classList.add('active');
    if(code === 'Space') queueJump();
    if(code === 'KeyC') startZip();
    if(code === 'KeyF') motion.flip(state);
  });
  function release(event){
    if(touchPointers.get(code) !== event.pointerId) return;
    touchPointers.delete(code);
    button.classList.remove('active');
    releaseWeb(code);
  }
  button.addEventListener('pointerup', release);
  button.addEventListener('pointercancel', release);
  button.addEventListener('lostpointercapture', release);
}

function releaseWeb(code){
  if(held(code) || (code==='KeyZ' && state.zipTarget)) return;
  const which=code==='KeyZ'?'left':code==='KeyX'?'right':null;
  if(which){waitForWebRelease.delete(which);detachWeb(which);}
}

function clearControls(){
  camPointerId=null;
  endZip();
  keys.clear();
  touchPointers.clear();
  state.jumpBuffer = 0;
  document.querySelectorAll('[data-control].active').forEach(button => button.classList.remove('active'));
  releaseWeb('KeyZ');
  releaseWeb('KeyX');
  waitForWebRelease.clear();
}
addEventListener('blur',clearControls);

const showAnchor=document.querySelector('#showAnchor');
const clock=new THREE.Clock();
const minimap=document.querySelector('#minimap');
const minimapCtx=minimap?minimap.getContext('2d'):null;
let minimapTick=0;
function drawMinimap(){
  if(!minimapCtx)return;
  const w=minimap.width,h=minimap.height,r=w/2,scale=.42;
  minimapCtx.clearRect(0,0,w,h);
  minimapCtx.save();
  minimapCtx.beginPath();minimapCtx.arc(r,r,r-2,0,Math.PI*2);minimapCtx.clip();
  minimapCtx.fillStyle='rgba(6,13,28,0.75)';minimapCtx.fillRect(0,0,w,h);
  minimapCtx.fillStyle='rgba(36,68,110,0.85)';
  minimapCtx.strokeStyle='rgba(0,229,255,0.35)';
  for(const b of nearbyColliders(state.pos,state.pos,140)){
    const x1=r+(b.minX-state.pos.x)*scale,z1=r+(b.minZ-state.pos.z)*scale;
    const bw=(b.maxX-b.minX)*scale,bd=(b.maxZ-b.minZ)*scale;
    minimapCtx.fillRect(x1,z1,bw,bd);
    minimapCtx.strokeRect(x1,z1,bw,bd);
  }
  minimapCtx.translate(r,r);
  minimapCtx.rotate(-state.heading);
  minimapCtx.fillStyle='#ff2a85';
  minimapCtx.strokeStyle='#00e5ff';
  minimapCtx.lineWidth=1.5;
  minimapCtx.beginPath();
  minimapCtx.moveTo(0,-7);minimapCtx.lineTo(5,6);minimapCtx.lineTo(0,3);minimapCtx.lineTo(-5,6);
  minimapCtx.closePath();minimapCtx.fill();minimapCtx.stroke();
  minimapCtx.restore();
}

function update(dt){
  if(!state.started)return;
  dt=Math.min(dt,1/30);
  state.coast=Math.max(0,state.coast-dt);
  webs.left.retry=Math.max(0,webs.left.retry-dt);
  webs.right.retry=Math.max(0,webs.right.retry-dt);
  // Retry while held: if a tower was out of range on the first frame, the web attaches as soon as one is valid.
  if(held('KeyZ')&&!webs.left.active)attachWeb('left');
  if(held('KeyX')&&!webs.right.active)attachWeb('right');
  state.jumpBuffer=Math.max(0,state.jumpBuffer-dt);
  state.coyote=state.grounded?.12:Math.max(0,state.coyote-dt);

  const swinging=webs.left.active||webs.right.active;
  const horizontalSpeed=Math.hypot(state.vel.x,state.vel.z);

  // Keyboard-only steering. Left/right rotate both the hero's desired travel direction and the automatic camera.
  const steer=(held('ArrowLeft')?1:0)-(held('ArrowRight')?1:0);
  const turnRate=swinging?2.22:(state.grounded?2.5:1.9);
  const speedTurn=THREE.MathUtils.clamp(1.25-horizontalSpeed*.005,.72,1.18);
  state.heading+=steer*turnRate*speedTurn*dt;

  const f=headingForward(tmp2);
  const climbingWall=state.mode==='climb' && held('ArrowUp') && !swinging && f.dot(state.wallNormal)<-.15;
  if(!state.zipTarget && !climbingWall){
    if(held('ArrowUp') && !swinging){
      const accel=state.grounded?38:14;
      state.vel.addScaledVector(f,accel*dt);
    }
    if(held('ArrowDown')){
      // Down is primarily a brake; at low speed it becomes reverse.
      if(horizontalSpeed>4){ state.vel.x*=Math.exp(-3.4*dt);state.vel.z*=Math.exp(-3.4*dt); }
      else state.vel.addScaledVector(f,-15*dt);
    }

    // Dive/boost adds an arcade-like speed-building loop while airborne.
    if(held('ShiftLeft')||held('ShiftRight')){
      if(!state.grounded&&state.boost>0){
        state.vel.y-=22*dt; state.vel.addScaledVector(f,13*dt); state.boost=Math.max(0,state.boost-24*dt);
      }
    } else state.boost=Math.min(100,state.boost+15*dt);

    state.vel.y-=21.5*dt;
    const drag=state.grounded ? .985 : swinging ? .9995 : state.coast>0 ? .9994 : .9982;
    state.vel.multiplyScalar(Math.pow(drag,dt*60));
  }else if(climbingWall){
    state.vel.copy(state.wallNormal).multiplyScalar(-2.5);
    state.vel.y=6;
    state.vel.x+=state.wallNormal.z*steer*3;
    state.vel.z-=state.wallNormal.x*steer*3;
  }
  const previousPos=state.pos.clone();
  const wasGrounded=state.grounded;
  const wasWallContact=state.wallContact;
  const impactSpeed=Math.max(0,-state.vel.y);
  const impactHorizontal=horizontalSpeed;
  if(swinging&&!state.zipTarget){
    const share=webs.left.active&&webs.right.active ? .5 : 1;
    const floor=Math.max(0,streetSurfaceY(state.pos.x,state.pos.z))+HERO_FOOT_OFFSET;
    const pump=held('ArrowUp');
    for(const web of [webs.left,webs.right]){
      if(web.active)swingStep(web,state.pos,state.vel,f,dt,pump,share,floor);
    }
  }
  state.launchWindow=Math.max(0,state.launchWindow-dt);
  if(state.zipTarget){
    const delta=tmp.copy(state.zipTarget).sub(state.pos);
    state.vel.copy(delta).clampLength(0,55*dt).divideScalar(dt);
  }
  state.pos.addScaledVector(state.vel,dt);
  state.grounded=false;
  collideBuildings(previousPos);
  if(state.zipTarget){
    if(state.pos.distanceToSquared(state.zipTarget)<1){
      if(held('KeyZ'))waitForWebRelease.add('left');
  if(held('KeyX'))waitForWebRelease.add('right');
  endZip();state.launchWindow=.42;state.vel.multiplyScalar(.22);
    }else if(state.wallContact||state.grounded)endZip();
  }
  const buildingContact=state.wallContact;
  collideTraffic();

  const crossing=onRiver(state.pos.z);
  const surface=streetSurfaceY(state.pos.x,state.pos.z);
  // Keep contact on the downhill ramps, but allow flights under the span.
  const above=previousPos.y-HERO_FOOT_OFFSET>=surface-.35;
  const standingY=(!crossing||above)?surface+HERO_FOOT_OFFSET:-Infinity;
  if(crossing&&above&&wasGrounded&&state.vel.y<=0&&state.pos.y-standingY<.3)state.pos.y=standingY;
  if(state.pos.y<=standingY){state.pos.y=standingY;if(state.vel.y<0)state.vel.y=0;state.grounded=true;state.rooftop=false;}
  if(!wasGrounded&&state.grounded)playLanding(impactSpeed);
  else if(!wasWallContact&&state.wallContact&&impactHorizontal>12)playWallImpact(impactHorizontal);
  if(state.jumpBuffer>0&&(state.launchWindow>0||state.grounded||state.coyote>0||state.wallContact||swinging)){doJump();state.jumpBuffer=0;}

  const climbing=buildingContact && state.wallContact && !swinging &&
    held('ArrowUp') && headingForward(tmp3).dot(state.wallNormal)<-.15;
  state.mode=state.zipTarget?'zip':climbing?'climb':swinging?'swing':state.grounded?'ground':'air';
  if(!wasGrounded && state.grounded)state.landingBlend=Math.min(1,impactSpeed/18);
  else state.landingBlend=THREE.MathUtils.damp(state.landingBlend,0,9,dt);

  const maxH=state.grounded?24:82;
  const hvec=tmp.set(state.vel.x,0,state.vel.z); if(hvec.length()>maxH){hvec.setLength(maxH);state.vel.x=hvec.x;state.vel.z=hvec.z;}

  state.distance+=horizontalSpeed*dt;
  if(crossing && state.pos.y-HERO_FOOT_OFFSET<=-2){
    noiseBurst(.45,.32,500);
    const north=state.pos.z<(SOUTH_BANK+NORTH_BANK)/2;
    reset(north?(state.pos.x<0?'north-west':'north'):(state.pos.x<0?'west':'east'));
  }else if(Math.abs(state.pos.x)>CITY_EDGE+10||state.pos.z>CITY_EDGE+10||state.pos.z<DISTRICT_END)reset();

}

function updatePresentation(dt){
  const swinging=webs.left.active||webs.right.active;
  const climbing=state.mode==='climb';
  const horizontalSpeed=Math.hypot(state.vel.x,state.vel.z);
  const steer=(held('ArrowLeft')?1:0)-(held('ArrowRight')?1:0);
  // Quantize the moving shadow volume to its texel grid to reduce shimmer.
  const texel=300/sun.shadow.mapSize.x;
  sun.target.position.copy(state.pos).divideScalar(texel).round().multiplyScalar(texel);
  sun.position.copy(sun.target.position).add(sunOffset);
  sun.target.updateMatrixWorld();
  hero.position.copy(state.pos);
  contactShadow.visible=state.grounded;
  contactShadow.position.copy(state.pos);
  contactShadow.position.y-=HERO_FOOT_OFFSET-.011;
  const speed=state.vel.length();
  const {dive,rush,fov}=flightView(speed,state.vel.y,!state.grounded&&!climbing&&!state.zipTarget,swinging);
  lens.uniforms.rush.value=rush;
  lens.uniforms.dive.value=dive;
  hero.rotation.order='YXZ';
  const travelYaw=climbing?Math.atan2(-state.wallNormal.x,-state.wallNormal.z):horizontalSpeed>2?Math.atan2(state.vel.x,state.vel.z):state.heading;
  const yawDelta=travelYaw-hero.rotation.y;
  hero.rotation.y+=Math.atan2(Math.sin(yawDelta),Math.cos(yawDelta))*(1-Math.exp(-8*dt));
  hero.rotation.z=THREE.MathUtils.damp(hero.rotation.z,-steer*.22+.25*dive+(swinging?(Number(webs.left.active)-Number(webs.right.active))*.24:0),6,dt);
  hero.rotation.x=THREE.MathUtils.damp(hero.rotation.x,dive*1.94+THREE.MathUtils.clamp((climbing?0:-state.vel.y)*.009,-.32,.27),5,dt);

  const gait=state.grounded||climbing;
  const onDeck=onLaunchDeck();
  const run=Math.min(1,horizontalSpeed/6);
  const lift=THREE.MathUtils.smoothstep(state.vel.y,0,18);
  const land=state.landingBlend;
  const blend=1-Math.exp(-14*dt);
  motion.advance(dt,!gait&&!swinging&&!state.zipTarget&&!state.wallContact,gait);
  const tuck=motion.tuck;
  flipPivot.rotation.x=motion.angle;
  state.phase+=dt*(climbing?9:Math.min(15,horizontalSpeed*.8));
  const breath=Math.sin(performance.now()*.0028)*(state.grounded?1-run:0);
  const reach=Number(webs.left.active)-Number(webs.right.active);
  const twist=onDeck ? .065 : gait?Math.sin(state.phase)*.13*run:reach*.32+steer*.18;
  hips.position.y=THREE.MathUtils.lerp(hips.position.y,-.65-land*.48,blend);
  spine.rotation.x=THREE.MathUtils.lerp(spine.rotation.x,
    breath*.025+land*.54+tuck*.52+(state.grounded?run*.18:0),blend);
  spine.rotation.y=THREE.MathUtils.lerp(spine.rotation.y,twist,blend);
  neck.rotation.y=-spine.rotation.y*.6;
  neck.rotation.x=THREE.MathUtils.lerp(neck.rotation.x,-.42*dive-.25*land+.16*tuck,blend);
  for(let i=0;i<2;i++){
    const side=i===0?-1:1;
    const stride=Math.sin(state.phase)*side*(climbing?1:run);
    const tether=i===0?webs.right:webs.left;
    const arm=arms[i],leg=legs[i];
    const hand=climbing?wallLimbPose(.68,.4+stride*.44,-1):null;
    const foot=climbing?wallLimbPose(.78,-.92-stride*.34,1):null;
    const spread=gait ? .13+land*.52 :
      THREE.MathUtils.lerp(.56+.83*dive+.79*motion.release+.2*steer*side,.18,tuck);
    const pitch=climbing?hand.upper:gait?stride*.78-land:
      THREE.MathUtils.lerp(.28-lift*.48-dive*.55,-.88,tuck);
    aimArm(arm.upper,tether.active?tether.anchor:null,pitch,side*spread,blend);
    const elbow=climbing?hand.lower:tether.active?-.07:gait?-.32-run*.75:
      -.48+.35*dive-.74*tuck;
    arm.lower.rotation.x=THREE.MathUtils.lerp(arm.lower.rotation.x,elbow,blend);

    // Raise the opposite knee as one arm takes the load.
    const lead=side===(reach||1)?0:1;
    const kneeLift=lead*(.42+.42*lift+.34*Number(swinging))*(1-.8*dive);
    const thigh=onDeck?-.12+side*.11:climbing?foot.upper:gait?-stride*.72-land*.91:
      THREE.MathUtils.lerp(.14-kneeLift-.28*motion.release,-1.68,tuck);
    const knee=climbing?foot.lower:gait ? .1+Math.max(0,stride)*.88+land*1.56 :
      THREE.MathUtils.lerp(.24+kneeLift+.3*(1-lead)*(1-dive),2.12,tuck);
    leg.upper.rotation.x=THREE.MathUtils.lerp(leg.upper.rotation.x,thigh,blend);
    leg.upper.rotation.z=THREE.MathUtils.lerp(leg.upper.rotation.z,
      side*(onDeck ? .11 : gait ? .14*land : .09+.24*motion.release+.12*dive),blend);
    leg.lower.rotation.x=THREE.MathUtils.lerp(leg.lower.rotation.x,knee,blend);
    leg.end.rotation.x=-leg.lower.rotation.x*.38;
  }
  if(climbing)separateWallPose();
  updateWebLine(webs.left,arms[1].end,dt);
  updateWebLine(webs.right,arms[0].end,dt);
  skyMaterial.uniforms.flightSpeed.value=nightBlend*THREE.MathUtils.clamp((speed-18)/52,0,1);
  updateAudio(speed,swinging,dt);
  // Release opens the view gradually. Blend back into the chase instead
  // of snapping the camera when the input switches between arms.
  camRelease=THREE.MathUtils.damp(camRelease,motion.release,9,dt);
  camLift=THREE.MathUtils.damp(camLift,swinging?THREE.MathUtils.clamp(state.vel.y/48,-1,1):0,5,dt);
  const desiredFov=onDeck?54:Math.min(83,fov+camRelease*5);
  camera.fov=THREE.MathUtils.damp(camera.fov,desiredFov,3.8,dt);camera.updateProjectionMatrix();

  // Stable chase camera locked behind the hero. Keeping the view aligned with
  // heading avoids the orbiting/360-degree effect caused by velocity drift.
  if(camPointerId===null&&state.grounded&&(held('ArrowUp')||held('ArrowDown'))){
    camYawTarget=THREE.MathUtils.damp(camYawTarget,0,2.2,dt);
  }
  camYawOffset=THREE.MathUtils.damp(camYawOffset,camYawTarget,16,dt);
  camPitchOffset=THREE.MathUtils.damp(camPitchOffset,camPitchTarget,16,dt);
  const yawError=travelYaw-state.heading;
  const drift=camPointerId===null && !gait && horizontalSpeed>6 ?
    Math.sin(yawError)*.32*THREE.MathUtils.smoothstep(Math.cos(yawError),-.1,.55):0;
  camDrift=THREE.MathUtils.damp(camDrift,drift,5,dt);
  const camForward=headingForward(new THREE.Vector3()).applyAxisAngle(UP,camYawOffset+camDrift+(onDeck ? .54:0));
  const speedRatio=THREE.MathUtils.clamp((speed-18)/56,0,1);
  const distance=onDeck?5.28:climbing?4.4:state.grounded?4.6:swinging?4.55:4.8;
  const totalDist=distance+speedRatio*.55-2.5*dive+camRelease*1.55;
  const approach=state.grounded && BRIDGES.some(x=>Math.abs(x-state.pos.x)<12) &&
    state.pos.z<SOUTH_BANK+25 && state.pos.z>NORTH_BANK-25;
  const pitch=THREE.MathUtils.clamp(camPitchOffset+.88*dive-.22*camLift+
    (onDeck ? .48 : approach ? -.24 : -.06),-.45,1.32);
  const desiredOffset=camForward.clone().multiplyScalar(-totalDist*Math.cos(pitch));
  desiredOffset.y=(onDeck ? .34:climbing?1.25:1.45-.72*dive)+totalDist*Math.sin(pitch);
  const camLerp=state.grounded?4.8:6.7;
  cameraOffset.lerp(desiredOffset,1-Math.exp(-camLerp*dt));
  camera.position.copy(state.pos).add(cameraOffset);
  keepCameraOutsideBuildings(dt);
  const look=camForward.multiplyScalar(onDeck?0:Math.min(1.4,chaseCamera.distance*.12));
  look.y=onDeck ? .08:.06+camLift*.33+camRelease*.17;
  camLookSmoothed.lerp(look,1-Math.exp(-8.3*dt));
  camera.lookAt(tmp.copy(state.pos).add(camLookSmoothed));
  camBank=THREE.MathUtils.damp(camBank,-steer*(.04+.11*rush)-reach*.055*rush-.125*dive,5,dt);
  camera.rotateZ(camBank);
  sky.position.copy(camera.position);
  atmosphere(state.pos,skyMaterial.uniforms.time.value,rush,graphics.value==="low");
  speedFrame.style.opacity=String(THREE.MathUtils.clamp((speed-24)/42,0,.48));
  speedFrame.style.transform=`scale(${1.12+speedRatio*.16})`;

  previewTimer-=dt;
  if(!showAnchor.checked||document.body.classList.contains("cleanView")){
    swingTargetMarker.visible=false;
  }else if(swinging){
    const active=webs.left.active?webs.left:webs.right;
    swingTargetMarker.position.copy(active.anchor);
    swingTargetMarker.visible=true;
    previewTimer=0;
  }else if(previewTimer<=0){
    const anchor=findAnchor('left') || findAnchor('right');
    swingTargetMarker.visible=!!anchor;
    if(anchor)swingTargetMarker.position.copy(anchor);
    previewTimer=.14;
  }
  if(swingTargetMarker.visible){
    swingTargetMarker.lookAt(camera.position);
    const pulse=1+Math.sin(performance.now()*.008)*.12;
    swingTargetMarker.scale.setScalar(pulse*THREE.MathUtils.clamp(camera.position.distanceTo(swingTargetMarker.position)*.018,.12,1.1));
  }

  speedEl.textContent=`${Math.round(speed*3.6)} km/h`;
  const movementStatus=state.zipTarget?'WEB ZIP':state.launchWindow>0?'JUMP TO LAUNCH':climbing?'WALL CLIMB':swinging?'WEB ATTACHED':state.wallContact?'WALL CONTACT':state.rooftop?'ROOFTOP':state.grounded?'GROUND':'AIR';
  const district=onRiver(state.pos.z)?'RIVER · ':state.pos.z<=NORTH_BANK?'NORTH BANK · ':'';
  statusEl.textContent=`${nightMode?'NIGHT · ':''}${district}${movementStatus}`;
  if(++minimapTick%3===0)drawMinimap();
}
const frameReadout=document.querySelector('#frameReadout');
let seconds=0,frames=0;
const PHYSICS_DT=1/90;
let physicsAccumulator=0;
function animate(){
  requestAnimationFrame(animate);
  const elapsed=clock.getDelta();
  if(!state.started)return;
  const frameDt=Math.min(elapsed,.05);
  if(!frameReadout.hidden){
    seconds+=elapsed;
    frames++;
    if(seconds>=1){
      frameReadout.textContent=Math.round(frames/seconds)+' FPS · '+Math.round(scenePixelRatio*innerWidth)+' × '+Math.round(scenePixelRatio*innerHeight);
      seconds=frames=0;
    }
  }
  if(graphics.value==='performance' && elapsed<1){
    timingSeconds+=elapsed;
    timingFrames++;
    if(timingSeconds>=2){
      const mean=timingSeconds/timingFrames;
      const ceiling=Math.min(devicePixelRatio,.85);
      const step=mean>1/42?-.1:mean<1/57?.05:0;
      const next=THREE.MathUtils.clamp(scenePixelRatio+step,Math.min(.5,ceiling),ceiling);
      if(Math.abs(next-scenePixelRatio)>.001){
        scenePixelRatio=next;
        composer.setPixelRatio(next);
      }
      timingSeconds=0;timingFrames=0;
    }
  }
  updateDayNight(frameDt);
  updateCityLife(frameDt);
  updateDetailVisibility();
  physicsAccumulator=Math.min(physicsAccumulator+frameDt,PHYSICS_DT*6);
  while(physicsAccumulator>=PHYSICS_DT){
    update(PHYSICS_DT);
    physicsAccumulator-=PHYSICS_DT;
  }
  updatePresentation(frameDt);
  composer.render();
}
animate();
addEventListener('resize',()=>{
  camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();
  renderer.setSize(innerWidth,innerHeight);composer.setSize(innerWidth,innerHeight);
  if(ssaoPass.enabled)ssaoPass.setSize(Math.round(innerWidth*.65),Math.round(innerHeight*.65));
});
