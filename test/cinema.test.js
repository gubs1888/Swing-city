import test from 'node:test';
import assert from 'node:assert/strict';
import {flightView} from '../src/cinema.js';

test('dive camera engages only in free fall',()=>{
  assert.deepEqual(flightView(0,0,false,false),{dive:0,rush:0,fov:65});
  assert.deepEqual(flightView(90,-80,true,false),{dive:1,rush:1,fov:95});
  assert.equal(flightView(90,-80,true,true).dive,0);
  assert.equal(flightView(90,-80,false,false).dive,0);
  assert.equal(flightView(90,80,true,false).fov,80);
});
