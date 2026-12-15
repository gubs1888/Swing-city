import { Reflector } from 'three/addons/objects/Reflector.js';
import { noiseGLSL } from './atmosphere.js';
import * as THREE from 'three';

export const BRIDGES=[-270,270];
export const SOUTH_BANK=-840, NORTH_BANK=-1200, DISTRICT_END=-1470;
const RAMP=60, DECK=16, HALF_WIDTH=11.5;
export function onRiver(z){return z<SOUTH_BANK && z>NORTH_BANK;}
export function bridgeHeight(x,z){
  if(!onRiver(z)||!BRIDGES.some(center=>Math.abs(x-center)<=HALF_WIDTH))return null;
  return DECK*Math.min(1,(SOUTH_BANK-z)/RAMP,(z-NORTH_BANK)/RAMP);
}

function riverSurface(uniforms){
  const water=new Reflector(new THREE.PlaneGeometry(4800,4800),{
    textureWidth:640,textureHeight:360,clipBias:.002,multisample:0
  });
  water.position.y=-2;
  water.rotation.x=-Math.PI/2;
  const mat=water.material;
  mat.uniforms.time=uniforms.time;
  mat.uniforms.nightMix=uniforms.nightMix;
  mat.uniforms.strength={value:0};
  mat.vertexShader=`
    uniform mat4 textureMatrix;
    varying vec4 reflected;
    varying vec3 pos;
    void main(){
      reflected=textureMatrix*vec4(position,1.);
      pos=(modelMatrix*vec4(position,1.)).xyz;
      gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
    }`;
  mat.fragmentShader=`
    uniform sampler2D tDiffuse;
    uniform float time,nightMix,strength;
    varying vec4 reflected;
    varying vec3 pos;
    ${noiseGLSL}
    void main(){
      vec3 dir=normalize(pos-cameraPosition);
      vec2 p=pos.xz*vec2(.24,1.36);
      float wave=layers(p+vec2(time*.37,time*.46))-.5;
      float ripple=noise2(p*2.7-time*.64)-.5;
      vec2 offset=vec2(.012*ripple,.045*wave+.011*ripple);
      vec3 dusk=vec3(.13,.125,.226)+wave*.066;
      vec3 water=mix(dusk,vec3(.013,.026,.067),nightMix);
      if(strength>0.){
        vec2 uv=clamp(reflected.xy/reflected.w+offset,.002,.998);
        vec3 mirror=texture2D(tDiffuse,uv).rgb;
        water=mix(water,mirror*vec3(.74,.73,.92),strength*.64);
      }
      float align=max(0.,dot(normalize(dir.xz),normalize(sunDir.xz)));
      float path=pow(align,56.)*(1.-smoothstep(.45,1.,-dir.y));
      float glint=smoothstep(.49,.97,align)*smoothstep(.2,.64,wave+ripple);
      water+=mix(vec3(.83,.356,.155),vec3(.043,.093,.21),nightMix)
        *(path*(.67+wave*1.4)+glint*.85);
      gl_FragColor=vec4(water,1.);
    }`;
  // Reflection is drawn only near the river and only on higher presets.
  // Skip the normals pass and keep lower presets on procedural water.
  const renderMirror=water.onBeforeRender;
  water.onBeforeRender=function(renderer,scene,camera,...args){
    if(scene.overrideMaterial)return;
    const z=camera.position.z;
    const inland=Math.max(0,z-SOUTH_BANK,NORTH_BANK-z);
    const strength=renderer.shadowMap.enabled?1-THREE.MathUtils.smoothstep(inland,55,235):0;
    mat.uniforms.strength.value=strength;
    if(strength>0)renderMirror.call(this,renderer,scene,camera,...args);
  };
  return water;
}

export function addWaterfront(world,uniforms,seeded,colliders,skyline){
  world.add(riverSurface(uniforms));

  const pieces=[];
  const dummy=new THREE.Object3D();
  function block(x,y,z,w,h,d,color,angle=0){
    dummy.position.set(x,y,z);
    dummy.rotation.x=angle;
    dummy.scale.set(w,h,d);
    dummy.updateMatrix();
    pieces.push([dummy.matrix.clone(),color]);
  }
  for(let i=-22;i<=22;i++){
    for(let j=0;j<4;j++){
      const x=i*57+seeded(i,j)*20,z=-1530-j*62;
      const h=35+170*seeded(i,j,2)**2;
      if(skyline){
        const tint=new THREE.Color(.43,.4,.49);
        skyline.mass(x,z,37,42,0,h,tint);
        skyline.mass(x,z,22,28,h,14,tint);
      }
    }
  }
  block(0,-3,-1620,2650,6,300,0x47476e);
  function solid(x,y,z,w,h,d,color){
    block(x,y,z,w,h,d,color);
    colliders.push({minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2,bottom:y-h/2,top:y+h/2});
  }
  const steel=0x84778a;
  for(const z of [NORTH_BANK,SOUTH_BANK]){
    block(0,-1,z,1700,2,1,0x686077);
    for(let x=-800;x<800;x+=16){
      if(BRIDGES.some(center=>Math.abs(x-center)<15))continue;
      block(x,1.4,z,.22,2.8,.22,0x473d4d);
      block(x,2.83,z,.7,.4,.68,0xffcd85);
    }
  }
  for(const x of BRIDGES){
    const span=SOUTH_BANK-NORTH_BANK-2*RAMP;
    solid(x,DECK-1,-1020,HALF_WIDTH*2,2,span,steel);
    for(const sign of [-1,1]){
      const bank=sign===1?SOUTH_BANK:NORTH_BANK;
      const angle=sign*Math.atan2(DECK,RAMP);
      // Put the upper surface of each approach exactly on the walkable slope.
      block(x,DECK/2-Math.cos(angle),bank-sign*RAMP/2-Math.sin(angle),
        HALF_WIDTH*2,2,Math.hypot(RAMP,DECK),steel,angle);
      for(const side of [-1,1]){
        block(x+side*11,DECK/2+.5,bank-sign*RAMP/2,.32,1,Math.hypot(RAMP,DECK),0x434257,angle);
        block(x+side*7.75,DECK/2+.04,bank-sign*RAMP/2,.18,.08,Math.hypot(RAMP,DECK),0xf2cea6,angle);
      }
      for(let offset=5;offset<RAMP;offset+=10){
        block(x,offset*DECK/RAMP+.04,bank-sign*offset,.18,.08,4,0xffda9c,angle);
      }
    }
    for(const side of [-1,1]){
      block(x+side*7.75,16.04,-1020,.18,.08,span,0xf2cea6);
      block(x+side*11,16.55,-1020,.32,1.1,span,0x434257);
    }
    for(let z=-905;z>-1140;z-=10)block(x,16.04,z,.18,.08,4,0xffda9c);
    for(const z of [-925,-1115]){
      // Faceted stone arches and caps around the structural piers.
      for(const side of [-10,10]){
        for(const y of [13,41,51,73,82]){
          block(x+side,y,z,5.5,1,8.25,0xb19c97);
          block(x+side,y-.85,z,4.7,.46,7.65,0x534861);
        }
        for(const face of [-1,1]){
          for(let n=-1;n<=1;n++){
            block(x+side+n*1.46,48,z+face*3.59,.21,63,.3,0xd2b59b);
          }
        }
        block(x+side,84,z,3.4,2.2,6.1,0x765968);
        block(x+side,85.4,z,1.62,.6,3.8,0xffaf64);
      }
      for(let i=0;i<16;i++){
        const angle=Math.PI*(i+.5)/16;
        block(x+8.65*Math.cos(angle),37+8.65*Math.sin(angle),z,2.5,1.86,6.2,0xbba696,angle);
      }
      for(const side of [-10,10])solid(x+side,39,z,5.5,88,8.25,steel);
      for(const y of [49,76])solid(x,y,z,18,5,7,steel);
    }
    for(const side of [-10,10]){
      const height=z=>23+56*((z+1020)/95)**2;
      for(let z=-1115;z<-925;z+=10){
        const a=height(z),b=height(z+10);
        block(x+side,(a+b)/2,z+5,1,1,Math.hypot(10,b-a),steel,-Math.atan2(b-a,10));
        solid(x+side,(16+a)/2,z,.46,a-16,.46,steel);
        block(x+side,17,z,1,1,1,0xffc479);
      }
      for(const sign of [-1,1]){
        block(x+side,49,-1020+sign*142.5,1,1,114,steel,sign*Math.atan2(62,95));
      }
    }
  }
  const mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(),new THREE.MeshStandardMaterial(),pieces.length);
  pieces.forEach(([matrix,color],i)=>{
    mesh.setMatrixAt(i,matrix);
    mesh.setColorAt(i,new THREE.Color(color));
  });
  mesh.receiveShadow=true;
  world.add(mesh);
}
