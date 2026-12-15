import * as THREE from 'three';
import { rect, surface, textureGrain, tile } from './architecture.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const launchPoint={x:15,z:-18.7,radius:1.48};
function metalDeck(){
  const ctx=surface();
  const plate=ctx.createRadialGradient(512,512,60,512,512,510);
  plate.addColorStop(0,'#535667');plate.addColorStop(.52,'#232940');
  plate.addColorStop(.84,'#8c7370');plate.addColorStop(1,'#343449');
  rect(ctx,plate,0,0,1024,1024);
  ctx.translate(512,512);
  function circle(x,y,r,color,width){
    ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);
    ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke();
  }
  for(let i=0;i<8;i++){
    rect(ctx,'#161d2d',-192,-469,384,31);
    for(let x=-158;x<=158;x+=9)rect(ctx,'#786764',x,-465,4,21);
    rect(ctx,'#131928',-191,-432,382,6);
    rect(ctx,'#f0b677',-175,-429,350,3);
    rect(ctx,'#2e3041',-14,-417,28,170);
    rect(ctx,'#e09251',-6,-417,12,135);
    for(const x of [-87,87]){
      rect(ctx,'#191b2a',x-18,-413,36,42);
      rect(ctx,'#c6a288',x-13,-408,26,32);
      circle(x,-391,7,'#302e39',6);
    }
    ctx.save();ctx.rotate(Math.PI/8);
    rect(ctx,'#211d2a',-10,-505,20,275);
    rect(ctx,'#ad7961',-6,-499,12,251);
    for(let y=-478;y< -275;y+=60)circle(0,y,5,'#151824',6);
    ctx.restore();
    ctx.rotate(Math.PI/4);
  }
  for(const [r,c,w] of [[245,'#121b29',25],[245,'#ce9a72',9],[220,'#d4b998',3],[206,'#0f1722',12],[190,'#e6c6a2',3]]){
    circle(0,0,r,c,w);
  }
  for(let i=0;i<64;i++){
    rect(ctx,'#cec2ae',-2,-224,4,8);
    ctx.rotate(Math.PI/32);
  }
  textureGrain(ctx,40);
  return tile(ctx);
}

// The playable surface sits on a stepped rooftop beacon. Group static
// metalwork by finish so the rail lights and ribs cost one draw each.
export function addBeacon(world,colliders,top,bottom){
  const {x,z,radius}=launchPoint;
  const tower=new THREE.Group();
  tower.position.set(x,top,z);
  world.add(tower);
  const steel=new THREE.MeshStandardMaterial({color:0x526077,roughness:.48,metalness:.21,emissive:0x151529});
  const copper=new THREE.MeshStandardMaterial({color:0xc67842,roughness:.37,emissive:0x47211d});
  const strip=new THREE.MeshBasicMaterial({color:new THREE.Color(2.45,.66,.17)});
  const dark=new THREE.MeshStandardMaterial({color:0x232337,roughness:.72});
  const batches=new Map();
  function piece(g,m){
    if(!batches.has(m))batches.set(m,[]);
    batches.get(m).push(g);
  }
  const drum=(r,height,y,mat)=>piece(new THREE.CylinderGeometry(r,r,height,8).translate(0,y,0),mat);
  const depth=top-bottom;
  drum(1.1,depth,-depth/2,dark);
  for(let i=0;i<8;i++){
    const angle=i*Math.PI/4+Math.PI/8;
    for(let j=-4;j<=4;j++){
      piece(new THREE.BoxGeometry(.047,depth-.3,.05).translate(j*.094,-depth/2,1.029).rotateY(angle),steel);
    }
    for(let y=-.36;y> -depth;y-=3){
      piece(new THREE.BoxGeometry(.78,.31,.062).translate(0,y,1.076).rotateY(angle),strip);
    }
    piece(new THREE.BoxGeometry(.084,depth,.12).translate(0,-depth/2,1.135).rotateY(angle-Math.PI/8),copper);
  }
  for(let y=-.66;y> -depth;y-=3){
    drum(1.24,.24,y,steel);
    drum(1.26,.05,y+.13,copper);
  }
  drum(radius,.18,-.1,steel);
  drum(radius+.01,.024,-.064,strip);
  drum(radius,.032,-.016,copper);
  for(const [mat,parts] of batches){
    const mesh=new THREE.Mesh(mergeGeometries(parts),mat);
    mesh.castShadow=mat!==strip;
    mesh.receiveShadow=true;
    tower.add(mesh);
  }
  const floor=new THREE.Mesh(new THREE.CircleGeometry(radius,8),
    new THREE.MeshStandardMaterial({map:metalDeck(),roughness:.58,emissive:0x201b22}));
  floor.rotation.x=-Math.PI/2;
  floor.position.y=.002;
  floor.receiveShadow=true;
  tower.add(floor);
  const edge=radius*Math.cos(Math.PI/8);
  colliders.push({minX:x-edge,maxX:x+edge,minZ:z-edge,maxZ:z+edge,bottom,top});
}
