import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const angle = .39, slope = Math.tan(angle);
const drop = .29, run = .32, flight = .21;
const launchSpeed = (drop-4.905*flight*flight)/flight;
export const leadTime = .66;

// Gốc xe là bản lề thùng ben. Máng nối tiếp sàn, kết thúc ngay trước con lăn.
export function buildTruck(scene, entry, beltY) {
  const truck = new THREE.Group();
  truck.name = 'Xe ben tiếp lon';
  truck.position.set(entry-.14-run,beltY+drop+run*slope,0);
  scene.add(truck);
  const bed = new THREE.Group();
  bed.rotation.z = -angle;
  truck.add(bed);
  const black=0x151d26, rubber=0x17191c, steel=0xb2bdc2, iron=0x48505a;
  const blue=0x086486, glass=0x142c38, yellow=0xf79913, edge=0xffc441, rust=0xa95610;
  const shell = new THREE.Group();
  shell.position.y = -truck.position.y;
  truck.add(shell);
  const metal = new THREE.MeshStandardMaterial({vertexColors:true,metalness:.42,roughness:.44});
  const matte = new THREE.MeshStandardMaterial({vertexColors:true,roughness:.82});
  const windows = new THREE.MeshStandardMaterial({vertexColors:true,metalness:.6,roughness:.14});
  function part(parent,geo,color,x,y,z,mat=metal) {
    const m = new THREE.Mesh(geo,mat);
    const rgb = new THREE.Color(color);
    const colors = new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count*3),3);
    for(let i=0;i<colors.count;i++) colors.setXYZ(i,rgb.r,rgb.g,rgb.b);
    geo.setAttribute('color',colors);
    m.position.set(x,y,z);
    parent.add(m);
    return m;
  }
  function box(parent,color,x,y,z,w,h,d,r=0,mat) {
    return part(parent,r ? new RoundedBoxGeometry(w,h,d,2,r) : new THREE.BoxGeometry(w,h,d),color,x,y,z,mat);
  }
  const block = (...args) => box(shell,...args);
  const panel = (...args) => box(bed,...args);
  function wheel(color,x,y,z,r,d,mat=metal,n=32) {
    const m = part(shell,new THREE.CylinderGeometry(r,r,d,n),color,x,y,z,mat);
    m.rotation.x = Math.PI/2;
    return m;
  }
  // Bóng sát mặt đất ngoài vùng bản đồ bóng nhỏ của máy dập.
  const canvas = document.createElement('canvas');
  canvas.width=256; canvas.height=128;
  const ctx = canvas.getContext('2d');
  ctx.filter='blur(10px)';
  ctx.fillStyle='#0a101bcc';
  ctx.fillRect(22,24,212,80);
  ctx.filter='blur(3px)';
  for(const x of [44,159,207]) for(const y of [30,98]) ctx.fillRect(x, y-10, 25,20);
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(2.96,1.45),
    new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(canvas),transparent:true,depthWrite:false}));
  shade.rotation.x=-Math.PI/2;
  shade.position.set(-1.07,.004,0);
  shell.add(shade);

  // Khung xe, cabin, kính, đèn và lưới tản nhiệt.
  block(black,-1.02,.55,0,2.25,.18,.61,.025);
  block(blue,-1.89,.8,0,.74,.48,.88,.055);
  block(blue,-1.89,1.2,0,.71,.49,.86,.048);
  block(blue,-1.9,1.46,0,.76,.07,.9,.028);
  block(glass,-2.241,1.216,0,.03,.348,.79,.014,windows);
  block(glass,-1.532,1.24,0,.034,.215,.615,.015,windows);
  block(iron,-1.502,1.236,0,.015,.218,.024);
  for(let i=0;i<5;i++) block(iron,-1.51,.837+i*.033,0,.022,.015,.5);
  block(black,-2.264,.802,0,.043,.32,.58,.013);
  block(iron,-2.283,.548,0,.095,.146,.93,.025);
  for(let j=0;j<5;j++) block(steel,-2.289,.69+j*.052,0,.012,.014,.54);
  for(let j=-2;j<=2;j++) block(0xffaa19,-2.2,1.507,j*.152,.055,.034,.068,.01);
  for(const s of [-1,1]) {
    block(0xfff1cc,-2.27,.742,s*.361,.04,.122,.14,.015);
    block(yellow,-2.273,.836,s*.361,.035,.045,.14);
    block(glass,-1.927,1.209,s*.43,.53,.305,.021,.01,windows);
    block(blue,-2.07,1.209,s*.444,.02,.31,.018);
    block(steel,-1.91,.915,s*.443,.61,.045,.009);
    block(edge,-1.91,.873,s*.445,.61,.022,.01);
    block(black,-1.703,.989,s*.448,.088,.023,.015);
    block(iron,-2.17,1.07,s*.488,.028,.025,.158);
    block(black,-2.17,1.175,s*.56,.065,.233,.105,.022);
    block(steel,-2.134,1.175,s*.56,.008,.193,.081);
    block(iron,-1.904,.557,s*.445,.573,.067,.128,.018);
    block(steel,-1.61,.335,s*.426,.17,.038,.165,.009);
    block(black,-1.61,.397,s*.426,.153,.095,.1);
    block(black,-1.791,.756,s*.444,.19,.096,.012);
    for(let i=0;i<3;i++) block(steel,-1.791,.726+i*.029,s*.452,.14,.008,.005);
    block(iron,-1.191,.407,s*.344,.565,.288,.22,.04);
    for(const x of [-1.37,-1.01]) block(black,x,.407,s*.344,.037,.303,.234,.012);
    block(iron,-.41,.592,s*.352,1.04,.077,.266,.02);
    block(black,.095,.343,s*.36,.032,.387,.235);
    block(0xe21c14,.128,.562,s*.353,.038,.078,.15,.012);
    for(const x of [-1.91,-.658,-.132]) {
      const y=.253;
      wheel(rubber,x,y,s*.365,.246,.205,matte);
      for(let i=0;i<32;i++) {
        const a=i*Math.PI/16;
        block(0x24272b,x+.244*Math.cos(a),y+.244*Math.sin(a),s*.365,.02,.039,.202,0,matte).rotation.z=a;
      }
      wheel(iron,x,y,s*.47,.162,.026);
      wheel(steel,x,y,s*.488,.138,.02);
      wheel(black,x,y,s*.5,.098,.016);
      wheel(steel,x,y,s*.522,.061,.058);
      for(let j=0;j<8;j++) {
        const a=j*Math.PI/4;
        wheel(iron,x+.115*Math.cos(a),y+.115*Math.sin(a),s*.503,.014,.017,metal,8);
      }
    }
    // Trục quay và xi-lanh nâng thùng.
    block(iron,-.065,.91,s*.29,.167,.594,.11,.024);
    wheel(steel,-.06,1.155,s*.359,.061,.052);
    block(iron,-.85,.956,s*.203,.111,.76,.11,.034).rotation.z=.39;
    block(steel,-1.052,1.431,s*.203,.069,.542,.069,.02).rotation.z=.39;
  }
  for (const x of [-1.91,-.658,-.132]) wheel(black,x,.253,0,.082,.71);
  panel(iron,-.71,-.045,0,1.49,.09,.91);
  panel(yellow,-1.432,.234,0,.053,.524,.921);
  panel(edge,-1.48,.52,0,.196,.04,.965);
  for(const s of [-1,1]) {
    const z=s*.445;
    panel(yellow,-.712,.237,z,1.477,.474,.044);
    panel(edge,-.71,.483,z,1.51,.052,.08,.008);
    panel(rust,-.71,.018,z,1.51,.069,.077);
    for(let i=0;i<=6;i++) {
      const x=-1.403+i*.231;
      panel(edge,x,.237,z+s*.034,.041,.44,.037);
      panel(steel,x,.064,z+s*.055,.028,.028,.014);
    }
    panel(black,-.701,.105,s*.494,1.415,.053,.009);
    for(let i=0;i<19;i++) panel(edge,-1.37+i*.074,.105,s*.5,.037,.054,.005).rotation.z=-.4;
    panel(yellow,0,.235,s*.276,.046,.47,.362);
    panel(steel,.172,.019,s*.091,.351,.068,.014);
    panel(yellow,.172,.057,s*.091,.359,.015,.024);
  }
  // Lưới chắn cửa xả và viền phản quang.
  for (const s of [-1,1]) {
    for(let j=0;j<3;j++) panel(rust,.028,.105+j*.126,s*.27,.014,.014,.297);
    panel(edge,.035,.225,s*.41,.035,.456,.04);
    panel(steel,.045,.064,s*.269,.026,.046,.174);
    panel(0xcf291a,.061,.064,s*.269,.014,.042,.097);
  }
  panel(iron,.169,-.017,0,.36,.034,.186);
  panel(edge,0,.367,0,.051,.214,.207);
  // Lớp lon trên mặt thùng ben.
  const colors=[0xc7312b,0x168174,0x28447b,0xffb024,0x903662];
  for(let i=0;i<13;i++) for(let k=-3;k<=3;k++) {
    if (i<5 && Math.abs(k)<2) continue;
    const x=-.086-i*.102, y=.337+.108*Math.sin(i*.22)+.038*Math.cos(i*12+k*23);
    const can=part(bed,new THREE.CylinderGeometry(.041,.041,.116,10),colors[(i*3+k+5)%5],x,y,k*.113);
    can.rotation.set(k*i*7,.25,i*1.2);
    for(const s of [-1,1]) {
      const rim=part(bed,new THREE.CylinderGeometry(.042,.042,.008,10),steel,x,y,k*.113);
      rim.rotation.copy(can.rotation);
      rim.translateY(s*.055);
    }
  }
  for(const s of [-1,1]) panel(iron,-.717,.169,s*.255,1.36,.33,.316);
  panel(iron,-1.009,.169,0,.78,.33,.2);
  // Gom các chi tiết tĩnh để giảm số lần vẽ.
  for(const group of [bed,shell]) for(const material of [metal,matte,windows]) {
    const parts = group.children.filter(m=>m.material===material);
    if (!parts.length) continue;
    const geometries=parts.map(m=>{
      m.updateMatrix();
      group.remove(m);
      const geo=m.geometry.index ? m.geometry.toNonIndexed() : m.geometry;
      return geo.applyMatrix4(m.matrix);
    });
    const merged = new THREE.Mesh(mergeGeometries(geometries),material);
    merged.castShadow=merged.receiveShadow=true;
    group.add(merged);
  }
  return truck;
}

// time = 0 khi đáy lon chạm băng. Dùng chung quỹ đạo cho ván chơi và xem thử.
export function feedCan(can, time, entry, beltY, lane, yaw) {
  const {position,rotation} = can;
  can.visible = time >= -leadTime;
  if (!can.visible) return;
  const t = time + flight;
  position.z = lane;
  if (t < 0) {
    const u = 1+t/(leadTime-flight);
    // Giảm tốc dọc máng để vận tốc ngang liên tục khi rời mép.
    const dx = .825*(1-u*u*(3-2*u)) + (.14/flight)*(leadTime-flight)*u*u*(1-u);
    position.x = entry-.14-dx;
    position.y = beltY+drop+slope*dx+.006;
    rotation.set(0,yaw,-angle,'ZXY');
  } else if (time < 0) {
    const progress = t/flight;
    position.x = entry-.14*(1-progress);
    position.y = beltY+drop+.006*(1-progress)-launchSpeed*t-4.905*t*t;
    rotation.set(0,yaw,-angle*(1-progress),'ZXY');
  } else {
    const bounce = Math.max(0,4.905*time*(.106-time));
    position.y = beltY+bounce;
    rotation.set(0,yaw,0,'XYZ');
  }
}
