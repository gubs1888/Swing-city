import * as THREE from 'three';

// An expanded box encloses the volume between the hero's silhouette and
// the camera near plane. A clear segment also clears the sightlines inside it.
export class ChaseCamera {
  constructor(){
    this.direction=new THREE.Vector3();
    this.distance=0;
    this.desired=new THREE.Vector3();
    this.trial=new THREE.Vector3();
    this.best=new THREE.Vector3();
    this.ray=new THREE.Ray();
    this.box=new THREE.Box3();
    this.hit=new THREE.Vector3();
    this.directions=[];
    for(const slope of [.3,.95,-.25]){
      for(let i=0;i<8;i++){
        const angle=i*Math.PI/4;
        this.directions.push(new THREE.Vector3(Math.sin(angle),slope,Math.cos(angle)).normalize());
      }
    }
  }

  reset(offset){
    this.direction.copy(offset).normalize();
    this.distance=offset.length();
  }

  clearance(origin,direction,range,obstacles,foot,head,radius){
    this.ray.set(origin,direction);
    let clear=range;
    if(direction.y<0)clear=Math.min(clear,Math.max(0,(origin.y-foot)/-direction.y));
    for(const b of obstacles){
      this.box.min.set(b.minX-radius,b.bottom-head,b.minZ-radius);
      this.box.max.set(b.maxX+radius,b.top+foot,b.maxZ+radius);
      if(this.ray.intersectBox(this.box,this.hit)){
        clear=Math.min(clear,Math.max(0,this.hit.distanceTo(origin)-.025));
      }
    }
    return clear;
  }

  place(camera,origin,offset,obstacles,dt,foot,head,radius){
    const range=offset.length();
    this.desired.copy(offset).divideScalar(range);
    const needed=Math.min(range,Math.max(2.8,1.65/camera.aspect));
    const clear=(direction)=>this.clearance(origin,direction,range,obstacles,foot,head,radius);
    let distance=clear(this.desired);
    this.best.copy(this.desired);
    if(distance<needed){
      let bestScore=-Infinity;
      for(const direction of [this.direction,...this.directions]){
        const space=clear(direction);
        const score=Math.min(1,space/needed)*6+this.desired.dot(direction)+this.direction.dot(direction)*.55;
        if(score>bestScore){bestScore=score;this.best.copy(direction);distance=space;}
      }
    }
    this.trial.copy(this.direction).lerp(this.best,1-Math.exp(-8*dt)).normalize();
    const blended=clear(this.trial);
    if(blended>=Math.min(needed,distance)){
      this.direction.copy(this.trial);
      distance=blended;
    }else{
      this.direction.copy(this.best);
    }
    this.distance=Math.min(distance,THREE.MathUtils.damp(this.distance,distance,5,dt));
    camera.position.copy(origin).addScaledVector(this.direction,this.distance);
  }
}
