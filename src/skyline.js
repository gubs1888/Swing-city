import * as THREE from 'three';

// One low-cost instance per structural mass. Nearby blocks keep the
// original textured geometry, including the doors, cornices and roof kit.
export function createSkyline(parent,cellSize,material=new THREE.MeshLambertMaterial()){
  const groups=new Map();
  const shape=new THREE.BoxGeometry(1,1,1);
  const transform=new THREE.Object3D();
  function block(x,z){
    const i=Math.floor(x/cellSize),j=Math.floor(z/cellSize),key=i+','+j;
    if(!groups.has(key))groups.set(key,{
      x:(i+.5)*cellSize,z:(j+.5)*cellSize,near:[],parts:[],far:null
    });
    return groups.get(key);
  }
  function mass(x,z,w,d,bottom,h,tint){
    if(w<2||d<2||h<1.5)return;
    transform.position.set(x,bottom+h/2,z);
    transform.scale.set(w,h,d);
    transform.updateMatrix();
    block(x,z).parts.push({matrix:transform.matrix.clone(),tint});
  }
  function finish(){
    for(const batch of groups.values()){
      const parts=batch.parts;
      if(!parts.length)continue;
      const mesh=new THREE.InstancedMesh(shape,material,parts.length);
      parts.forEach(({matrix,tint},i)=>{
        mesh.setMatrixAt(i,matrix);
        mesh.setColorAt(i,tint);
      });
      batch.far=mesh;
      parts.length=0;
      parent.add(mesh);
    }
  }
  function update(pos,limit){
    for(const batch of groups.values()){
      if(!batch.far || !batch.near.length)continue;
      const range=(pos.x-batch.x)**2+(pos.z-batch.z)**2;
      const threshold=limit+(batch.far.visible?0:35);
      batch.far.visible=range>threshold*threshold;
      for(const mesh of batch.near)mesh.visible=!batch.far.visible;
    }
  }
  return {block,mass,finish,update};
}
