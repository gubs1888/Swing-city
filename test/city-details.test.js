import test from 'node:test';
import assert from 'node:assert/strict';
import { Group } from 'three';
import { createCityDetails } from '../src/city-details.js';

test('city props share geometry and batch within their visibility sectors',()=>{
  const west=new Group(),east=new Group();
  const details=createCityDetails(x=>x<0?west:east);
  details.tree(-2,5,.3);
  details.tree(-3,6,.6);
  details.tree(10,4,.1);
  details.tank(5,42,10);
  details.shop(10,.42,1,-1,.9);
  details.stairs(7,5,12,1);
  details.finish();
  assert.equal(west.children.length,1);
  assert.equal(west.children[0].count,2);
  assert.equal(east.children.length,4);
  assert.equal(west.children[0].geometry,east.children[0].geometry);
  for(const mesh of east.children){
    mesh.computeBoundingSphere();
    assert.ok(Number.isFinite(mesh.boundingSphere.radius));
    assert.ok(mesh.boundingSphere.radius>0);
  }
});
