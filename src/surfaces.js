import * as THREE from 'three';
import { surface, tile, rect, textureGrain } from './architecture.js';

// Generate one weathered membrane per building tier, including the dark
// flashing at the base of the parapet and the access panels at its edges.
export function roofFinish(random){
  const ctx=surface(512);
  rect(ctx,'#656878',0,0,512,512);
  for(let y=0;y<512;y+=64){
    for(let x=0;x<512;x+=32){
      const shade=95+random(x,y)*34;
      rect(ctx,'rgb('+[shade,shade,shade+12].join(',')+')',x,y,31.3,63.3);
    }
  }
  for(let i=0;i<72;i++){
    const x=random(i,7)*512,y=random(i,12)*512;
    const spot=ctx.createRadialGradient(x,y,0,x,y,65);
    spot.addColorStop(0,'#16142a39');spot.addColorStop(1,'#16142a00');
    rect(ctx,spot,x-65,y-65,130,130);
  }
  for(let i=0;i<4;i++){
    const boundary=ctx.createLinearGradient(0,0,0,40);
    boundary.addColorStop(0,'#080921cc');boundary.addColorStop(1,'#20142400');
    rect(ctx,boundary,0,0,512,40);
    rect(ctx,'#bcb2ae',0,0,512,4);
    rect(ctx,'#363345',0,5,512,2);
    const x=40+random(i,97)*230;
    for(let k=0;k<2;k++){
      rect(ctx,'#313444',x,24+k*4,105,4);
      rect(ctx,'#a09da7',x,24+k*4,105,1.5);
    }
    for(let j=0;j<=3;j++){
      rect(ctx,'#343747',x+106+j*13,21,12,18);
      rect(ctx,'#c5bcad',x+107+j*13,22,10,16);
      for(let t=0;t<4;t++)rect(ctx,'#565465',x+108+j*13,24+t*3,8,2);
    }
    ctx.translate(512,0);ctx.rotate(Math.PI*.5);
  }
  textureGrain(ctx,36);
  const map=tile(ctx);
  return new THREE.MeshStandardMaterial({map,roughness:.81,bumpMap:map,bumpScale:.04});
}

function asphaltMap(random){
  const ctx=surface(1024);
  ctx.translate(512,512);
  const base='#585965';
  rect(ctx,base,-512,-512,1024,1024);
  for(let i=0;i<2700;i++){
    const x=random(i,23)*1024-512,y=random(i,26)*1024-512;
    const w=4+random(i,25)*86;
    rect(ctx,i%3?'#24223309':'#d7cebf09',x,y,w,w*.48);
  }
  // This tile spans one intersection and its four adjacent half streets.
  for(let i=0;i<4;i++){
    for(const x of [-112,-60,-32,32,60,112]){
      const trace=ctx.createLinearGradient(x-15,0,x+15,0);
      trace.addColorStop(0,'#17142200');trace.addColorStop(.5,'#17142246');trace.addColorStop(1,'#17142200');
      rect(ctx,trace,x-15,110,30,402);
    }
    for(const x of [-122,122]){
      rect(ctx,'#282632aa',x-5,122,10,396);
      rect(ctx,'#c2bda4',x,135,1.8,377);
    }
    // Painted crossings, lane dividers and stop lines.
    for(let x=-101;x<112;x+=19)rect(ctx,'#c4c1b9',x,139,10.5,46);
    rect(ctx,'#d8d0bb',5,201,106,4);
    for(let y=202;y<512;y+=77){
      for(const x of [-86,85])rect(ctx,'#e3dacc',x,y,2,34);
    }
    for(const x of [-3,1])rect(ctx,'#d19c54',x,201,2,312);
    for(let j=0;j<3;j++){
      rect(ctx,'#2c2a38',116,220+j*131,9,22);
      for(let y=0;y<20;y+=3)rect(ctx,'#76727a',117,221+y+j*131,8,1);
    }
    ctx.beginPath();ctx.arc(21,303,7,0,Math.PI*2);ctx.fillStyle='#2a2b33';ctx.fill();
    ctx.strokeStyle='#9f948d';ctx.lineWidth=1;ctx.stroke();
    ctx.rotate(Math.PI/2);
  }
  textureGrain(ctx,55);
  return tile(ctx);
}

export function streetMaterials(random,night){
  const road=new THREE.MeshStandardMaterial({map:asphaltMap(random),roughness:.66});
  road.onBeforeCompile=shader=>{
    shader.uniforms.dusk=night;
    shader.vertexShader='varying vec3 street;\n'+shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      street=(modelMatrix*vec4(position,1.)).xyz;
      vMapUv=street.xz/60.;
    `);
    shader.fragmentShader='varying vec3 street; uniform float dusk;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec2 block=mod(street.xz+30.,60.)-30.;
      float curb=max(abs(block.x),abs(block.y));
      float lamp=min(length(block-21.),length(block+21.));
      float pool=exp(-lamp*.23);
      float crossRoad=smoothstep(21.,30.,min(abs(block.x),abs(block.y)));
      vec3 eye=normalize(cameraPosition-street);
      float sheen=pow(1.-max(0.,eye.y),3.);
      float grit=texture2D(map,vMapUv*4.).r;
      vec3 bounced=mix(vec3(.126,.125,.23),vec3(.032,.06,.15),dusk);
      outgoingLight+=diffuseColor.rgb*vec3(.19,.24,.41);
      outgoingLight+=bounced*(.45+crossRoad)*(.36+grit*2.)*sheen;
      outgoingLight+=vec3(1.,.46,.18)*pool*(.18+grit+.3*dusk);
      outgoingLight*=.56+.44*smoothstep(22.3,25.,curb);
      #include <opaque_fragment>`);
  };
  const ctx=surface(512);
  rect(ctx,'#8a8682',0,0,512,512);
  for(let i=0;i<512;i+=16){
    rect(ctx,'#615e5d',i,0,1,512);
    rect(ctx,'#605859',0,i,512,1);
  }
  for(let i=0;i<4;i++){
    rect(ctx,'#b7afa5',0,0,512,4);
    for(let j=0;j<512;j+=24)rect(ctx,'#524d4b',j,0,1,5);
    const falloff=ctx.createLinearGradient(0,0,0,32);
    falloff.addColorStop(0,'#0c0c2e00');falloff.addColorStop(1,'#0c0c2ea0');
    rect(ctx,falloff,0,4,512,36);
    ctx.translate(512,0);ctx.rotate(Math.PI/2);
  }
  textureGrain(ctx,44);
  const sidewalk=new THREE.MeshStandardMaterial({map:tile(ctx),roughness:.88,emissive:0x1e1b26});
  return {road,sidewalk};
}

// A contact shadow stays legible below the feet even on devices without
// a shadow map. Its soft edge also hides the seams between deck sections.
export function footShadow(){
  const ctx=surface(128);
  const g=ctx.createRadialGradient(64,64,4,64,64,64);
  g.addColorStop(0,'#0e0a19ef');g.addColorStop(.45,'#0e0a199a');g.addColorStop(1,'#0e0a1900');
  rect(ctx,g,0,0,128,128);
  const shadow=new THREE.Mesh(new THREE.PlaneGeometry(1.17,.72),
    new THREE.MeshBasicMaterial({map:tile(ctx),transparent:true,depthWrite:false}));
  shadow.rotation.x=-Math.PI/2;
  return shadow;
}
