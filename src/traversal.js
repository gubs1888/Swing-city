import { Vector3, MathUtils } from 'three';

const radial=new Vector3(),tangent=new Vector3();

// A one-sided constraint. Take in slack as the player approaches the
// anchor, then redirect part of the catch along the tangent of the arc.
export function swingStep(web,pos,vel,forward,dt,pump,share,floor){
  const length=radial.subVectors(pos,web.anchor).length();
  if(length<.01)return;
  radial.divideScalar(length);
  const height=web.anchor.y-floor;
  const falling=vel.y<0 && radial.y<0;
  const clearance=height-web.rope;
  const nearGround=falling && clearance<3 && height>6;
  const reel=nearGround?Math.min(34,8+Math.max(0,-vel.y)*.38):18;
  const target=nearGround?Math.min(length,height-3):length;
  web.rope=Math.min(web.rope,Math.max(target,web.rope-reel*dt,3));
  const outward=vel.dot(radial);
  const allowed=Math.max(-reel,(web.rope-length)/dt);
  const pull=Math.max(0,outward-allowed);
  web.tension=MathUtils.damp(web.tension,Math.min(1,pull/(dt*32)),18,dt);

  if(pull>0){
    tangent.copy(vel).addScaledVector(radial,-outward);
    const speed=tangent.length();
    // Preserve kinetic energy through a hard catch without amplifying
    // repeated constraints on the two arms.
    if(speed>1 && outward>0){
      const redirected=Math.sqrt(speed*speed+.74*share*(outward*outward-Math.max(0,allowed)**2));
      vel.addScaledVector(tangent,redirected/speed-1);
    }
    vel.addScaledVector(radial,-pull);
  }
  if(pump){
    tangent.copy(forward).addScaledVector(radial,-forward.dot(radial));
    const assist=MathUtils.lerp(22,8,MathUtils.smoothstep(vel.length(),18,68));
    if(tangent.lengthSq()>.01)vel.addScaledVector(tangent.normalize(),assist*dt*share);
  }
}

// Favor reachable anchors above the route. Penalize a bottom of the arc
// below street level, and attachments which would pull across the player.
export function anchorCost(point,origin,forward,side,desired,floor){
  const dx=point.x-origin.x, dz=point.z-origin.z;
  const ahead=dx*forward.x+dz*forward.z;
  const across=dx*side.x+dz*side.z;
  const length=point.distanceTo(origin);
  if(Math.abs(across)>40 || ahead< -6 || length<5 || length>180 || point.y<origin.y-3)return Infinity;
  const low=Math.max(0,floor+4+length-point.y);
  return point.distanceToSquared(desired)+low*low*1.3+
    Math.max(0,4-across)**2*4+Math.max(0,18-ahead)**2*2;
}
