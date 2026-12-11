import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { ChaseCamera } from '../src/chase-camera.js';

const v=(x,y,z)=>new THREE.Vector3(x,y,z);
const wall={minX:-10,maxX:10,minZ:-10,maxZ:10,bottom:0,top:50};
const wing={minX:10,maxX:30,minZ:-10,maxZ:0,bottom:0,top:50};
const balcony={minX:10,maxX:12,minZ:2,maxZ:7,bottom:30,top:30.3};
const buildings=[wall,wing,balcony];
const boxes=buildings.map(b=>new THREE.Box3(v(b.minX,b.bottom,b.minZ),v(b.maxX,b.top,b.maxZ)));
const scenarios=[
  ['inside corner',t=>v(10.36,22,.36+t*2)],
  ['outside corner',t=>v(10.36+Math.sin(t*Math.PI/2)*2,20,10.36-Math.cos(t*Math.PI/2)*2)],
  ['under balcony',t=>v(10.36,29.17,3+t*3)],
  ['wall climb',t=>v(10.36,10+t*17,8)],
  ['rooftop',t=>v(9-t*18,51.03,1)],
  ['street landing',t=>v(13,1.04+(1-t)*12,8)],
  ['free swing',t=>v(15+t*6,24+Math.sin(t*Math.PI)*7,12+t*8)],
];
for(const aspect of [9/16,16/9]){
  for(const [name,path] of scenarios){
    test(name+' silhouette and sightlines, aspect '+aspect.toFixed(2),()=>{
      const camera=new THREE.PerspectiveCamera(70,aspect,.1,2400);
      const rig=new ChaseCamera();
      const offset=v(0,2,-8);
      rig.reset(offset);
      const look=v(0,.06,0);
      for(let frame=0;frame<=180;frame++){
        const t=frame/180,angle=t*2*Math.PI;
        const origin=path(t);
        const forward=v(Math.sin(angle),0,Math.cos(angle));
        offset.copy(forward).multiplyScalar(-8);offset.y=2;
        rig.place(camera,origin,offset,buildings,1/60,.94,.74,.29);
        const ahead=forward.multiplyScalar(Math.min(1.6,rig.distance*.12));ahead.y=.06;
        look.lerp(ahead,1-Math.exp(-8.3/60));
        camera.lookAt(origin.clone().add(look));
        camera.updateMatrixWorld();
        for(const y of [-.98,0,.76]){
          for(const [x,z] of [[-.22,0],[.22,0],[0,-.22],[0,.22]]){
            const point=origin.clone().add(v(x,y,z));
            const direction=point.clone().sub(camera.position);
            const distance=direction.length();
            const ray=new THREE.Ray(camera.position,direction.normalize());
            for(const box of boxes){
              const hit=ray.intersectBox(box,new THREE.Vector3());
              assert.ok(!hit || camera.position.distanceTo(hit)>=distance-.001,'occluded at frame '+frame);
            }
            const screen=point.project(camera);
            assert.ok(Math.abs(screen.x)<.96 && Math.abs(screen.y)<.96 && Math.abs(screen.z)<1,'out of frame at '+frame);
          }
        }
      }
    });
  }
}
