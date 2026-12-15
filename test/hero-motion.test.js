import test from 'node:test';
import assert from 'node:assert/strict';
import { Bone, Vector3 } from 'three';
import { AirMotion, aimArm } from '../src/hero-motion.js';

test('arm points at the anchor while the torso banks and twists',()=>{
  const torso=new Bone(),arm=new Bone();
  torso.add(arm);
  torso.position.set(3,5,-10);
  torso.scale.setScalar(.41);
  torso.rotation.set(.6,-.9,.24);
  arm.position.set(.58,.74,0);
  const anchor=new Vector3(-14,50,18);
  aimArm(arm,anchor,0,0,1);
  const shoulder=arm.getWorldPosition(new Vector3());
  const direction=arm.localToWorld(new Vector3(0,-1,0)).sub(shoulder).normalize();
  assert.ok(direction.dot(anchor.sub(shoulder).normalize())>.99999);
});

test('flip requires free flight and cannot restart mid-turn',()=>{
  const motion=new AirMotion();
  for(const mode of ['ground','swing','climb','zip']){
    motion.flip({mode});
    motion.advance(.1,false);
    assert.equal(motion.angle,0);
  }
  motion.flip({mode:'air'});
  motion.advance(.34,true);
  assert.equal(motion.tuck,1);
  assert.equal(motion.angle,Math.PI);
  motion.flip({mode:'air'});
  motion.advance(.34,true);
  assert.equal(motion.angle,0);
});

test('release pose decays and reset cancels pending animation',()=>{
  const motion=new AirMotion();
  motion.release=1;
  motion.advance(.24,true);
  assert.equal(motion.release,.5);
  motion.flip({mode:'air'});
  motion.reset();
  motion.advance(.01,true);
  assert.equal(motion.angle,0);
  assert.equal(motion.release,0);
});
