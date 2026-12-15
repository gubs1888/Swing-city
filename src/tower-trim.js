import * as THREE from 'three';

// Keep the details in the same visibility sectors as balconies and vents.
// Pair a structural finish with a single instanced material for luminous trim.
export function towerTrim(sector,random){
  const batches=new Map();
  const dummy=new THREE.Object3D();
  const champagne=new THREE.Color(1.92,.79,.32);
  const frost=new THREE.Color(.39,1.24,2.35);
  const coral=new THREE.Color(2.45,.13,.095);
  const alloy=new THREE.Color(0xaaa1a1);
  const graphite=new THREE.Color(0x494454);

  function piece(x,y,z,w,h,d,finish,lit=false){
    const group=sector(x,z);
    if(!batches.has(group))batches.set(group,[[],[]]);
    dummy.position.set(x,y,z);
    dummy.scale.set(w,h,d);
    dummy.updateMatrix();
    batches.get(group)[Number(lit)].push({matrix:dummy.matrix.clone(),finish});
  }
  function band(x,y,z,w,d,h,finish,lit=false){
    for(const side of [-1,1]){
      piece(x,y,z+side*d/2,w+.14,h,.13,finish,lit);
      piece(x+side*w/2,y,z,.13,h,d+.14,finish,lit);
    }
  }
  function mast(x,y,z,h){
    piece(x,y+h*.33,z,.45,h*.66,.45,alloy);
    piece(x,y+h*.72,z,.18,h*.56,.18,graphite);
    for(let j=0;j<3;j++)piece(x,y+h*(.31+.13*j),z,1.34,.12,.42,alloy);
    piece(x,y+h,z,.38,.43,.38,coral,true);
  }
  function dress(x,z,w,d,y,h,style){
    const sign=random(x,z,43);
    const edge=sign<.34?frost:sign>.89?coral:champagne;
    const top=y+h;
    if(w<4||h<3)return;
    const tall=h>45 && w>12;
    const artDeco=style===3;
    if(artDeco || tall&&sign<.62){
      const n=artDeco?6:3;
      for(const side of [-1,1]){
        for(let i=0;i<=n;i++){
          const q=(i/n-.5)*.985;
          const width=artDeco?.44:.26;
          piece(x+q*w,y+h/2,z+d*side/2,width,h,.34,alloy);
          piece(x+w*side/2,y+h/2,z+q*d,.34,h,width,alloy);
        }
      }
    }
    if(style===1||artDeco){
      band(x,top-.43,z,w+.19,d+.19,.44,graphite);
      if(sign<.47 || artDeco)band(x,top-.25,z,w+.28,d+.28,.17,edge,true);
      if(tall && sign>.35){
        for(let u=top-14;u>y+9;u-=17.8){
          band(x,u,z,w,d,.42,alloy);
          if(sign>.77)band(x,u-.32,z,w,d,.11,edge,true);
        }
      }
    }
    if(tall && style===1 && (sign<.26 || (z===-120&&x===0) || (z===-60&&x===60))){
      const neon=x===0?frost:x===60?coral:edge;
      for(const sx of [-1,1])for(const sz of [-1,1]){
        const X=x+w*sx/2,Z=z+d*sz/2;
        piece(X,y+h*.54,Z,.64,h*.92,.64,graphite);
        piece(X+sx*.32,y+h*.54,Z+sz*.32,.23,h*.92,.23,neon,true);
      }
      band(x,top-1.62,z,w+.18,d+.18,.21,neon,true);
    }
    if(tall&&sign<.47)mast(x-w*.24,top,z-d*.3,6+sign*14);
  }
  function crown(x,y,z,w,d,h){
    band(x,y+.08,z,w+.2,d+.2,.21,champagne,true);
    for(const side of [-1,1]){
      for(let i=-2;i<=2;i++){
        piece(x+i*w*.21,y+h*.5,z+side*d/2,.24,h,.34,alloy);
        piece(x+side*w/2,y+h*.5,z+i*d*.21,.34,h,.24,alloy);
      }
    }
  }
  function finish(){
    const geometry=new THREE.BoxGeometry();
    const materials=[new THREE.MeshLambertMaterial(),new THREE.MeshBasicMaterial()];
    for(const [group,sets] of batches){
      sets.forEach((parts,i)=>{
        if(!parts.length)return;
        const mesh=new THREE.InstancedMesh(geometry,materials[i],parts.length);
        parts.forEach(({matrix,finish},j)=>{
          mesh.setMatrixAt(j,matrix);
          mesh.setColorAt(j,finish);
        });
        mesh.receiveShadow=i===0;
        group.add(mesh);
      });
    }
    batches.clear();
  }
  return {dress,crown,mast,finish};
}
