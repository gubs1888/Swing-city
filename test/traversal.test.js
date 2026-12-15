import test from 'node:test';
import assert from 'node:assert/strict';
import { Color, Vector3, Group } from 'three';
import { createSkyline } from '../src/skyline.js';
import { anchorCost, swingStep } from '../src/traversal.js';
import { addWaterfront, BRIDGES, SOUTH_BANK, NORTH_BANK, bridgeHeight } from '../src/waterfront.js';
import { riverMix } from '../src/ambience.js';

const forward=new Vector3(0,0,-1),left=new Vector3(-1,0,0);
test('a catch redirects outward velocity without adding energy',()=>{
  const pos=new Vector3(0,20,0),vel=new Vector3(0,-30,-40);
  const web={anchor:new Vector3(0,60,0),rope:40,tension:0};
  swingStep(web,pos,vel,forward,1/90,false,1,0);
  assert.ok(vel.length()<=50 && vel.length()>40);
  assert.equal(vel.y,0);
  assert.ok(web.tension>0);
});
test('slack web takes up length gradually without pushing its wearer',()=>{
  const pos=new Vector3(0,30,0),vel=new Vector3(0,3,-8);
  const web={anchor:new Vector3(0,80,0),rope:60,tension:0};
  swingStep(web,pos,vel,forward,1/90,false,1,0);
  assert.ok(web.rope>59 && web.rope<60);
  assert.equal(web.tension,0);
  assert.deepEqual(vel.toArray(),[0,3,-8]);
});
test('web targets prefer the intended side and avoid distant lateral pulls',()=>{
  const desired=new Vector3(0,65,-45);
  const cost=x=>anchorCost(new Vector3(x,65,-45),new Vector3(0,24,0),forward,left,desired,0);
  assert.ok(cost(-14)<cost(14));
  assert.equal(cost(-80),Infinity);
});
test('bridge ramps connect to the physical deck on both sides',()=>{
  const colliders=[];
  addWaterfront(new Group(),{},()=>.5,colliders);
  for(const x of BRIDGES){
    let prev=0;
    for(let z=SOUTH_BANK-1;z>NORTH_BANK;z--){
      const y=bridgeHeight(x,z);
      assert.ok(y>0&&Math.abs(y-prev)<.3);
      if(y===16)assert.ok(colliders.some(b=>b.minX<x&&b.maxX>x&&b.minZ<=z&&b.maxZ>=z&&b.top===y));
      prev=y;
    }
    assert.ok(prev<.3);
  }
  assert.equal(bridgeHeight(0,-1020),null);
});
test('water sound fades inland and at altitude',()=>{
  assert.equal(riverMix({y:15,z:-1020}),1);
  assert.equal(riverMix({y:15,z:-20}),0);
  assert.equal(riverMix({y:220,z:-1020}),0);
});

test('distant blocks replace detailed meshes with a stable transition band',()=>{
  const parent=new Group();
  const skyline=createSkyline(parent,180);
  const near=new Group();
  skyline.block(10,10).near.push(near);
  skyline.mass(10,10,12,15,0,45,new Color(0xffffff));
  skyline.finish();
  const far=parent.children[0];
  skyline.update(new Vector3(90,10,90),500);
  assert.ok(near.visible&&!far.visible);
  skyline.update(new Vector3(610,10,90),500);
  assert.ok(near.visible&&!far.visible);
  skyline.update(new Vector3(640,10,90),500);
  assert.ok(!near.visible&&far.visible);
  skyline.update(new Vector3(610,10,90),500);
  assert.ok(!near.visible&&far.visible);
});
