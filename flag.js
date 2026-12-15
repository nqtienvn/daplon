import * as THREE from 'three';

// Cột nằm trên bệ bê tông cao 41 cm sau băng chuyền.
export const pole = new THREE.Vector3(-1.22,.41,-1.69);

function flagMap() {
  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 640;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#e20b12';
  ctx.fillRect(0,0,960,640);
  ctx.translate(480,320);
  ctx.fillStyle = '#ffff00';
  ctx.beginPath();
  for (let i=0; i<10; i++) {
    const a = i*Math.PI/5;
    const r = 192*(i%2 ? .381966 : 1);
    ctx.lineTo(r*Math.sin(a),-r*Math.cos(a));
  }
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#740c1844';
  ctx.lineWidth = 3;
  ctx.strokeRect(-472,-312,944,624);
  ctx.setLineDash([5,4]);
  ctx.strokeStyle = '#ffccaa80';
  ctx.lineWidth = 1;
  ctx.strokeRect(-469,-309,938,618);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

export function buildFlag(parent) {
  const group = new THREE.Group();
  group.name = 'Cột cờ Việt Nam';
  group.position.copy(pole);
  group.rotation.y = .18;
  parent.add(group);
  const steel = new THREE.MeshStandardMaterial({color:0xd3dae1,metalness:.87,roughness:.27});
  const gold = new THREE.MeshStandardMaterial({color:0xffc34e,metalness:.75,roughness:.23});
  const base = new THREE.MeshStandardMaterial({color:0x454f5b,roughness:.6});
  const cord = new THREE.MeshStandardMaterial({color:0xe5deca});
  function mesh(geometry,material,x,y,z=0) {
    const part = new THREE.Mesh(geometry,material);
    part.position.set(x,y,z);
    group.add(part);
    return part;
  }
  const cylinder = (r,h,mat,x,y,z=0,n=24) =>
    mesh(new THREE.CylinderGeometry(r,r,h,n),mat,x,y,z);
  cylinder(.22,.08,base,0,.04);
  cylinder(.16,.024,steel,0,.092);
  cylinder(.073,.22,base,0,.21);
  cylinder(.076,.016,gold,0,.32);
  for (const x of [-.08,.08]) for (const z of [-.08,.08])
    cylinder(.015,.022,base,x,.115,z,6);
  mesh(new THREE.CylinderGeometry(.022,.047,2.64,32),steel,0,1.64);
  cylinder(.036,.045,gold,0,2.94);
  mesh(new THREE.SphereGeometry(.054,24,16),gold,0,3.01);
  cylinder(.004,2.53,cord,-.047,1.625);
  for (const y of [.36,2.89]) cylinder(.009,.09,steel,-.02,y).rotation.z = Math.PI/2;
  for (const y of [2.02,2.85]) {
    cylinder(.037,.03,steel,0,y);
    cylinder(.006,.048,gold,.047,y).rotation.z = Math.PI/2;
  }
  cylinder(.009,.9,cord,.064,2.435);

  const cloth = new THREE.PlaneGeometry(1.35,.9,44,24);
  const map = flagMap();
  const fabric = new THREE.MeshStandardMaterial({
    map, emissiveMap:map, side:THREE.DoubleSide, roughness:.94,
    emissive:0xffffff, emissiveIntensity:.14, toneMapped:false,
  });
  const flag = mesh(cloth,fabric,.064,2.435);
  flag.name = 'Quốc kỳ Việt Nam';
  const {position,uv} = cloth.attributes;
  position.setUsage(THREE.DynamicDrawUsage);
  // Neo mép trái, truyền sóng từ cột ra mép tự do và hạ vải khi gió yếu.
  function wave(time) {
    const gust = .72+.24*Math.sin(time*1.7);
    for (let i=0; i<position.count; i++) {
      const u = uv.getX(i), v = uv.getY(i)-.5;
      const phase = 8*u-3.9*time+v*.85;
      const fold = Math.sin(phase)+.28*Math.sin(phase*2.3+v*2);
      position.setXYZ(i,1.31*u-.035*u*fold,
        .9*v-u*(.16-.085*gust)+.042*u*Math.cos(phase),
        u*gust*.15*fold+.04*Math.sin(4*u)*Math.cos(phase));
    }
    position.needsUpdate = true;
    cloth.computeVertexNormals();
  }
  wave(0);
  return wave;
}
