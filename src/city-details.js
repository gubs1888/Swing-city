import { surface, tile, rect } from './architecture.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Merge the pieces of each repeated object once, then instance by neighborhood.
function prototype(build){
  const pieces=[];
  function add(shape,color,x,y,z,angle=0){
    const g=shape.index?shape.toNonIndexed():shape;
    if(build===streetTree && !(shape instanceof THREE.PlaneGeometry)){
      const uv=g.attributes.uv;
      for(let i=0;i<uv.count;i++)uv.setXY(i,.03,.97);
    }
    g.rotateZ(angle).translate(x,y,z);
    const tint=new THREE.Color(color);
    const colors=new Float32Array(g.attributes.position.count*3);
    for(let i=0;i<colors.length;i+=3)tint.toArray(colors,i);
    g.setAttribute('color',new THREE.BufferAttribute(colors,3));
    pieces.push(g);
  }
  const box=(color,x,y,z,w,h,d,angle)=>add(new THREE.BoxGeometry(w,h,d),color,x,y,z,angle);
  build(add,box);
  return mergeGeometries(pieces);
}

function canopyMap(){
  const ctx=surface(512);
  for(let i=0;i<2100;i++){
    const a=i*2.39996;
    const r=Math.sqrt(i/2100)*(.77+.16*Math.sin(a*5+.9)+.07*Math.sin(a*17));
    const x=256+230*Math.cos(a)*r,y=256+230*Math.sin(a)*r;
    const l=42+(i%13)*3+22*(1-y/512);
    ctx.fillStyle='hsl(35 22% '+l+'%)';
    ctx.beginPath();
    ctx.ellipse(x,y,9+i%11,6+i%5,a+i,0,Math.PI*2);
    ctx.fill();
  }
  rect(ctx,'white',0,0,32,32);
  return tile(ctx);
}

function streetTree(add,box){
  box(0x424150,0,.07,0,.88,.14,.88);
  add(new THREE.CylinderGeometry(.065,.14,4.5,7),0x715049,0,2.25,0);
  for(const side of [-1,1]){
    box(0x795646,side*.41,2.95,0,.088,2.1,.088,-side*.44);
  }
  const colors=[0xe7a333,0xb44525,0xdd7220,0xe09327,0xeead42];
  for(let i=0;i<13;i++){
    const a=i*2.4;
    const r=i===12?0:.92;
    const y=i===12?5.49:3.5+i*.144;
    for(let k=0;k<2;k++){
      const leaves=new THREE.PlaneGeometry(2.75,2.85);
      leaves.rotateX(.38*Math.sin(a)+k*.71).rotateY(a+k*1.57);
      // Reserve a white texel for the trunk and branch vertices.
      const uv=leaves.attributes.uv;
      for(let j=0;j<uv.count;j++)uv.setXY(j,.07+uv.getX(j)*.86,.07+uv.getY(j)*.86);
      add(leaves,colors[i%5],Math.cos(a)*r,y,Math.sin(a)*r);
    }
  }
}

function airHandler(add,box){
  const dark=0x242436;
  box(0x89848b,0,0,0,1,.98,1);
  box(0xc0b5ac,0,.46,0,1.035,.08,1.04);
  for(const side of [-1,1]){
    for(let i=0;i<6;i++)box(dark,0,-.31+i*.105,side*.502,.85,.044,.014);
  }
  add(new THREE.CylinderGeometry(.35,.35,.03,12),dark,0,.515,0);
  for(let i=0;i<5;i++){
    const blade=new THREE.BoxGeometry(.54,.035,.041).rotateY(i*Math.PI/5);
    add(blade,0x726f7c,0,.539,0);
  }
}

function waterTower(add,box){
  const steel=0x393542;
  for(const x of [-1,1])for(const z of [-1,1]){
    box(steel,x,1.2,z,.16,2.4,.16);
    box(steel,0,1.2,z,.09,3,.09,x*.73);
  }
  add(new THREE.CylinderGeometry(1.73,1.73,3.7,16),0xac7148,0,4.15,0);
  for(const y of [2.4,3.4,4.8,5.9]){
    add(new THREE.CylinderGeometry(1.77,1.77,.1,16),steel,0,y,0);
  }
  add(new THREE.ConeGeometry(1.98,1.12,16),0x526077,0,6.56,0);
}

function escapeFloor(add,box){
  const iron=0x343043;
  box(iron,0,0,.54,4.4,.13,1.08);
  for(const y of [.52,1])box(iron,0,y,1,4.4,.056,.056);
  for(let x=-2.1;x<2.2;x+=.7)box(iron,x,.5,1,.045,1,.045);
  for(const z of [.16,.83])box(iron,0,1.79,z,.09,4.92,.09,-.76);
  for(let i=1;i<12;i++)box(iron,(i-6)*.28,i*.296,.5,.32,.07,.74);
}

function storefront(add,box){
  const trim=0x393648;
  box(trim,0,1.48,.07,8,2.96,.14);
  for(let i=-2;i<=2;i++){
    box(i===0?0x617694:0x92a3af,i*1.56,1.54,.15,1.46,2.55,.05);
    box(0xffda99,i*1.56,2.5,.19,1.46,.46,.04);
  }
  box(trim,0,3.12,.56,8.4,.2,1.12);
  box(0xe6935d,0,3.1,1.13,8.32,.09,.04);
  box(0xe1c58e,.56,1.21,.22,.06,.6,.06);
}

export function createCityDetails(sector){
  const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.87});
  const batches=new Map();
  const tree=prototype(streetTree),tank=prototype(waterTower),stairs=prototype(escapeFloor);
  const shop=prototype(storefront),plant=prototype(airHandler);
  const leaves=new THREE.MeshLambertMaterial({
    map:typeof document==='undefined'?null:canopyMap(),
    side:THREE.DoubleSide,vertexColors:true,alphaTest:.43,emissive:0x2b1406
  });
  const dummy=new THREE.Object3D();
  function place(shape,x,y,z,yaw,scale,color){
    const group=sector(x,z);
    if(!batches.has(group))batches.set(group,new Map());
    const local=batches.get(group);
    if(!local.has(shape))local.set(shape,[]);
    dummy.position.set(x,y,z);
    dummy.rotation.y=yaw;
    if(typeof scale==='number')dummy.scale.setScalar(scale);
    else dummy.scale.set(...scale);
    dummy.updateMatrix();
    local.get(shape).push({matrix:dummy.matrix.clone(),color});
  }
  return {
    tree(x,z,seed){
      place(tree,x,.42,z,seed*6,.8+seed*.33,seed>.65?0xbafb9a:0xffdab9);
    },
    shop(x,y,z,side,seed){
      place(shop,x,y,z,side*Math.PI/2,1,seed>.5?0xffe9dd:0xabcfff);
    },
    hvac(x,y,z,w,h,d){place(plant,x,y,z,0,[w,h,d],0xffffff);},
    tank(x,y,z){place(tank,x,y,z,0,1,0xffffff);},
    stairs(x,y,z,side){place(stairs,x,y,z,side>0?0:Math.PI,1,0xffffff);},
    finish(){
      for(const [group,local] of batches)for(const [shape,items] of local){
        const mesh=new THREE.InstancedMesh(shape,shape===tree?leaves:material,items.length);
        items.forEach(({matrix,color},i)=>{
          mesh.setMatrixAt(i,matrix);
          mesh.setColorAt(i,new THREE.Color(color));
        });
        mesh.castShadow=mesh.receiveShadow=true;
        group.add(mesh);
      }
      batches.clear();
    }
  };
}
