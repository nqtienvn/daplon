import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { HALF_PRESS, SIDE_STOP, SIDE_HEIGHT } from './crush.js';

export const GLINT_LAYER = 1;

function canvasMap(width,height,draw) {
  const c = document.createElement('canvas');
  c.width = width; c.height = height;
  draw(c.getContext('2d'));
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

// Bề mặt xước ngang và đồng hồ dùng chung cho mọi máy.
const grain = canvasMap(256,256,c => {
  c.fillStyle = '#fafafa'; c.fillRect(0,0,256,256);
  for (let i=0;i<1800;i++) {
    c.fillStyle = i%3 ? '#37322e0d' : '#ffffff80';
    c.fillRect(Math.random()*256,Math.random()*256,Math.random()*110,.7);
  }
});
const dial = canvasMap(256,256,c => {
  c.fillStyle='#f5f1dc'; c.fillRect(0,0,256,256); c.translate(128,128);
  c.font='bold 18px system-ui'; c.textAlign='center'; c.fillStyle='#202128'; c.fillText('BAR',0,63);
  for (let i=0;i<=40;i++) {
    c.save(); c.rotate((i-20)*.119);
    c.fillStyle = i>32 ? '#d33720' : '#222a32';
    c.fillRect(-2,-110,i%5 ? 3 : 6,i%5 ? 12 : 22);
    if (!(i%5)) c.fillText(i/5,0,-66);
    c.restore();
  }
  c.rotate(.65); c.fillStyle='#c1301a'; c.fillRect(-4,-92,8,114);
  c.beginPath(); c.arc(0,0,12,0,2*Math.PI); c.fill();
});
const sparkle = canvasMap(128,128,c => {
  c.translate(64,64);
  const g = c.createRadialGradient(0,0,0,0,0,62);
  g.addColorStop(0,'#ffffff'); g.addColorStop(.23,'#ffeac848'); g.addColorStop(1,'#ffffff00');
  c.fillStyle=g; c.fillRect(-64,-64,128,128);
  for(let j=0;j<4;j++){
    c.rotate(Math.PI/2); c.fillStyle='#fffdecc9';
    c.beginPath(); c.moveTo(0,61); c.lineTo(-3,0); c.lineTo(3,0); c.fill();
  }
});

// Gom chi tiết cùng vật liệu để giảm số lần vẽ trên điện thoại.
function batch(group) {
  const buckets = new Map();
  for (const mesh of [...group.children]) {
    if (!mesh.isMesh) continue;
    mesh.updateMatrix();
    const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
    g.applyMatrix4(mesh.matrix);
    if (!buckets.has(mesh.material)) buckets.set(mesh.material,[]);
    buckets.get(mesh.material).push(g);
    group.remove(mesh);
  }
  for (const [material,geos] of buckets) {
    const mesh = new THREE.Mesh(mergeGeometries(geos),material);
    mesh.castShadow = mesh.receiveShadow = !material.isMeshBasicMaterial;
    group.add(mesh);
    geos.forEach(g => g.dispose());
  }
}

export function createPress(beltY) {
  const press = new THREE.Group(), ram = new THREE.Group();
  const models = new Map();
  const steel = (color,metalness=.76,roughness=.29) =>
    new THREE.MeshStandardMaterial({ color, metalness, roughness, map:grain });
  const chrome=steel(0xe4ebef,.93,.16), iron=steel(0x435260), dark=steel(0x1b2430,.55,.38);
  const rubber=steel(0x121822,.1,.63), brass=steel(0xffbd54,.82,.22);
  const head = new THREE.Mesh(new RoundedBoxGeometry(HALF_PRESS*2,.035,HALF_PRESS*2,2,.003),steel(0xc3c9ce));
  head.castShadow=head.receiveShadow=true;
  ram.position.y=.2;
  ram.add(head); press.add(ram);
  const stop = new THREE.Mesh(new RoundedBoxGeometry(.15,.012,SIDE_HEIGHT,2,.003),
    new THREE.MeshPhysicalMaterial({color:0x98cde5,transparent:true,opacity:.19,depthWrite:false,roughness:.14}));
  stop.position.y=-.006;
  press.add(stop);
  let current;
  function build(machine) {
    const frame = new THREE.Group(), tool = new THREE.Group();
    const tier = ['base','air','inox','titan','tn15','tq20','tn30'].indexOf(machine.id);
    const span = [.19,.222,.258,.31,.286,.326,.368][tier];
    const trim = tier===3 ? brass : tier===6 ? iron : chrome;
    const enamel = new THREE.MeshPhysicalMaterial({
      color:machine.color, metalness:.27+tier*.09, roughness:Math.max(.16,.39-tier*.06),
      clearcoat:Math.min(1,.24+tier*.24), clearcoatRoughness:.14, map:grain,
    });
    const glow = new THREE.MeshBasicMaterial({ color:[0xffd977,0xff6744,0x4ffff2,0xffde88,0x66edff,0xffa4f9,0xe6f6ff][tier] });
    const label = new THREE.MeshBasicMaterial();
    const glints = [];
    const add = (parent,geo,mat,x,y,z) => {
      const mesh = new THREE.Mesh(geo,mat);
      mesh.position.set(x,y,z);
      parent.add(mesh);
      return mesh;
    };
    const block = (mat,x,y,z,w,h,d,r=.003,parent=frame) =>
      add(parent,new RoundedBoxGeometry(w,h,d,2,r),mat,x,y,z);
    const cyl = (mat,x,y,z,r,h,parent=frame,n=32) =>
      add(parent,new THREE.CylinderGeometry(r,r,h,n),mat,x,y,z);
    function disc(mat,x,y,z,r,h,parent=frame,n=32) {
      const m=cyl(mat,x,y,z,r,h,parent,n);
      m.rotation.x=Math.PI/2;
      return m;
    }
    function bolt(x,y,z,parent=frame) {
      disc(iron,x,y,z,.006,.003,parent,16);
      disc(chrome,x,y,z+.002,.0046,.004,parent,6);
      disc(dark,x,y,z+.0042,.002,.001,parent,6);
    }
    function gauge(x,y,z,r) {
      disc(dark,x,y,z,r+.005,.013);
      disc(chrome,x,y,z+.006,r+.002,.006);
      add(frame,new THREE.CircleGeometry(r,40),new THREE.MeshBasicMaterial({map:dial}),x,y,z+.0095);
    }
    function hose(s,width) {
      const points = [[width,.378,-.012],[width+.035,.38,-.012],[width+.059,.315,-.045],
        [width+.048,.212,-.129],[width-.012,.16,-.17]];
      const path = new THREE.CatmullRomCurve3(points.map(([x,y,z])=>new THREE.Vector3(s*x,y,z)));
      add(frame,new THREE.TubeGeometry(path,32,.0065,10,false),rubber,0,0,0);
      for (const i of [.04,.09,.86,.91]) {
        const p=path.getPoint(i), m=cyl(i<.1?brass:chrome,p.x,p.y,p.z,.009,.009,frame,8);
        m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),path.getTangent(i));
      }
    }
    function buildHorizontal() {
      // Y chạy dọc piston, Z hướng lên. Khung nối hai má đi dưới băng.
      block(dark,0,.202,-.16,span,.61,.048,.012);
      block(enamel,0,.39,-.04,span-.052,.27,.223,.025);
      block(enamel,0,.421,.055,span-.09,.222,.088,.018);
      block(trim,0,.285,0,span-.036,.028,.176,.008);
      block(enamel,0,-.079,-.101,.188,.045,.135,.01);
      block(trim,0,-.045,-.079,.152,.088,.017);
      block(iron,0,-.007,.084,.152,.015,.006);
      block(glow,0,-.016,.084,.109,.003,.003);
      cyl(chrome,0,.15,0,.026,.29,tool);
      cyl(trim,0,.042,0,.047,.028,tool);
      block(enamel,0,.023,0,.114,.012,.17,.005,tool);
      for (const [y,r,h,m] of [[.265,.066,.02,dark],[.251,.058,.009,trim],[.243,.041,.01,rubber]]) {
        cyl(m,0,y,0,r,h);
      }
      for(const sign of [-1,1]) {
        const x=sign*(span/2-.032);
        block(trim,sign*.073,-.006,0,.005,.014,.174);
        block(enamel,sign*.081,-.074,-.036,.021,.046,.028);
        cyl(chrome,sign*.038,.15,.052,.007,.27,tool);
        cyl(dark,sign*.038,.261,.052,.012,.026);
        block(glow,sign*.049,.015,.087,.009,.028,.003);
        if (tier===4) {
          cyl(enamel,x,.39,.044,.046,.258);
          for (const y of [.268,.308,.476,.513]) cyl(chrome,x,y,.044,.048,.012);
          cyl(dark,x,.254,.044,.037,.019);
          cyl(trim,x,.241,.044,.024,.009,frame,8);
        } else if (tier===5) {
          block(enamel,x,.398,.03,.082,.258,.15,.023);
          for(let i=0;i<7;i++) block(dark,x,.306+i*.015,.105,.05,.007,.005).rotation.z=sign*.24;
          const hub = sign*.074;
          disc(iron,hub,.462,.104,.055,.014);
          disc(dark,hub,.462,.113,.047,.006);
          add(frame,new THREE.TorusGeometry(.048,.002,8,48),glow,hub,.462,.117);
          for(let i=0;i<12;i++) {
            const angle=i*Math.PI/6;
            block(chrome,hub+.029*Math.cos(angle),.462+.029*Math.sin(angle),.118,.033,.008,.005)
              .rotation.z=angle+.38;
          }
          disc(enamel,hub,.462,.12,.016,.012);
          bolt(hub,.462,.127);
        } else {
          block(enamel,x,.393,.011,.09,.303,.187,.033).rotation.z=sign*.085;
          block(iron,x,.403,.103,.044,.205,.005,.002).rotation.z=sign*.085;
          for(let i=0;i<11;i++) block(enamel,x,.321+i*.016,.109,.056,.012,.012,.004)
            .rotation.z=sign*.32;
          for(const dx of [-.026,.026]) block(glow,x+dx,.403,.109,.003,.176,.004);
          for(let i=0;i<3;i++) block(i===0 ? glow : trim,sign*.046,.435+i*.025,.102,.102,.008,.006)
            .rotation.z=sign*.38;
          for(const y of [.28,.501]) bolt(x,y,.105);
        }
      }
      if (tier===4) gauge(0,.461,.102,.039);
      block(glow,0,.284,.09,span-.094,.005,.004);
    }
    function buildVertical() {
      // Đế, xà dọc và piston bắt vào mặt dập.
      block(dark,0,-.072,-.06,span+.03,.055,.29,.009);
      block(enamel,0,-.043,-.06,span+.016,.012,.27);
      block(iron,0,-.106,-.065,span+.054,.017,.325);
      block(dark,0,-.117,-.062,span+.018,.008,.263);
      for(const s of [-1,1]) {
        for(const z of [-.163,.039]) cyl(trim,s*(span/2-.013),-.124,z,.009,.009,frame,6);
        block(enamel,s*(span/2-.033),-.124,-.06,.007,.007,.156);
      }
      for(let j=-3;j<=3;j++) block(iron,0,-.124,-.061+.02*j,span*.52,.007,.008);
      block(enamel,0,.174,-.182,span-.04,.48,.071,.011);
      block(dark,0,.171,-.142,span-.066,.386,.012);
      block(enamel,0,.38,-.052,span,.137,.295,.013);
      block(dark,0,.313,-.05,span+.008,.025,.3,.005);
      cyl(chrome,0,.122,0,.021,.244,tool);
      cyl(iron,0,.034,0,.043,.032,tool);
      cyl(trim,0,.051,0,.038,.009,tool);
      block(enamel,0,.023,0,.119,.012,.118,.003,tool);
      for (const s of [-1,1]) {
        bolt(.042*s,0,.055,tool);
        bolt(s*(span/2-.016),-.071,.085);
        cyl(iron,s*(span/2-.028),.164,-.133,.014,.35);
        for(const y of [.002,.263,.296]) cyl(trim,s*(span/2-.028),y,-.133,.019,.016);
        block(trim,s*(span/2-.016),.385,.097,.01,.099,.005);
        for (const y of [.345,.424]) bolt(s*(span/2-.016),y,.101);
      }
      // Cổ xi-lanh với vành khóa, gioăng và nắp bảo dưỡng.
      for (const [y,r,h,m] of [[.291,.055,.027,iron],[.273,.043,.012,trim],[.264,.03,.009,rubber],
        [.49,.058,.097,enamel],[.455,.065,.012,trim],[.54,.063,.014,iron],[.55,.041,.009,trim]]) cyl(m,0,y,0,r,h);
      for(let j=0;j<6;j++) cyl(chrome,.051*Math.cos(j*Math.PI/3),.55,.051*Math.sin(j*Math.PI/3),.005,.008,frame,6);
      if (tier===0) {
        for(let i=-3;i<=3;i++) block(dark,i*.02,.331,.097,.01,.022,.004,.001).rotation.z=-.4;
      } else {
        hose(-1,span/2); hose(1,span/2);
        block(glow,0,.311,.102,span-.04,.004,.004,.001);
        for(const s of [-1,1]) {
          cyl(chrome,s*.039,.145,0,.006,.23,tool);
          cyl(iron,s*.039,.283,0,.011,.039);
        }
      }
      if(tier===1) {
        gauge(-.071,.474,.028,.027);
        for(let j=0;j<4;j++) cyl(iron,0,.472+j*.015,0,.059,.004);
      }
      if(tier===2) {
        block(chrome,0,.481,-.03,.214,.085,.218,.012);
        block(dark,0,.48,.081,.174,.062,.012);
        gauge(-.054,.48,.086,.023);
        for(let i=0;i<8;i++) block(i<6?glow:iron,-.01+i*.011,.482,.09,.006,.022,.006,.001);
        for(const s of [-1,1]) {
          block(chrome,s*.105,.136,-.155,.042,.425,.08,.008);
          block(glow,s*.105,.134,-.113,.006,.326,.004,.001);
        }
      }
      if(tier===3) {
        block(dark,0,.467,-.016,.289,.106,.217,.02);
        for(const s of [-1,1]) {
          const x=s*.102;
          block(enamel,s*.13,.135,-.153,.055,.428,.096,.01);
          block(dark,s*.13,.137,-.101,.031,.319,.009);
          block(glow,s*.13,.139,-.095,.007,.291,.005);
          disc(iron,x,.462,.096,.055,.027);
          disc(dark,x,.462,.114,.049,.015);
          add(frame,new THREE.TorusGeometry(.044,.004,10,48),trim,x,.462,.124);
          for(let j=0;j<8;j++) {
            const a=j*Math.PI/4;
            block(trim,x+.027*Math.cos(a),.462+.027*Math.sin(a),.123,.031,.006,.006,.002).rotation.z=a;
          }
          disc(trim,x,.462,.124,.016,.011,frame,8);
          bolt(x,.462,.131);
        }
        gauge(0,.468,.099,.032);
        block(trim,0,.026,0,.121,.01,.123,.002,tool);
        block(glow,0,.016,0,.112,.003,.113,.001,tool);
      }
    }
    if (machine.horizontal) buildHorizontal();
    else buildVertical();
    // Bảng tên ở mặt trước, nằm trên mặt máy khi chuyển sang dập ngang.
    const width = span-(machine.horizontal ? .129 : .056);
    block(trim,0,.372,.1,width+.009,.058,.009);
    block(dark,0,.372,.106,width+.004,.053,.005);
    add(frame,new THREE.PlaneGeometry(width,.046),label,0,.372,.109);
    for(let j=0;j<[0,2,5,9,10,12,14][tier];j++) {
      const star = new THREE.Sprite(new THREE.SpriteMaterial({
        map:sparkle, blending:THREE.AdditiveBlending, transparent:true, depthWrite:false,
      }));
      star.layers.set(GLINT_LAYER);
      const side=j%2 ? -1 : 1;
      star.position.set(side*(span/2-.016),.345+.079*(j%3===0?1:0),.108);
      if(j>=4) star.position.set(side*.107,.462+.044*Math.cos(j),.133);
      if(tier===2 && j===4) star.position.set(-.052,.506,.103);
      if(j===8) star.position.set(.012,.315,.107);
      if (machine.horizontal) {
        star.position.set(side*(span/2-.032),.286+.035*Math.floor(j/2),tier===4 ? .095 : .119);
        if (j<2) star.position.set(side*.05,.016,.09);
      }
      star.scale.setScalar(.03);
      glints.push(star);
      frame.add(star);
    }
    batch(frame); batch(tool);
    press.add(frame); ram.add(tool);
    return {frame,tool,label,glints,enamel,tier};
  }
  function select(machine,custom={}) {
    if (!models.has(machine.id)) models.set(machine.id,build(machine));
    current=models.get(machine.id);
    for(const model of models.values()) model.frame.visible=model.tool.visible=model===current;
    current.enamel.color.set(custom.color || machine.color);
    const name = custom.name || machine.name;
    if (name !== current.name) {
      current.name=name;
      current.label.map?.dispose();
      current.label.map=canvasMap(768,192,c=>{
        c.fillStyle='#0b1119'; c.fillRect(0,0,768,192);
        c.font='900 116px system-ui'; c.textBaseline='middle'; c.textAlign='center';
        c.fillStyle=current.tier===3?'#ffe49b':'#eef7ff';
        c.fillText(name,384,94,728);
      });
      current.label.needsUpdate=true;
    }
    orient(machine.horizontal);
  }
  function orient(horizontal) {
    press.rotation.x=horizontal ? -Math.PI/2 : 0;
    press.position.set(0,beltY + (horizontal ? SIDE_HEIGHT/2 : 0),horizontal ? SIDE_STOP : 0);
    head.scale.z=horizontal ? SIDE_HEIGHT/(2*HALF_PRESS) : 1;
    stop.visible=!!horizontal;
  }
  function shimmer(time,low) {
    current.glints.forEach((star,i)=>{
      const pulse=Math.pow(Math.max(0,Math.sin(time*2.2+i*2.4)),6);
      star.visible = !low || i<2;
      star.material.opacity=.18+.82*pulse;
      star.material.rotation=.2+time*.34;
      star.scale.setScalar(.014+pulse*(.027+current.tier*.012));
    });
    current.enamel.envMapIntensity = 1+current.tier*(.16+.1*Math.sin(time*2));
  }
  return {press,ram,head,select,shimmer};
}
