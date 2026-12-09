import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { SSAOPass } from 'three/addons/postprocessing/SSAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import './style.css';
import './realism.css';
import './sound.css';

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
function initAudio(){
  if(audioContext){if(audioContext.state==='suspended')audioContext.resume();return;}
  audioContext=new (window.AudioContext||window.webkitAudioContext)();
  masterGain=audioContext.createGain();masterGain.gain.value=.48;masterGain.connect(audioContext.destination);
  const frames=audioContext.sampleRate*2;
  const buffer=audioContext.createBuffer(1,frames,audioContext.sampleRate);
  const data=buffer.getChannelData(0);
  let smooth=0;
  for(let i=0;i<frames;i++){smooth=smooth*.88+(Math.random()*2-1)*.12;data[i]=smooth;}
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
  const target=soundMuted?0:THREE.MathUtils.clamp((speed-4)/62,0,.38)*(swinging?1.18:1);
  windGain.gain.setTargetAtTime(target,audioContext.currentTime,Math.max(.035,dt*3));
  windFilter.frequency.setTargetAtTime(380+Math.min(speed,80)*20,audioContext.currentTime,.08);
}

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x70b9e3);
scene.fog = new THREE.FogExp2(0xbcd8df, 0.0009);
const crowdScene=new THREE.Scene();
crowdScene.fog=scene.fog;

const camera = new THREE.PerspectiveCamera(82, innerWidth / innerHeight, 0.1, 2400);
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.65));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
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
composer.addPass(new OutputPass());

const graphics = document.querySelector('#graphics');
function applyGraphics(){
  const performanceMode = graphics.value === 'performance';
  renderer.setPixelRatio(Math.min(devicePixelRatio, performanceMode ? 1 : 1.65));
  composer.setPixelRatio(Math.min(devicePixelRatio, performanceMode ? 0.85 : 1.1));
  ssaoPass.enabled = !performanceMode;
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
        vec3 low=vec3(.63,.80,.89), high=vec3(.24,.62,.86);
        float c=smoothstep(.34,.76,cloud(d*2.8)+cloud(d.zxy*5.3)*.28);
        vec3 dayCol=mix(low,high,horizon);
        dayCol=mix(dayCol,vec3(.98,.98,.95),c*.72*smoothstep(-.05,.75,d.y));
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
  new THREE.SphereGeometry(1350,32,18),
  skyMaterial
);
scene.add(sky);

const ambientLight=new THREE.HemisphereLight(0xf5fbff, 0x594f42, 2.55);
scene.add(ambientLight);
const sun = new THREE.DirectionalLight(0xfff2d0, 2.15);
sun.position.set(-150, 240, 110);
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
const buildingMeshes = [];
const swingAnchors = [];
const doorInstances = [];
const windowInstances = [];
const balconyInstances = [];
const railingInstances = [];
const corniceInstances = [];
const rooftopUnitInstances = [];
const warmWindowLightInstances=[];
const coolWindowLightInstances=[];
const buildingLightMaterials=[];
const nightBuildingMaterials=[];

const ROAD = 15;
const BLOCK = 45;
const CELL = ROAD + BLOCK;
const HALF_CITY = 13;
const CITY_EDGE = (HALF_CITY + .5) * CELL;
const BUILDING_HEIGHT_SCALE = .34;
const UP = new THREE.Vector3(0, 1, 0);
const COLLIDER_GRID_SIZE=60;
const colliderGrid=new Map();
const swingAnchorGrid=new Map();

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

function buildSwingAnchorGrid(){
  swingAnchorGrid.clear();
  for(const anchor of swingAnchors){
    const key=colliderGridKey(Math.floor(anchor.x/COLLIDER_GRID_SIZE),Math.floor(anchor.z/COLLIDER_GRID_SIZE));
    if(!swingAnchorGrid.has(key))swingAnchorGrid.set(key,[]);
    swingAnchorGrid.get(key).push(anchor);
  }
}

function nearbySwingAnchors(position,range){
  const minGX=Math.floor((position.x-range)/COLLIDER_GRID_SIZE);
  const maxGX=Math.floor((position.x+range)/COLLIDER_GRID_SIZE);
  const minGZ=Math.floor((position.z-range)/COLLIDER_GRID_SIZE);
  const maxGZ=Math.floor((position.z+range)/COLLIDER_GRID_SIZE);
  const nearby=[];
  for(let gx=minGX;gx<=maxGX;gx++)for(let gz=minGZ;gz<=maxGZ;gz++){
    nearby.push(...(swingAnchorGrid.get(colliderGridKey(gx,gz))??[]));
  }
  return nearby;
}

const mats = {
  ground: new THREE.MeshStandardMaterial({ color: 0x7b7a70, roughness: 1 }),
  road: new THREE.MeshStandardMaterial({ color: 0x282b2c, roughness: .9 }),
  sidewalk: new THREE.MeshStandardMaterial({ color: 0x7a7e84, roughness: .96 }),
  stripe: new THREE.MeshBasicMaterial({ color: 0xd7d2ae }),
  roof: new THREE.MeshStandardMaterial({ color: 0x777262, roughness: .82 }),
  glass: new THREE.MeshStandardMaterial({ color: 0x59646a, emissive: 0x11181b, roughness: .28, metalness: .24 }),
  darkGlass: new THREE.MeshStandardMaterial({ color: 0x252a2b, emissive: 0x090c0d, roughness: .25, metalness: .3 }),
  copper: new THREE.MeshStandardMaterial({ color: 0x57a77f, roughness: .54, metalness: .48 }),
};

const textureLoader=new THREE.TextureLoader();
function loadFacadeTexture(path,color=true){
  const texture=textureLoader.load(path);
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
  texture.anisotropy=Math.min(16,renderer.capabilities.getMaxAnisotropy());
  if(color)texture.colorSpace=THREE.SRGBColorSpace;
  return texture;
}
const facadePatterns=[
  loadFacadeTexture('/assets/textures/limestone-facade.webp'),
  loadFacadeTexture('/assets/textures/limestone-facade.webp'),
  loadFacadeTexture('/assets/textures/dark-office-facade.webp'),
];
const facadeHeights=[
  loadFacadeTexture('/assets/textures/limestone-facade-height.webp',false),
  loadFacadeTexture('/assets/textures/limestone-facade-height.webp',false),
  loadFacadeTexture('/assets/textures/dark-office-facade-height.webp',false),
];
const facadeRoughness=[
  loadFacadeTexture('/assets/textures/limestone-facade-roughness.webp',false),
  loadFacadeTexture('/assets/textures/limestone-facade-roughness.webp',false),
  loadFacadeTexture('/assets/textures/dark-office-facade-roughness.webp',false),
];

function cloneFacadeMap(source,w,h,tone){
  const map=source.clone();
  map.wrapS=map.wrapT=THREE.RepeatWrapping;
  map.repeat.set(Math.max(1,w/17),Math.max(1.5,h/44));
  map.offset.set((tone%17)/17,((tone>>4)%13)/13);
  map.needsUpdate=true;
  return map;
}

function buildingMaterial(tone,glassy,w,h,style){
  const map=cloneFacadeMap(facadePatterns[style],w,h,tone);
  const bumpMap=cloneFacadeMap(facadeHeights[style],w,h,tone);
  const roughnessMap=cloneFacadeMap(facadeRoughness[style],w,h,tone);
  const material=new THREE.MeshStandardMaterial({
    color:style===2?0xffffff:new THREE.Color(tone).lerp(new THREE.Color(0xffffff),.88),
    map,bumpMap,bumpScale:style===2?.075:.13,roughnessMap,
    roughness:style===2?.7:1,metalness:style===2?.18:.02,
    emissive:style===2?0x17202a:0x2c1d0d,emissiveMap:map,emissiveIntensity:0,
  });
  nightBuildingMaterials.push({material,intensity:style===2?.24:.15});
  return material;
}

const ground = new THREE.Mesh(new THREE.PlaneGeometry(1700, 1700), mats.ground);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
world.add(ground);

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
  swingAnchors.push(new THREE.Vector3(cx,3.25,cz+doorSide*(d/2+.18)));

  // Every repeated punched-window group is also a usable web target.
  for(const ratio of [.3,.56,.79]){
    const y=Math.min(h-5,Math.max(7,h*ratio));
    for(const side of [-1,1]){
      swingAnchors.push(new THREE.Vector3(cx,y,cz+side*(d/2+.22)));
      swingAnchors.push(new THREE.Vector3(cx+side*(w/2+.22),y,cz));
    }
  }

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
      swingAnchors.push(new THREE.Vector3(cx,level+.85,innerZ+side*depth));
    }else{
      const innerX=cx+side*w/2,centerX=innerX+side*depth/2;
      instancePart(balconyInstances,centerX,level-.12,cz,depth,.24,width);
      instancePart(railingInstances,innerX+side*(depth-.05),level+.43,cz,.08,.9,width);
      colliders.push({minX:Math.min(innerX,innerX+side*depth),maxX:Math.max(innerX,innerX+side*depth),minZ:cz-width/2,maxZ:cz+width/2,bottom:level-.24,top:level});
      swingAnchors.push(new THREE.Vector3(innerX+side*depth,level+.85,cz));
    }
  }
}

function addInstancedParts(items,material,castShadow=false){
  if(!items.length)return;
  const mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),material,items.length);
  const dummy=new THREE.Object3D();
  items.forEach((item,index)=>{
    dummy.position.copy(item.position);dummy.scale.copy(item.scale);dummy.updateMatrix();
    mesh.setMatrixAt(index,dummy.matrix);
  });
  mesh.instanceMatrix.needsUpdate=true;
  mesh.castShadow=castShadow;mesh.receiveShadow=true;
  world.add(mesh);
}

function addTowerMass(cx,cz,w,d,bottom,height,material){
  const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,height,d),material);
  mesh.position.set(cx,bottom+height/2,cz);
  mesh.castShadow=true;mesh.receiveShadow=true;world.add(mesh);
  buildingMeshes.push(mesh);
  colliders.push({minX:cx-w/2,maxX:cx+w/2,minZ:cz-d/2,maxZ:cz+d/2,bottom,top:bottom+height,mesh});
  // One attachment row per architectural floor, on every facade. Keeping the
  // spacing consistent with the photographic texture makes the web appear to
  // connect directly to real window levels.
  const floorHeight=3.55;
  let floorIndex=0;
  for(let y=bottom+floorHeight*.72;y<bottom+height-.8;y+=floorHeight,floorIndex++){
    swingAnchors.push(new THREE.Vector3(cx,y,cz+d/2+.18),new THREE.Vector3(cx,y,cz-d/2-.18));
    swingAnchors.push(new THREE.Vector3(cx+w/2+.18,y,cz),new THREE.Vector3(cx-w/2-.18,y,cz));
    const lightRoll=seeded(cx+floorIndex*3.1,cz-floorIndex*2.7,45);
    if(lightRoll>.3&&w>4&&d>4){
      const lights=lightRoll>.72?warmWindowLightInstances:coolWindowLightInstances;
      const zSide=seeded(cx,cz+floorIndex,46)>.5?1:-1;
      const xSide=seeded(cx-floorIndex,cz,47)>.5?1:-1;
      const xOffset=(seeded(cx,cz,floorIndex+51)-.5)*Math.max(0,w-3.2)*.7;
      const zOffset=(seeded(cx,cz,floorIndex+71)-.5)*Math.max(0,d-3.2)*.7;
      for(const pane of [-1,1]){
        instancePart(lights,cx+xOffset+pane*.58,y,cz+zSide*(d/2+.035),.82,1.28,.07);
        instancePart(lights,cx+xSide*(w/2+.035),y,cz+zOffset+pane*.58,.07,1.28,.82);
      }
      if(w>9&&d>9){
        for(const pane of [-1,1]){
          instancePart(lights,cx+xOffset+pane*.58,y,cz-zSide*(d/2+.035),.82,1.28,.07);
          instancePart(lights,cx-xSide*(w/2+.035),y,cz+zOffset+pane*.58,.07,1.28,.82);
        }
      }
    }
  }
  return bottom+height;
}

function addCornice(cx,cz,w,d,y){
  const overhang=.42,height=.3;
  instancePart(corniceInstances,cx,y+height/2,cz,w+overhang*2,height,d+overhang*2);
  colliders.push({
    minX:cx-w/2-overhang,maxX:cx+w/2+overhang,
    minZ:cz-d/2-overhang,maxZ:cz+d/2+overhang,
    bottom:y,top:y+height,
  });
}

function addRooftopUnits(cx,cz,w,d,y,seed){
  const count=w>12&&d>12?2:1;
  for(let i=0;i<count;i++){
    const unitW=Math.min(3.8,w*(i? .18:.24));
    const unitD=Math.min(3.3,d*(i? .22:.17));
    const unitH=1.5+seeded(seed,i,34)*1.8;
    const x=cx+(i?-.16:.17)*w;
    const z=cz+(i?.13:-.15)*d;
    instancePart(rooftopUnitInstances,x,y+unitH/2,z,unitW,unitH,unitD);
    colliders.push({minX:x-unitW/2,maxX:x+unitW/2,minZ:z-unitD/2,maxZ:z+unitD/2,bottom:y,top:y+unitH});
    swingAnchors.push(new THREE.Vector3(x,y+unitH+.25,z));
  }
}

function addBuilding(cx, cz, w, d, h, tone, glassy = false) {
  const profile=seeded(cx,cz,12);
  const modern=profile<.22;
  const style=modern?2:(seeded(cx,cz,14)>.5?0:1);
  const mat=buildingMaterial(tone,modern,w,h,style);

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
    // The reference mixes a few severe dark office slabs among the older
    // limestone towers.
    addTowerMass(cx,cz,w,d,0,h,mat);
    addFacadeFeatures(cx,cz,w,d,h);
    const roofW=w*.3,roofD=d*.28,roofH=2.2;
    const top=addTowerMass(cx,cz,roofW,roofD,h,roofH,mats.roof);
    addRooftopUnits(cx,cz,roofW,roofD,top,cx+cz);
    return;
  }

  // Classic Manhattan zoning envelope: broad masonry base followed by a
  // sequence of narrower setbacks and an articulated crown.
  const landmark=profile>.88&&h>85;
  const baseH=h*(landmark?.58:.64);
  const middleH=h*(landmark?.2:.2);
  const upperH=h*(landmark?.15:.12);
  let top=addTowerMass(cx,cz,w,d,0,baseH,mat);
  addFacadeFeatures(cx,cz,w,d,baseH);
  addCornice(cx,cz,w,d,top);
  top=addTowerMass(cx,cz,w*.82,d*.82,top,middleH,mat);
  addCornice(cx,cz,w*.82,d*.82,top);
  top=addTowerMass(cx,cz,w*.62,d*.62,top,upperH,mat);
  addCornice(cx,cz,w*.62,d*.62,top);

  if(landmark){
    // Stepped oxidized-copper roof recreates the green Art Deco spires that
    // dominate the right side of the supplied reference.
    const roofHeight=Math.max(8,h*.12);
    for(let step=0;step<5;step++){
      const stepH=roofHeight/5;
      const scale=.5-step*.075;
      top=addTowerMass(cx,cz,w*scale,d*scale,top,stepH,mats.copper);
    }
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
  for (let gz=-HALF_CITY; gz<=HALF_CITY; gz++) {
    const cx = gx * CELL, cz = gz * CELL;
    const slab = new THREE.Mesh(new THREE.BoxGeometry(BLOCK,.42,BLOCK), mats.sidewalk);
    slab.position.set(cx,.21,cz); slab.receiveShadow = true; world.add(slab);

    const downtown = Math.max(0, 1 - Math.hypot(gx,gz)/(HALF_CITY*1.28));
    const skylineOutlier=(gx===0&&gz===0)||(gx===-3&&gz===2)||(gx===4&&gz===-2)||(gx===1&&gz===4)||(gx===-4&&gz===-3);
    const split = !skylineOutlier&&seeded(gx,gz,1) > .62;
    if (!split) {
      const inset=2.7;
      const h=(48 + seeded(gx,gz,2)*125 + downtown*105)*BUILDING_HEIGHT_SCALE*(skylineOutlier?2.35:1);
      const palette=[0xd2c39f,0xe1d5b7,0xb9aa85,0xc8b78f,0x9e8d6d,0x766b58,0x3d3a34];
      const glassy=seeded(gx,gz,7)>.78;
      addBuilding(cx,cz,BLOCK-inset*2,BLOCK-inset*2,h,palette[Math.floor(seeded(gx,gz,5)*palette.length)],glassy);
    } else {
      const gap=3, w=(BLOCK-gap*3)/2;
      for (let ix=-1; ix<=1; ix+=2) for (let iz=-1; iz<=1; iz+=2) {
        const bx=cx+ix*(w+gap)/2, bz=cz+iz*(w+gap)/2;
        const h=(34+seeded(gx*3+ix,gz*3+iz,8)*105+downtown*58)*BUILDING_HEIGHT_SCALE;
        const palette=[0xd8caab,0xc1b18d,0xe4dac1,0xa69574,0x675f50];
        addBuilding(bx,bz,w,w,h,palette[Math.floor(seeded(bx,bz,4)*palette.length)],seeded(bx,bz,3)>.82);
      }
    }
  }
}

addInstancedParts(doorInstances,new THREE.MeshStandardMaterial({color:0x252321,emissive:0x0b0a09,roughness:.3,metalness:.5}),true);
addInstancedParts(windowInstances,new THREE.MeshStandardMaterial({color:0x34393a,roughness:.25,metalness:.3}),false);
addInstancedParts(balconyInstances,new THREE.MeshStandardMaterial({color:0xb9aa89,roughness:.86,metalness:.02}),true);
addInstancedParts(railingInstances,new THREE.MeshStandardMaterial({color:0x403d36,roughness:.38,metalness:.62}),false);
addInstancedParts(corniceInstances,new THREE.MeshStandardMaterial({color:0xd8caa7,roughness:.9,metalness:0}),true);
addInstancedParts(rooftopUnitInstances,new THREE.MeshStandardMaterial({color:0x6e706b,roughness:.74,metalness:.28}),true);
const warmWindowMaterial=new THREE.MeshStandardMaterial({color:0xffe2a0,emissive:0xffad32,emissiveIntensity:0,roughness:.14,metalness:.05});
const coolWindowMaterial=new THREE.MeshStandardMaterial({color:0xe4f3ff,emissive:0x8bc6ff,emissiveIntensity:0,roughness:.12,metalness:.08});
buildingLightMaterials.push(warmWindowMaterial,coolWindowMaterial);
addInstancedParts(warmWindowLightInstances,warmWindowMaterial,false);
addInstancedParts(coolWindowLightInstances,coolWindowMaterial,false);
buildColliderGrid();
buildSwingAnchorGrid();

const roadMarkings=[];
for (let i=-HALF_CITY-1; i<=HALF_CITY+1; i++) {
  const x=i*CELL+CELL/2;
  const rx=new THREE.Mesh(new THREE.PlaneGeometry(ROAD,CITY_EDGE*2),mats.road);
  rx.receiveShadow=true; rx.rotation.x=-Math.PI/2; rx.position.set(x,.012,0); world.add(rx);
  const z=i*CELL+CELL/2;
  const rz=new THREE.Mesh(new THREE.PlaneGeometry(CITY_EDGE*2,ROAD),mats.road);
  rz.receiveShadow=true; rz.rotation.x=-Math.PI/2; rz.position.set(0,.014,z); world.add(rz);
  for(let t=-CITY_EDGE+10;t<CITY_EDGE;t+=22){
    instancePart(roadMarkings,x,.026,t,.32,.01,8);
    instancePart(roadMarkings,t,.027,z,8,.01,.32);
  }
}
addInstancedParts(roadMarkings,mats.stripe);

// Manhattan street furniture: zebra crossings and closely spaced curb lights.
const benches=[],crosswalkParts=[],streetlightPoles=[],streetlightHeads=[];
for(let gx=-HALF_CITY;gx<=HALF_CITY;gx++)for(let gz=-HALF_CITY;gz<=HALF_CITY;gz++){
  const x=gx*CELL+CELL/2,z=gz*CELL+CELL/2;
  if((gx+gz)%2===0){
    for(let stripe=-3;stripe<=3;stripe++){
      instancePart(crosswalkParts,x+stripe*1.45,.045,z-8, .68,.045,6.8);
      instancePart(crosswalkParts,x-8,.046,z+stripe*1.45,6.8,.045,.68);
    }
  }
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
addInstancedParts(crosswalkParts,new THREE.MeshStandardMaterial({color:0xc9c6bc,roughness:.92}),false);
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
world.add(wheelMesh,trafficBodyMesh,trafficCabinMesh,trafficLightMesh,taxiSignMesh);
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
    bus,taxi,
  });
  trafficBodyMesh.setColorAt(i,new THREE.Color(bus?0x2e5d86:taxi?0xf2c319:trafficPalette[i%trafficPalette.length]));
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
  pedestrians.push({index:i,axis,direction,roadCenter,side,travel:-CITY_EDGE+(routeSlot+seeded(i,83,8)*.8)*(2*CITY_EDGE/routeSlots),speed:.72+seeded(i,89,2)*.72,phase:seeded(i,97,5)*Math.PI*2});
}

const trafficDummy=new THREE.Object3D();
function updateCityLife(dt){
  const now=performance.now()*.001;
  for(let i=0;i<trafficVehicles.length;i++){
    const v=trafficVehicles[i];
    v.travel+=v.direction*v.speed*dt;
    if(v.travel>CITY_EDGE)v.travel=-CITY_EDGE;if(v.travel<-CITY_EDGE)v.travel=CITY_EDGE;
    const lane=v.roadCenter+(v.direction>0?-2.7:2.7);
    const x=v.axis==='x'?v.travel:lane,z=v.axis==='z'?v.travel:lane;
    const yaw=v.axis==='z'?(v.direction>0?0:Math.PI):(v.direction>0?Math.PI/2:-Math.PI/2);
    v.x=x;v.z=z;
    trafficDummy.position.set(x,0,z);
    trafficDummy.rotation.set(0,yaw,0);
    trafficDummy.scale.set(v.width/1.78,1,v.bus?1.95:1);
    trafficDummy.updateMatrix();
    wheelMesh.setMatrixAt(i,trafficDummy.matrix);
    trafficDummy.position.set(x,v.height/2+.28,z);trafficDummy.rotation.set(0,yaw,0);trafficDummy.scale.set(v.width,v.height,v.length);trafficDummy.updateMatrix();trafficBodyMesh.setMatrixAt(i,trafficDummy.matrix);
    const cabinH=v.bus?2.05:.64;
    trafficDummy.position.y=v.height+cabiny(cabinH);trafficDummy.scale.set(v.width*.82,cabinH,v.length*(v.bus?.82:.48));trafficDummy.updateMatrix();trafficCabinMesh.setMatrixAt(i,trafficDummy.matrix);
    for(let side=0;side<2;side++){
      const lateral=(side?1:-1)*v.width*.32;
      const forward=v.direction*v.length*.505;
      const lx=x+(v.axis==='z'?lateral:forward),lz=z+(v.axis==='z'?forward:-lateral);
      trafficDummy.position.set(lx,v.bus?1.25:.62,lz);trafficDummy.rotation.set(0,yaw,0);trafficDummy.scale.set(.22,.16,.08);trafficDummy.updateMatrix();trafficLightMesh.setMatrixAt(i*2+side,trafficDummy.matrix);
    }
    trafficDummy.position.set(x,v.height+(v.bus?2.43:1.03),z);trafficDummy.rotation.set(0,yaw,0);trafficDummy.scale.set(v.taxi?.72:0,v.taxi?.22:0,v.taxi?.38:0);trafficDummy.updateMatrix();taxiSignMesh.setMatrixAt(i,trafficDummy.matrix);
  }
  wheelMesh.instanceMatrix.needsUpdate=true;
  trafficBodyMesh.instanceMatrix.needsUpdate=true;trafficCabinMesh.instanceMatrix.needsUpdate=true;trafficLightMesh.instanceMatrix.needsUpdate=true;taxiSignMesh.instanceMatrix.needsUpdate=true;
  for(const p of pedestrians){
    p.travel+=p.direction*p.speed*dt;
    if(p.travel>CITY_EDGE)p.travel=-CITY_EDGE;if(p.travel<-CITY_EDGE)p.travel=CITY_EDGE;
    const curb=p.roadCenter+p.side*(ROAD/2+1.25);
    const offset=p.index*3;
    pedestrianPositions[offset]=p.axis==='x'?p.travel:curb;
    pedestrianPositions[offset+1]=1.18+Math.sin(now*7+p.phase)*.025;
    pedestrianPositions[offset+2]=p.axis==='z'?p.travel:curb;
  }
  pedestrianPositionAttribute.needsUpdate=true;
}

function cabiny(height){return height*.5+.28;}

let nightMode=true;
let nightBlend=1;
document.body.classList.add('nightMode');
const dayBackground=new THREE.Color(0x70b9e3),nightBackground=new THREE.Color(0x060b1f);
const dayFog=new THREE.Color(0xbcd8df),nightFog=new THREE.Color(0x160d2c);
const dayAmbientSky=new THREE.Color(0xf5fbff),nightAmbientSky=new THREE.Color(0x5b8cff);
const dayAmbientGround=new THREE.Color(0x594f42),nightAmbientGround=new THREE.Color(0x3d1828);
const daySun=new THREE.Color(0xfff2d0),nightMoon=new THREE.Color(0xdbe6ff);
const daySidewalk=new THREE.Color(0x8c8a80),nightSidewalk=new THREE.Color(0x3b3f47);

function toggleNightMode(){}

function updateDayNight(dt){
  const target=nightMode?1:0;
  nightBlend=THREE.MathUtils.damp(nightBlend,target,2.25,dt);
  skyMaterial.uniforms.nightMix.value=nightBlend;
  skyMaterial.uniforms.time.value=performance.now()*.001;
  scene.background.copy(dayBackground).lerp(nightBackground,nightBlend);
  scene.fog.color.copy(dayFog).lerp(nightFog,nightBlend);
  scene.fog.density=THREE.MathUtils.lerp(.0009,.00072,nightBlend);
  ambientLight.color.copy(dayAmbientSky).lerp(nightAmbientSky,nightBlend);
  ambientLight.groundColor.copy(dayAmbientGround).lerp(nightAmbientGround,nightBlend);
  ambientLight.intensity=THREE.MathUtils.lerp(2.55,.68,nightBlend);
  sun.color.copy(daySun).lerp(nightMoon,nightBlend);
  sun.intensity=THREE.MathUtils.lerp(2.15,.62,nightBlend);
  renderer.toneMappingExposure=THREE.MathUtils.lerp(1.08,.94,nightBlend);
  mats.sidewalk.color.copy(daySidewalk).lerp(nightSidewalk,nightBlend);
  mats.sidewalk.roughness=THREE.MathUtils.lerp(.92,.98,nightBlend);
  mats.road.roughness=THREE.MathUtils.lerp(.9,.28,nightBlend);
  mats.road.metalness=THREE.MathUtils.lerp(0,.35,nightBlend);
  heroRimLight.intensity=3.2*nightBlend;
  heroMagentaRim.intensity=2.4*nightBlend;
  if(!soundMuted&&nightMusic.src&&!nightMusic.paused){
    nightMusic.volume=.42*nightBlend;
  }
  streetlightMaterial.emissiveIntensity=THREE.MathUtils.lerp(.18,6.2,nightBlend);
  headlightMaterial.emissiveIntensity=THREE.MathUtils.lerp(.8,6.8,nightBlend);
  taxiSignMaterial.emissiveIntensity=THREE.MathUtils.lerp(.12,2.8,nightBlend);
  for(const material of buildingLightMaterials){
    material.visible=nightBlend>.02;
    material.transparent=true;
    material.depthWrite=false;
    material.opacity=nightBlend*.8;
  }
  warmWindowMaterial.emissiveIntensity=THREE.MathUtils.lerp(0,3.8,nightBlend);
  coolWindowMaterial.emissiveIntensity=THREE.MathUtils.lerp(0,4.5,nightBlend);
  for(const entry of nightBuildingMaterials)entry.material.emissiveIntensity=entry.intensity*nightBlend;
}

// Articulated red-and-blue web hero, designed to read clearly through the close FPV chase camera.
const hero = new THREE.Group();
const heroRimLight=new THREE.PointLight(0x00f0ff,0,14);
heroRimLight.position.set(0,1.6,-1.6);
hero.add(heroRimLight);
const heroMagentaRim=new THREE.PointLight(0xff2a85,0,12);
heroMagentaRim.position.set(1.2,1.1,1.4);
hero.add(heroMagentaRim);
const navy = new THREE.MeshStandardMaterial({color:0x12273e,roughness:.55});
const white = new THREE.MeshStandardMaterial({color:0xf2f5f8,roughness:.45});
const red = new THREE.MeshStandardMaterial({color:0xc71f2b,roughness:.48,metalness:.08});
const black = new THREE.MeshStandardMaterial({color:0x0b1014,roughness:.62});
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
const hips=joint(hero,0,-.65);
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

// Collision dimensions match the visible character, including the arms,
// head, and the full length of the legs.
const HERO_SCALE=1.8/(2.48+1.9);
hero.scale.setScalar(HERO_SCALE);
const HERO_RADIUS=.82*HERO_SCALE;
const HERO_FOOT_OFFSET=2.48*HERO_SCALE;
const HERO_HEAD_OFFSET=1.9*HERO_SCALE;

function streetSurfaceY(x,z){
  const gx=Math.round(x/CELL),gz=Math.round(z/CELL);
  const onBlock=Math.abs(gx)<=HALF_CITY && Math.abs(gz)<=HALF_CITY
    && Math.abs(x-gx*CELL)<=BLOCK/2 && Math.abs(z-gz*CELL)<=BLOCK/2;
  return onBlock?.42:.014;
}

const state={
  pos:new THREE.Vector3(CELL/2,88,35), vel:new THREE.Vector3(0,-2,-24),
  heading:Math.PI, grounded:false, started:false,
  rooftop:false, phase:0, zipTarget:null, launchWindow:0,
  wallNormal:new THREE.Vector3(), wallContact:false,
  coyote:0, jumpBuffer:0, boost:100, distance:0,
};
const keys=new Set();
const touchPointers = new Map();
function held(code){
  return keys.has(code) || touchPointers.has(code);
}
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
function headingRight(out=new THREE.Vector3()){ const f=headingForward(tmp3); return out.set(f.z,0,-f.x).normalize(); }

function attachWeb(which){
  const web=webs[which]; if(web.active) return;
  const f=headingForward(new THREE.Vector3());
  const side=headingRight(new THREE.Vector3()).multiplyScalar(which==='left'?-1:1);
  const velocityLead=state.vel.clone().multiplyScalar(.45);
  const desired=state.pos.clone().addScaledVector(f,60).addScaledVector(side,20).add(velocityLead).add(new THREE.Vector3(0,38,0));
  let best=null,bestScore=Infinity;

  // Prefer authored architectural attachment points. This makes webs visibly
  // connect to window bays, balcony rails, and entrances instead of arbitrary
  // points floating across a facade.
  const toAnchor=new THREE.Vector3();
  for(const anchor of nearbySwingAnchors(state.pos,205)){
    const distance=anchor.distanceTo(state.pos);
    if(distance<9||distance>180||anchor.y<state.pos.y-10)continue;
    toAnchor.copy(anchor).sub(state.pos);
    const ahead=toAnchor.dot(f);
    if(ahead<-12)continue;
    const sideFit=Math.abs(toAnchor.dot(side)-22);
    const heightGain=THREE.MathUtils.clamp(anchor.y-state.pos.y,0,60);
    const score=anchor.distanceTo(desired)+sideFit*.12-Math.max(0,ahead)*.06-heightGain*.14-14;
    if(score<bestScore){bestScore=score;best=anchor;}
  }
  const candidates=nearbyColliders(state.pos,state.pos,180);
  for(const b of candidates){
    const p=new THREE.Vector3(
      THREE.MathUtils.clamp(desired.x,b.minX,b.maxX),
      Math.min(b.top+.5,Math.max(state.pos.y+10,b.top*.88)),
      THREE.MathUtils.clamp(desired.z,b.minZ,b.maxZ)
    );
    const hd=p.distanceTo(state.pos);
    if(hd<12||hd>170||p.y<state.pos.y-8) continue;
    const ahead=p.clone().sub(state.pos).dot(headingForward(new THREE.Vector3()));
    if(ahead<4) continue;
    const score=p.distanceTo(desired)-Math.min(16,ahead*.08);
    if(score<bestScore){bestScore=score;best=p;}
  }
  // At rooftop height the strict forward search can briefly miss every facade.
  // Retry against the whole nearby skyline, then use a high offscreen anchor so a held key never feels dead.
  if(!best){
    for(const b of candidates){
      const p=new THREE.Vector3(
        THREE.MathUtils.clamp(desired.x,b.minX,b.maxX),
        Math.min(b.top+.5,Math.max(12,b.top*.92)),
        THREE.MathUtils.clamp(desired.z,b.minZ,b.maxZ)
      );
      const distance=p.distanceTo(state.pos);
      const ahead=p.clone().sub(state.pos).dot(f);
      if(distance<9||distance>180||ahead<-24) continue;
      const score=p.distanceTo(desired)+Math.max(0,-ahead)*2;
      if(score<bestScore){bestScore=score;best=p;}
    }
  }
  if(!best) best=state.pos.clone().addScaledVector(f,58).addScaledVector(side,24).add(new THREE.Vector3(0,42,0));
  web.anchor.copy(best);
  // Start almost at the current distance so attachment catches smoothly
  // instead of snapping twelve percent of the rope length in one frame.
  web.rope=Math.max(11,state.pos.distanceTo(best)*.97);
  web.age=0; web.active=true; web.line.visible=true;
  playWebShot(which);
  (which==='left'?leftWebBtn:rightWebBtn).classList.add('active');
  state.vel.addScaledVector(headingForward(new THREE.Vector3()),3.8);
  state.vel.y+=.8;
}
function detachWeb(which){
  const w=webs[which];
  (which==='left'?leftWebBtn:rightWebBtn).classList.remove('active');
  if(!w.active)return;
  playWebRelease(which);
  w.active=false; w.line.visible=false; state.vel.multiplyScalar(1.018);
}
function updateWebLine(web,wrist,dt){
  if(!web.active)return;
  web.age+=dt;
  const hand=wrist.getWorldPosition(tmp);
  const positions=web.line.geometry.attributes.position;
  const slack=Math.min(4,Math.max(0,web.rope-hand.distanceTo(web.anchor))*.25);
  const reach=Math.min(1,web.age/.09);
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
function webPhysics(web,dt,constraintScale=1){
  if(!web.active)return;
  const radial=tmp.copy(state.pos).sub(web.anchor); const dist=radial.length(); if(dist<.001)return; radial.divideScalar(dist);
  // Crisp pendulum constraint: cancel outward radial velocity and smoothly
  // project position onto the rope sphere so momentum flows along the arc.
  if(dist>web.rope){
    const excess=dist-web.rope;
    const outward=state.vel.dot(radial);
    if(outward>0){
      state.vel.addScaledVector(radial,-outward*.96*constraintScale);
    }
    state.pos.addScaledVector(radial,-Math.min(excess,excess*.48*constraintScale));
  }
  // Swing assistance acts along the rope tangent, so holding Up adds a clean
  // arc instead of fighting the constraint and producing a stutter.
  if(held('ArrowUp')){
    const tangent=headingForward(tmp2);
    tangent.addScaledVector(radial,-tangent.dot(radial));
    if(tangent.lengthSq()>.001){
      tangent.normalize();
      const assist=state.vel.length()<22?22:14;
      state.vel.addScaledVector(tangent,assist*dt);
    }
  }
}

function applySwingSafetyAssist(dt){
  if(!webs.left.active&&!webs.right.active)return;
  const predicted=state.pos.clone().addScaledVector(state.vel,.34);
  let earliest=null;
  for(const building of nearbyColliders(state.pos,predicted,HERO_RADIUS+3)){
    const bodyBottom=Math.min(state.pos.y,predicted.y)-HERO_FOOT_OFFSET;
    const bodyTop=Math.max(state.pos.y,predicted.y)+HERO_HEAD_OFFSET;
    if(bodyTop<=(building.bottom??0)||bodyBottom>=building.top)continue;
    const hit=sweptWallHit(state.pos,predicted,building);
    if(hit&&(!earliest||hit.time<earliest.time))earliest=hit;
  }
  if(!earliest)return;
  const normal=new THREE.Vector3(earliest.nx,0,earliest.nz);
  const inward=state.vel.dot(normal);
  if(inward<0){
    const urgency=1-earliest.time;
    state.vel.addScaledVector(normal,-inward*(4.5+urgency*7.5)*dt);
    state.vel.y+=THREE.MathUtils.lerp(4,11,urgency)*dt;
  }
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
    return;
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
    state.pos.x=previousPos.x+dx*firstHit.time+firstHit.nx*.015;
    state.pos.z=previousPos.z+dz*firstHit.time+firstHit.nz*.015;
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
      const swinging=webs.left.active||webs.right.active;
      state.vel.addScaledVector(state.wallNormal,-inward*(swinging?1.09:1));
      if(swinging){
        state.vel.y=Math.max(state.vel.y,1.8);
        state.vel.addScaledVector(headingForward(new THREE.Vector3()),1.4);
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
      if(ray.intersectBox(box,intersection) && intersection.distanceTo(state.pos)<distance){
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
  webs.left.line.visible=true;
  playWebShot('left');
}
function endZip(){
  if(!state.zipTarget)return;
  state.zipTarget=null;
  detachWeb('left');
}
function reset(){
  endZip();state.launchWindow=0;state.wallContact=false;state.jumpBuffer=0;
  state.pos.set(CELL/2,88,35);state.heading=Math.PI;state.grounded=false;state.rooftop=false;state.boost=100;state.distance=0;
  detachWeb('left');detachWeb('right');
  state.vel.set(0,-2,-24);
  state.coyote=0;
  alignSpawnCamera();
}
function queueJump(){ state.jumpBuffer=.14; }
function doJump(){
  if(state.launchWindow>0){
    state.launchWindow=0;state.grounded=false;
    state.vel.copy(headingForward(tmp2)).multiplyScalar(38);state.vel.y=18;
    playJump();return;
  }
  if(state.grounded||state.coyote>0){ state.vel.y=12.5; state.grounded=false; state.coyote=0; playJump(); }
  else if(state.wallContact){ state.vel.addScaledVector(state.wallNormal,9); state.vel.y=Math.max(state.vel.y,11); playJump(); }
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
    if(e.code==='KeyR')reset();
    if(e.code==='KeyM')toggleSound();
  }
  keys.add(e.code);
});
addEventListener('keyup',e=>{
  keys.delete(e.code);
  releaseWeb(e.code);
});

const cameraRay=new THREE.Ray();
const cameraObstacle=new THREE.Box3();
const swingTargetMarker=new THREE.Group();
swingTargetMarker.add(
  new THREE.Mesh(new THREE.RingGeometry(.65,.92,24),new THREE.MeshBasicMaterial({color:0x5ceeff,side:THREE.DoubleSide,transparent:true,opacity:.88,depthTest:false})),
  new THREE.Mesh(new THREE.CircleGeometry(.22,16),new THREE.MeshBasicMaterial({color:0xffffff,side:THREE.DoubleSide,transparent:true,opacity:.92,depthTest:false}))
);
swingTargetMarker.visible=false;
swingTargetMarker.renderOrder=999;
scene.add(swingTargetMarker);

const cameraHit=new THREE.Vector3();
const camLookSmoothed=new THREE.Vector3();
let camDistSmoothed=8;
function keepCameraOutsideBuildings(dt){
  cameraRay.origin.copy(state.pos);
  cameraRay.direction.subVectors(camera.position,state.pos);
  const targetDist=cameraRay.direction.length();
  if(targetDist<.001)return;
  cameraRay.direction.divideScalar(targetDist);
  let clampedDist=targetDist;
  for(const b of nearbyColliders(state.pos,camera.position,.75)){
    cameraObstacle.min.set(b.minX-.65,b.bottom-.4,b.minZ-.65);
    cameraObstacle.max.set(b.maxX+.65,b.top+.4,b.maxZ+.65);
    if(cameraRay.intersectBox(cameraObstacle,cameraHit)){
      clampedDist=Math.min(clampedDist,Math.max(.85,cameraHit.distanceTo(state.pos)-.45));
    }
  }
  const dampRate=clampedDist<camDistSmoothed?18:7;
  camDistSmoothed=THREE.MathUtils.damp(camDistSmoothed,clampedDist,dampRate,dt);
  cameraRay.at(Math.min(targetDist,camDistSmoothed),camera.position);
}
function alignSpawnCamera(){
  hero.position.copy(state.pos);
  hero.rotation.set(0,state.heading,0);
  const forward=headingForward(tmp);
  camera.position.copy(state.pos).addScaledVector(forward,-8);
  camera.position.y+=2.25;
  camera.lookAt(tmp2.copy(state.pos).addScaledVector(forward,8));
}
startBtn.addEventListener('click',()=>{
  initAudio();
  alignSpawnCamera();
  state.started=true;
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
  if(code === 'KeyZ') detachWeb('left');
  if(code === 'KeyX') detachWeb('right');
}

addEventListener('blur', () => {
  endZip();
  keys.clear();
  touchPointers.clear();
  state.jumpBuffer = 0;
  document.querySelectorAll('[data-control].active').forEach(button => button.classList.remove('active'));
  releaseWeb('KeyZ');
  releaseWeb('KeyX');
});

const clock=new THREE.Clock();
function update(dt){
  if(!state.started)return;
  dt=Math.min(dt,1/30);
  // Keep the high-resolution shadow volume centered on the player as they
  // travel across the large city, while preserving a constant sun direction.

  // Quantize the moving shadow volume to its texel grid to reduce shimmer.
  const texel=300/sun.shadow.mapSize.x;
  sun.target.position.copy(state.pos).divideScalar(texel).round().multiplyScalar(texel);
  sun.position.copy(sun.target.position).add(sunOffset);
  sun.target.updateMatrixWorld();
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
  if(held('ArrowUp')){
    const accel=state.grounded?38:(swinging?19:14);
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

  state.vel.y-=(swinging?20.5:21.5)*dt;
  state.vel.multiplyScalar(Math.pow(state.grounded?.985:.9982,dt*60));

  const previousPos=state.pos.clone();
  const wasGrounded=state.grounded;
  const wasWallContact=state.wallContact;
  const impactSpeed=Math.max(0,-state.vel.y);
  const impactHorizontal=horizontalSpeed;
  const constraintScale=webs.left.active&&webs.right.active?.72:1;
  if(!state.zipTarget)webPhysics(webs.left,dt,constraintScale);
  webPhysics(webs.right,dt,constraintScale);
  state.launchWindow=Math.max(0,state.launchWindow-dt);
  if(state.zipTarget){
    const delta=tmp.copy(state.zipTarget).sub(state.pos);
    state.vel.copy(delta).clampLength(0,55*dt).divideScalar(dt);
  }else applySwingSafetyAssist(dt);
  state.pos.addScaledVector(state.vel,dt);
  state.grounded=false;
  collideBuildings(previousPos);
  if(state.zipTarget){
    if(state.pos.distanceToSquared(state.zipTarget)<1){
      endZip();state.launchWindow=.42;state.vel.multiplyScalar(.22);
    }else if(state.wallContact||state.grounded)endZip();
  }
  const buildingContact=state.wallContact;
  collideTraffic();

  const standingY=streetSurfaceY(state.pos.x,state.pos.z)+HERO_FOOT_OFFSET;
  if(state.pos.y<=standingY){state.pos.y=standingY;if(state.vel.y<0)state.vel.y=0;state.grounded=true;state.rooftop=false;}
  if(!wasGrounded&&state.grounded)playLanding(impactSpeed);
  else if(!wasWallContact&&state.wallContact&&impactHorizontal>12)playWallImpact(impactHorizontal);
  if(state.jumpBuffer>0&&(state.launchWindow>0||state.grounded||state.coyote>0||state.wallContact||swinging)){doJump();state.jumpBuffer=0;}

  // Wall-running: keep forward momentum and reduce gravity while steering along a facade.
  if(buildingContact && !swinging && held('ArrowUp') && !state.grounded && state.vel.dot(state.wallNormal)<1 && headingForward(tmp3).dot(state.wallNormal)<-.45){
    state.vel.y=Math.max(state.vel.y,5.5);
    state.vel.addScaledVector(state.wallNormal,-2);
  }else if(state.wallContact&&!state.grounded&&held('ArrowUp')&&horizontalSpeed>8){
    state.vel.y=Math.max(state.vel.y,-2.2);
    state.vel.addScaledVector(f,5*dt);
  }

  const maxH=state.grounded?24:68;
  const hvec=tmp.set(state.vel.x,0,state.vel.z); if(hvec.length()>maxH){hvec.setLength(maxH);state.vel.x=hvec.x;state.vel.z=hvec.z;}

  state.distance+=horizontalSpeed*dt;
  if(state.pos.y<-35||Math.abs(state.pos.x)>CITY_EDGE+10||Math.abs(state.pos.z)>CITY_EDGE+10)reset();

  hero.position.copy(state.pos);
  const travelYaw=horizontalSpeed>2?Math.atan2(state.vel.x,state.vel.z):state.heading;
  const yawDelta=travelYaw-hero.rotation.y;
  hero.rotation.y+=Math.atan2(Math.sin(yawDelta),Math.cos(yawDelta))*(1-Math.exp(-8*dt));
  hero.rotation.z=THREE.MathUtils.damp(hero.rotation.z,-steer*.22-state.vel.x*.004,6,dt);
  hero.rotation.x=THREE.MathUtils.damp(hero.rotation.x,THREE.MathUtils.clamp(state.vel.y*.012,-.45,.35),5,dt);

  const climbing=buildingContact && held('ArrowUp') && !swinging && state.vel.y>0;
  state.phase+=dt*(climbing?6:Math.min(15,horizontalSpeed*.8));
  for(let i=0;i<2;i++){
    const side=i===0?-1:1;
    const stride=Math.sin(state.phase)*side*(climbing?1:Math.min(1,horizontalSpeed/6));
    const tether=i===0?webs.left:webs.right;
    const arm=arms[i],leg=legs[i];
    const gait=state.grounded||climbing;
    arm.upper.rotation.z=THREE.MathUtils.damp(arm.upper.rotation.z,side*(tether.active?2.65:.13),10,dt);
    arm.upper.rotation.x=climbing?-2.4+stride*.55:gait?stride*.7:-.32;
    arm.lower.rotation.x=tether.active?-.14:-.48-Math.max(0,stride)*.42;
    leg.upper.rotation.x=gait?-stride*.72:(i===0?-.52:.22);
    leg.lower.rotation.x=.18+Math.max(0,gait?stride:-side)*.84;
    leg.end.rotation.x=-leg.lower.rotation.x*.38;
    updateWebLine(tether,arm.end,dt);
  }
  spine.rotation.y=Math.sin(state.phase)*.09*(state.grounded?1:0);
  neck.rotation.y=-spine.rotation.y*.6;
  const speed=state.vel.length();
  skyMaterial.uniforms.flightSpeed.value=nightBlend*THREE.MathUtils.clamp((speed-18)/52,0,1);
  updateAudio(speed,swinging,dt);
  const desiredFov=THREE.MathUtils.clamp(78+speed*.48,78,112);
  camera.fov=THREE.MathUtils.damp(camera.fov,desiredFov,3.8,dt);camera.updateProjectionMatrix();

  // Stable chase camera locked behind the hero. Keeping the view aligned with
  // heading avoids the orbiting/360-degree effect caused by velocity drift.
  const camForward=headingForward(new THREE.Vector3());
  const speedRatio=THREE.MathUtils.clamp((speed-18)/56,0,1);
  const camPos=state.pos.clone().addScaledVector(camForward,-(7.4+Math.min(2.6,speed*.028))).add(new THREE.Vector3(0,2.25+Math.min(.9,Math.max(0,state.vel.y)*.016),0));
  if(speedRatio>.2){
    const shake=.025*speedRatio;
    camPos.x+=Math.sin(performance.now()*.021)*shake;
    camPos.y+=Math.cos(performance.now()*.027)*shake;
  }
  const horizAlpha=1-Math.exp(-7.8*dt);
  const vertAlpha=1-Math.exp(-4.6*dt);
  camera.position.x=THREE.MathUtils.lerp(camera.position.x,camPos.x,horizAlpha);
  camera.position.z=THREE.MathUtils.lerp(camera.position.z,camPos.z,horizAlpha);
  camera.position.y=THREE.MathUtils.lerp(camera.position.y,camPos.y,vertAlpha);
  keepCameraOutsideBuildings(dt);
  const look=state.pos.clone().add(new THREE.Vector3(0,.65,0)).addScaledVector(camForward,7.5+speed*.055).add(state.vel.clone().multiplyScalar(.105));
  if(camLookSmoothed.lengthSq()===0)camLookSmoothed.copy(look);
  camLookSmoothed.lerp(look,1-Math.exp(-10.5*dt));
  camera.lookAt(camLookSmoothed);
  speedFrame.style.opacity=String(THREE.MathUtils.clamp((speed-24)/42,0,.48));
  speedFrame.style.transform=`scale(${1.12+speedRatio*.16})`;

  const previewAnchor=(!state.grounded&&!swinging)?(bestAnchor(-1)||bestAnchor(1)):null;
  if(previewAnchor){
    swingTargetMarker.visible=true;
    swingTargetMarker.position.copy(previewAnchor);
    swingTargetMarker.lookAt(camera.position);
    const pulse=1+Math.sin(performance.now()*.008)*.12;
    swingTargetMarker.scale.setScalar(pulse);
  }else{
    swingTargetMarker.visible=false;
  }

  speedEl.textContent=`${Math.round(speed*3.6)} km/h`;
  const movementStatus=state.zipTarget?'WEB ZIP':state.launchWindow>0?'JUMP TO LAUNCH':climbing?'WALL CLIMB':swinging?'WEB ATTACHED':state.wallContact?'WALL RUN':state.rooftop?'ROOFTOP':state.grounded?'GROUND':'AIR';
  statusEl.textContent=`${nightMode?'NIGHT · ':''}${movementStatus}`;
}
const PHYSICS_DT=1/90;
let physicsAccumulator=0;
function animate(){
  requestAnimationFrame(animate);
  const frameDt=Math.min(clock.getDelta(),.05);
  if(!state.started)return;
  updateDayNight(frameDt);
  updateCityLife(frameDt);
  physicsAccumulator=Math.min(physicsAccumulator+frameDt,PHYSICS_DT*6);
  while(physicsAccumulator>=PHYSICS_DT){
    update(PHYSICS_DT);
    physicsAccumulator-=PHYSICS_DT;
  }
  composer.render();
}
animate();
addEventListener('resize',()=>{
  camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();
  renderer.setSize(innerWidth,innerHeight);composer.setSize(innerWidth,innerHeight);
});
