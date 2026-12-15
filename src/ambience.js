import * as THREE from 'three';
import { NORTH_BANK, SOUTH_BANK } from './waterfront.js';

export function riverMix(pos){
  const inland=Math.max(0,pos.z-SOUTH_BANK,NORTH_BANK-pos.z);
  return (1-THREE.MathUtils.smoothstep(inland,0,80))*
    (1-THREE.MathUtils.smoothstep(pos.y,20,140));
}

// Reuse one noise sample. Separate filters model a distant rumble,
// passing tires and a slower, pulsing wash of water at the quays.
export function createAmbience(ctx,master,buffer){
  function layer(frequency,q,offset){
    const source=ctx.createBufferSource();
    source.buffer=buffer;
    source.loop=true;
    const filter=ctx.createBiquadFilter();
    filter.type='bandpass';
    filter.frequency.value=frequency;
    filter.Q.value=q;
    const gain=ctx.createGain(),pan=ctx.createStereoPanner();
    gain.gain.value=0;
    source.connect(filter).connect(gain).connect(pan).connect(master);
    source.start(0,offset);
    return {level:gain.gain,pan:pan.pan,pitch:filter.frequency};
  }
  const city=layer(125,.55,.37),water=layer(620,.72,.8),pass=layer(360,1.2,1.4);
  let last=-1;
  return (pos,camera,vehicle,range)=>{
    const t=ctx.currentTime;
    if(t-last<.05)return;
    last=t;
    const shore=riverMix(pos);
    const proximity=Math.max(0,1-range/24);
    city.level.setTargetAtTime((1-shore)*.12/(1+pos.y*.035),t,.25);
    water.level.setTargetAtTime(shore*(.16+.07*Math.sin(t*1.8)),t,.18);
    water.pitch.setTargetAtTime(580+180*Math.sin(t*1.8-.5),t,.16);
    pass.level.setTargetAtTime(.25*proximity**2,t,.09);
    if(vehicle){
      const right=camera.matrixWorld.elements;
      const side=(vehicle.x-pos.x)*right[0]+(vehicle.z-pos.z)*right[2];
      pass.pan.setTargetAtTime(THREE.MathUtils.clamp(side/Math.max(1,range),-1,1),t,.08);
      pass.pitch.setTargetAtTime(210+vehicle.speed*17+210*proximity,t,.1);
    }
  };
}

export function addAtmosphere(scene,seeded){
  // A periodic field stays fixed in world space as the camera passes through.
  const geometry=new THREE.BufferGeometry();
  const positions=new Float32Array(400*3);
  for(let i=0;i<positions.length;i++)positions[i]=seeded(i,42,15)*48;
  geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));
  const dust=new THREE.Points(geometry,new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{elapsed:{value:0},rush:{value:0}},
    vertexShader:`uniform float elapsed,rush;
      varying float alpha;
      void main(){
        vec3 drift=vec3(elapsed*1.35,-elapsed*.43,sin(elapsed+position.y));
        vec3 p=mod(position+drift-cameraPosition+24.,48.)-24.;
        vec4 eye=viewMatrix*vec4(cameraPosition+p,1.);
        alpha=(1.-smoothstep(12.,23.,length(p)))*smoothstep(1.,4.,-eye.z)*(.22+.33*rush);
        gl_Position=projectionMatrix*eye;
        gl_PointSize=clamp(18./max(1.,-eye.z),1.,3.);
      }`,
    fragmentShader:`varying float alpha;
      void main(){gl_FragColor=vec4(1.,.71,.37,alpha*(1.-smoothstep(.2,.5,length(gl_PointCoord-.5))));}`
  }));
  dust.frustumCulled=false;
  scene.add(dust);

  // Shared wing geometry for two small flocks over the channel.
  const birds=new THREE.BufferGeometry();
  const vertices=[];
  for(let i=0;i<14;i++){
    const x=(i%7)*3,y=seeded(i,3)*3,z=Math.abs(i%7-3)*3+Math.floor(i/7)*55;
    for(const side of [-1,1])vertices.push(x-.38,y,z,x+.45,y,z,x-.14,y,z+side*.94);
  }
  birds.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  const flock=new THREE.Mesh(birds,new THREE.MeshBasicMaterial({color:0xffdeb9,side:THREE.DoubleSide}));
  scene.add(flock);
  return (pos,time,rush,low)=>{
    dust.visible=!low;
    dust.material.uniforms.elapsed.value=time;
    dust.material.uniforms.rush.value=rush;
    flock.visible=pos.z<-570;
    if(!flock.visible)return;
    flock.position.set(490*Math.sin(time*.046),34+Math.sin(time*.51)*4,-1050+Math.cos(time*.23)*22);
    const wing=birds.attributes.position;
    for(let i=2;i<wing.count;i+=3){
      wing.setY(i,wing.getY(i-1)+.15+.42*Math.sin(time*6+Math.floor(i/6)));
    }
    wing.needsUpdate=true;
  };
}
