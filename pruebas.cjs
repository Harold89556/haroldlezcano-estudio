const assert=require('node:assert/strict'),fs=require('fs'),path=require('path');
const jsdom=require('jsdom');
const {JSDOM,VirtualConsole}=jsdom;
const base=__dirname,html=fs.readFileSync(path.join(base,'index.html'),'utf8');
function iniciar(hash=''){
 const errors=[];const vc=new VirtualConsole();vc.on('jsdomError',e=>errors.push(e.message));const dom=new JSDOM(html,{url:'https://harold-lezcano-estudio.web.app/'+hash,runScripts:'outside-only',virtualConsole:vc});const w=dom.window;w.structuredClone=structuredClone;const opens=[];w.__opened=opens;w.__bloquearSalidaWhatsApp=true;w.open=url=>opens.push(url);w.fetch=async()=>{throw Error('Red simulada sin conexión');};
 require('node:vm').runInContext(['estudio-datos.js','estudio-i18n.js','estudio-i18n-mas.js','estudio-i18n-asia.js','cotizador.js','cotizador-visual.js','interfaz.js','cotizador-asistente.js','mejoras.js','estudio.js'].map(f=>fs.readFileSync(path.join(base,f),'utf8')).join('\n'),dom.getInternalVMContext());w.onload();w.onload=null;
 const d=w.document;const set=(id,v)=>{d.getElementById(id).value=String(v);};const price=()=>d.getElementById('precioFinal').textContent;
 const listo=()=>{w.switchTab('cotizacion');set('estilo','Realista');w.onEstiloChange();set('tecnica','Oleo');w.onTecnicaChange();set('tema','Retrato');w.onTemaChange();set('tamano_predefinido','30x40');w.handleTamanoChange();set('envio_nombre','Cliente de prueba');set('fotos_referencia','No, necesito asesoramiento');};
 return {w,d,set,price,opens,listo,errors};
}
const results=[];function test(name,fn){try{fn();results.push({prueba:name,resultado:'OK'});}catch(e){results.push({prueba:name,resultado:'FALLO',detalle:e.stack});process.exitCode=1;}}
test('1. Óleo 30x40 → Carbonilla sin TypeError',()=>{const a=iniciar();a.listo();a.set('tecnica','Carbonilla');a.w.onTecnicaChange();assert.equal(a.d.getElementById('tamano_predefinido').value,'');assert.ok(a.d.getElementById('tamano_predefinido').selectedIndex>=0);assert.equal(a.errors.length,0);});
test('2. Retrato con extras → Paisaje sin cargos invisibles',()=>{const a=iniciar();a.listo();a.set('personas',2);a.set('mascotas',1);a.w.calcular();assert.equal(a.price(),'1.220.000 ₲');a.set('tema','Paisaje');a.w.onTemaChange();assert.equal(a.price(),'700.000 ₲');assert.equal(a.d.getElementById('personas').value,'0');});
test('3. CM → IN → M conserva dimensión y precio',()=>{const a=iniciar();a.listo();a.set('tamano_predefinido','personalizado');a.set('ancho_cm',50);a.set('alto_cm',70);a.w.handleTamanoChange();const expected=a.price();for(const unit of ['in','m','cm']){a.w.setUnidad(unit,{currentTarget:a.d.getElementById('btn-uni-'+unit)});assert.equal(a.price(),expected);assert.equal(a.w.obtenerDimensiones().ancho,50);assert.equal(a.w.obtenerDimensiones().alto,70);}});
test('4. Estándar 30x40 y personalizado (ambas orientaciones)',()=>{const a=iniciar();a.listo();const expected=a.price();for(const [w,h] of [[30,40],[40,30]]){a.set('tamano_predefinido','personalizado');a.set('ancho_cm',w);a.set('alto_cm',h);a.w.handleTamanoChange();assert.equal(a.price(),expected);}});
test('5. Circular: WhatsApp usa diámetro sin alto viejo',()=>{const a=iniciar();a.listo();a.set('forma_lienzo','Circular');a.w.onFormaChange();a.set('tamano_predefinido','personalizado');a.set('ancho_cm',50);a.set('alto_cm',999);a.w.handleTamanoChange();a.w.enviarObra();assert.equal(a.opens.length,1);const txt=new URL(a.opens[0]).searchParams.get('text');assert.match(txt,/Diámetro 50 cm/);assert.ok(!txt.includes('999'));});
test('6. Factura legal: mismo precio final e IVA incluido, sin desglose',()=>{const a=iniciar();a.listo();assert.equal(a.price(),'700.000 ₲');a.d.getElementById('factura').checked=true;a.w.toggleFactura();assert.equal(a.price(),'700.000 ₲');assert.match(a.d.querySelector('.nota').textContent,/IVA incluido/);assert.ok(!/Base:|IVA:|Seña:|Total:/.test(a.d.getElementById('desglose').textContent));assert.equal(a.d.getElementById('factura-datos').style.display,'block');a.set('razon','Estudio de prueba');a.set('ruc','80000000-1');a.w.enviarObra();assert.ok(a.opens.length);const text=new URL(a.opens.at(-1)).searchParams.get('text');assert.match(text,/700\.000 ₲ \(IVA incluido\)/);assert.ok(!/Base:|Seña:/.test(text));assert.match(text,/Factura Legal:\* Sí/);});
test('7. Restauración digital y compleja: contado al aprobar muestra',()=>{const a=iniciar();a.listo();a.set('estilo','Restauracion');a.w.onEstiloChange();for(const tipo of ['Digital','Digital Compleja']){a.set('tipo_restauracion',tipo);a.w.updateUI();a.w.calcular();assert.equal(a.d.getElementById('pago-container').style.display,'none');assert.match(a.d.getElementById('desglose').textContent,/Contado al aprobar la muestra/);assert.ok(!a.d.getElementById('desglose').textContent.includes('Seña'));a.w.enviarObra();assert.match(new URL(a.opens.at(-1)).searchParams.get('text'),/Contado \(Tras aprobar muestra\)/);}});
test('8. CSS escritorio: flex solo para active; inactivos ocultos',()=>{const css=fs.readFileSync(path.join(base,'style.css'),'utf8');assert.match(css,/#tab-cotizacion\.active\s*\{\s*display:\s*flex/);assert.match(css,/#tab-curso\.active\s*\{\s*display:\s*flex/);assert.ok(!/#tab-(cotizacion|curso)\s*\{\s*display:\s*flex/.test(css));assert.match(css,/\.tab-content:not\(\.active\)\s*\{[^}]*display:\s*none\s*!important/);const a=iniciar();assert.equal(a.d.querySelectorAll('.bottom-nav .tab-btn').length,3);assert.equal(a.d.getElementById('tab-galeria'),null);a.w.switchTab('cotizacion');a.w.switchTab('galeria');assert.equal(a.d.getElementById('tab-cotizacion').hidden,true);assert.equal(a.d.getElementById('tab-inicio').hidden,false);assert.ok(a.d.querySelector('#tab-inicio #galeria-inicio #vista-albumes'));assert.ok(a.d.querySelector('#tab-inicio img.artista-foto'));assert.equal(a.w.location.hash,'#galeria');});
test('9. Inscripción: bloquea vacío y edad menor de 8',()=>{const a=iniciar();a.w.enviarInscripcion();assert.equal(a.opens.length,0);a.set('c_nom','Alumno de prueba');a.set('c_edad',7);a.w.enviarInscripcion();assert.equal(a.opens.length,0);a.set('c_edad',8);a.w.enviarInscripcion();assert.equal(a.opens.length,1);});
test('10. Alt, selectores nativos, labels y rutas persistentes',()=>{const a=iniciar('#galeria/retrato/2');assert.equal(a.d.querySelectorAll('img:not([alt])').length,0);assert.equal(a.d.querySelectorAll('.custom-select-trigger').length,0);assert.equal(a.d.getElementById('imageModal').hidden,false);assert.ok(a.d.getElementById('modalImg').src.includes('20240514-183243'));a.w.closeModal();assert.equal(a.w.location.hash,'#galeria/retrato');assert.equal(a.d.getElementById('imageModal').hidden,true);for(const c of a.d.querySelectorAll('input[id]:not([type=checkbox]), select[id], textarea[id]'))assert.ok(a.d.querySelector('label[for="'+c.id+'"]'),'label '+c.id);});
test('11. Conserva las 152 imágenes y los conteos por categoría',()=>{const a=iniciar();const seed=JSON.parse(fs.readFileSync(path.join(base,'galeria-seed.json'),'utf8'));assert.equal(seed.length,152);assert.equal(a.d.querySelectorAll('#mainGallery .gallery-item').length,152);for(const [cat,n] of Object.entries({retrato:63,paisaje:15,escultura:19,mural:15,abstracto:1,animales:9,vehiculos:4,bodegones:9,personajes:4,otros:8,estudio:1,sacro:4}))assert.equal(seed.filter(i=>i.category===cat).length,n,cat);});
test('12. Precios remotos válidos actualizan óleo, carbonilla, extras y esculturas',()=>{const a=iniciar();a.listo();const p=a.w.EstudioDatos.clone(a.w.ESTUDIO_DEFAULTS.precios);p.matriz['30x40'].realista=810000;a.w.aplicarPrecios(a.w.EstudioDatos.validatePrices(p));assert.equal(a.price(),'810.000 ₲');a.set('estilo','Escultura');a.w.onEstiloChange();a.set('tipo_escultura','Busto');a.w.onTipoEsculturaChange();a.w.calcular();assert.equal(a.price(),'8.000.000 ₲');a.set('estilo','Mural');a.w.onEstiloChange();a.w.setUnidad('m',{currentTarget:a.d.getElementById('btn-uni-m')});a.set('mural_ancho','3');a.set('mural_alto','2');a.w.calcular();assert.equal(a.price(),'A consultar');});
test('13. Configuración malformada rechazada y mezcla de galería no pierde originales',()=>{const a=iniciar();const p=a.w.EstudioDatos.clone(a.w.ESTUDIO_DEFAULTS.precios);p.matriz['30x40'].realista=-1;assert.throws(()=>a.w.EstudioDatos.validatePrices(p));const seed=JSON.parse(fs.readFileSync(path.join(base,'galeria-seed.json'),'utf8'));const merged=a.w.EstudioDatos.mergeGallery(seed,[{id:'nueva',url:'https://example.com/foto.jpg',category:'otros',order:200,caption:''},{...seed[0],hidden:true}]);assert.equal(merged.length,153);assert.equal(merged.find(i=>i.id===seed[0].id).hidden,true);assert.ok(merged.some(i=>i.id==='nueva'));});
test('14. Sin porcentajes en selects y picker múltiple disponible',()=>{const a=iniciar();for(const opt of a.d.querySelectorAll('select option'))assert.ok(!opt.textContent.includes('%'));assert.equal(a.d.getElementById('referencias_archivos').multiple,true);assert.equal(a.d.getElementById('referencias_archivos').accept,'image/*');});
test('15. Personalizado 35x67 interpola por área (óleo y acrílico)',()=>{const a=iniciar();a.listo();a.set('tema','Paisaje');a.w.onTemaChange();a.set('tamano_predefinido','personalizado');a.w.handleTamanoChange();a.set('ancho_cm',35);a.set('alto_cm',67);a.w.calcular();assert.equal(a.price(),'1.131.000 ₲');a.set('tema','Retrato');a.w.onTemaChange();a.set('tamano_predefinido','personalizado');a.w.handleTamanoChange();a.set('ancho_cm',35);a.set('alto_cm',67);a.w.calcular();assert.equal(a.price(),'1.131.000 ₲');a.set('tecnica','Acrilico');a.w.onTecnicaChange();a.set('tema','Retrato');a.w.onTemaChange();a.set('tamano_predefinido','personalizado');a.w.handleTamanoChange();a.set('ancho_cm',35);a.set('alto_cm',67);a.w.calcular();assert.equal(a.price(),Math.round(1131000*0.85).toLocaleString('es-PY')+' ₲');a.set('ancho_cm',10);a.set('alto_cm',10);a.w.calcular();assert.ok(a.w.presupuesto().base>=85000);a.set('ancho_cm',200);a.set('alto_cm',200);a.w.calcular();assert.ok(a.w.presupuesto().base>0);});
test('16. Guías visuales: tarjetas y escala en cotizador',()=>{const a=iniciar();a.listo();assert.ok(a.d.querySelectorAll('#guias-estilo .guia-card').length>=4);const first=a.d.querySelector('#guias-estilo .guia-card');first.click();assert.ok(a.d.getElementById('estilo').value);assert.ok(a.d.querySelector('#guias-estilo .guia-card.active'));assert.equal(a.d.querySelector('#guias-estilo .guia-card.active').getAttribute('aria-selected'),'true');assert.ok(a.d.getElementById('vista-escala'));a.set('tamano_predefinido','30x40');a.w.handleTamanoChange();assert.match(a.d.getElementById('vista-escala').textContent,/Persona de 1,70 m/);});
test('17. Config del sitio: ventanas, desenfoque y valores por defecto',()=>{const a=iniciar();const D=a.w.EstudioDatos;const base=D.clone(a.w.ESTUDIO_DEFAULTS.sitio);const ok=D.validateSite({...base,ventanasOpacidad:0.8,fondoDesenfoque:12,fondoOpacidad:0.4});assert.equal(ok.ventanasOpacidad,0.8);assert.equal(ok.fondoDesenfoque,12);assert.equal(ok.fondoOpacidad,0.4);assert.equal(a.w.ESTUDIO_VENTANAS_OPACIDAD_DEFAULT,0.55);assert.equal(a.w.ESTUDIO_FONDO_DESENFOQUE_DEFAULT,0);assert.throws(()=>D.validateSite({...base,ventanasOpacidad:1.2}));assert.throws(()=>D.validateSite({...base,fondoDesenfoque:21}));assert.throws(()=>D.validateSite({...base,fondoDesenfoque:-1}));const plain=D.validateSite(base);assert.equal(plain.ventanasOpacidad,undefined);assert.equal(plain.fondoDesenfoque,undefined);});
test('18. Abstracto es un estilo, sin precio inventado, y las guías por defecto no usan fotos de la galería',()=>{const a=iniciar();a.listo();
  const estilos=[...a.d.querySelectorAll('#estilo option')].map(o=>o.value);
  assert.ok(estilos.includes('Abstracto'));
  const temas=[...a.d.querySelectorAll('#tema option')].map(o=>o.value);
  assert.ok(!temas.includes('Abstracto'));
  const guiaEstilos=[...a.d.querySelectorAll('#guias-estilo .guia-card')].map(c=>c.getAttribute('data-value'));
  assert.ok(guiaEstilos.includes('Abstracto'));
  assert.ok(![...a.d.querySelectorAll('#guias-tema .guia-card')].some(c=>c.getAttribute('data-value')==='Abstracto'));
  a.set('estilo','Abstracto');a.w.onEstiloChange();a.set('tecnica','Oleo');a.w.onTecnicaChange();
  const temasAbs=[...a.d.querySelectorAll('#tema option')].map(o=>o.value).filter(Boolean);
  assert.ok(temasAbs.includes('CampoColor') && temasAbs.includes('Geometrico') && temasAbs.includes('Gestual') && temasAbs.includes('Materia') && temasAbs.includes('Emocion'));
  assert.ok(!temasAbs.includes('Retrato') && !temasAbs.includes('Paisaje') && !temasAbs.includes('Bodegon'));
  a.set('tema','CampoColor');a.w.onTemaChange();a.set('tamano_predefinido','30x40');a.w.handleTamanoChange();a.w.calcular();
  assert.equal(a.price(),'A consultar');assert.equal(a.w.presupuesto().consultar,true);
  a.set('tecnica','Carbonilla');a.w.onTecnicaChange();a.set('color_lapiz','Sin color');a.set('tamano_predefinido','21x30');a.w.handleTamanoChange();a.w.calcular();
  const carb=a.w.presupuesto();assert.ok(carb&&!carb.consultar);assert.match(a.price(),/\d/);
  const items=a.w.ESTUDIO_GUIAS_DEFAULT.items;
  assert.ok(items['estilo:Abstracto']);
  for(const [k,v] of Object.entries(items)){
    assert.ok(v.url.startsWith('img/guias/'),k+' '+v.url);
    assert.ok(!/postimg|instagram|img\/galeria|\/galeria\//i.test(v.url),k+' '+v.url);
  }
});
test('19. Medidas personalizadas actualizan escala, select y unidades',()=>{const a=iniciar();a.listo();
  a.set('tamano_predefinido','70x100');a.w.handleTamanoChange();
  assert.equal(a.d.getElementById('ancho_cm').value,'70');
  assert.equal(a.d.getElementById('alto_cm').value,'100');
  assert.match(a.d.getElementById('vista-escala').textContent,/70\s*×\s*100/);
  const fire=(id,v)=>{a.d.getElementById(id).value=String(v);a.w.onMedidaManualInput();};
  fire('ancho_cm',200);fire('alto_cm',100);
  assert.equal(a.d.getElementById('tamano_predefinido').value,'personalizado');
  assert.equal(a.w.obtenerDimensiones().ancho,200);
  assert.equal(a.w.obtenerDimensiones().alto,100);
  assert.match(a.d.getElementById('vista-escala').textContent,/200\s*×\s*100/);
  const precioCustom=a.price();
  a.set('tamano_predefinido','70x100');a.w.handleTamanoChange();
  assert.equal(a.d.getElementById('ancho_cm').value,'70');
  assert.equal(a.d.getElementById('alto_cm').value,'100');
  assert.notEqual(a.price(),precioCustom);
  a.w.setUnidad('in',{currentTarget:a.d.getElementById('btn-uni-in')});
  assert.equal(a.w.obtenerDimensiones().ancho,70);
  assert.equal(a.w.obtenerDimensiones().alto,100);
  assert.ok(Math.abs(Number(a.d.getElementById('ancho_cm').value)-Number((70/2.54).toFixed(2)))<1e-9);
  fire('ancho_cm',(200/2.54).toPrecision(12));fire('alto_cm',(100/2.54).toPrecision(12));
  assert.equal(a.d.getElementById('tamano_predefinido').value,'personalizado');
  assert.ok(Math.abs(a.w.obtenerDimensiones().ancho-200)<1e-6);
  assert.ok(Math.abs(a.w.obtenerDimensiones().alto-100)<1e-6);
  a.w.setUnidad('cm',{currentTarget:a.d.getElementById('btn-uni-cm')});
  assert.ok(Math.abs(Number(a.d.getElementById('ancho_cm').value)-200)<1e-6);
});

test('20. Asistente: precio en vivo, chips y sugerencias de presupuesto',()=>{
  const a=iniciar();a.listo();
  a.set('tema','Paisaje');a.w.onTemaChange();
  a.set('tamano_predefinido','70x100');a.w.handleTamanoChange();
  a.w.AsistentePedido.abrir();
  a.d.querySelector('#asistente-opciones .guia-card[data-value="oleo"]').click();
  a.w.AsistentePedido.irA('tamano');
  const bar=a.d.getElementById('asistente-precio-bar');
  const vivo=a.d.getElementById('asistente-precio-vivo');
  assert.equal(bar.hidden,false);
  assert.match(vivo.textContent,/2\.715\.000/);
  assert.match(a.d.querySelector('#asistente-precio-bar .asistente-iva').textContent,/IVA incluido/);
  assert.ok(a.d.querySelector('.asistente-chip[data-paso="trabajo"]'));
  assert.ok(a.d.querySelector('.asistente-chip[data-paso="estilo"]'));
  assert.ok(a.d.querySelector('.asistente-chip[data-paso="tamano"]'));
  const sugs=a.w.AsistentePedido.sugerencias();
  const keys=sugs.map(s=>s.cambios.tamano_predefinido);
  assert.ok(keys.includes('50x70'),JSON.stringify(sugs));
  assert.ok(keys.includes('70x100'),JSON.stringify(sugs));
  assert.ok(keys.includes('100x120'),JSON.stringify(sugs));
  const actual=sugs.find(s=>s.actual);
  assert.equal(actual&&actual.cambios.tamano_predefinido,'70x100');
  sugs.forEach(s=>{assert.equal(/%/.test(s.precio||''),false);assert.ok(s.precio);});
  const chica=sugs.find(s=>s.cambios.tamano_predefinido==='50x70'&&!s.cambios.tecnica);
  a.w.AsistentePedido.aplicarSugerencia(chica);
  assert.equal(a.d.getElementById('tamano_predefinido').value,'50x70');
  assert.match(a.d.getElementById('asistente-precio-vivo').textContent,/1\.570\.000/);
  assert.match(a.d.getElementById('vista-escala').textContent,/50\s*×\s*70/);
  a.w.AsistentePedido.irA('trabajo');
  a.d.querySelector('#asistente-opciones .guia-card[data-value="acrilico"]').click();
  assert.equal(a.d.getElementById('tecnica').value,'Acrilico');
  assert.equal(a.d.getElementById('tamano_predefinido').value,'50x70');
  assert.match(a.d.getElementById('asistente-precio-vivo').textContent,/1\.334\.500/);
  // mural: A consultar, sin precios inventados
  a.d.querySelector('#asistente-opciones .guia-card[data-value="mural"]').click();
  a.w.setUnidad('m',{currentTarget:a.d.getElementById('btn-uni-m')});a.set('mural_ancho','3');a.set('mural_alto','2');a.w.calcular();
  a.w.AsistentePedido.irA('tamano_mural');
  assert.match(a.d.getElementById('asistente-precio-vivo').textContent,/A consultar/);
  assert.equal(a.w.AsistentePedido.sugerencias().length,0);
  assert.equal(/%/.test(a.d.getElementById('asistente-pedido').textContent),false);
});


test('21. Carbonilla muestra guías de dibujo, sin espatulado ni marcos de lienzo, y conserva la tarifa de la tabla',()=>{
  const a=iniciar();a.listo();
  a.set('tecnica','Carbonilla');a.w.onTecnicaChange();
  const estilosVis=[...a.d.querySelectorAll('#estilo option')].filter(o=>o.value&&!o.hidden).map(o=>o.value);
  assert.ok(estilosVis.includes('Realista'));
  assert.ok(estilosVis.includes('Hiperrealista'));
  assert.ok(estilosVis.includes('Bocetado'));
  assert.ok(!estilosVis.includes('Espatulado'),JSON.stringify(estilosVis));
  const cards=[...a.d.querySelectorAll('#guias-estilo .guia-card')].map(c=>c.getAttribute('data-value'));
  assert.ok(!cards.includes('Espatulado'),JSON.stringify(cards));
  const real=a.d.querySelector('#guias-estilo .guia-card[data-value="Realista"] img');
  assert.ok(real&&/carbonilla-estilo-realista/.test(real.getAttribute('src')),real&&real.getAttribute('src'));
  const hiper=a.d.querySelector('#guias-estilo .guia-card[data-value="Hiperrealista"] img');
  assert.ok(hiper&&/carbonilla-estilo-hiperrealista/.test(hiper.getAttribute('src')));
  const stepEnm=a.d.getElementById('step-enmarcado');
  assert.equal(stepEnm && stepEnm.style.display,'none');
  a.w.AsistentePedido.abrir();
  assert.ok(!a.w.AsistentePedido.pasos().some(s=>s.id==='marco'));
  a.set('estilo','Hiperrealista');a.w.onEstiloChange();
  a.set('color_lapiz','Sin color');
  a.set('tamano_predefinido','21x30');a.w.handleTamanoChange();a.w.calcular();
  const p=a.w.presupuesto();
  assert.ok(p&&!p.consultar);
  assert.match(a.price(),/\d/);
  const items=a.w.ESTUDIO_GUIAS_DEFAULT.items;
  assert.ok(items['estilo:Realista:Carbonilla'].url.startsWith('img/guias/carbonilla-'));
  assert.ok(items['estilo:Realista:Acrilico'].url.startsWith('img/guias/acrilico-'));
  for(const [k,v] of Object.entries(items)){
    assert.ok(v.url.startsWith('img/guias/'),k);
    assert.ok(!/postimg|instagram|img\/galeria|\/galeria\//i.test(v.url),k);
  }
  // el asistente resuelve la guía de dibujo
  a.w.AsistentePedido.abrir();
  a.d.querySelector('#asistente-opciones .guia-card[data-value="carbonilla"]').click();
  a.w.AsistentePedido.irA('estilo');
  const asImgs=[...a.d.querySelectorAll('#asistente-opciones .guia-card img')].map(i=>i.getAttribute('src')).join(' ');
  assert.match(asImgs,/carbonilla-estilo-realista/);
  assert.ok(!/img\/guias\/estilo-realista\.webp/.test(asImgs),asImgs);
  assert.ok(!a.d.querySelector('#asistente-opciones .guia-card[data-value="Espatulado"]'));
  const bocetoCard=a.d.querySelector('#asistente-opciones .guia-card[data-value="Bocetado"]');
  assert.match(bocetoCard && bocetoCard.textContent,/Boceto/);
  assert.ok(!/Monocromático/.test(bocetoCard.textContent));
});

test('22. Óleo y acrílico muestran Monocromático y conservan el precio de boceto',()=>{
  const a=iniciar();a.listo();
  a.set('tecnica','Oleo');a.w.onTecnicaChange();
  assert.equal(a.d.querySelector('#estilo option[value="Bocetado"]').textContent,'Monocromático');
  const imgO=a.d.querySelector('#guias-estilo .guia-card[data-value="Bocetado"] img');
  assert.ok(imgO&&/oleo-estilo-monocromatico/.test(imgO.getAttribute('src')),imgO&&imgO.getAttribute('src'));
  const txtO=a.d.querySelector('#guias-estilo .guia-card[data-value="Bocetado"]').textContent;
  assert.match(txtO,/Monocromático/);
  assert.match(txtO,/grisalla|bistre|ébauche/);
  a.set('estilo','Bocetado');a.set('tema','Retrato');
  a.set('enmarcado','SinMarco');a.set('tamano_predefinido','70x100');
  a.w.handleTamanoChange();a.w.calcular();
  const p=a.w.presupuesto();
  assert.ok(p&&!p.consultar);
  assert.equal(p.base,1785000);
  assert.match(a.price(),/1\.785\.000/);
  const items=a.w.ESTUDIO_GUIAS_DEFAULT.items;
  assert.match(items['estilo:Bocetado:Oleo'].url,/oleo-estilo-monocromatico/);
  assert.match(items['estilo:Bocetado:Acrilico'].url,/acrilico-estilo-monocromatico/);
  a.set('tecnica','Acrilico');a.w.onTecnicaChange();
  assert.equal(a.d.querySelector('#estilo option[value="Bocetado"]').textContent,'Monocromático');
  const imgA=a.d.querySelector('#guias-estilo .guia-card[data-value="Bocetado"] img');
  assert.ok(imgA&&/acrilico-estilo-monocromatico/.test(imgA.getAttribute('src')),imgA&&imgA.getAttribute('src'));
  a.set('tecnica','Carbonilla');a.w.onTecnicaChange();
  assert.equal(a.d.querySelector('#estilo option[value="Bocetado"]').textContent,'Boceto');
  a.w.AsistentePedido.abrir();
  a.d.querySelector('#asistente-opciones .guia-card[data-value="oleo"]').click();
  a.w.AsistentePedido.irA('estilo');
  const card=a.d.querySelector('#asistente-opciones .guia-card[data-value="Bocetado"]');
  assert.match(card.textContent,/Monocromático/);
  assert.ok(!/\bBocetado\b/.test(card.textContent),card.textContent);
  assert.match(card.querySelector('img').getAttribute('src'),/oleo-estilo-monocromatico/);
});

test('23. Escultura: el precio sube con la altura en vivo, el número se edita y el mínimo se respeta',()=>{
  const a=iniciar();a.listo();
  const input=a.d.getElementById('escultura_cm');
  assert.equal(input.hasAttribute('readonly'),false);
  assert.equal(input.getAttribute('type'),'number');
  assert.equal(input.getAttribute('inputmode'),'numeric');
  a.set('estilo','Escultura');a.w.onEstiloChange();
  a.set('tipo_escultura','Figura completa');a.w.onTipoEsculturaChange();a.w.calcular();
  assert.equal(input.min,'30');
  assert.equal(input.max,'200');
  a.set('escultura_cm','50');a.w.onEsculturaCmInput();
  assert.equal(a.w.presupuesto().base,6000000);
  assert.match(a.price(),/6\.000\.000/);
  a.set('escultura_cm','170');a.w.onEsculturaCmInput();
  assert.equal(a.w.presupuesto().base,20400000);
  assert.match(a.price(),/20\.400\.000/);
  assert.ok(a.price()!== '6.000.000 ₲');
  a.set('escultura_cm','100');a.w.onEsculturaCmInput();
  assert.equal(a.w.presupuesto().base,12000000);
  a.set('escultura_cm','10');a.w.onEsculturaCmBlur();
  assert.equal(input.value,'30');
  assert.equal(a.w.presupuesto().base,6000000);
  a.set('escultura_cm','999');a.w.onEsculturaCmBlur();
  assert.equal(input.value,'200');
  a.set('escultura_cm','30');a.w.onEsculturaCmBlur();
  a.w.stepEsc(-1);
  assert.equal(input.value,'30');
  a.set('tipo_escultura','Busto');a.w.onTipoEsculturaChange();
  a.set('escultura_cm','50');a.w.onEsculturaCmInput();
  assert.match(a.price(),/8\.000\.000/);
  a.set('tipo_escultura','Figura completa');a.w.onTipoEsculturaChange();
  a.w.AsistentePedido.abrir();
  a.d.querySelector('#asistente-opciones .guia-card[data-value="escultura"]').click();
  a.set('tipo_escultura','Figura completa');a.w.onTipoEsculturaChange();
  a.w.AsistentePedido.irA('altura_escultura');
  a.set('escultura_cm','50');a.w.onEsculturaCmInput();
  assert.match(a.d.getElementById('asistente-precio-vivo').textContent,/6\.000\.000/);
  assert.match(a.d.querySelector('#asistente-precio-bar').textContent,/IVA incluido/);
  a.set('escultura_cm','170');a.w.onEsculturaCmInput();
  assert.match(a.d.getElementById('asistente-precio-vivo').textContent,/20\.400\.000/);
  assert.match(a.d.getElementById('asistente-ayuda').textContent,/persona de 1,70/);
  const css=fs.readFileSync(path.join(base,'style.css'),'utf8');
  assert.match(css,/#asistente-ayuda[\s\S]*overflow-wrap:\s*anywhere/);
});


test('24. El ancho por defecto se muestra exactamente como 50, sin residuos de coma flotante',()=>{
  const a=iniciar();a.listo();
  a.set('forma_lienzo','Estandar');a.w.onFormaChange();
  a.set('tamano_predefinido','50x70');a.w.handleTamanoChange();
  assert.equal(a.d.getElementById('ancho_cm').value,'50');
  assert.equal(a.d.getElementById('alto_cm').value,'70');
  a.w.setUnidad('in',{currentTarget:a.d.getElementById('btn-uni-in')});
  a.w.setUnidad('m',{currentTarget:a.d.getElementById('btn-uni-m')});
  a.w.setUnidad('cm',{currentTarget:a.d.getElementById('btn-uni-cm')});
  assert.equal(a.d.getElementById('ancho_cm').value,'50');
  assert.equal(a.d.getElementById('alto_cm').value,'70');
  assert.ok(!/0{4,}|e-/.test(a.d.getElementById('ancho_cm').value));
});

test('25. Material, peso y consulta de escultura no humana',()=>{
  const a=iniciar();a.listo();
  a.set('estilo','Escultura');a.w.onEstiloChange();
  a.set('tipo_escultura','Figura completa');a.w.onTipoEsculturaChange();
  a.set('material_escultura','Fibra');a.w.onMaterialEsculturaChange();
  a.set('escultura_cm','170');a.w.onEsculturaCmInput();
  const fibra=a.w.presupuesto();
  assert.ok(fibra&&!fibra.consultar);
  assert.equal(fibra.base,20400000);
  const pFibra=a.w.pesoEsculturaKg('Figura completa',170,'Fibra');
  const pCem=a.w.pesoEsculturaKg('Figura completa',170,'Cemento');
  assert.ok(pFibra>=25&&pFibra<=60,String(pFibra));
  assert.ok(pCem>=80&&pCem<=200,String(pCem));
  assert.ok(pCem>pFibra);
  a.set('material_escultura','Cemento');a.w.onMaterialEsculturaChange();
  const cem=a.w.presupuesto();
  assert.equal(cem.base,Math.round(20400000*1.2/50000)*50000);
  assert.match(a.d.getElementById('escultura-peso-estimado').textContent,/Peso estimado/);
  a.set('tipo_escultura','Animal');a.w.onTipoEsculturaChange();a.w.calcular();
  const noH=a.w.presupuesto();
  assert.ok(noH&&noH.consultar&&noH.consultarArtista);
  assert.match(a.price(),/A consultar con el artista/);
});

test('26. Idioma y moneda del país, sin mostrar porcentajes al cliente',()=>{
  const a=iniciar();a.listo();
  a.w.EstudioI18n.setIdioma('en',{manual:true});
  a.w.EstudioI18n.setPais('US',{sinIdioma:true});
  assert.equal(a.d.getElementById('moneda').value,'USD');
  a.w.calcular();
  const txt=a.price();
  assert.ok(/US\$|USD/.test(txt),txt);
  assert.ok(!/%/.test(a.d.getElementById('tab-cotizacion').textContent.replace(/100\s*%/g,'')));
  a.w.EstudioI18n.setIdioma('es',{manual:true});
  a.w.EstudioI18n.setPais('PY');
});


test('27. Traducciones restantes, textos del sitio y validación de textosI18n',()=>{
  const a=iniciar();a.listo();
  a.w.EstudioI18n.setIdioma('en',{manual:true});
  const oleo=a.d.querySelector('#tecnica option[value="Oleo"]');
  assert.match(oleo.textContent,/Oil/i);
  assert.ok(!/Técnica/.test(oleo.textContent));
  const boc=a.d.querySelector('#estilo option[value="Bocetado"]');
  assert.match(boc.textContent,/Monochromatic|Monochrome/i);
  const sub=a.d.querySelector('[data-setting="subtitulo"]');
  assert.match((sub&&sub.textContent)||a.w.EstudioI18n.textoSitio('subtitulo'),/Visual artist/i);
  a.w.AsistentePedido.abrir();
  const paint=a.d.querySelector('#asistente-opciones .guia-card[data-value="oleo"]');
  if(paint) paint.click();
  if(typeof a.w.AsistentePedido.irA==='function'){
    try{a.w.AsistentePedido.irA('tamano');}catch(e){}
  }
  if(typeof a.w.AsistentePedido.pintar==='function') a.w.AsistentePedido.pintar();
  const chipTxt=[...a.d.querySelectorAll('#asistente-chips .asistente-chip, #asistente-chips button')].map(el=>el.textContent).join(' | ');
  assert.match(chipTxt,/Technique/i);
  assert.ok(!/Técnica/.test(chipTxt),chipTxt);
  a.w.sitioActual={textos:{subtitulo:'Subtítulo en español',biografia:'Bio ES'},textosI18n:{en:{subtitulo:'English subtitle',biografia:''}}};
  assert.equal(a.w.EstudioI18n.textoSitio('subtitulo'),'English subtitle');
  assert.equal(a.w.EstudioI18n.textoSitio('biografia'),'Bio ES');
  const vacio=a.w.EstudioDatos.validateSite({...a.w.EstudioDatos.clone(a.w.ESTUDIO_DEFAULTS.sitio),textosI18n:{en:{subtitulo:'',biografia:'A short bio.'}}});
  assert.equal(vacio.textosI18n.en.subtitulo,'');
  assert.equal(vacio.textosI18n.en.biografia,'A short bio.');
  a.w.EstudioI18n.setIdioma('es',{manual:true});
  a.w.EstudioI18n.setPais('PY');
});


test('28. Guías distintas por tipo de escultura, hierro soldado y peso de chapa',()=>{
  const a=iniciar();a.listo();
  const items=a.w.ESTUDIO_GUIAS_DEFAULT.items;
  const tipos=['Busto','Medio cuerpo','Figura completa','Relieve','Animal','Abstracto','Objeto','Otro'];
  const urls=tipos.map(k=>items['tipo_escultura:'+k].url);
  assert.equal(new Set(urls).size,8);
  assert.ok(urls.every(u=>u.startsWith('img/guias/')&&u.endsWith('.webp')));
  assert.equal(items['tipo_escultura:Busto'].url,'img/guias/escultura-busto.webp');
  assert.equal(items['tipo_escultura:Relieve'].url,'img/guias/escultura-relieve.webp');
  for(const k of ['Animal','Abstracto','Objeto','Otro']){
    assert.notEqual(items['tipo_escultura:'+k].url,items['tipo_escultura:Busto'].url);
    assert.ok(!/estilo-escultura/.test(items['tipo_escultura:'+k].url),k);
  }
  assert.ok(items['material_escultura:Chapa'].url.includes('chapa'));
  assert.ok(items['material_escultura:Chatarra'].url.includes('chatarra'));
  const precios=a.w.ESTUDIO_DEFAULTS.precios;
  assert.equal(precios.materialesEscultura.Chapa,1.25);
  assert.equal(precios.materialesEscultura.Chatarra,1.15);
  assert.equal(precios.pesosEscultura.densidadAcero,7.85);
  const pChapa=a.w.pesoEsculturaKg('Figura completa',170,'Chapa');
  const pChat=a.w.pesoEsculturaKg('Figura completa',170,'Chatarra');
  assert.ok(pChapa>=60&&pChapa<=150,String(pChapa));
  assert.ok(pChat>=60&&pChat<=150,String(pChat));
  assert.ok(pChat!==pChapa);
  a.set('estilo','Escultura');a.w.onEstiloChange();
  a.set('tipo_escultura','Figura completa');a.w.onTipoEsculturaChange();
  a.set('material_escultura','Chapa');a.w.onMaterialEsculturaChange();
  a.set('escultura_cm','170');a.w.onEsculturaCmInput();
  const conChapa=a.w.presupuesto();
  assert.ok(conChapa&&!conChapa.consultar);
  assert.equal(conChapa.base,Math.round(20400000*1.25/50000)*50000);
  assert.match(a.d.getElementById('nota-tejido-metalico').textContent,/soldadas|antióxido|antioxido/i);
  assert.ok(!/Todas incluyen tejido/i.test(a.d.getElementById('nota-tejido-metalico').textContent));
  a.set('tipo_escultura','Animal');a.w.onTipoEsculturaChange();
  a.set('material_escultura','Chatarra');a.w.onMaterialEsculturaChange();
  a.w.calcular();
  const noH=a.w.presupuesto();
  assert.ok(noH&&noH.consultar&&noH.consultarArtista);
  assert.match(a.price(),/A consultar con el artista/);
  const mats=[...a.d.querySelectorAll('#material_escultura option')].map(o=>o.value);
  assert.ok(mats.includes('Chapa')&&mats.includes('Chatarra'));
  assert.ok(!/%/.test(a.d.getElementById('tab-cotizacion').textContent.replace(/100\s*%/g,'')));
  const ok=a.w.EstudioDatos.validatePrices(a.w.EstudioDatos.clone(precios));
  assert.equal(ok.materialesEscultura.Chapa,1.25);
});


test('29. El país aplica idioma y moneda al momento, y el idioma manual se puede cambiar después',()=>{
  const a=iniciar();a.listo();
  a.w.EstudioI18n.setIdioma('en',{manual:true});
  a.w.EstudioI18n.setPais('BR');
  assert.equal(a.w.EstudioI18n.idioma,'pt');
  assert.equal(a.w.EstudioI18n.pais,'BR');
  assert.equal(a.d.getElementById('moneda').value,'BRL');
  assert.equal(a.d.getElementById('selector-idioma'),null,'ya no hay selector de idioma');
  assert.equal(a.d.getElementById('selector-pais').value,'BR');
  a.w.calcular();
  const txt=a.price();
  assert.ok(/R\$|BRL/.test(txt),txt);
  a.w.AsistentePedido.abrir();
  const oleo=a.d.querySelector('#asistente-opciones .guia-card[data-value="oleo"]');
  if(oleo) oleo.click();
  if(typeof a.w.AsistentePedido.actualizarBarra==='function') a.w.AsistentePedido.actualizarBarra();
  const barra=(a.d.getElementById('asistente-precio-vivo')||{}).textContent||'';
  assert.ok(/R\$|BRL/.test(barra),barra);
  const sugs=[...a.d.querySelectorAll('#asistente-sugerencias-grid, #asistente-sugerencias')].map(el=>el.textContent).join(' ');
  if(sugs.trim()) assert.ok(!/₲/.test(sugs)||/R\$|BRL/.test(sugs),sugs);
  a.w.EstudioI18n.setIdioma('es',{manual:true});
  assert.equal(a.w.EstudioI18n.idioma,'es');
  assert.equal(a.d.getElementById('moneda').value,'BRL');
  a.w.EstudioI18n.setPais('FR');
  assert.equal(a.w.EstudioI18n.idioma,'fr');
  assert.equal(a.d.getElementById('moneda').value,'EUR');
  a.w.EstudioI18n.setPais('US');
  assert.equal(a.w.EstudioI18n.idioma,'en');
  assert.equal(a.d.getElementById('moneda').value,'USD');
  a.w.EstudioI18n.setPais('PY');
  assert.equal(a.w.EstudioI18n.idioma,'es');
  assert.equal(a.d.getElementById('moneda').value,'PYG');
  a.w.EstudioI18n.setPais('AR');
  assert.equal(a.w.EstudioI18n.idioma,'es');
  assert.equal(a.d.getElementById('moneda').value,'ARS');
  a.w.EstudioI18n.setPais('IT');
  assert.equal(a.w.EstudioI18n.idioma,'it');
  assert.equal(a.d.getElementById('moneda').value,'EUR');
  a.w.EstudioI18n.setPais('DE');
  assert.equal(a.w.EstudioI18n.idioma,'de');
  assert.equal(a.d.getElementById('moneda').value,'EUR');
  a.w.EstudioI18n.setIdioma('es',{manual:true});
  a.w.EstudioI18n.setPais('PY');
});


test('30. Textos de material únicos, sin repetir la nota compartida',()=>{
  const a=iniciar();a.listo();
  const keys=['Cemento','Fibra','Arcilla','Chapa','Chatarra'];
  const fundicion=/No es fundición|We do not offer bronze|Não fazemos fundição|Nous ne proposons pas de fonte|Non facciamo fusioni|Wir bieten keinen Guss/i;
  const hierroNota=/Piezas soldadas|Welded pieces, with rust-proof|Peças soldadas, com tratamento|Pièces soudées, avec traitement|Pezzi saldati, con trattamento|Geschweißte Stücke mit Rostschutz/i;
  const tejido=/tejido metálico en el interior|metal mesh inside|malha metálica no interior|treillis métallique à l'intérieur|rete metallica all'interno|innen ein Metallgewebe/i;
  for(const lang of ['es','en','pt','fr','it','de']){
    a.w.EstudioI18n.setIdioma(lang,{manual:true});
    for(const k of keys){
      const txt=a.w.EstudioI18n.t('guia.material_escultura:'+k);
      assert.ok(txt&&txt.length>8,lang+' '+k+' '+txt);
      assert.ok(!fundicion.test(txt),lang+' '+txt);
      if(k==='Chapa'||k==='Chatarra') assert.ok(!hierroNota.test(txt),lang+' '+txt);
      else assert.ok(!tejido.test(txt),lang+' '+txt);
    }
    const ayuda=a.w.EstudioI18n.t('wizard.material.ayuda');
    assert.ok(ayuda&&ayuda.length>40,lang+' ayuda');
    assert.ok(/soldad|weld|antiferrugem|antirouille|antiruggine|Rostschutz|antióxido|rust-proof/i.test(ayuda),lang+' '+ayuda);
  }
  a.w.EstudioI18n.setIdioma('es',{manual:true});
  a.w.AsistentePedido.abrir();
  const esc=a.d.querySelector('#asistente-opciones .guia-card[data-value="escultura"]');
  if(esc) esc.click();
  if(typeof a.w.AsistentePedido.irA==='function'){
    try{a.w.AsistentePedido.irA('material_escultura');}catch(e){}
  }
  if(typeof a.w.AsistentePedido.pintar==='function') a.w.AsistentePedido.pintar();
  const cards=[...a.d.querySelectorAll('#asistente-opciones .guia-card')];
  assert.ok(cards.length>=5,String(cards.length));
  for(const el of cards){
    const title=(el.querySelector('strong')||{}).textContent||'';
    const desc=(el.querySelector('span')||{}).textContent||'';
    assert.ok(title.trim(),el.textContent);
    assert.ok(desc.trim(),el.textContent);
    assert.notEqual(title.replace(/\.$/,'').trim().toLowerCase(),desc.replace(/\.$/,'').trim().toLowerCase(),el.textContent);
    assert.ok(!/Piezas soldadas|No es fundición|tejido metálico/i.test(title+' '+desc),el.textContent);
  }
  const chapa=cards.find(el=>/Chapa de hierro cortada/i.test(el.textContent));
  assert.ok(chapa,cards.map(el=>el.textContent).join(' | '));
  const ayudaEl=a.d.getElementById('asistente-ayuda');
  assert.ok(ayudaEl);
  assert.match(ayudaEl.textContent,/tejido metálico/i);
  assert.match(ayudaEl.textContent,/tratamiento antióxido|antioxido/i);
  assert.match(ayudaEl.textContent,/fundición|fundicion/i);
});

test('31. Solo selector de país con bandera: más países, idioma y moneda por país',()=>{
  const a=iniciar();a.listo();a.w.EstudioI18n.iniciar();
  assert.equal(a.d.getElementById('selector-idioma'),null);
  const esperado={CN:['zh','CNY'],JP:['ja','JPY'],KR:['ko','KRW'],IN:['hi','INR'],RU:['ru','RUB'],AU:['en','AUD'],CH:['de','CHF'],EC:['es','USD'],FR:['fr','EUR'],IT:['it','EUR'],DE:['de','EUR'],GB:['en','GBP'],PT:['pt','EUR'],ES:['es','EUR']};
  const ids=[...a.d.querySelectorAll('#selector-pais option')].map(o=>o.value);
  const lis=[...a.d.querySelectorAll('#pais-lista .pais-opcion')];
  assert.equal(lis.length,ids.length);
  for(const li of lis){const img=li.querySelector('img.pais-flag');assert.ok(img&&/^img\/banderas\/[a-z]{2}\.png$/.test(img.getAttribute('src')),li.textContent);assert.ok(fs.existsSync(path.join(base,img.getAttribute('src'))),img.getAttribute('src'));}
  for(const [id,[lang,mon]] of Object.entries(esperado)){
    assert.ok(ids.includes(id),id);
    a.d.querySelector('#pais-op-'+id).click();
    assert.equal(a.w.EstudioI18n.pais,id);assert.equal(a.w.EstudioI18n.idioma,lang,id);assert.equal(a.d.getElementById('moneda').value,mon,id);
    assert.equal(a.d.getElementById('pais-btn-codigo').textContent,id);
    assert.ok(a.d.getElementById('pais-btn-flag').getAttribute('src').endsWith('/'+id.toLowerCase()+'.png'));
    a.w.calcular();assert.ok(!/₲/.test(a.price())||id==='PY',id+' '+a.price());
  }
  a.d.querySelector('#pais-op-PY').click();assert.equal(a.w.EstudioI18n.idioma,'es');
});

test('32. Idiomas nativos zh/ja/ko/hi/ru: todas las claves de es existen, con lang de <html> y respaldo en inglés',()=>{
  const a=iniciar();a.w.EstudioI18n.iniciar();
  const I=a.w.EstudioI18n;
  const claves=[...new Set([...fs.readFileSync(path.join(base,'estudio-i18n.js'),'utf8').matchAll(/^\s+"([^"]+)":/gm)].map(m=>m[1]).concat([...fs.readFileSync(path.join(base,'estudio-i18n-mas.js'),'utf8').matchAll(/"([A-Za-z_.:0-9À-ÿ -]+)"\s*:/g)].map(m=>m[1])))];
  assert.ok(claves.length>400,'claves '+claves.length);
  const clavesEs=I.claves('es');assert.ok(clavesEs.length>=453,'es '+clavesEs.length);
  for(const l of ['en','pt','fr','it','de','zh','ja','ko','hi','ru']){const set=new Set(I.claves(l));const falta=clavesEs.filter(k=>!set.has(k));assert.equal(falta.length,0,l+' sin clave: '+falta.join(', '));}
  const langHtml={zh:'zh-CN',ja:'ja',ko:'ko',hi:'hi',ru:'ru'};
  const es={};
  I.setIdioma('es');
  const asia=fs.readFileSync(path.join(base,'estudio-i18n-asia.js'),'utf8');
  const sandbox={window:a.w};
  for(const lang of Object.keys(langHtml)){
    I.setIdioma(lang);
    assert.equal(a.d.documentElement.lang,langHtml[lang]);
    I.setIdioma(lang,{silent:true});
    const rx={zh:/[\u4e00-\u9fff]/,ja:/[\u3040-\u30ff\u4e00-\u9fff]/,ko:/[\uac00-\ud7af]/,hi:/[\u0900-\u097f]/,ru:/[\u0400-\u04ff]/}[lang];
    let sinTraducir=[];
    for(const k of claves){
      I.setIdioma(lang,{silent:true});const v=I.t(k);
      assert.notEqual(v,k,lang+' falta '+k);
      I.setIdioma('es',{silent:true});const ves=I.t(k);
      I.setIdioma('en',{silent:true});const ven=I.t(k);I.setIdioma(lang,{silent:true});
      if(!rx.test(v)&&v===ves&&v!==ven) sinTraducir.push(k);
    }
    assert.deepEqual(sinTraducir,[],lang+' sin traducir: '+sinTraducir.join(','));
  }
  // textos del sitio por idioma
  I.setIdioma('zh');assert.match(I.textoSitio('biografia'),/亚松森/);assert.ok(I.textoSitio('modulo-1').length>3);
  I.setIdioma('ja');assert.match(I.textoSitio('tituloCursos'),/デッサン/);
  I.setIdioma('ko');assert.match(I.textoSitio('subtitulo'),/예술가/);
  I.setIdioma('hi');assert.match(I.textoSitio('horarioCurso'),/शुक्रवार/);
  I.setIdioma('ru');assert.match(I.textoSitio('condiciones'),/заказ/);
  for(const l of Object.keys(langHtml)){I.setIdioma(l);for(const k of Object.keys(a.w.ESTUDIO_DEFAULTS.sitio.textos)) assert.ok(I.textoSitio(k).trim(),l+' '+k);}
  // respaldo: clave inexistente en un idioma nuevo → inglés → español
  I.registrar({en:{'prueba.solo_en':'Only English'},es:{'prueba.solo_en':'Solo español','prueba.solo_es':'Solo español'}});
  I.setIdioma('ja');assert.equal(I.t('prueba.solo_en'),'Only English');assert.equal(I.t('prueba.solo_es'),'Solo español');
  I.setIdioma('es');
  // cada país con idioma nativo
  const nat={CN:'zh',JP:'ja',KR:'ko',IN:'hi',RU:'ru'};
  for(const [pid,l] of Object.entries(nat)){I.setPais(pid);assert.equal(I.idioma,l);assert.equal(a.d.documentElement.lang,langHtml[l]);}
  I.setPais('AU');assert.equal(I.idioma,'en');I.setPais('CH');assert.equal(I.idioma,'de');I.setPais('PY');
});

test('33. Tamaño: Ancho/Alto y su nota solo se ven con "Personalizado" (todas las técnicas)',()=>{
  const a=iniciar();a.listo();
  const box=a.d.getElementById('tamano_manual_container');
  const css=fs.readFileSync(path.join(base,'style.css'),'utf8');
  assert.match(css,/#tamano_manual_container\.en-asistente:not\(\.manual-visible\)\s*\{\s*display:\s*none\s*!important/);
  for(const tec of ['Oleo','Acrilico','Carbonilla']){
    a.set('tecnica',tec);a.w.onTecnicaChange();
    if(tec==='Carbonilla')a.set('color_lapiz','Sin color');
    const sel=a.d.getElementById('tamano_predefinido');
    const estandar=[...sel.options].find(o=>o.value&&!o.disabled&&o.value!=='personalizado');
    a.set('tamano_predefinido',estandar.value);a.w.handleTamanoChange();
    assert.equal(box.style.display,'none',tec);assert.ok(!box.classList.contains('manual-visible'),tec);
    const [w,h]=estandar.value.split('x').map(Number);
    assert.equal(Number(a.d.getElementById('ancho_cm').value),w);assert.equal(Number(a.d.getElementById('alto_cm').value),h);
    assert.ok([...sel.options].some(o=>o.value==='personalizado'),tec+' sin opción personalizado');
    a.set('tamano_predefinido','personalizado');a.w.handleTamanoChange();
    assert.equal(box.style.display,'block',tec);assert.ok(box.classList.contains('manual-visible'),tec);
    assert.ok(box.contains(a.d.getElementById('nota-personalizado')));
    a.set('tamano_predefinido',estandar.value);a.w.handleTamanoChange();
    assert.equal(box.style.display,'none',tec);
  }
});


test('34. Nombres de álbum traducidos, fallback al español, y categorías con nombreI18n',()=>{
  const a=iniciar();a.listo();
  const D=a.w.EstudioDatos;
  const cats=D.clone(a.w.ESTUDIO_DEFAULTS.categorias);
  assert.ok(cats.some(c=>c.id==='animales'&&c.nombreI18n&&c.nombreI18n.en==='Animals'));
  assert.ok(cats.some(c=>c.id==='vehiculos'));
  assert.ok(cats.some(c=>c.id==='bodegones'));
  assert.ok(cats.some(c=>c.id==='personajes'));
  const ok=D.validateCategories(cats);
  assert.equal(ok.find(c=>c.id==='retrato').nombreI18n.en,'Portraits');
  const auto=D.traducirNombreAlbum('Bodegones');
  assert.equal(auto.en,'Still lifes');
  assert.equal(auto.fr,'Natures mortes');
  const vacio=D.traducirNombreAlbum('Nombre inventado xyz');
  assert.equal(Object.keys(vacio).length,0);
  const I=a.w.EstudioI18n;
  const retrato=ok.find(c=>c.id==='retrato');
  I.setIdioma('es',{manual:true});
  assert.equal(I.nombreDeAlbum(retrato),'Retratos');
  I.setPais('US');
  assert.equal(I.idioma,'en');
  assert.equal(I.nombreDeAlbum(retrato),'Portraits');
  const custom={id:'taller-x',name:'Taller de prueba',nombreI18n:{en:'Test studio'}};
  I.setIdioma('en',{manual:true});
  assert.equal(I.nombreDeAlbum(custom),'Test studio');
  I.setIdioma('pt',{manual:true});
  assert.equal(I.nombreDeAlbum(custom),'Taller de prueba');
  I.setIdioma('es',{manual:true});
  I.setPais('PY');
  if(typeof a.w.renderGaleriaPublica==='function') a.w.renderGaleriaPublica();
  const title=a.d.querySelector('[data-album="retrato"] .album-title');
  assert.ok(title);
  assert.equal(title.textContent,'Retratos');
  I.setPais('US');
  if(typeof a.w.renderGaleriaPublica==='function') a.w.renderGaleriaPublica();
  assert.equal(a.d.querySelector('[data-album="retrato"] .album-title').textContent,'Portraits');
  assert.ok(a.d.querySelector('[data-album="animales"]'));
  assert.ok(a.d.querySelector('[data-album="estudio"]'));
  assert.ok(a.d.querySelector('[data-album="sacro"]'));
  assert.equal(D.clone(a.w.ESTUDIO_DEFAULTS.categorias).find(c=>c.id==='sacro').name,'Arte sacro');
  assert.equal(D.clone(a.w.ESTUDIO_DEFAULTS.categorias).find(c=>c.id==='mural').name,'Arte mural');
  assert.equal(D.clone(a.w.ESTUDIO_DEFAULTS.categorias).find(c=>c.id==='abstracto').name,'Abstracción');
  I.setIdioma('es',{manual:true});I.setPais('PY');
});


test('35. En un mismo paso del asistente, cada opción tiene una imagen distinta y acorde al título',()=>{
  const a=iniciar();a.listo();
  const W=a.w.AsistentePedido;
  W.abrir();
  const srcs=()=>[...a.d.querySelectorAll('#asistente-opciones .guia-card img')].map(i=>i.getAttribute('src')||'');
  const revisar=(id,min)=>{
    W.irA(id);
    const cards=[...a.d.querySelectorAll('#asistente-opciones .guia-card')];
    const imgs=cards.map(c=>(c.querySelector('img')||{}).getAttribute('src')||'');
    const claves=cards.map(c=>{
      const src=(c.querySelector('img')||{}).getAttribute('src')||'';
      const sh=c.getAttribute('data-forma-shape')||'';
      return sh ? sh+'|'+src : src;
    });
    assert.ok(imgs.length>=min, id+' tiene '+imgs.length+' opciones');
    assert.ok(imgs.every(u=>u.startsWith('img/guias/')&&u.endsWith('.webp')), id+' '+JSON.stringify(imgs));
    assert.equal(new Set(claves).size,claves.length, id+' comparte imagen: '+JSON.stringify(claves));
  };
  revisar('trabajo',6);
  const elige=(v)=>{const c=a.d.querySelector('#asistente-opciones .guia-card[data-value="'+v+'"]');assert.ok(c,v);c.click();};
  const pintura=(trabajo,pasos)=>{
    W.irA('trabajo');elige(trabajo);
    a.set('estilo','Realista');if(a.w.onEstiloChange)a.w.onEstiloChange();
    a.set('tema','Retrato');if(a.w.onTemaChange)a.w.onTemaChange();
    for(const id of pasos) revisar(id,2);
  };
  pintura('oleo',['estilo','tema','sujetos','fondo','forma']);
  pintura('acrilico',['estilo','tema','sujetos','fondo','forma']);
  pintura('carbonilla',['estilo','tema','sujetos','fondo','color']);
  W.irA('trabajo');elige('escultura');
  revisar('tipo_escultura',6);revisar('material_escultura',4);
  W.irA('trabajo');elige('mural');
  revisar('estilo_mural',3);
  const mural=Object.fromEntries([...a.d.querySelectorAll('#asistente-opciones .guia-card')].map(c=>[c.getAttribute('data-value'),c.querySelector('img').getAttribute('src')]));
  assert.match(mural['Realista Mural'],/estilo-mural\.webp/);
  assert.match(mural['Ilustracion Mural'],/mural-estilo-ilustracion\.webp/);
  assert.match(mural['Bocetado'],/mural-estilo-bocetado\.webp/);
  assert.match(a.d.querySelector('#asistente-opciones .guia-card[data-value="Ilustracion Mural"]').textContent,/ilustración a color|dibujo ilustrado/i);
  assert.match(a.d.querySelector('#asistente-opciones .guia-card[data-value="Bocetado"]').textContent,/dibujo animado|líneas sencillas/);
  W.irA('trabajo');elige('restauracion');
  revisar('tipo_restauracion',3);
  const rest=Object.fromEntries([...a.d.querySelectorAll('#asistente-opciones .guia-card')].map(c=>[c.getAttribute('data-value'),c.querySelector('img').getAttribute('src')]));
  assert.match(rest['Digital'],/restauracion-digital\.webp/);
  assert.match(rest['Digital Compleja'],/restauracion-digital-compleja\.webp/);
  assert.match(rest['Fisica'],/estilo-restauracion\.webp/);
  W.irA('trabajo');elige('carbonilla');
  a.set('tema','Retrato');if(a.w.onTemaChange)a.w.onTemaChange();
  revisar('color',2);
  const col=Object.fromEntries([...a.d.querySelectorAll('#asistente-opciones .guia-card')].map(c=>[c.getAttribute('data-value'),c.querySelector('img').getAttribute('src')]));
  assert.match(col['Sin color'],/carbonilla\.webp/);
  assert.match(col['A color'],/carbonilla-a-color\.webp/);
});



test('37. Las imágenes de Tema, Fondo, Sujetos, Forma y Marco cambian con el estilo, y Abstracto no ofrece temas figurativos',()=>{
  const a=iniciar();a.listo();
  const W=a.w.AsistentePedido;
  W.abrir();
  const elige=(v)=>{const c=a.d.querySelector('#asistente-opciones .guia-card[data-value="'+v+'"]');assert.ok(c,v);c.click();};
  const srcs=()=>Object.fromEntries([...a.d.querySelectorAll('#asistente-opciones .guia-card')].map(c=>[c.getAttribute('data-value'), (c.querySelector('img')||{}).getAttribute('src')||'']));
  const irTema=(estilo)=>{
    W.irA('trabajo');elige('oleo');
    a.set('estilo',estilo);if(a.w.onEstiloChange)a.w.onEstiloChange();
    W.irA('tema');
    return srcs();
  };
  const real=irTema('Realista');
  assert.match(real.Retrato,/tema-retrato\.webp/);
  assert.match(real.Paisaje,/tema-paisaje\.webp/);
  assert.match(real.Bodegon,/tema-bodegon\.webp/);
  const hiper=irTema('Hiperrealista');
  assert.match(hiper.Retrato,/tema-retrato-hiperrealista\.webp/);
  assert.match(hiper.Paisaje,/tema-paisaje-hiperrealista\.webp/);
  assert.match(hiper.Bodegon,/tema-bodegon-hiperrealista\.webp/);
  assert.notEqual(hiper.Retrato, real.Retrato);
  assert.notEqual(hiper.Paisaje, real.Paisaje);
  assert.notEqual(hiper.Bodegon, real.Bodegon);
  const mono=irTema('Bocetado');
  assert.match(mono.Retrato,/tema-retrato-monocromatico\.webp/);
  assert.match(mono.Paisaje,/tema-paisaje-monocromatico\.webp/);
  assert.match(mono.Bodegon,/tema-bodegon-monocromatico\.webp/);
  const espa=irTema('Espatulado');
  assert.match(espa.Retrato,/tema-retrato-espatulado\.webp/);
  const abs=irTema('Abstracto');
  const absVals=Object.keys(abs);
  assert.deepEqual(absVals.sort(),['CampoColor','Emocion','Geometrico','Gestual','Materia'].sort());
  assert.match(abs.CampoColor,/tema-abstracto-campo-color\.webp/);
  assert.match(abs.Geometrico,/tema-abstracto-geometrico\.webp/);
  assert.match(abs.Gestual,/tema-abstracto-gestual\.webp/);
  assert.match(abs.Materia,/tema-abstracto-materia\.webp/);
  assert.match(abs.Emocion,/tema-abstracto-emocion\.webp/);
  assert.equal(new Set(Object.values(abs)).size,5);
  a.set('tema','CampoColor');if(a.w.onTemaChange)a.w.onTemaChange();
  const ids=W.pasos().map(s=>s.id);
  assert.ok(!ids.includes('sujetos'),'Abstracto no debe pedir sujetos');
  assert.ok(!ids.includes('fondo'),'Abstracto no debe pedir fondo simple/complejo');
  assert.ok(ids.includes('forma') && !ids.includes('marco') && ids.includes('tema'));
  assert.equal(a.d.getElementById('retratos-extras').style.display,'none');
  // Forma images follow the style
  const irForma=(estilo)=>{
    W.irA('trabajo');elige('oleo');
    a.set('estilo',estilo);if(a.w.onEstiloChange)a.w.onEstiloChange();
    if(estilo==='Abstracto'){ a.set('tema','CampoColor'); }
    else { a.set('tema','Retrato'); }
    if(a.w.onTemaChange)a.w.onTemaChange();
    W.irA('forma');
    return srcs();
  };
  const fReal=irForma('Realista');
  const fHiper=irForma('Hiperrealista');
  const fAbs=irForma('Abstracto');
  const fEsp=irForma('Espatulado');
  const fMono=irForma('Bocetado');
  assert.match(fReal.Estandar,/tema-retrato\.webp/);
  assert.match(fHiper.Estandar,/tema-retrato-hiperrealista\.webp/);
  assert.match(fAbs.Estandar,/tema-abstracto-campo-color\.webp/);
  assert.match(fEsp.Estandar,/tema-retrato-espatulado\.webp/);
  assert.match(fMono.Estandar,/tema-retrato-monocromatico\.webp/);
  assert.match(fHiper.Circular,/tema-retrato-hiperrealista\.webp/);
  assert.match(fAbs.Circular,/tema-abstracto-campo-color\.webp/);
  assert.equal(fHiper.Estandar,fHiper.Circular);
  assert.equal(fAbs.Estandar,fAbs.Circular);
  assert.notEqual(fHiper.Estandar,fReal.Estandar);
  assert.notEqual(fAbs.Estandar,fReal.Estandar);
  const formasHiper=[...a.d.querySelectorAll('#asistente-opciones .guia-card')].map(c=>c.getAttribute('data-forma-shape'));
  assert.deepEqual(formasHiper.sort(),['Circular','Estandar','Hexagonal','Ovalado'].sort());
  assert.ok(a.d.querySelector('.forma-canvas--estandar') && a.d.querySelector('.forma-canvas--circular') && a.d.querySelector('.forma-canvas--ovalado') && a.d.querySelector('.forma-canvas--hexagonal'));
  // Fondo and sujetos (retrato only) follow the style
  const irFondo=(estilo)=>{
    W.irA('trabajo');elige('oleo');
    a.set('estilo',estilo);if(a.w.onEstiloChange)a.w.onEstiloChange();
    a.set('tema','Retrato');if(a.w.onTemaChange)a.w.onTemaChange();
    W.irA('fondo');
    return srcs();
  };
  const bReal=irFondo('Realista');
  const bHiper=irFondo('Hiperrealista');
  assert.match(bReal.simple,/fondo-simple\.webp/);
  assert.match(bHiper.simple,/fondo-simple-hiperrealista\.webp/);
  assert.notEqual(bReal.simple,bHiper.simple);
  const irSuj=(estilo)=>{
    W.irA('trabajo');elige('oleo');
    a.set('estilo',estilo);if(a.w.onEstiloChange)a.w.onEstiloChange();
    a.set('tema','Retrato');if(a.w.onTemaChange)a.w.onTemaChange();
    W.irA('sujetos');
    return srcs();
  };
  const sReal=irSuj('Realista');
  const sHiper=irSuj('Hiperrealista');
  assert.match(sReal['1'],/sujetos-1\.webp/);
  assert.match(sHiper['1'],/sujetos-1-hiperrealista\.webp/);
  assert.notEqual(sReal['1'],sHiper['1']);
  // Carbonilla Color, Fondo y Sujetos siguen el estilo
  const irColor=(estilo)=>{
    W.irA('trabajo');elige('carbonilla');
    a.set('estilo',estilo);if(a.w.onEstiloChange)a.w.onEstiloChange();
    a.set('tema','Retrato');if(a.w.onTemaChange)a.w.onTemaChange();
    W.irA('color');
    return srcs();
  };
  const cReal=irColor('Realista');
  const cHiper=irColor('Hiperrealista');
  const cBoc=irColor('Bocetado');
  const cAbs=irColor('Abstracto');
  assert.match(cReal['Sin color'],/carbonilla\.webp/);
  assert.match(cHiper['Sin color'],/carbonilla-color-sin-hiperrealista\.webp/);
  assert.match(cBoc['Sin color'],/carbonilla-color-sin-bocetado\.webp/);
  assert.match(cAbs['Sin color'],/carbonilla-color-sin-abstracto\.webp/);
  assert.match(cHiper['A color'],/carbonilla-color-a-color-hiperrealista\.webp/);
  assert.notEqual(cHiper['Sin color'], cReal['Sin color']);
  assert.equal(new Set([cReal['Sin color'],cHiper['Sin color'],cBoc['Sin color'],cAbs['Sin color']]).size,4);
  const irFondoC=(estilo)=>{
    W.irA('trabajo');elige('carbonilla');
    a.set('estilo',estilo);if(a.w.onEstiloChange)a.w.onEstiloChange();
    a.set('tema','Retrato');if(a.w.onTemaChange)a.w.onTemaChange();
    W.irA('fondo');
    return srcs();
  };
  const fbReal=irFondoC('Realista');
  const fbHiper=irFondoC('Hiperrealista');
  assert.match(fbReal.simple,/carbonilla-fondo-simple\.webp/);
  assert.match(fbHiper.simple,/carbonilla-fondo-simple-hiperrealista\.webp/);
  const irSujC=(estilo)=>{
    W.irA('trabajo');elige('carbonilla');
    a.set('estilo',estilo);if(a.w.onEstiloChange)a.w.onEstiloChange();
    a.set('tema','Retrato');if(a.w.onTemaChange)a.w.onTemaChange();
    W.irA('sujetos');
    return srcs();
  };
  const sjReal=irSujC('Realista');
  const sjHiper=irSujC('Hiperrealista');
  assert.match(sjReal['1'],/carbonilla-sujetos-1\.webp/);
  assert.match(sjHiper['1'],/carbonilla-sujetos-1-hiperrealista\.webp/);
  // Changing style via the form updates later-step images immediately
  a.set('estilo','Hiperrealista');if(a.w.onEstiloChange)a.w.onEstiloChange();
  a.set('tema','Retrato');if(a.w.onTemaChange)a.w.onTemaChange();
  W.irA('tema');
  const afterHiper=srcs();
  assert.match(afterHiper.Retrato,/tema-retrato-hiperrealista\.webp/);
  a.set('estilo','Realista');if(a.w.onEstiloChange)a.w.onEstiloChange();
  W.irA('tema');
  const afterReal=srcs();
  assert.match(afterReal.Retrato,/tema-retrato\.webp/);
  // Abstracto keeps A consultar and does not invent a price
  W.irA('trabajo');elige('oleo');
  a.set('estilo','Abstracto');a.w.onEstiloChange();a.set('tema','Geometrico');a.w.onTemaChange();
  a.set('tamano_predefinido','30x40');a.w.handleTamanoChange();a.w.calcular();
  assert.equal(a.price(),'A consultar');
});

test('36. El historial vuelve un paso en el cotizador, el álbum y el visor',()=>{
  const a=iniciar();
  a.w.switchTab('cotizacion');
  assert.equal(a.w.location.hash,'#cotizacion');
  assert.equal(a.d.getElementById('asistente-pedido').hidden,false);
  a.d.querySelector('#asistente-opciones .guia-card[data-value="oleo"]').click();
  a.w.AsistentePedido.pintar();
  a.d.getElementById('asistente-siguiente').click();
  assert.equal(a.w.location.hash,'#cotizacion/estilo');
  assert.ok(a.d.querySelector('#asistente-opciones .guia-card[data-value="Realista"]'));
  a.w.EstudioRuta.volverRuta();
  assert.equal(a.w.location.hash,'#cotizacion');
  assert.equal(a.d.getElementById('asistente-pedido').hidden,false);
  assert.equal(a.d.querySelector('#asistente-opciones .guia-card[data-value="oleo"]').getAttribute('aria-selected'),'true');
  a.w.EstudioRuta.volverRuta();
  assert.equal(a.w.location.hash,'#inicio');
  assert.equal(a.d.getElementById('asistente-pedido').hidden,true);
  assert.equal(a.d.getElementById('tab-inicio').hidden,false);
  const b=iniciar('#galeria/retrato/2');
  assert.equal(b.d.getElementById('imageModal').hidden,false);
  b.w.closeModal();
  assert.equal(b.w.location.hash,'#galeria/retrato');
  assert.equal(b.d.getElementById('imageModal').hidden,true);
  b.w.closeAlbum();
  assert.equal(b.w.location.hash,'#galeria');
  assert.equal(b.d.getElementById('vista-albumes').style.display,'grid');
});


test('38. Sin paso de marco, la nota y los contactos aparecen, el WhatsApp lo dice y el precio no cambia',()=>{
  const a=iniciar();a.listo();
  a.w.calcular();
  const precioSin=a.price();
  assert.equal(precioSin,'700.000 ₲');
  a.set('enmarcado','Estandar');a.w.calcular();
  assert.equal(a.price(),precioSin,'Estandar ya no debe sumar marco');
  assert.equal(a.d.getElementById('enmarcado').value,'SinMarco');
  const W=a.w.AsistentePedido;
  W.abrir();
  const elige=(v)=>{const c=a.d.querySelector('#asistente-opciones .guia-card[data-value="'+v+'"]');assert.ok(c,v);c.click();};
  elige('oleo');
  assert.ok(W.pasos().every(s=>s.id!=='marco'),JSON.stringify(W.pasos().map(s=>s.id)));
  assert.equal(a.d.getElementById('step-enmarcado').style.display,'none');
  a.set('fotos_referencia','No, necesito asesoramiento');
  a.set('envio_nombre','Cliente de prueba');
  W.irA('resumen');
  const box=a.d.querySelector('#asistente-pedido .nota-enmarcado');
  assert.ok(box, 'falta la nota de enmarcado en el resumen');
  assert.match(box.textContent,/sin enmarcar/i);
  assert.match(box.textContent,/Lidia Martínez/);
  assert.match(box.textContent,/Nuevo Arte Galería/);
  const links=[...box.querySelectorAll('a.nota-enmarcado-tel')].map(a=>a.getAttribute('href'));
  assert.ok(links.some(h=>/wa\.me\/595981714306/.test(h)),JSON.stringify(links));
  assert.ok(links.some(h=>/wa\.me\/595986185056/.test(h)),JSON.stringify(links));
  const sitio=a.d.getElementById('nota-enmarcado-sitio');
  if(a.w.NotaEnmarcado) a.w.NotaEnmarcado.pintar(sitio);
  assert.match(sitio.textContent,/Lidia Martínez/);
  a.opens.length=0;
  a.w.enviarObra();
  assert.equal(a.opens.length,1);
  const txt=decodeURIComponent(a.opens[0].split('text=')[1]||'');
  assert.match(txt,/sin enmarcar/i);
  assert.match(txt,/Lidia Martínez/);
  assert.match(txt,/Nuevo Arte Galería/);
  assert.match(txt,/\+595 981 714 306/);
  assert.match(txt,/\+595 986 185 056/);
  assert.ok(!/Marco estándar|Marco clásico|medio relieve/i.test(txt),txt);
  const missing=a.w.EstudioDatos.validateSite({...a.w.EstudioDatos.clone({...a.w.ESTUDIO_DEFAULTS.sitio,textos:{...a.w.ESTUDIO_DEFAULTS.sitio.textos}})});
  const sinNuevas={...a.w.EstudioDatos.clone(a.w.ESTUDIO_DEFAULTS.sitio)};
  delete sinNuevas.textos.enmarcadoNota;
  delete sinNuevas.textos.enmarcadoLidiaNombre;
  delete sinNuevas.textos.enmarcadoLidiaTel;
  delete sinNuevas.textos.enmarcadoNuevoNombre;
  delete sinNuevas.textos.enmarcadoNuevoTel;
  const merged=a.w.EstudioDatos.validateSite(sinNuevas);
  assert.match(merged.textos.enmarcadoNota,/sin enmarcar/i);
});


test('39. En Forma, cada opción muestra la imagen del Tema elegido recortada a esa forma',()=>{
  const a=iniciar();a.listo();
  const W=a.w.AsistentePedido;
  W.abrir();
  const elige=(v)=>{const c=a.d.querySelector('#asistente-opciones .guia-card[data-value="'+v+'"]');assert.ok(c,v);c.click();};
  const cards=()=>[...a.d.querySelectorAll('#asistente-opciones .guia-card')];
  const ir=(estilo,tema)=>{
    W.irA('trabajo');elige('oleo');
    a.set('estilo',estilo);if(a.w.onEstiloChange)a.w.onEstiloChange();
    a.set('tema',tema);if(a.w.onTemaChange)a.w.onTemaChange();
    W.irA('forma');
    return cards();
  };
  const revisar=(lista,re,etiqueta)=>{
    assert.equal(lista.length,4,etiqueta+' '+lista.length);
    const srcs=lista.map(c=>(c.querySelector('img')||{}).getAttribute('src')||'');
    const shapes=lista.map(c=>c.getAttribute('data-forma-shape'));
    assert.ok(srcs.every(s=>re.test(s)), etiqueta+' '+JSON.stringify(srcs));
    assert.equal(new Set(srcs).size,1, etiqueta+' debe repetir la misma foto de tema');
    assert.deepEqual(shapes.slice().sort(),['Circular','Estandar','Hexagonal','Ovalado'].sort());
    for(const c of lista){
      const sh=(c.getAttribute('data-forma-shape')||'').toLowerCase();
      assert.ok(c.querySelector('.guia-media-forma'), etiqueta+' sin pared/lienzo');
      assert.ok(c.querySelector('.forma-canvas--'+sh), etiqueta+' falta máscara '+sh);
    }
  };
  revisar(ir('Hiperrealista','Paisaje'),/tema-paisaje-hiperrealista\.webp$/,'paisaje hiperrealista');
  revisar(ir('Hiperrealista','Bodegon'),/tema-bodegon-hiperrealista\.webp$/,'bodegón hiperrealista');
  revisar(ir('Realista','Bodegon'),/tema-bodegon\.webp$/,'bodegón');
  revisar(ir('Abstracto','Geometrico'),/tema-abstracto-geometrico\.webp$/,'abstracto geométrico');
  // Al cambiar el tema o el estilo, Forma se actualiza enseguida
  a.set('tema','CampoColor');if(a.w.onTemaChange)a.w.onTemaChange();
  W.irA('forma');
  revisar(cards(),/tema-abstracto-campo-color\.webp$/,'cambio a campo de color');
  a.set('estilo','Espatulado');if(a.w.onEstiloChange)a.w.onEstiloChange();
  a.set('tema','Paisaje');if(a.w.onTemaChange)a.w.onTemaChange();
  W.irA('forma');
  revisar(cards(),/tema-paisaje-espatulado\.webp$/,'cambio a paisaje espatulado');
  // Sin tema, se usan las fotos forma-* de siempre
  a.set('tema','');if(a.w.onTemaChange)a.w.onTemaChange();
  W.irA('forma');
  const fallback=cards().map(c=>(c.querySelector('img')||{}).getAttribute('src')||'');
  assert.match(fallback[0]||'',/forma-/);
  assert.ok(!a.d.querySelector('#asistente-opciones .guia-media-forma'),'fallback no debe enmascarar forma-*');
});


test('40. En Tamaño no se repiten las tarjetas de forma, y la lista cambia el formato',()=>{
  const a=iniciar();a.listo();
  const W=a.w.AsistentePedido;
  W.abrir();
  const elige=(v)=>{const c=a.d.querySelector('#asistente-opciones .guia-card[data-value="'+v+'"]');assert.ok(c,v);c.click();};
  W.irA('trabajo');elige('oleo');
  a.set('estilo','Hiperrealista');if(a.w.onEstiloChange)a.w.onEstiloChange();
  a.set('tema','Paisaje');if(a.w.onTemaChange)a.w.onTemaChange();
  a.set('forma_lienzo','Estandar');if(a.w.onFormaChange)a.w.onFormaChange();
  a.set('tamano_predefinido','50x70');if(a.w.handleTamanoChange)a.w.handleTamanoChange();
  const precioRect=a.price();
  W.irA('tamano');
  assert.equal(a.d.querySelectorAll('#asistente-pedido #guias-forma_lienzo, #asistente-extra #guias-forma_lienzo, #asistente-extra #formato-lienzo-container').length,0);
  assert.equal(a.d.querySelectorAll('#asistente-pedido .guia-card[data-value="Estandar"], #asistente-pedido .guia-card[data-value="Circular"]').length,0);
  const linea=a.d.getElementById('asistente-formato-linea');
  assert.ok(linea,'falta la línea compacta de formato');
  assert.match(linea.textContent,/Formato:\s*Estándar/);
  const btn=a.d.getElementById('asistente-formato-cambiar');
  assert.ok(btn);assert.match(btn.textContent,/Cambiar/);
  const sheet=a.d.getElementById('asistente-formato-sheet');
  assert.ok(sheet);assert.equal(sheet.hidden,true);
  btn.click();
  assert.equal(sheet.hidden,false);
  const opts=[...sheet.querySelectorAll('.asistente-formato-opcion')];
  assert.deepEqual(opts.map(o=>o.dataset.value),['Estandar','Circular','Ovalado','Hexagonal']);
  assert.ok(opts.every(o=>!o.querySelector('img')),'la lista no debe tener imágenes');
  assert.match(opts.map(o=>o.textContent).join('|'),/Estándar/);
  assert.match(opts.map(o=>o.textContent).join('|'),/Circular/);
  const circ=opts.find(o=>o.dataset.value==='Circular');
  circ.click();
  assert.equal(a.d.getElementById('forma_lienzo').value,'Circular');
  assert.equal(sheet.hidden,true);
  assert.match(a.d.getElementById('asistente-formato-valor').textContent,/Circular/);
  const optsTam=[...a.d.getElementById('tamano_predefinido').options].map(o=>o.value);
  assert.ok(optsTam.includes('50x50') && optsTam.includes('70x70'), JSON.stringify(optsTam));
  assert.ok(!optsTam.includes('50x70') && !optsTam.includes('70x100'), JSON.stringify(optsTam));
  a.set('tamano_predefinido','50x50');if(a.w.handleTamanoChange)a.w.handleTamanoChange();
  assert.notEqual(a.price(),precioRect,'el precio debe actualizarse al cambiar la forma');
  assert.notEqual(a.price(),'');
  // chips and going back to Forma stay in sync
  const chip=a.d.querySelector('.asistente-chip[data-paso="forma"]');
  assert.ok(chip);assert.match(chip.textContent,/Circular/);
  W.irA('forma');
  const sel=a.d.querySelector('#asistente-opciones .guia-card[data-value="Circular"]');
  assert.equal(sel&&sel.getAttribute('aria-selected'),'true');
  // carbonilla has no forma step and no compact line
  W.irA('trabajo');elige('carbonilla');
  a.set('estilo','Realista');if(a.w.onEstiloChange)a.w.onEstiloChange();
  a.set('tema','Retrato');if(a.w.onTemaChange)a.w.onTemaChange();
  W.irA('tamano');
  assert.ok(!a.d.getElementById('asistente-formato-linea'));
  assert.ok(!W.pasos().some(s=>s.id==='forma'));
});

test('41. Acrílico no reutiliza las fotos de óleo, y el relieve tiene imágenes y tamaño de panel propios',()=>{
  const a=iniciar();a.listo();
  const W=a.w.AsistentePedido;
  W.abrir();
  const elige=(v)=>{const c=a.d.querySelector('#asistente-opciones .guia-card[data-value="'+v+'"]');assert.ok(c,v);c.click();};
  const srcs=()=>Object.fromEntries([...a.d.querySelectorAll('#asistente-opciones .guia-card')].map(c=>[c.getAttribute('data-value'), (c.querySelector('img')||{}).getAttribute('src')||'']));
  const ir=(trabajo,estilo,paso)=>{
    W.irA('trabajo');elige(trabajo);
    a.set('estilo',estilo);if(a.w.onEstiloChange)a.w.onEstiloChange();
    if(paso!=='estilo' && paso!=='tema'){
      a.set('tema','Retrato');if(a.w.onTemaChange)a.w.onTemaChange();
    }
    W.irA(paso);
    return srcs();
  };
  const estilos=['Realista','Hiperrealista','Espatulado','Bocetado'];
  for(const es of estilos){
    const oilTema=ir('oleo',es,'tema');
    const acTema=ir('acrilico',es,'tema');
    for(const k of ['Retrato','Paisaje','Bodegon']){
      assert.ok(oilTema[k], es+' óleo falta '+k);
      assert.ok(acTema[k], es+' acrílico falta '+k);
      assert.match(acTema[k],/acrilico-tema-/);
      assert.notEqual(acTema[k], oilTema[k], es+' '+k+' acrílico reutiliza óleo: '+acTema[k]);
    }
    const oilF=ir('oleo',es,'fondo');
    if(es!=='Espatulado'){
      const acF=ir('acrilico',es,'fondo');
      for(const k of ['simple','detallado']){
        assert.match(acF[k],/acrilico-fondo-/);
        assert.notEqual(acF[k], oilF[k], es+' fondo '+k+' reutiliza óleo');
      }
    }
    const oilS=ir('oleo',es,'sujetos');
    const acS=ir('acrilico',es,'sujetos');
    for(const k of ['1','2','mascota']){
      assert.match(acS[k],/acrilico-sujetos-/);
      assert.notEqual(acS[k], oilS[k], es+' sujetos '+k+' reutiliza óleo');
    }
    a.set('tema','Paisaje');if(a.w.onTemaChange)a.w.onTemaChange();
    W.irA('forma');
    const formaSrcs=[...a.d.querySelectorAll('#asistente-opciones .guia-card img')].map(i=>i.getAttribute('src')||'');
    assert.ok(formaSrcs.length>=4, 'forma acrílico');
    assert.ok(formaSrcs.every(u=>/acrilico-tema-paisaje/.test(u)), 'forma debe usar el tema acrílico: '+JSON.stringify(formaSrcs));
  }
  const oilAbs=ir('oleo','Abstracto','tema');
  const acAbs=ir('acrilico','Abstracto','tema');
  for(const k of ['CampoColor','Geometrico','Gestual','Materia','Emocion']){
    assert.match(acAbs[k],/acrilico-tema-abstracto-/);
    assert.notEqual(acAbs[k], oilAbs[k], 'abstracto '+k+' reutiliza óleo');
  }

  W.irA('trabajo');elige('escultura');
  W.irA('tipo_escultura');elige('Busto');
  W.irA('material_escultura');
  const mat3d=srcs();
  W.irA('tipo_escultura');elige('Relieve');
  W.irA('material_escultura');
  const matR=srcs();
  for(const k of ['Arcilla','Cemento','Fibra','Chapa','Chatarra']){
    assert.ok(matR[k], 'falta material relieve '+k);
    assert.match(matR[k],/-relieve\.webp$/);
    assert.notEqual(matR[k], mat3d[k], k+' relieve reutiliza bulto redondo');
  }
  const claves=a.w.CotizadorVisual.clavesGuia('material_escultura:Arcilla');
  assert.equal(claves[0],'material_escultura:Arcilla:Relieve');
  const clavesAc=(()=>{a.set('tecnica','Acrilico');a.set('estilo','Realista');return a.w.CotizadorVisual.clavesGuia('tema:Paisaje');})();
  assert.ok(clavesAc.includes('tema:Paisaje:Realista:Acrilico'));
  assert.ok(!clavesAc.includes('tema:Paisaje:Realista'), JSON.stringify(clavesAc));
  assert.ok(!clavesAc.includes('tema:Paisaje') || clavesAc[0].endsWith(':Acrilico'), JSON.stringify(clavesAc));
  // default oil still falls back
  a.set('tecnica','Oleo');a.set('estilo','Realista');
  const clavesOil=a.w.CotizadorVisual.clavesGuia('tema:Paisaje');
  assert.ok(clavesOil.includes('tema:Paisaje:Realista')||clavesOil.includes('tema:Paisaje'));
  a.set('estilo','Escultura');if(a.w.onEstiloChange)a.w.onEstiloChange();
  a.set('tecnica','');
  if(!a.d.getElementById('material_escultura').value) a.set('material_escultura','Fibra');
  if(a.w.onMaterialEsculturaChange)a.w.onMaterialEsculturaChange();

  W.irA('altura_escultura');
  const gAncho=a.d.getElementById('grupo-escultura-ancho');
  assert.ok(gAncho && !gAncho.hidden, 'el ancho del panel debe verse en relieve');
  assert.match(a.d.getElementById('asistente-pregunta').textContent,/panel/i);
  const h0=a.w.alturaEsculturaCm();
  const w0=a.w.anchoEsculturaCm();
  assert.ok(Math.abs(w0-h0*1.1)<0.2, 'ancho por defecto 1.1×alto: '+w0+' vs '+h0);
  const precio0=a.w.presupuesto().total;
  const peso0=a.w.pesoEsculturaKg();
  const pesoLegacy=a.w.pesoEsculturaKg('Relieve',h0,'Fibra',h0*1.1);
  assert.equal(peso0, pesoLegacy);
  a.set('escultura_ancho_cm', String(Math.round((w0+20)*10)/10));
  if(a.d.getElementById('escultura_ancho_cm')) a.d.getElementById('escultura_ancho_cm').dataset.autoAncho='0';
  if(a.w.aplicarAnchoEscultura) a.w.aplicarAnchoEscultura(a.d.getElementById('escultura_ancho_cm').value, true);
  else if(a.w.onEsculturaAnchoBlur) a.w.onEsculturaAnchoBlur();
  const precio1=a.w.presupuesto().total;
  const peso1=a.w.pesoEsculturaKg();
  assert.equal(precio1, precio0, 'el precio del relieve no debe cambiar al variar el ancho');
  assert.notEqual(peso1, peso0, 'el peso debe cambiar con el ancho del panel');
  W.irA('tipo_escultura');elige('Busto');
  W.irA('altura_escultura');
  const gAncho2=a.d.getElementById('grupo-escultura-ancho');
  assert.ok(gAncho2 && gAncho2.hidden, 'el ancho no se muestra en bulto redondo');
});


test('42. Escala: figura de 1,70 m, centro a 158 cm y regla de curador',()=>{
  const a=iniciar();a.listo();
  const CV=a.w.CotizadorVisual;
  assert.equal(CV.PERSONA_CM,170);
  const c40=CV.colgadoCurador(40);
  assert.equal(c40.centerCm,158);assert.equal(c40.bottomCm,138);assert.equal(c40.elevado,false);
  const c50=CV.colgadoCurador(50);
  assert.equal(c50.centerCm,158);assert.equal(c50.bottomCm,133);
  const c100=CV.colgadoCurador(100);
  assert.equal(c100.centerCm,158);assert.equal(c100.bottomCm,108);
  const c244=CV.colgadoCurador(244);
  assert.equal(c244.elevado,false);assert.equal(c244.centerCm,158);assert.equal(c244.topCm,280);
  const c250=CV.colgadoCurador(250);
  assert.equal(c250.elevado,true);assert.equal(c250.bottomCm,30);assert.equal(c250.topCm,280);assert.equal(c250.centerCm,155);
  const c260=CV.colgadoCurador(260);
  assert.equal(c260.elevado,true);assert.equal(c260.bottomCm,30);assert.equal(c260.centerCm,160);assert.ok(c260.techoCm>=290);
  const mu=CV.colgadoMural(200);
  assert.equal(mu.bottomCm,15);assert.equal(mu.topCm,215);
  const muAlto=CV.colgadoMural(300);
  assert.equal(muAlto.bottomCm,0);
  const muTecho=CV.colgadoMural(265);
  assert.equal(muTecho.bottomCm,15);
  const mu266=CV.colgadoMural(266);
  assert.equal(mu266.bottomCm,14);

  const langs=['es','en','pt','fr','it','de','zh','ja','ko','hi','ru'];
  langs.forEach((lang)=>{
    assert.ok(a.w.EstudioI18n.claves(lang).includes('escala.centroA'), 'falta escala.centroA en '+lang);
    assert.ok(a.w.EstudioI18n.claves(lang).includes('escala.baseA'), 'falta escala.baseA en '+lang);
    a.w.EstudioI18n.setIdioma(lang,{silent:true});
    const s=a.w.EstudioI18n.t('escala.centroA',{n:'1,58 m'});
    assert.ok(s && s!=='escala.centroA' && s.includes('1,58 m'), lang+': '+s);
  });
  a.w.EstudioI18n.setIdioma('es',{silent:true});

  const leer=(id='vista-escala')=>{
    const host=a.d.getElementById(id);
    assert.ok(host && !host.hidden, 'falta '+id);
    const svg=host.querySelector('svg');
    assert.ok(svg,'falta svg en '+id);
    const img=svg.querySelector('image[href*="persona-escala-170"]');
    assert.ok(img,'falta figura humana en '+id);
    const scale=Number(svg.getAttribute('data-scale'));
    const h=Number(img.getAttribute('height'));
    assert.equal(Number(svg.getAttribute('data-persona-cm')),170);
    assert.ok(scale>0);
    assert.ok(Math.abs(h/scale-170)<0.05,'altura figura '+(h/scale)+' scale='+scale);
    return {
      svg, img, scale, h,
      center:Number(svg.getAttribute('data-art-center-cm')),
      bottom:Number(svg.getAttribute('data-art-bottom-cm')),
      top:Number(svg.getAttribute('data-art-top-cm')),
      modo:svg.getAttribute('data-modo'),
      txt:host.textContent,
      shapes:[...svg.querySelectorAll('circle,ellipse,polygon,rect[stroke]')].map(n=>n.tagName.toLowerCase())
    };
  };

  let v=leer();
  assert.equal(v.center,158);assert.equal(v.bottom,138);
  assert.match(v.txt,/Persona de 1,70 m/);
  assert.match(v.txt,/Centro a 158 cm/);
  assert.match(v.txt,/30\s*×\s*40/);
  assert.ok(v.shapes.includes('rect'));

  a.set('forma_lienzo','Circular');a.w.onFormaChange();
  a.set('tamano_predefinido','50x50');a.w.handleTamanoChange();
  v=leer();
  assert.equal(v.center,158);assert.equal(v.bottom,133);
  assert.match(v.txt,/Diámetro/);
  assert.match(v.txt,/50 cm/);
  assert.match(v.txt,/Centro a 158 cm/);
  assert.ok(v.shapes.includes('circle'));

  a.set('forma_lienzo','Estandar');a.w.onFormaChange();
  a.set('tamano_predefinido','personalizado');a.w.handleTamanoChange();
  a.d.getElementById('ancho_cm').value='150';
  a.d.getElementById('alto_cm').value='100';
  a.w.onMedidaManualInput();
  v=leer();
  assert.equal(v.center,158);assert.equal(v.bottom,108);
  assert.match(v.txt,/150\s*×\s*100/);
  assert.match(v.txt,/Centro a 158 cm/);

  a.d.getElementById('ancho_cm').value='100';
  a.d.getElementById('alto_cm').value='260';
  a.w.onMedidaManualInput();
  v=leer();
  assert.equal(v.bottom,30);assert.equal(v.center,160);
  assert.ok(v.top>280);
  assert.match(v.txt,/Centro a 160 cm/);

  a.set('tamano_predefinido','30x40');a.w.handleTamanoChange();
  a.w.setUnidad('m',{currentTarget:a.d.getElementById('btn-uni-m')});
  v=leer();
  assert.equal(v.center,158);
  assert.match(v.txt,/Centro a 1,58 m/);
  a.w.setUnidad('cm',{currentTarget:a.d.getElementById('btn-uni-cm')});

  a.set('estilo','Mural');a.w.onEstiloChange();
  a.set('mural_ancho','200');a.set('mural_alto','200');a.w.calcular();
  v=leer();
  assert.equal(v.modo,'mural');
  assert.equal(v.bottom,15);
  assert.match(v.txt,/Base a 15 cm/);
  assert.equal(/Centro a /.test(v.txt),false);
  assert.equal(Number(v.svg.getAttribute('data-persona-cm')),170);

  a.set('estilo','Escultura');a.w.onEstiloChange();
  a.set('tipo_escultura','Relieve');a.w.onTipoEsculturaChange();
  a.set('escultura_cm','80');
  if(a.w.onEsculturaCmBlur) a.w.onEsculturaCmBlur();
  a.w.calcular();
  v=leer('vista-escala-escultura');
  assert.equal(v.modo,'relieve');
  assert.equal(v.center,158);
  assert.match(v.txt,/Centro a 158 cm/);
  assert.match(v.txt,/Persona de 1,70 m/);

  a.set('tipo_escultura','Figura completa');a.w.onTipoEsculturaChange();
  a.w.calcular();
  v=leer('vista-escala-escultura');
  assert.equal(v.modo,'escultura');
  assert.equal(v.bottom,0);
  assert.equal(/Centro a /.test(v.txt),false);
  assert.match(v.txt,/Persona de 1,70 m/);
});


test('43. Escultura: el material sigue el tipo, las fotos no se rompen ni se repiten, y el IVA se oculta al consultar',()=>{
  const a=iniciar();a.listo();
  const items=a.w.ESTUDIO_GUIAS_DEFAULT.items;
  for(const [k,v] of Object.entries(items)){
    assert.ok(v&&v.url,k);
    if(String(v.url).startsWith('img/')) assert.ok(fs.existsSync(path.join(base,v.url)),'falta '+v.url+' ('+k+')');
  }
  const mats=['Arcilla','Cemento','Fibra','Chapa','Chatarra'];
  const tipos={
    Animal:/escultura-material-\w+-animal\.webp$/,
    Busto:/escultura-material-\w+-busto\.webp$/,
    'Figura completa':/escultura-material-\w+-figura\.webp$/,
    'Medio cuerpo':/escultura-material-\w+-medio\.webp$/,
    Relieve:/escultura-material-\w+-relieve\.webp$/,
    Abstracto:/escultura-material-\w+-abstracto\.webp$/,
    Objeto:/escultura-material-\w+-objeto\.webp$/,
    Otro:/escultura-material-\w+-otro\.webp$/
  };
  const W=a.w.AsistentePedido;
  const elige=(v)=>{const c=a.d.querySelector('#asistente-opciones .guia-card[data-value="'+v+'"]');assert.ok(c,'no está '+v);c.click();};
  const srcs=()=>Object.fromEntries([...a.d.querySelectorAll('#asistente-opciones .guia-card')].map(c=>[c.getAttribute('data-value'),(c.querySelector('img')||{}).getAttribute('src')||'']));
  W.abrir();
  W.irA('trabajo');elige('escultura');
  for(const [tipo,re] of Object.entries(tipos)){
    a.set('tipo_escultura',tipo);if(a.w.onTipoEsculturaChange)a.w.onTipoEsculturaChange();
    W.irA('material_escultura');
    const s=srcs();
    const urls=mats.map(m=>s[m]);
    mats.forEach(m=>{
      assert.ok(s[m],tipo+' falta '+m+' '+JSON.stringify(s));
      assert.match(s[m],re,tipo+' '+m+' → '+s[m]);
    });
    assert.equal(new Set(urls).size,5,tipo+' fotos repetidas '+JSON.stringify(s));
    const k=a.w.CotizadorVisual.clavesGuia('material_escultura:Arcilla');
    assert.equal(k[0],'material_escultura:Arcilla:'+tipo);
  }

  const cardSteps=new Set(['estilo','tema','fondo','sujetos','forma','color','tipo_escultura','material_escultura','tipo_restauracion','estilo_mural']);
  const recorrer=(trabajo,estilo,antes)=>{
    W.irA('trabajo');elige(trabajo);
    if(estilo){W.irA('estilo');elige(estilo);}
    if(antes) antes();
    const dups=[];
    W.pasos().forEach((p)=>{
      if(!cardSteps.has(p.id)) return;
      W.irA(p.id);
      const urls=[...a.d.querySelectorAll('#asistente-opciones .guia-card img')].map(i=>i.getAttribute('src')||'').filter(Boolean);
      /* En Forma las cuatro opciones comparten a propósito la misma foto del tema, recortada a cada silueta. */
      if(p.id!=='forma' && urls.length>=2 && new Set(urls).size!==urls.length) dups.push({paso:p.id,trabajo,estilo,urls});
      urls.forEach((u)=>{
        if(u.startsWith('img/')) assert.ok(fs.existsSync(path.join(base,u)),'rota '+u+' en '+trabajo+'/'+p.id);
      });
    });
    assert.equal(dups.length,0,JSON.stringify(dups));
  };
  recorrer('oleo','Realista');
  recorrer('oleo','Hiperrealista');
  recorrer('oleo','Espatulado');
  recorrer('oleo','Bocetado');
  recorrer('oleo','Abstracto');
  recorrer('acrilico','Realista');
  recorrer('acrilico','Abstracto');
  recorrer('carbonilla','Realista');
  recorrer('carbonilla','Bocetado');
  recorrer('escultura',null,()=>{W.irA('tipo_escultura');elige('Animal');});
  recorrer('escultura',null,()=>{W.irA('tipo_escultura');elige('Busto');});
  recorrer('escultura',null,()=>{W.irA('tipo_escultura');elige('Figura completa');});
  recorrer('escultura',null,()=>{W.irA('tipo_escultura');elige('Relieve');});
  recorrer('mural');
  recorrer('restauracion');

  a.set('estilo','Escultura');a.w.onEstiloChange();
  a.set('tipo_escultura','Animal');a.w.onTipoEsculturaChange();a.w.calcular();
  W.irA('material_escultura');
  assert.match(a.d.getElementById('asistente-precio-vivo').textContent,/A consultar/);
  assert.equal(a.d.getElementById('asistente-iva').hidden,true,'IVA debe ocultarse cuando el precio es a consultar');

  a.set('estilo','Realista');a.w.onEstiloChange();
  a.set('tecnica','Oleo');a.w.onTecnicaChange();
  a.set('tamano_predefinido','30x40');a.w.handleTamanoChange();
  a.w.calcular();
  W.irA('trabajo');elige('oleo');
  W.irA('tamano');
  assert.match(a.d.getElementById('asistente-precio-vivo').textContent,/\d/);
  assert.equal(a.d.getElementById('asistente-iva').hidden,false);
});

test('44. Foto guía: la casilla oculta el botón y los textos están en 11 idiomas',()=>{
  const a=iniciar();a.listo();
  const check=a.d.getElementById('fotos_guia');
  const zona=a.d.getElementById('referencias-zona');
  const btn=a.d.querySelector('label[for="referencias_archivos"]');
  assert.ok(check && zona && btn);
  assert.equal(check.checked,false);
  assert.equal(zona.hidden,true);
  assert.equal(a.d.getElementById('fotos_referencia').value,'No, necesito asesoramiento');
  check.checked=true;check.dispatchEvent(new a.w.Event('change',{bubbles:true}));
  assert.equal(zona.hidden,false);
  assert.equal(a.d.getElementById('fotos_referencia').value,'Sí, quiero cargar fotos de guía');
  check.checked=false;check.dispatchEvent(new a.w.Event('change',{bubbles:true}));
  assert.equal(zona.hidden,true);
  assert.equal(a.d.getElementById('fotos_referencia').value,'No, necesito asesoramiento');
  const langs=['es','en','pt','fr','it','de','zh','ja','ko','hi','ru'];
  const keys=['form.tengoFotoGuia','form.tengoFotoObra','form.subirFoto','form.fotoListo','form.fotoFallo','form.fotoReintentar','form.fotoEsperar','form.fotoAvisoResumen','form.fotoSubiendo'];
  for(const lang of langs){
    const have=new Set(a.w.EstudioI18n.claves(lang));
    for(const k of keys) assert.ok(have.has(k), lang+' falta '+k);
  }
});

console.log(JSON.stringify(results,null,2));fs.writeFileSync(path.join(base,'resultados-pruebas.json'),JSON.stringify(results,null,2));

