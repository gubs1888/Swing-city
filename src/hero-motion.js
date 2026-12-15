import { Euler, MathUtils, Quaternion, Vector3 } from 'three';

const down=new Vector3(0,-1,0);
const target=new Vector3();
const rotation=new Quaternion();
const angles=new Euler();

// Work in the shoulder parent's frame so banking and torso twist don't
// change the direction in which the hand reaches.
export function aimArm(upper,anchor,pitch,spread,blend){
  if(anchor){
    upper.parent.worldToLocal(target.copy(anchor)).sub(upper.position);
    rotation.setFromUnitVectors(down,target.normalize());
  }else{
    rotation.setFromEuler(angles.set(pitch,0,spread));
  }
  upper.quaternion.slerp(rotation,blend);
}

export class AirMotion {
  constructor(){ this.reset(); }
  reset(){
    this.progress=1;
    this.release=0;
    this.angle=0;
    this.tuck=0;
  }
  flip(state){
    if(state.mode==='air' && !state.wallContact && this.progress===1){
      this.progress=0;
    }
  }
  advance(dt,free,grounded=false){
    if(grounded)this.progress=1;
    this.release=free?Math.max(0,this.release-dt/.48):0;
    // Finish a partial rotation quickly if the player catches a web.
    this.progress=Math.min(1,this.progress+dt/(free ? .68 : .16));
    const turn=MathUtils.smootherstep(this.progress,0,1);
    this.angle=turn===1?0:turn*Math.PI*2;
    this.tuck=this.progress===1?0:Math.sin(Math.PI*this.progress)**2;
  }
}
