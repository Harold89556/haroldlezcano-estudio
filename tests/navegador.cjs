const { chromium }=require('@playwright/test');
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const vmContext={window:{}};require('node:vm').runInNewContext(fs.readFileSync(path.join(root,'estudio-datos.js'),'utf8'),vmContext);const sitioBase=JSON.parse(JSON.stringify(vmContext.window.ESTUDIO_DEFAULTS.sitio));
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jV3sAAAAASUVORK5CYII=','base64');
const server=http.createServer((req,res)=>{
 const filename=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));
 if(!filename.startsWith(root+path.sep)){res.writeHead(403);res.end();return;}
 const target=fs.existsSync(filename)&&fs.statSync(filename).isDirectory()?path.join(filename,'index.html'):filename;
 fs.readFile(target,(error,bytes)=>{if(error){res.writeHead(404);res.end();return;}res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.json':'application/json','.css':'text/css','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.jpeg':'image/jpeg'})[path.extname(target)]||'text/plain');res.end(bytes);});
});
const mock=String.raw`
const state=window.__mock;
const auth={currentUser:state.user||null};
export const ADMIN_EMAIL='henro89@gmail.com';
export const isAdmin=u=>!!(u&&u.email===ADMIN_EMAIL&&u.emailVerified);
export const newId=()=>crypto.randomUUID();
export const safeName=name=>name.replace(/[^a-zA-Z0-9._-]/g,'_');
export const explainError=e=>e.message;
export function checkImage(file){if(!file.type.startsWith('image/')||file.size>8*1024*1024)throw Error('Imagen inválida');}
export function getServices(){if(state.offline)return Promise.reject(Error('Servicio sin habilitar'));return Promise.resolve({auth,authSDK:{browserSessionPersistence:'session',setPersistence:async()=>{},onAuthStateChanged:(a,fn)=>{state.listener=fn;queueMicrotask(()=>fn(auth.currentUser));},signInWithEmailAndPassword:async(a,email)=>{auth.currentUser={email,emailVerified:true};await state.listener(auth.currentUser);},signOut:async()=>{auth.currentUser=null;await state.listener(null);},sendPasswordResetEmail:async()=>{},sendEmailVerification:async()=>{},reload:async()=>{}}});}
export async function signInStorage(email,password){if(state.failStorageLogin)throw Error('Sesión de fotos fallida');state.storageLogin={email,passwordPresent:!!password};}
export async function signOutStorage(){state.storageSignedOut=true;}
export async function readConfig(name){if(state.offline)throw Error('Offline');return state.config[name]||null;}
export async function readGallery(){if(state.offline)throw Error('Offline');return state.gallery;}
export async function saveConfig(name,value){state.config[name]=value;state.saved.push({name,value});}
export async function saveGalleryBatch(items){for(const item of items){state.gallery=state.gallery.filter(i=>i.id!==item.id);state.gallery.push(item);}state.saved.push({items});}
export async function uploadImage(file,path,progress){state.uploadAttempts++;if(state.failUpload||state.failAt===state.uploadAttempts)throw Error('Carga de prueba fallida');progress(100);const url='https://example.com/'+encodeURIComponent(path);state.uploads.push({name:file.name,type:file.type,size:file.size,path,url,bucket:'fotos'});return url;}export async function uploadReference(file,path,progress){state.uploadAttempts++;if(state.slowReference){progress(10);await new Promise(r=>setTimeout(r,state.slowReference));}progress(10);progress(55);progress(95);if(state.failReference||state.failAt===state.uploadAttempts)throw Error(state.failReferenceMessage||'Carga de referencia fallida');progress(100);const url='https://example.com/referencias/'+path;state.uploads.push({name:file.name,type:file.type,size:file.size,path,url,bucket:'referencias'});return url;}
export async function deleteGalleryItem(item){state.gallery=state.gallery.filter(i=>i.id!==item.id);state.deleted.push(item.id);}
export async function deleteStorageFile(path){state.deleted.push(path);}
`;
let browser;
const results=[];
async function session(settings={}){
 const context=await browser.newContext({viewport:{width:1280,height:960},serviceWorkers:'block'});
 await context.route('**/*',route=>{
  const url=new URL(route.request().url());
  if(url.hostname==='127.0.0.1'){
   if(url.pathname==='/firebase-client.js')return route.fulfill({contentType:'text/javascript',body:mock});
   return route.continue();
  }
  if(route.request().resourceType()==='image')return route.fulfill({contentType:'image/png',body:png,headers:url.hostname==='example.com'?{'Access-Control-Allow-Origin':'*'}:{}});
  return route.abort();
 });
 await context.addInitScript(value=>{
  window.__mock={config:{},gallery:[],saved:[],uploads:[],uploadAttempts:0,deleted:[],...value};
  window.__opened=[];
  window.__popups=[];
  window.__bloquearSalidaWhatsApp=true;
  window.open=(url)=>{window.__popups.push(String(url||''));if(url&&url!=='about:blank')window.__opened.push(url);return null;};
 },settings);
 const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',dialog=>dialog.accept());
 return {context,page,errors};
}
async function quote(page){
 await page.goto(base+'/index.html#cotizacion');
 await page.waitForSelector('#estilo');
 await page.waitForFunction(()=>window.AsistentePedido);
 await page.evaluate(()=>window.AsistentePedido.cerrar());
 await page.evaluate(()=>{
  const fire=(id,v)=>{const e=document.getElementById(id);if(!e)return;e.value=String(v);e.dispatchEvent(new Event('change',{bubbles:true}));};
  fire('tecnica','Oleo');fire('estilo','Realista');if(window.onEstiloChange)onEstiloChange();
  fire('tema','Retrato');if(window.onTemaChange)onTemaChange();
  fire('tamano_predefinido','30x40');if(window.handleTamanoChange)handleTamanoChange();
  const n=document.getElementById('envio_nombre');if(n){n.value='Prueba local';n.dispatchEvent(new Event('input',{bubbles:true}));}
  fire('fotos_referencia','No, necesito asesoramiento');
  if(window.calcular)calcular();
 });
}
async function enviarPedido(page){ await page.evaluate(()=>window.enviarObra()); }
async function marcarFotoGuia(page,on=true){
  const box=page.locator('#fotos_guia');
  if(on) await box.check(); else await box.uncheck();
}
async function esperarFotosOk(page,n=1){
  await page.waitForFunction(n=>window.__mock.uploads.filter(u=>u.bucket==='referencias').length>=n && !window.referenciasSubiendo(),n);
  await page.waitForSelector('.upload-preview.is-ok');
}
async function elegirAsistente(page,value){ await page.locator('#asistente-opciones .guia-card[data-value="'+value+'"]').click(); }
async function abrirCarpetaAdmin(page,id){
 const folder=page.locator('.admin-album-folder[data-album="'+id+'"]');
 if(await folder.count() && await folder.isVisible()) await folder.click();
 else await page.evaluate(id=>{ if(typeof abrirAlbumAdmin==='function') abrirAlbumAdmin(id); },id);
 await page.waitForSelector('#galeria-folder-bar:not([hidden])');
}
async function siguienteAsistente(page){
  const before=await page.evaluate(()=>({hash:location.hash,n:document.getElementById('asistente-paso-n')?.textContent||''}));
  const still=await page.evaluate(b=>location.hash===b.hash&&(document.getElementById('asistente-paso-n')?.textContent||'')===b.n,before);
  if(still && await page.locator('#asistente-siguiente').isVisible()) await page.locator('#asistente-siguiente').click();
  await page.waitForFunction(b=>location.hash!==b.hash||(document.getElementById('asistente-paso-n')?.textContent||'')!==b.n,before,{timeout:4000});
}

const photo=(name='foto.png',size)=>({name,mimeType:'image/png',buffer:size?Buffer.alloc(size):png});
async function test(name,fn){try{await fn();results.push({prueba:name,resultado:'OK'});}catch(error){results.push({prueba:name,resultado:'FALLO',detalle:error.stack});process.exitCode=1;}}
let base;
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));base='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 await test('Cotizador sin Firebase: base 700.000 y 152 fotos',async()=>{
  const {page,context,errors}=await session({offline:true});await quote(page);
  assert.equal(await page.textContent('#precioFinal'),'700.000 ₲');assert.match(await page.textContent('.nota'),/IVA incluido/);assert.ok(!/Base:|IVA:|Seña:/.test(await page.textContent('#desglose')));await page.evaluate(()=>{const e=document.getElementById('factura');e.checked=true;e.dispatchEvent(new Event('change',{bubbles:true}));});await page.waitForFunction(()=>document.getElementById('precioFinal').textContent==='700.000 ₲');assert.match(await page.textContent('.nota'),/IVA incluido/);assert.equal(await page.locator('#mainGallery .gallery-item').count(),152);assert.deepEqual(errors,[]);await context.close();
 });
 await test('Picker: casilla, vistas previas, quitar y tamaño',async()=>{
  const {page,context}=await session();await quote(page);
  assert.equal(await page.locator('#fotos_guia').isChecked(),false);
  assert.equal(await page.locator('#referencias-zona').isHidden(),true);
  assert.equal(await page.locator('#referencias_archivos').isHidden(),true);
  await marcarFotoGuia(page,true);
  assert.equal(await page.locator('#referencias-zona').isVisible(),true);
  assert.equal(await page.locator('.btn-subir-foto').isVisible(),true);
  await page.setInputFiles('#referencias_archivos',[photo('uno.png'),photo('dos.png')]);
  await esperarFotosOk(page,2);
  assert.equal(await page.locator('.upload-preview').count(),2);await page.locator('.upload-preview button').last().click();assert.equal(await page.locator('.upload-preview').count(),1);
  await page.setInputFiles('#referencias_archivos',photo('grande.png',8*1024*1024+1));assert.match(await page.textContent('#referencias-estado'),/8 MB/);assert.equal(await page.locator('.upload-preview').count(),1);
  await marcarFotoGuia(page,false);
  assert.equal(await page.locator('#referencias-zona').isHidden(),true);
  assert.equal(await page.locator('.upload-preview').count(),0);
  assert.equal(await page.inputValue('#fotos_referencia'),'No, necesito asesoramiento');
  await context.close();
 });
 await test('Límite de cinco fotos y casilla oculta el botón',async()=>{
  const {page,context}=await session();await quote(page);
  assert.equal(await page.locator('#referencias-zona').isHidden(),true);
  await marcarFotoGuia(page,true);
  await page.setInputFiles('#referencias_archivos',Array.from({length:6},(_,n)=>photo(n+'.png')));assert.equal(await page.locator('.upload-preview').count(),5);assert.match(await page.textContent('#referencias-estado'),/hasta 5/);await context.close();
 });
 await test('WhatsApp con fotos sube referencias y pone los enlaces en el mensaje',async()=>{
  const {page,context}=await session();await quote(page);await marcarFotoGuia(page,true);await page.setInputFiles('#referencias_archivos',[photo('guía.png'),photo('otra.png')]);
  await esperarFotosOk(page,2);
  const antes=await page.evaluate(()=>window.__mock.uploads.length);
  await enviarPedido(page);
  await page.waitForFunction(()=>window.__opened.some(u=>String(u).includes('wa.me')));
  assert.equal(await page.evaluate(()=>window.__mock.uploads.length),antes,'no debe volver a subir al enviar');
  const state=await page.evaluate(()=>window.__mock);
  assert.equal(state.uploads.filter(u=>u.bucket==='fotos').length,0);
  assert.equal(state.uploads.length,2);
  assert.match(state.uploads[0].path,/^pedidos\/[0-9a-f-]{36}\/1\.(webp|jpg)$/);
  assert.match(state.uploads[1].path,/^pedidos\/[0-9a-f-]{36}\/2\.(webp|jpg)$/);
  const link=await page.evaluate(()=>window.__opened.find(u=>String(u).includes('wa.me')));
  const text=new URL(link).searchParams.get('text');
  assert.match(text,/Foto(s)? de referencia/);assert.match(text,/700\.000 ₲ \(IVA incluido\)/);assert.ok(!/Base:|Seña:|IVA:/.test(text));
  assert.match(text,/https:\/\/example\.com\/referencias\/pedidos\//);
  assert.equal((text.match(/https:\/\/example\.com\/referencias\/pedidos\//g)||[]).length,2);
  assert.ok(!/Te envío/.test(text));
  assert.match(link,/https:\/\/wa\.me\/595972173847\?/);
  assert.deepEqual(await page.evaluate(()=>window.__popups),[]);
  assert.equal(await page.locator('#whatsapp-continuar').isHidden(),true);
  assert.equal(await page.locator('#referencias-compartir').isHidden(),true);
  assert.match(await page.textContent('#referencias-estado'),/enlace/);
  await context.close();
 });
 await test('Si falla la subida, WhatsApp abre con aviso y se puede compartir como respaldo',async()=>{
  const {page,context}=await session({failReference:true,failReferenceMessage:'Sin red de prueba'});
  await page.addInitScript(()=>{
   window.__shared=[];
   navigator.canShare=data=>!!(data&&data.files&&data.files.length);
   navigator.share=async data=>{window.__shared.push({files:[...data.files].map(f=>f.name),text:data.text});};
  });
  await quote(page);await marcarFotoGuia(page,true);await page.setInputFiles('#referencias_archivos',[photo('guía.png'),photo('otra.png')]);
  await page.waitForSelector('.upload-preview.is-error');
  assert.match(await page.locator('.upload-error').first().textContent(),/no se pudo cargar|WhatsApp/i);
  assert.equal(await page.evaluate(()=>window.__mock.uploads.length),0);
  await enviarPedido(page);
  await page.waitForFunction(()=>window.__opened.some(u=>String(u).includes('wa.me')));
  assert.equal(await page.evaluate(()=>window.__mock.uploads.length),0);
  const link=await page.evaluate(()=>window.__opened.find(u=>String(u).includes('wa.me')));
  const text=new URL(link).searchParams.get('text');
  assert.match(text,/Te envío/);assert.match(text,/700.000/);assert.ok(!/example\.com\/referencias/.test(text));
  assert.deepEqual(await page.evaluate(()=>window.__popups),[]);
  assert.equal(await page.locator('#whatsapp-continuar').isVisible(),true);
  assert.equal(await page.locator('#referencias-compartir').isVisible(),true);
  assert.match(await page.textContent('#referencias-estado'),/100%|WhatsApp|chat/);
  await page.locator('#referencias-compartir').click();await page.waitForFunction(()=>window.__shared.length===1);
  assert.deepEqual(await page.evaluate(()=>window.__shared[0].files),['referencia-1.png','referencia-2.png']);await context.close();
 });
 await test('Enviar pedido navega a wa.me en la misma pestaña con número, pedido y foto, sin about:blank',async()=>{
  const {page,context}=await session();
  const popups=[];
  page.on('popup',p=>popups.push(p.url()));
  const attempted=[];
  await page.route(/wa\.me|api\.whatsapp\.com/,route=>{attempted.push(route.request().url());return route.abort();});
  await quote(page);
  await marcarFotoGuia(page,true);
  await page.setInputFiles('#referencias_archivos',[photo('guia.png')]);
  await esperarFotosOk(page,1);
  await enviarPedido(page);
  await page.waitForFunction(()=>window.__opened.some(u=>String(u).includes('wa.me')));
  const intercepted=await page.evaluate(()=>({popups:window.__popups.slice(),opened:window.__opened.slice()}));
  assert.deepEqual(intercepted.popups,[],'no se abre ninguna ventana emergente');
  assert.equal(popups.length,0,'Playwright no registró un popup');
  assert.deepEqual(attempted,[],'no hubo navegación real a WhatsApp (se interceptó antes)');
  assert.ok(!intercepted.opened.some(u=>String(u).includes('about:blank')));
  const link=intercepted.opened.find(u=>String(u).includes('wa.me'));
  assert.ok(link,'debe interceptarse la navegación a wa.me');
  assert.match(link,/https:\/\/wa\.me\/595972173847\?/);
  const text=new URL(link).searchParams.get('text');
  assert.match(text,/700\.000 ₲ \(IVA incluido\)/);
  assert.match(text,/Foto(s)? de referencia/);
  assert.match(text,/Prueba local/);
  assert.match(text,/https:\/\/example\.com\/referencias\/pedidos\/[0-9a-f-]+\/1\.(webp|jpg)/);
  assert.ok(!/Te envío/.test(text));
  assert.equal(await page.locator('#whatsapp-continuar').isHidden(),true);
  assert.equal(await page.locator('#referencias-compartir').isHidden(),true);
  assert.equal(new URL(page.url()).protocol,'http:');
  assert.ok(new URL(page.url()).pathname.endsWith('/index.html')||new URL(page.url()).pathname.endsWith('/'));
  await context.close();
 });
 await test('La foto se sube al elegirla, el 100% confirma y no se envía a mitad de carga',async()=>{
  const {page,context}=await session({slowReference:700});
  await quote(page);await marcarFotoGuia(page,true);
  await page.setInputFiles('#referencias_archivos',[photo('guia.png')]);
  await page.waitForFunction(()=>window.referenciasSubiendo && window.referenciasSubiendo());
  await enviarPedido(page);
  assert.equal(await page.evaluate(()=>window.__opened.filter(u=>String(u).includes('wa.me')).length),0);
  assert.match(await page.textContent('#referencias-estado'),/Esperá|terminen|cargar/i);
  await esperarFotosOk(page,1);
  assert.match(await page.locator('.upload-preview.is-ok .upload-pct').textContent(),/100%/);
  assert.equal(await page.locator('.upload-preview.is-ok .upload-check').count(),1);
  await enviarPedido(page);
  await page.waitForFunction(()=>window.__opened.some(u=>String(u).includes('wa.me')));
  const text=new URL(await page.evaluate(()=>window.__opened.find(u=>String(u).includes('wa.me')))).searchParams.get('text');
  assert.match(text,/https:\/\/example\.com\/referencias\/pedidos\//);
  assert.ok(!/Te envío/.test(text));
  await context.close();
 });
 await test('Si la carga falla, el resumen recuerda enviar la foto por WhatsApp',async()=>{
  const {page,context}=await session({failReference:true});
  await quote(page);await marcarFotoGuia(page,true);
  await page.setInputFiles('#referencias_archivos',[photo('guia.png')]);
  await page.waitForSelector('.upload-preview.is-error');
  assert.match(await page.locator('.upload-error').textContent(),/WhatsApp/i);
  await page.evaluate(()=>{ if(window.AsistentePedido) AsistentePedido.abrir(); });
  await page.waitForSelector('#asistente-pedido:not([hidden]) #asistente-opciones .guia-card[data-value=oleo]');
  await elegirAsistente(page,'oleo');
  await page.evaluate(()=>window.AsistentePedido.irA('resumen'));
  await page.waitForSelector('#foto-guia-aviso');
  assert.match(await page.textContent('#foto-guia-aviso'),/100%|WhatsApp/i);
  await context.close();
 });
 await test('En el resumen del asistente, Enviar pedido es la única acción de WhatsApp',async()=>{
  const {page,context}=await session();
  await page.setViewportSize({width:412,height:915});
  await page.goto(base+'/index.html#cotizacion');
  await page.waitForSelector('#asistente-pedido:not([hidden])');
  await elegirAsistente(page,'oleo'); await siguienteAsistente(page);
  await elegirAsistente(page,'Realista'); await siguienteAsistente(page);
  await elegirAsistente(page,'Retrato'); await siguienteAsistente(page);
  await elegirAsistente(page,'1'); await siguienteAsistente(page);
  await elegirAsistente(page,'simple'); await siguienteAsistente(page);
  await elegirAsistente(page,'Estandar'); await siguienteAsistente(page);
  await page.waitForSelector('#tamano_predefinido');
  await page.selectOption('#tamano_predefinido','30x40');
  await siguienteAsistente(page);
  await page.waitForSelector('#fotos_guia');
  await siguienteAsistente(page);
  await page.waitForSelector('#envio_nombre');
  await page.fill('#envio_nombre','Prueba local');
  await siguienteAsistente(page);
  await page.waitForFunction(()=>document.getElementById('enviar-obra')&&document.getElementById('enviar-obra').classList.contains('asistente-enviar'));
  assert.equal(await page.locator('#enviar-obra').isVisible(),true);
  assert.equal(await page.locator('#whatsapp-continuar').isVisible(),false);
  assert.equal(await page.locator('#referencias-compartir').isVisible(),false);
  const disp=await page.evaluate(()=>({
   continuar:getComputedStyle(document.getElementById('whatsapp-continuar')).display,
   share:getComputedStyle(document.getElementById('referencias-compartir')).display
  }));
  assert.equal(disp.continuar,'none');
  assert.equal(disp.share,'none');
  await context.close();
 });
 await test('El asistente avanza solo al tocar una opción, sin saltar dos pasos, y Atrás conserva la elección',async()=>{
  const {page,context}=await session();
  await page.setViewportSize({width:390,height:844});
  await page.goto(base+'/index.html#cotizacion');
  await page.waitForSelector('#asistente-pedido:not([hidden]) #asistente-opciones .guia-card[data-value=oleo]');
  await elegirAsistente(page,'oleo');
  assert.match(await page.locator('#asistente-opciones .guia-card[data-value=oleo]').getAttribute('aria-selected'),/true/);
  await page.waitForFunction(()=>location.hash==='#cotizacion/estilo',null,{timeout:3000});
  assert.ok(await page.locator('#asistente-opciones .guia-card[data-value=Realista]').count());
  // Double / fast taps must not skip estilo
  await elegirAsistente(page,'Realista');
  await elegirAsistente(page,'Hiperrealista').catch(()=>{});
  await page.waitForFunction(()=>location.hash==='#cotizacion/tema',null,{timeout:3000});
  assert.equal(new URL(page.url()).hash,'#cotizacion/tema');
  assert.equal(await page.evaluate(()=>document.getElementById('estilo').value),'Realista');
  await elegirAsistente(page,'Retrato');
  await page.waitForFunction(()=>location.hash==='#cotizacion/sujetos',null,{timeout:3000});
  await page.goBack();
  await page.waitForFunction(()=>location.hash==='#cotizacion/tema');
  assert.equal(await page.locator('#asistente-opciones .guia-card[data-value=Retrato]').getAttribute('aria-selected'),'true');
  assert.equal(await page.locator('#asistente-siguiente').isVisible(),true);
  await page.screenshot({path:'/workspace/auto-avance-t55u.png',animations:'disabled'});
  await context.close();
 });
 await test('Al llegar a los datos del pedido, el campo Nombre queda a la vista en el celular',async()=>{
  const {page,context}=await session();
  async function llegarADatos(){
    await elegirAsistente(page,'oleo');
    await page.waitForFunction(()=>location.hash==='#cotizacion/estilo');
    await elegirAsistente(page,'Realista');
    await page.waitForFunction(()=>location.hash==='#cotizacion/tema');
    await elegirAsistente(page,'Retrato');
    await page.waitForFunction(()=>location.hash==='#cotizacion/sujetos');
    await elegirAsistente(page,'1'); await siguienteAsistente(page);
    await elegirAsistente(page,'simple');
    await page.waitForFunction(()=>location.hash==='#cotizacion/forma');
    await elegirAsistente(page,'Estandar');
    await page.waitForFunction(()=>location.hash==='#cotizacion/tamano');
    await page.selectOption('#tamano_predefinido','30x40');
    await siguienteAsistente(page);
    await page.waitForFunction(()=>location.hash==='#cotizacion/fotos');
    await page.waitForSelector('#fotos_guia');
    await siguienteAsistente(page);
    await page.waitForFunction(()=>location.hash==='#cotizacion/datos');
    await page.waitForSelector('#asistente-pedido:not([hidden]) label[for="envio_nombre"], #asistente-extra #envio_nombre');
  }
  const vistos=[];
  for(const vp of [{width:360,height:740},{width:390,height:844},{width:412,height:915}]){
    await page.setViewportSize(vp);
    await page.goto(base+'/index.html#cotizacion');
    await page.waitForSelector('#asistente-pedido:not([hidden]) #asistente-opciones .guia-card[data-value=oleo]');
    await llegarADatos();
    const geom=await page.evaluate(()=>{
      const label=document.querySelector('#asistente-pedido label[for="envio_nombre"]');
      const input=document.getElementById('envio_nombre');
      const pie=document.querySelector('#asistente-pedido .asistente-pie');
      const head=document.querySelector('#asistente-pedido .asistente-cabecera');
      if(!label||!input||!pie||!head) return {missing:true,hasLabel:!!label,hasInput:!!input,hasPie:!!pie,hasHead:!!head};
      const L=label.getBoundingClientRect(), I=input.getBoundingClientRect(), P=pie.getBoundingClientRect(), H=head.getBoundingClientRect();
      return {label:{y:L.top,bottom:L.bottom},input:{y:I.top,bottom:I.bottom},pieTop:P.top,headerBottom:H.bottom,viewH:innerHeight};
    });
    assert.ok(!geom.missing,JSON.stringify({vp,geom}));
    assert.ok(geom.label.y>=geom.headerBottom-2,JSON.stringify({vp,geom}));
    assert.ok(geom.label.bottom<=geom.pieTop+1,JSON.stringify({vp,geom}));
    assert.ok(geom.input.y>=0 && geom.input.bottom<=geom.pieTop+1,JSON.stringify({vp,geom}));
    assert.ok(geom.input.y<geom.viewH*0.65,JSON.stringify({vp,geom}));
    vistos.push(geom);
    if(vp.height===844) await page.screenshot({path:'/workspace/datos-nombre-t55u.png',animations:'disabled'});
  }
  await context.close();
 });
 await test('Inicio, menú inferior y hashes',async()=>{
  const {page,context}=await session();await page.setViewportSize({width:390,height:844});await page.goto(base+'/index.html');
  assert.equal(await page.locator('#tab-inicio').isVisible(),true);assert.equal(await page.locator('#tab-cotizacion').isVisible(),false);
  const nav=await page.locator('.bottom-nav').boundingBox();assert.ok(Math.abs(nav.y+nav.height-844)<2);
  for(const b of await page.locator('.bottom-nav .tab-btn').all()){const box=await b.boundingBox();assert.ok(box.height>=44&&box.width>=44);}
  await page.click('.tab-btn[data-tab="cotizacion"]');assert.equal(new URL(page.url()).hash,'#cotizacion');
  await page.waitForSelector('#asistente-pedido:not([hidden])');
  assert.equal(await page.locator('#asistente-pedido').isVisible(),true);
  assert.equal(await page.locator('#sticky-footer').isVisible(),false);
  await page.locator('#asistente-cerrar').click();
  assert.equal(await page.locator('#asistente-pedido').isVisible(),false);assert.equal(await page.locator('.bottom-nav .tab-btn').count(),3);assert.equal(await page.locator('#tab-inicio img.artista-foto').isVisible(),true);assert.ok((await page.locator('#tab-inicio img.artista-foto').boundingBox()).width>=300);assert.equal(await page.locator('#tab-inicio #vista-albumes').isVisible(),true);
  await page.goto(base+'/index.html#galeria/retrato/2');await page.waitForSelector('#imageModal:not([hidden])');assert.equal(await page.locator('.tab-btn.active').getAttribute('data-tab'),'inicio');await page.keyboard.press('Escape');
  await page.goto(base+'/index.html#inicio');assert.equal(await page.locator('.tab-btn.active').getAttribute('data-tab'),'inicio');
  await page.goto(base+'/index.html#cursos');assert.equal(await page.locator('.tab-btn.active').getAttribute('data-tab'),'curso');
  await page.screenshot({path:'/workspace/harold-app-cursos.png'});await context.close();
 });
 await test('Mezcla pública preserva semilla, agrega categoría y trata textos como texto',async()=>{
  const {page,context}=await session({config:{categorias:{items:[{id:'nuevo',name:'Categoría de prueba'}]}},gallery:[{id:'nueva',url:'https://example.com/foto.png',category:'nuevo',order:180,caption:'<img src=x onerror=alert(1)>',cover:true,hidden:false},{id:'seed-001',url:'https://example.com/original.png',category:'retrato',caption:'',order:0,cover:false,hidden:true}]});
  await page.goto(base+'/index.html');await page.waitForSelector('[data-album="nuevo"]',{state:'attached'});assert.equal(await page.locator('#mainGallery .gallery-item').count(),152);assert.equal(await page.locator('[data-gallery-id="seed-002"]').count(),1);assert.equal(await page.locator('.gallery-caption img').count(),0);await page.click('[data-album="nuevo"]');assert.equal(await page.textContent('#titulo-album-abierto'),'Categoría de prueba');await context.close();
 });
 await test('Administrador requiere cuenta verificada',async()=>{
  for(const user of [{email:'other@example.com',emailVerified:true},{email:'henro89@gmail.com',emailVerified:false}]){
   const {page,context}=await session({user});await page.goto(base+'/admin.html');await page.waitForTimeout(100);assert.equal(await page.locator('#admin-workspace').isHidden(),true);await context.close();
  }
 });
 await test('Administrador: login, precios, galería, categorías y contacto',async()=>{
  const {page,context,errors}=await session();await page.goto(base+'/admin.html');await page.fill('#admin-password','clave-simulada-local');await page.click('#login-button');await page.waitForSelector('#admin-workspace:not([hidden])');
  assert.deepEqual(await page.evaluate(()=>window.__mock.storageLogin),{email:'henro89@gmail.com',passwordPresent:true});
  assert.equal(await page.inputValue('#admin-password'),'');
  assert.ok(await page.locator('.admin-album-folder').count()>=6);
  assert.equal(await page.locator('.admin-image-card').count(),0);
  await abrirCarpetaAdmin(page,'retrato');
  assert.ok(await page.locator('.admin-image-card').count()>=1);
  await page.locator('#galeria-volver').click();
  await page.waitForSelector('#galeria-folders:not([hidden])');
  await page.click('.admin-bottom-nav [data-screen=precios-admin]');await page.locator('details').evaluateAll(items=>items.forEach(i=>i.open=true));await page.fill('#price-matriz-30x40-realista','900000');await page.locator('#prices-form button[type=submit]').click();await page.waitForFunction(()=>window.__mock.config.precios?.matriz['30x40'].realista===900000);
  await page.click('.admin-bottom-nav [data-screen=categorias-admin]');await page.fill('#category-name','Taller de prueba');await page.locator('#category-form button').click();await page.waitForFunction(()=>window.__mock.config.categorias?.items.some(i=>i.name==='Taller de prueba'));
  await page.click('.admin-bottom-nav [data-screen=galeria-admin]');await page.selectOption('#upload-category','taller-de-prueba');await page.setInputFiles('#gallery-files',photo('nueva.png'));await page.locator('#gallery-upload-form button[type=submit]').click();await page.waitForFunction(()=>window.__mock.gallery.some(i=>i.storagePath?.startsWith('galeria/')));
  await page.waitForSelector('#galeria-folder-bar:not([hidden])');
  assert.equal(await page.locator('.admin-image-card').count(),1);
  await page.locator('#galeria-volver').click();
  await abrirCarpetaAdmin(page,'retrato');
  const first=page.locator('.admin-image-card').first();await first.locator('input[id^=caption]').fill('Texto ingresado en prueba');await first.locator('input[id^=hidden]').check();await first.locator('button[type=submit]').click();await page.waitForFunction(()=>window.__mock.gallery.some(i=>i.id==='seed-001'&&i.hidden&&i.caption==='Texto ingresado en prueba'));
  const second=page.locator('form.admin-image-card:has(#caption-seed-002)');
  await second.getByRole('button',{name:'Editar foto'}).click();await page.waitForSelector('#photo-editor .editor-canvas');await page.waitForFunction(()=>!document.querySelector('#photo-editor .editor-save').disabled);
  const handle=await page.locator('.editor-se').boundingBox();const wrap=await page.locator('.editor-wrap').boundingBox();
  await page.mouse.move(handle.x+14,handle.y+14);await page.mouse.down();await page.mouse.move(handle.x+14-wrap.width/2,handle.y+14-wrap.height/2,{steps:4});await page.mouse.up();
  await page.locator('.editor-btn',{hasText:'Girar a la derecha'}).click();await page.locator('.editor-save').click();
  // La foto local del catálogo es exportable por canvas: se sube el recorte como archivo nuevo.
  await page.waitForFunction(()=>window.__mock.gallery.some(i=>i.id==='seed-002'&&/^galeria\/seed-002\/.+-editada\.(webp|jpg)$/.test(i.storagePath)&&!i.edit));
  assert.equal(await page.locator('#photo-editor').count(),0);
  const third=page.locator('form.admin-image-card:has(#caption-seed-003)');await third.getByRole('button',{name:'Eliminar'}).click();await page.waitForFunction(()=>window.__mock.gallery.some(i=>i.id==='seed-003'&&i.hidden));
  assert.equal(await third.locator('.admin-badge').textContent(),'Eliminada de la galería');assert.equal(await third.getByRole('button',{name:'Volver a mostrar'}).count(),1);
  assert.equal(await page.evaluate(()=>window.__mock.deleted.length),0);
  await page.locator('#galeria-volver').click();
  await abrirCarpetaAdmin(page,'taller-de-prueba');
  const nueva=page.locator('.admin-image-card').last();const oldPath=await page.evaluate(()=>window.__mock.gallery.find(i=>!/^(seed|ig)-/.test(i.id)).storagePath);
  await nueva.getByRole('button',{name:'Editar foto'}).click();await page.waitForSelector('#editor-file',{state:'attached'});await page.setInputFiles('#editor-file',photo('cambio.png'));
  await page.waitForFunction(()=>!document.querySelector('#photo-editor .editor-save').disabled);await page.locator('.editor-save').click();
  await page.waitForFunction(p=>window.__mock.deleted.includes(p),oldPath);
  const changed=await page.evaluate(()=>window.__mock.gallery.find(i=>!/^(seed|ig)-/.test(i.id)));assert.match(changed.storagePath,/^galeria\/[^/]+\/cambio-editada\.(webp|jpg)$/);assert.equal(changed.edit,undefined);
  const nueva2=page.locator('.admin-image-card').last();await nueva2.getByRole('button',{name:'Editar foto'}).click();await page.waitForFunction(()=>document.querySelector('#photo-editor .editor-save')&&!document.querySelector('#photo-editor .editor-save').disabled);
  await page.locator('.editor-btn',{hasText:'Girar a la izquierda'}).click();await page.locator('.editor-save').click();await page.waitForFunction(p=>window.__mock.deleted.includes(p),changed.storagePath);
  assert.equal(await page.evaluate(()=>window.__mock.uploads.length),4);
  await page.click('.admin-bottom-nav [data-screen=sitio-admin]');await page.fill('#site-whatsapp','595971000000');await page.fill('#text-subtitulo','Texto local de prueba');await page.locator('#site-form button[type=submit]').click();await page.waitForFunction(()=>window.__mock.config.sitio?.whatsapp==='595971000000');
  await page.click('.admin-bottom-nav [data-screen=galeria-admin]');
  await abrirCarpetaAdmin(page,'taller-de-prueba');
  const last=page.locator('.admin-image-card').last();await last.getByRole('button',{name:'Eliminar'}).click();await page.waitForFunction(()=>window.__mock.deleted.length===3);assert.equal(await page.locator('.admin-image-card').count(),0);
  await page.screenshot({path:'/workspace/harold-admin-desktop.png',fullPage:false});assert.deepEqual(errors,[]);await page.click('#logout');await page.waitForFunction(()=>window.__mock.storageSignedOut&&!document.getElementById('login-panel').hidden);await context.close();
 });
 await test('Administrador móvil: menú inferior con cuatro secciones, hash y botones visibles',async()=>{
  const {page,context,errors}=await session();await page.setViewportSize({width:390,height:844});await page.goto(base+'/admin.html#precios-admin');
  assert.equal(await page.locator('.admin-bottom-nav').isVisible(),false);
  await page.fill('#admin-password','clave-simulada-local');await page.click('#login-button');await page.waitForSelector('#admin-workspace:not([hidden])');
  const tabs=page.locator('.admin-bottom-nav .tab-btn');assert.equal(await tabs.count(),4);assert.deepEqual(await tabs.allTextContents(),['Galería','Álbumes','Precios','Textos']);
  const nav=await page.locator('.admin-bottom-nav').boundingBox();assert.ok(Math.abs(nav.y+nav.height-844)<2);
  for(const t of await tabs.all()){const b=await t.boundingBox();assert.ok(b.height>=44&&b.width>=44);}
  assert.equal(await page.locator('.admin-bottom-nav .active').getAttribute('data-screen'),'precios-admin');assert.equal(await page.locator('#galeria-admin').isVisible(),false);
  await tabs.nth(0).click();await page.waitForFunction(()=>document.getElementById('precios-admin').hidden);assert.equal(new URL(page.url()).hash,'#galeria-admin');assert.equal(await page.locator('#precios-admin').isVisible(),false);
  await abrirCarpetaAdmin(page,'retrato');
  const card=page.locator('form.admin-image-card:has(#caption-seed-001)');assert.equal(await card.getByRole('button',{name:'Editar foto'}).isVisible(),true);assert.equal(await card.getByRole('button',{name:'Eliminar'}).isVisible(),true);
  await page.evaluate(()=>window.scrollTo(0,2500));const y=await page.evaluate(()=>scrollY);await tabs.nth(1).click();await page.waitForFunction(()=>document.getElementById('galeria-admin').hidden);await tabs.nth(0).click();await page.waitForFunction(()=>!document.getElementById('galeria-admin').hidden);await page.waitForTimeout(150);assert.equal(await page.evaluate(()=>scrollY),y);
  await page.goto(base+'/admin.html#sitio-admin');await page.waitForSelector('#admin-workspace:not([hidden])');
  await page.locator('#site-form button[type=submit]').scrollIntoViewIfNeeded();await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));
  const btn=await page.locator('#site-form button[type=submit]').boundingBox();const nav2=await page.locator('.admin-bottom-nav').boundingBox();assert.ok(btn.y+btn.height<=nav2.y,JSON.stringify([btn,nav2]));
  await page.goto(base+'/admin.html#galeria-admin/retrato');await page.waitForSelector('#admin-workspace:not([hidden])');await abrirCarpetaAdmin(page,'retrato');await page.locator('form.admin-image-card:has(#caption-seed-001)').getByRole('button',{name:'Editar foto'}).click();
  await page.waitForSelector('#photo-editor .editor-canvas');assert.equal(await page.locator('.admin-bottom-nav').isVisible(),false);await page.screenshot({path:'/workspace/harold-admin-editor.png'});
  await page.locator('.editor-cancel').click();assert.equal(await page.locator('#photo-editor').count(),0);
  assert.deepEqual(errors,[]);await page.screenshot({path:'/workspace/harold-admin-mobile-nav.png'});await context.close();
 });
 await test('Foto externa sin CORS: el recorte se guarda como ajuste y se ve en el admin',async()=>{
  const {page,context,errors}=await session({gallery:[{id:'seed-001',url:'https://i.postimg.cc/x/original.png',category:'retrato',caption:'',alt:'',order:0,cover:false,hidden:false,storagePath:''}]});
  // Playwright sirve las imágenes interceptadas con CORS; se simula el canvas "tainted" de un host externo real.
  await page.addInitScript(()=>{const err=()=>new DOMException('Tainted canvas','SecurityError');const gid=CanvasRenderingContext2D.prototype.getImageData;CanvasRenderingContext2D.prototype.getImageData=function(...a){if(window.__taint)throw err();return gid.apply(this,a);};const tb=HTMLCanvasElement.prototype.toBlob;HTMLCanvasElement.prototype.toBlob=function(...a){if(window.__taint)throw err();return tb.apply(this,a);};window.__taint=true;});
  await page.goto(base+'/admin.html');await page.fill('#admin-password','clave-simulada-local');await page.click('#login-button');await page.waitForSelector('#admin-workspace:not([hidden])');
  await abrirCarpetaAdmin(page,'retrato');
  const card=page.locator('form.admin-image-card:has(#caption-seed-001)');await card.getByRole('button',{name:'Editar foto'}).click();
  await page.waitForFunction(()=>document.querySelector('.editor-status')?.textContent.includes('ajuste de vista'));
  const handle=await page.locator('.editor-se').boundingBox();const wrap=await page.locator('.editor-wrap').boundingBox();
  await page.mouse.move(handle.x+14,handle.y+14);await page.mouse.down();await page.mouse.move(handle.x+14-wrap.width/2,handle.y+14-wrap.height/2,{steps:4});await page.mouse.up();
  await page.locator('.editor-btn',{hasText:'Girar a la derecha'}).click();await page.locator('.editor-save').click();
  await page.waitForFunction(()=>window.__mock.gallery.some(i=>i.id==='seed-001'&&i.edit&&i.edit.r===90&&i.edit.w<60&&i.url.includes('postimg')));
  assert.equal(await page.evaluate(()=>window.__mock.uploads.length),0);
  assert.ok(await page.locator('form.admin-image-card:has(#caption-seed-001) img').getAttribute('data-edit'));assert.deepEqual(errors,[]);await context.close();
 });
 await test('Recorte guardado como ajuste se aplica en la galería pública y el visor',async()=>{
  const {page,context}=await session({gallery:[{id:'seed-001',url:'https://i.postimg.cc/x/original.png',category:'retrato',caption:'',alt:'',order:0,cover:false,hidden:false,storagePath:'',edit:{x:10,y:10,w:50,h:60,r:90}}]});
  await page.goto(base+'/index.html');await page.waitForFunction(()=>document.querySelector('[data-gallery-id="seed-001"] img')?.dataset.edit);
  assert.equal(await page.locator('[data-gallery-id="seed-001"] img').evaluate(i=>i.style.rotate),'90deg');await context.close();
 });
 await test('Foto de Inicio: editor, Quitar fondo (simulado), guardado en sitio/ y config',async()=>{
  const {page,context,errors}=await session({config:{sitio:{...sitioBase,fotoArtista:'https://example.com/sitio/artista-viejo.png',fotoArtistaPath:'sitio/artista-viejo.png'}}});
  await page.addInitScript(()=>{window.__quitarFondoMock=async src=>{window.__fondoQuitado=(window.__fondoQuitado||0)+1;const c=document.createElement('canvas');c.width=src.width;c.height=src.height;const x=c.getContext('2d');x.drawImage(src,0,0);x.clearRect(0,0,Math.ceil(c.width/2),c.height);return c;};});
  await page.setViewportSize({width:390,height:844});await page.goto(base+'/admin.html#sitio-admin');await page.fill('#admin-password','clave-simulada-local');await page.click('#login-button');await page.waitForSelector('#admin-workspace:not([hidden])');
  assert.equal(await page.locator('#foto-inicio-admin h2').textContent(),'Foto de Inicio');assert.equal(await page.getAttribute('#foto-inicio-preview','src'),'https://example.com/sitio/artista-viejo.png');
  await page.click('#foto-inicio-editar');await page.waitForFunction(()=>document.querySelector('#photo-editor .editor-save')&&!document.querySelector('#photo-editor .editor-save').disabled);
  await page.locator('.editor-btn',{hasText:'Quitar fondo'}).click();await page.waitForFunction(()=>document.querySelector('.editor-status').textContent.includes('Fondo quitado'));
  assert.equal(await page.evaluate(()=>window.__fondoQuitado),1);
  await page.locator('.editor-btn',{hasText:'Girar a la derecha'}).click();await page.locator('.editor-save').click();
  await page.waitForFunction(()=>window.__mock.config.sitio.fotoArtistaPath!=='sitio/artista-viejo.png'&&window.__mock.deleted.length>0);
  const st=await page.evaluate(()=>JSON.parse(JSON.stringify({uploads:window.__mock.uploads,config:window.__mock.config,deleted:window.__mock.deleted})));const up=st.uploads[st.uploads.length-1];
  assert.match(up.path,/^sitio\/artista-[a-z0-9]+\.(png|webp)$/);assert.match(up.type,/^image\/(png|webp)$/);assert.equal(st.config.sitio.fotoArtista,up.url);
  assert.ok(st.deleted.includes('sitio/artista-viejo.png'));assert.equal(st.config.sitio.whatsapp,sitioBase.whatsapp);
  assert.equal(await page.getAttribute('#foto-inicio-preview','src'),up.url);
  await page.locator('#site-form button[type=submit]').click();await page.waitForFunction(u=>window.__mock.saved.filter(s=>s.name==='sitio').length===2&&window.__mock.config.sitio.fotoArtista===u,up.url);
  assert.deepEqual(errors,[]);await context.close();
 });
 await test('Sitio público usa la foto de Inicio guardada y, sin ella, artista.jpg',async()=>{
  let {page,context}=await session({config:{sitio:{...sitioBase,fotoArtista:'https://example.com/sitio/artista-nueva.png',fotoArtistaPath:'sitio/artista-nueva.png'}}});
  await page.goto(base+'/index.html');await page.waitForFunction(()=>document.querySelector('img.artista-foto').src.includes('artista-nueva.png'));
  assert.equal(await page.getAttribute('img.artista-foto','alt'),'Harold Lezcano, artista plástico');assert.equal(await page.locator('img.artista-foto.artista-foto-propia').count(),1);await context.close();
  ({page,context}=await session());await page.goto(base+'/index.html');await page.waitForTimeout(300);assert.match(await page.getAttribute('img.artista-foto','src'),/^artista\.jpg(\?v=granate)?$/);await context.close();
 });
 await test('Fondo de la página: cambiar imagen, opacidad y restaurar original',async()=>{
  const {page,context,errors}=await session({config:{sitio:{...sitioBase,fondoImagen:'https://example.com/sitio/fondo-viejo.webp',fondoImagenPath:'sitio/fondo-viejo.webp',fondoOpacidad:0.3}}});
  await page.setViewportSize({width:390,height:844});await page.goto(base+'/admin.html#sitio-admin');await page.fill('#admin-password','clave-simulada-local');await page.click('#login-button');await page.waitForSelector('#admin-workspace:not([hidden])');
  assert.equal(await page.locator('#fondo-admin h2').textContent(),'Fondo de la página');
  assert.equal(await page.inputValue('#fondo-opacidad'),'30');assert.equal(await page.textContent('#fondo-opacidad-valor'),'30 %');
  assert.equal(await page.locator('#fondo-quitar').isVisible(),true);
  await page.fill('#fondo-opacidad','70');await page.dispatchEvent('#fondo-opacidad','change');
  await page.waitForFunction(()=>window.__mock.config.sitio?.fondoOpacidad===0.7);
  assert.equal(await page.evaluate(()=>window.__mock.config.sitio.fondoImagen),'https://example.com/sitio/fondo-viejo.webp');
  await page.click('#fondo-cambiar');await page.waitForFunction(()=>document.querySelector('#photo-editor .editor-save')&&!document.querySelector('#photo-editor .editor-save').disabled);
  await page.setInputFiles('#editor-file',photo('fondo.png'));await page.waitForFunction(()=>!document.querySelector('#photo-editor .editor-save').disabled);
  await page.locator('.editor-save').click();
  await page.waitForFunction(()=>window.__mock.config.sitio?.fondoImagenPath?.startsWith('sitio/fondo-')&&window.__mock.deleted.includes('sitio/fondo-viejo.webp'));
  const st=await page.evaluate(()=>JSON.parse(JSON.stringify({uploads:window.__mock.uploads,config:window.__mock.config})));
  const up=st.uploads.find(u=>u.path.startsWith('sitio/fondo-'));assert.ok(up);assert.equal(st.config.sitio.fondoImagen,up.url);assert.equal(st.config.sitio.fondoOpacidad,0.7);
  await page.fill('#site-whatsapp','595971111111');await page.locator('#site-form button[type=submit]').click();
  await page.waitForFunction(()=>window.__mock.config.sitio?.whatsapp==='595971111111'&&window.__mock.config.sitio.fondoImagenPath?.startsWith('sitio/fondo-')&&window.__mock.config.sitio.fondoOpacidad===0.7);
  await page.click('#fondo-quitar');await page.waitForFunction(()=>!window.__mock.config.sitio.fondoImagen&&!window.__mock.config.sitio.fondoImagenPath&&window.__mock.config.sitio.fondoOpacidad===0.7);
  assert.deepEqual(errors,[]);await context.close();
 });
 await test('Sitio público aplica imagen y opacidad de fondo; sin config usa el original',async()=>{
  let {page,context}=await session({config:{sitio:{...sitioBase,fondoImagen:'https://example.com/sitio/fondo-nueva.webp',fondoImagenPath:'sitio/fondo-nueva.webp',fondoOpacidad:0.55}}});
  await page.goto(base+'/index.html');await page.waitForFunction(()=>getComputedStyle(document.querySelector('.page-background')).getPropertyValue('--fondo-opacidad').trim()==='0.55');
  const url=await page.evaluate(()=>getComputedStyle(document.querySelector('.page-background')).getPropertyValue('--fondo-url'));
  assert.match(url,/fondo-nueva\.webp/);await context.close();
  ({page,context}=await session());await page.goto(base+'/index.html');await page.waitForTimeout(200);
  const def=await page.evaluate(()=>({op:getComputedStyle(document.querySelector('.page-background')).getPropertyValue('--fondo-opacidad').trim(),url:getComputedStyle(document.querySelector('.page-background')).getPropertyValue('--fondo-url')}));
  assert.ok(Number(def.op)>0);assert.match(def.url,/Picsart-26-04-28|i\.postimg\.cc/);await context.close();
 });
 await test('Admin: opacidad de ventanas y desenfoque del fondo',async()=>{
  const {page,context,errors}=await session({config:{sitio:{...sitioBase,fondoOpacidad:0.45,ventanasOpacidad:0.55,fondoDesenfoque:0}}});
  await page.setViewportSize({width:390,height:844});await page.goto(base+'/admin.html#sitio-admin');await page.fill('#admin-password','clave-simulada-local');await page.click('#login-button');await page.waitForSelector('#admin-workspace:not([hidden])');
  assert.equal(await page.inputValue('#ventanas-opacidad'),'55');assert.equal(await page.textContent('#ventanas-opacidad-valor'),'55 %');
  assert.equal(await page.inputValue('#fondo-desenfoque'),'0');assert.equal(await page.textContent('#fondo-desenfoque-valor'),'0 px');
  await page.fill('#ventanas-opacidad','80');await page.dispatchEvent('#ventanas-opacidad','input');
  assert.match(await page.locator('#fondo-preview-ventana').evaluate(el=>el.style.background),/0\.8/);
  await page.dispatchEvent('#ventanas-opacidad','change');
  await page.waitForFunction(()=>window.__mock.config.sitio?.ventanasOpacidad===0.8);
  await page.fill('#fondo-desenfoque','12');await page.dispatchEvent('#fondo-desenfoque','input');
  assert.match(await page.locator('#fondo-preview-img').evaluate(el=>el.style.filter),/blur\(12px\)/);
  await page.dispatchEvent('#fondo-desenfoque','change');
  await page.waitForFunction(()=>window.__mock.config.sitio?.fondoDesenfoque===12&&window.__mock.config.sitio?.ventanasOpacidad===0.8);
  const live=await page.evaluate(()=>{
    const bg=document.querySelector('.page-background');
    const cs=getComputedStyle(bg);
    const before=getComputedStyle(bg,'::before');
    const panel=document.querySelector('#fondo-admin')||document.querySelector('.admin-container .form-card');
    return {
      blur:cs.getPropertyValue('--fondo-desenfoque').trim(),
      vent:getComputedStyle(document.documentElement).getPropertyValue('--ventanas-opacidad').trim(),
      filter:before.filter,
      panelBg:panel?getComputedStyle(panel).backgroundColor:''
    };
  });
  if(live.blur!=='12px') throw Error('desenfoque admin no aplicado: '+live.blur);
  if(live.vent!=='0.8') throw Error('ventanas admin no aplicadas: '+live.vent);
  if(!/blur\(12px\)/.test(live.filter||'')) throw Error('filter blur no visible: '+live.filter);
  await page.evaluate(()=>document.getElementById('fondo-admin')?.scrollIntoView({block:'start'}));
  await page.screenshot({path:'/workspace/admin-fondo-ventanas.png'});
  await page.screenshot({path:'/workspace/admin-tiempo-real.png'});
  assert.deepEqual(errors,[]);await context.close();
  let {page:pub,context:ctx2}=await session({config:{sitio:{...sitioBase,fondoImagen:'https://example.com/sitio/fondo-nueva.webp',fondoOpacidad:0.4,ventanasOpacidad:0.8,fondoDesenfoque:12}}});
  await pub.goto(base+'/index.html');
  await pub.waitForFunction(()=>getComputedStyle(document.documentElement).getPropertyValue('--ventanas-opacidad').trim()==='0.8');
  const applied=await pub.evaluate(()=>{
    const bg=document.querySelector('.page-background');
    const cs=getComputedStyle(bg);
    const before=getComputedStyle(bg,'::before');
    return {vent:getComputedStyle(document.documentElement).getPropertyValue('--ventanas-opacidad').trim(), blur:cs.getPropertyValue('--fondo-desenfoque').trim(), filter:before.filter, op:cs.getPropertyValue('--fondo-opacidad').trim()};
  });
  assert.equal(applied.vent,'0.8');assert.equal(applied.blur,'12px');assert.equal(applied.op,'0.4');assert.match(applied.filter,/blur\(12px\)/);
  await ctx2.close();
 });
 await test('Mapa embebido y botón Cómo llegar',async()=>{
  const {page,context,errors}=await session();await page.setViewportSize({width:390,height:844});
  await page.goto(base+'/index.html');
  await page.waitForSelector('#contacto .mapa-embed');
  const src=await page.getAttribute('#contacto .mapa-embed','src');
  assert.match(src,/google\.com\/maps/);assert.match(src,/output=embed/);assert.match(src,/Residentas|Fernando/i);
  const href=await page.getAttribute('#contacto .btn-como-llegar','href');
  assert.match(href,/google\.com\/maps\/dir/);assert.match(href,/destination=/);assert.match(href,/Residentas|Fernando/i);
  assert.equal(await page.locator('a[href*="wa.me/595972173847"]').count(),0);
  assert.equal(await page.locator('button, a',{hasText:'Consultar por WhatsApp'}).count(),0);
  await page.evaluate(()=>document.getElementById('contacto')?.scrollIntoView({block:'center'}));
  await page.screenshot({path:'/workspace/mapa-como-llegar.png'});
  const lastContacto=await page.evaluate(()=>document.getElementById('contacto').lastElementChild.classList.contains('mapa-cuadro'));
  const lastCurso=await page.evaluate(()=>document.getElementById('tab-curso').lastElementChild.classList.contains('mapa-cuadro'));
  assert.equal(lastContacto,true);assert.equal(lastCurso,true);
  await page.evaluate(()=>{const el=document.scrollingElement||document.documentElement;el.scrollTop=el.scrollHeight;});
  await page.waitForTimeout(200);
  const overlap=await page.evaluate(()=>{
    const map=document.querySelector('#contacto .mapa-cuadro').getBoundingClientRect();
    const btn=document.querySelector('#contacto .btn-como-llegar').getBoundingClientRect();
    const nav=document.querySelector('.bottom-nav').getBoundingClientRect();
    return {mapBottom:map.bottom,btnBottom:btn.bottom,navTop:nav.top,mapVisible:map.top<innerHeight&&map.bottom>0};
  });
  assert.ok(overlap.mapVisible,JSON.stringify(overlap));
  assert.ok(overlap.btnBottom<=overlap.navTop+1,JSON.stringify(overlap));
  await page.screenshot({path:'/workspace/mapa-abajo.png'});
  assert.deepEqual(errors,[]);await context.close();
 });
 await test('Asistente de pedido: óleo, escultura y mural en móvil',async()=>{
  const {page,context,errors}=await session();await page.setViewportSize({width:390,height:844});
  await page.goto(base+'/index.html#cotizacion');
  await page.waitForSelector('#asistente-pedido:not([hidden])');
  await page.waitForSelector('#asistente-opciones .guia-card[data-value=oleo]');
  await page.screenshot({path:'/workspace/wizard-paso1.png'});
  await page.screenshot({path:'/workspace/guias-tipo-trabajo.png'});
  await elegirAsistente(page,'oleo');
  const lit=await page.locator('#asistente-opciones .guia-card[data-value=oleo]').evaluate(el=>{const s=getComputedStyle(el);return {cls:el.className,width:s.borderTopWidth,shadow:s.boxShadow,transform:s.transform};});
  assert.match(lit.cls,/active/);assert.ok(parseFloat(lit.width)>=2.5);assert.match(lit.shadow,/212|d4af|212, 175, 55/i);
  await siguienteAsistente(page);
  await page.waitForSelector('#asistente-opciones .guia-card[data-value=Abstracto]');
  const estilos=(await page.locator('#asistente-opciones .guia-card').evaluateAll(els=>els.map(e=>e.getAttribute('data-value'))));
  assert.ok(['Realista','Hiperrealista','Espatulado','Bocetado','Abstracto'].every(v=>estilos.includes(v)),JSON.stringify(estilos));
  const mono=page.locator('#asistente-opciones .guia-card[data-value=Bocetado]');
  assert.match(await mono.locator('strong').textContent(),/Monocromático/);
  assert.match(await mono.locator('img').getAttribute('src'),/oleo-estilo-monocromatico/);
  await mono.evaluate(el=>el.scrollIntoView({block:'center'}));
  await page.waitForFunction(()=>{
    const img=document.querySelector('#asistente-opciones .guia-card[data-value="Bocetado"] img');
    return img && img.complete && img.naturalWidth>40;
  });
  await page.screenshot({path:'/workspace/oleo-monocromatico.png'});
  await page.screenshot({path:'/workspace/guias-estilos.png'});
  await elegirAsistente(page,'Realista');await siguienteAsistente(page);
  await elegirAsistente(page,'Retrato');await siguienteAsistente(page);
  await elegirAsistente(page,'2');await page.waitForFunction(()=>document.getElementById('personas').value==='1');
  await siguienteAsistente(page);
  await elegirAsistente(page,'simple');await siguienteAsistente(page);
  await elegirAsistente(page,'Estandar');await siguienteAsistente(page);
  await page.waitForSelector('#asistente-extra #tamano_predefinido');
  await page.selectOption('#tamano_predefinido','50x70');
  await page.waitForSelector('#asistente-extra #vista-escala svg, #vista-escala svg');
  assert.match(await page.locator('#vista-escala').textContent(),/1,70|1\.70|Persona/);
  await siguienteAsistente(page);
  await page.waitForSelector('#fotos_guia');
  await siguienteAsistente(page);
  await page.fill('#envio_nombre','Prueba local');await siguienteAsistente(page);
  await page.waitForSelector('#asistente-pedido #enviar-obra, .asistente-pie #enviar-obra, #asistente-extra #enviar-obra');
  assert.match(await page.locator('#asistente-precio, #precioFinal').first().textContent(),/1\.920\.000|1920000|1.920.000/);
  assert.match(await page.locator('#asistente-pedido').textContent(),/IVA incluido/);
  assert.match(await page.locator('#enviar-obra').textContent(),/Enviar pedido/);
  await page.screenshot({path:'/workspace/seleccion-iluminada.png'});
  await page.screenshot({path:'/workspace/cotizador-visual.png'});
  await page.screenshot({path:'/workspace/cotizador-escala.png'});

  await page.locator('#asistente-cerrar').click();
  await page.goto(base+'/index.html#cotizacion');
  await page.waitForSelector('#asistente-pedido:not([hidden]) #asistente-opciones .guia-card[data-value=escultura]');
  await elegirAsistente(page,'escultura');await siguienteAsistente(page);
  await elegirAsistente(page,'Busto');await siguienteAsistente(page);
  await page.waitForSelector('#asistente-opciones .guia-card[data-value=Fibra]');
  await elegirAsistente(page,'Fibra');await siguienteAsistente(page);
  await page.waitForFunction(()=>document.getElementById('tipo_escultura').value==='Busto');
  await siguienteAsistente(page);
  await siguienteAsistente(page);
  await page.fill('#envio_nombre','Prueba escultura');await siguienteAsistente(page);
  assert.match(await page.locator('#asistente-pedido').textContent(),/Escultura|Busto|IVA incluido/);

  await page.locator('#asistente-cerrar').click();
  await page.goto(base+'/index.html#cotizacion');
  await page.waitForSelector('#asistente-opciones .guia-card[data-value=mural]');
  await elegirAsistente(page,'mural');await siguienteAsistente(page);
  await elegirAsistente(page,'Realista Mural');await siguienteAsistente(page);
  await page.waitForSelector('#asistente-extra #mural_ancho, #mural_ancho');
  await page.evaluate(()=>{if(window.setUnidad)setUnidad('m');});await page.fill('#mural_ancho','3');await page.fill('#mural_alto','2');await page.evaluate(()=>{if(window.calcular)calcular();});
  await siguienteAsistente(page);
  await siguienteAsistente(page);
  await page.fill('#envio_nombre','Prueba mural');await siguienteAsistente(page);
  assert.match(await page.locator('#asistente-pedido').textContent(),/consultar|Mural/i);
  assert.deepEqual(errors,[]);await context.close();
 });
 await test('Tamaño: Ancho/Alto y nota solo con Personalizado (móvil 412×915)',async()=>{
  const {page,context,errors}=await session();await page.setViewportSize({width:412,height:915});
  await page.goto(base+'/index.html#cotizacion');
  await page.waitForSelector('#asistente-pedido:not([hidden]) #asistente-opciones .guia-card[data-value=oleo]');
  await elegirAsistente(page,'oleo');await siguienteAsistente(page);
  await elegirAsistente(page,'Realista');await siguienteAsistente(page);
  await elegirAsistente(page,'Paisaje');await siguienteAsistente(page);
  await elegirAsistente(page,'Estandar');await siguienteAsistente(page);
  await page.waitForSelector('#asistente-extra #tamano_predefinido');
  const vis=()=>page.evaluate(()=>['ancho_cm','alto_cm','nota-personalizado','tamano_manual_container'].map(id=>{const e=document.getElementById(id);return !!(e&&e.offsetParent!==null&&getComputedStyle(e).display!=='none');}));
  assert.deepEqual(await vis(),[false,false,false,false]);
  await page.selectOption('#tamano_predefinido','50x70');
  assert.deepEqual(await vis(),[false,false,false,false]);
  assert.equal(await page.inputValue('#ancho_cm'),'50');assert.equal(await page.inputValue('#alto_cm'),'70');
  await page.evaluate(()=>{const c=document.querySelector('#asistente-pedido .asistente-cuerpo'); if(c) c.scrollTop=0;});
  await page.locator('#tamano_predefinido').scrollIntoViewIfNeeded();
  await page.screenshot({path:'/workspace/tamano-estandar-movil.png'});
  await page.selectOption('#tamano_predefinido','personalizado');
  assert.deepEqual(await vis(),[true,true,true,true]);
  await page.locator('#nota-personalizado').scrollIntoViewIfNeeded();
  await page.screenshot({path:'/workspace/tamano-personalizado-movil.png'});
  await page.selectOption('#tamano_predefinido','70x100');
  assert.deepEqual(await vis(),[false,false,false,false]);
  assert.deepEqual(errors,[]);await context.close();
 });
 await test('Escala en vivo con medida personalizada 200×100 en móvil',async()=>{
  const {page,context,errors}=await session();await page.setViewportSize({width:390,height:844});
  await page.goto(base+'/index.html#cotizacion');
  await page.waitForSelector('#asistente-pedido:not([hidden]) #asistente-opciones .guia-card[data-value=oleo]');
  await elegirAsistente(page,'oleo');await siguienteAsistente(page);
  await elegirAsistente(page,'Realista');await siguienteAsistente(page);
  await elegirAsistente(page,'Paisaje');await siguienteAsistente(page);
  await elegirAsistente(page,'Estandar');await siguienteAsistente(page);
  await page.waitForSelector('#asistente-extra #tamano_predefinido, #tamano_predefinido');
  await page.selectOption('#tamano_predefinido','70x100');
  await page.waitForFunction(()=>document.getElementById('ancho_cm').value==='70'&&document.getElementById('alto_cm').value==='100');
  assert.equal(await page.locator('#ancho_cm').isVisible(),false);
  await page.selectOption('#tamano_predefinido','personalizado');
  await page.fill('#ancho_cm','200');await page.fill('#alto_cm','100');
  await page.waitForFunction(()=>document.getElementById('tamano_predefinido').value==='personalizado');
  const txt=await page.locator('#vista-escala').textContent();
  assert.match(txt,/200\s*[×x]\s*100\s*cm/);
  const geom=await page.evaluate(()=>{
    const svg=document.querySelector('#vista-escala svg');
    const art=svg.querySelector('circle,ellipse,polygon,rect[stroke]');
    const person=svg.querySelector('image[href*="persona-escala-170"]')||svg.querySelector('image');
    const ab=art.getBBox();const pb=person.getBBox();
    return {artW:ab.width,personW:pb.width,label:svg.querySelector('text')&&[...svg.querySelectorAll('text')].map(t=>t.textContent).join(' | '),center:svg.getAttribute('data-art-center-cm'),persona:svg.getAttribute('data-persona-cm')};
  });
  assert.equal(geom.center,'158');
  assert.equal(geom.persona,'170');
  assert.ok(geom.artW>geom.personW,JSON.stringify(geom));
  await page.locator('#vista-escala svg').scrollIntoViewIfNeeded();
  await page.screenshot({path:'/workspace/escala-personalizada.png'});
  assert.deepEqual(errors,[]);await context.close();
 });
 await test('Precio, sugerencias y volver a cambiar técnica en el asistente móvil',async()=>{
  const {page,context,errors}=await session();await page.setViewportSize({width:390,height:844});
  await page.goto(base+'/index.html#cotizacion');
  await page.waitForSelector('#asistente-pedido:not([hidden]) #asistente-opciones .guia-card[data-value=oleo]');
  await elegirAsistente(page,'oleo');await siguienteAsistente(page);
  await elegirAsistente(page,'Realista');await siguienteAsistente(page);
  await elegirAsistente(page,'Paisaje');await siguienteAsistente(page);
  await elegirAsistente(page,'Estandar');await siguienteAsistente(page);
  await page.waitForSelector('#asistente-extra #tamano_predefinido, #tamano_predefinido');
  assert.equal(await page.locator('#asistente-precio-bar').isVisible(),false);
  await page.selectOption('#tamano_predefinido','70x100');
  await page.waitForFunction(()=>document.getElementById('asistente-precio-bar')&&!document.getElementById('asistente-precio-bar').hidden);
  const precio1=await page.locator('#asistente-precio-vivo').textContent();
  assert.match(precio1,/2\.715\.000/);
  assert.equal(await page.locator('#asistente-precio-bar').isVisible(),true);
  assert.match(await page.locator('#asistente-precio-bar').textContent(),/IVA incluido/);
  assert.equal(await page.locator('.asistente-chip[data-paso="trabajo"]').isVisible(),true);
  await page.waitForSelector('#asistente-sugerencias:not([hidden]) .asistente-sug');
  assert.match(await page.locator('#asistente-sugerencias').textContent(),/Otras opciones para tu presupuesto/);
  assert.match(await page.locator('#asistente-sugerencias').textContent(),/50\s*×\s*70/);
  assert.match(await page.locator('#asistente-sugerencias').textContent(),/1\.570\.000/);
  await page.locator('#asistente-sugerencias').scrollIntoViewIfNeeded();
  await page.screenshot({path:'/workspace/precio-sugerencias.png'});
  await page.locator('.asistente-chip[data-paso="trabajo"]').click();
  await page.waitForSelector('#asistente-opciones .guia-card[data-value=acrilico]');
  await elegirAsistente(page,'acrilico');
  const precio2=await page.locator('#asistente-precio-vivo').textContent();
  assert.match(precio2,/2\.307\.750/);
  assert.notEqual(precio2.trim(),precio1.trim());
  assert.equal(await page.locator('#asistente-precio-bar').isVisible(),true);
  await page.locator('.asistente-chip[data-paso="tamano"]').click();
  await page.waitForSelector('#asistente-sugerencias:not([hidden]) .asistente-sug[data-tamano="50x70"]');
  await page.locator('.asistente-sug[data-tamano="50x70"]').first().click();
  await page.waitForFunction(()=>document.getElementById('tamano_predefinido')&&document.getElementById('tamano_predefinido').value==='50x70');
  assert.match(await page.locator('#asistente-precio-vivo').textContent(),/1\.334\.500/);
  assert.match(await page.locator('#vista-escala').textContent(),/50\s*[×x]\s*70/);
  assert.deepEqual(errors,[]);await context.close();
 });
 await test('Auditoría: estilos de carbonilla y paso de escultura en móvil',async()=>{
  const {page,context,errors}=await session();await page.setViewportSize({width:390,height:844});
  await page.goto(base+'/index.html#cotizacion');
  await page.waitForSelector('#asistente-pedido:not([hidden]) #asistente-opciones .guia-card[data-value=carbonilla]');
  await elegirAsistente(page,'carbonilla');await siguienteAsistente(page);
  await page.waitForSelector('#asistente-opciones .guia-card[data-value=Realista] img');
  const estilos=(await page.locator('#asistente-opciones .guia-card').evaluateAll(els=>els.map(e=>({v:e.getAttribute('data-value'),src:e.querySelector('img')&&e.querySelector('img').getAttribute('src')}))));
  const vals=estilos.map(e=>e.v);
  assert.ok(['Realista','Hiperrealista','Bocetado','Abstracto'].every(v=>vals.includes(v)),JSON.stringify(vals));
  assert.ok(!vals.includes('Espatulado'),JSON.stringify(vals));
  const real=estilos.find(e=>e.v==='Realista');
  assert.ok(real&&/carbonilla-estilo-realista/.test(real.src||''),JSON.stringify(real));
  assert.ok(estilos.every(e=>!e.src||!/\/estilo-realista\.webp$/.test(e.src)),JSON.stringify(estilos));
  assert.match(await page.locator('#asistente-pregunta').textContent(),/dibujo/i);
  await page.evaluate(()=>{const c=document.querySelector('#asistente-pedido .asistente-cuerpo'); if(c) c.scrollTop=0;});
  await page.screenshot({path:'/workspace/audit-carbonilla.png'});
  await page.locator('#asistente-cerrar').click();
  await page.goto(base+'/index.html#cotizacion');
  await page.waitForSelector('#asistente-pedido:not([hidden]) #asistente-opciones .guia-card[data-value=escultura]');
  await elegirAsistente(page,'escultura');await siguienteAsistente(page);
  await page.waitForSelector('#asistente-opciones .guia-card[data-value=Busto]');
  const tipos=(await page.locator('#asistente-opciones .guia-card').evaluateAll(els=>els.map(e=>e.getAttribute('data-value'))));
  assert.ok(['Busto','Medio cuerpo','Figura completa','Relieve'].every(v=>tipos.includes(v)),JSON.stringify(tipos));
  assert.ok(!tipos.includes('Realista'));
  assert.match(await page.locator('#asistente-pedido').textContent(),/Busto|escultura|Escultura/i);
  await page.waitForFunction(()=>{const img=document.querySelector('#asistente-opciones .guia-card[data-value=Busto] img');return img&&img.complete&&img.naturalWidth>0;});
  await page.evaluate(()=>{const c=document.querySelector('#asistente-pedido .asistente-cuerpo'); if(c) c.scrollTop=0;});
  await page.locator('#asistente-opciones .guia-card[data-value=Busto] img').scrollIntoViewIfNeeded();
  await page.screenshot({path:'/workspace/audit-escultura.png'});
  assert.deepEqual(errors,[]);await context.close();
 });
 await test('Escultura: precio en vivo según altura, en 412×915',async()=>{
  const {page,context,errors}=await session();
  await page.setViewportSize({width:412,height:915});
  await page.goto(base+'/index.html#cotizacion');
  await page.waitForSelector('#asistente-pedido:not([hidden])');
  await page.waitForSelector('#asistente-opciones .guia-card[data-value=escultura]');
  await elegirAsistente(page,'escultura');
  await siguienteAsistente(page);
  await page.waitForSelector('#asistente-opciones .guia-card[data-value="Figura completa"]');
  await elegirAsistente(page,'Figura completa');
  await siguienteAsistente(page);
  await page.waitForSelector('#asistente-opciones .guia-card[data-value=Fibra]');
  await elegirAsistente(page,'Fibra');
  await siguienteAsistente(page);
  await page.waitForSelector('#asistente-pedido:not([hidden]) #escultura_cm');
  const input=page.locator('#asistente-pedido #escultura_cm');
  assert.equal(await input.getAttribute('readonly'),null);
  assert.equal(await input.getAttribute('type'),'number');
  assert.equal(await input.getAttribute('inputmode'),'numeric');
  const menos=page.locator('#grupo-altura-escultura .stepper button').first();
  const mas=page.locator('#grupo-altura-escultura .stepper button').last();
  const estilos=await menos.evaluate((el,sel)=>{
    const s=getComputedStyle(el);
    const plus=document.querySelector(sel);
    const p=getComputedStyle(plus);
    return {bg:s.backgroundColor,color:s.color,w:s.width,h:s.height,plusBg:p.backgroundColor,plusColor:p.color,plusW:p.width,plusH:p.height};
  },'#grupo-altura-escultura .stepper button:last-of-type');
  assert.equal(estilos.bg,estilos.plusBg);
  assert.equal(estilos.color,estilos.plusColor);
  assert.equal(estilos.w,estilos.plusW);
  assert.equal(estilos.h,estilos.plusH);
  const rgb=(estilos.bg.match(/\d+/g)||[]).map(Number);
  assert.ok(rgb.length>=3 && rgb[0]>rgb[2]+40 && rgb[1]>80,'minus should be gold, got '+JSON.stringify(estilos));
  await input.fill('50');
  await input.dispatchEvent('input');
  await page.waitForFunction(()=>/6\.000\.000/.test((document.getElementById('asistente-precio-vivo')||{}).textContent||''));
  assert.match(await page.locator('#asistente-precio-bar').textContent(),/IVA incluido/);
  const ayuda=page.locator('#asistente-ayuda');
  const wrap=await ayuda.evaluate(el=>({sw:el.scrollWidth,cw:el.clientWidth,ch:el.clientHeight}));
  assert.ok(wrap.sw<=wrap.cw+1,JSON.stringify(wrap));
  await page.evaluate(()=>{const c=document.querySelector('#asistente-pedido .asistente-cuerpo'); if(c) c.scrollTop=0;});
  await page.locator('#grupo-altura-escultura').evaluate(el=>el.scrollIntoView({block:'center'}));
  await page.screenshot({path:'/workspace/escultura-precio-50.png'});
  await input.fill('170');
  await input.dispatchEvent('input');
  await page.waitForFunction(()=>/20\.400\.000/.test((document.getElementById('asistente-precio-vivo')||{}).textContent||''));
  const p50='6.000.000', p170=await page.locator('#asistente-precio-vivo').textContent();
  assert.match(p170,/20\.400\.000/);
  assert.ok(!p170.includes(p50),p170);
  await page.evaluate(()=>{const c=document.querySelector('#asistente-pedido .asistente-cuerpo'); if(c) c.scrollTop=0;});
  await page.locator('#grupo-altura-escultura').evaluate(el=>el.scrollIntoView({block:'center'}));
  await page.screenshot({path:'/workspace/escultura-precio-170.png'});
  await input.fill('10');
  await input.blur();
  await page.waitForFunction(()=>document.getElementById('escultura_cm').value==='30');
  assert.deepEqual(errors,[]);
  await context.close();
 });
 await test('Unidades, materiales, idioma y ancho 50 en 412×915',async()=>{
  const {page,context,errors}=await session();
  await page.setViewportSize({width:412,height:915});
  await page.goto(base+'/index.html#cotizacion');
  await page.waitForSelector('#asistente-pedido:not([hidden])');
  await elegirAsistente(page,'escultura');
  await siguienteAsistente(page);
  await page.waitForSelector('#asistente-opciones .guia-card[data-value="Figura completa"]');
  await elegirAsistente(page,'Figura completa');
  await siguienteAsistente(page);
  await page.waitForSelector('#asistente-opciones .guia-card[data-value=Cemento] img');
  await page.waitForFunction(()=>{
    const imgs=[...document.querySelectorAll('#asistente-opciones .guia-card img')];
    return imgs.length>=3 && imgs.every(i=>i.complete && i.naturalWidth>40);
  });
  await page.locator('#asistente-opciones .guia-card[data-value=Fibra]').evaluate(async el=>{
    const img=el.querySelector('img'); if(img && img.decode) try{await img.decode();}catch(e){}
    el.scrollIntoView({block:'start'});
  });
  await page.waitForTimeout(200);
  await page.screenshot({path:'/workspace/escultura-materiales.png'});
  await elegirAsistente(page,'Cemento');
  await siguienteAsistente(page);
  await page.waitForSelector('#asistente-pedido:not([hidden]) #escultura_cm');
  const input=page.locator('#asistente-pedido #escultura_cm');
  await input.fill('170');
  await input.dispatchEvent('input');
  await page.waitForFunction(()=>/Peso estimado/i.test((document.getElementById('escultura-peso-estimado')||{}).textContent||''));
  assert.ok(await page.locator('#step-unidad, #btn-uni-cm').count());
  await page.evaluate(()=>{const c=document.querySelector('#asistente-pedido .asistente-cuerpo'); if(c) c.scrollTop=0;});
  await page.locator('#grupo-altura-escultura').evaluate(el=>el.scrollIntoView({block:'center'}));
  await page.screenshot({path:'/workspace/escultura-peso.png'});
  await page.locator('#asistente-cerrar').click();

  await page.goto(base+'/index.html#cotizacion');
  await page.waitForSelector('#asistente-pedido:not([hidden])');
  await elegirAsistente(page,'escultura');
  await siguienteAsistente(page);
  await page.waitForSelector('#asistente-opciones .guia-card[data-value=Animal]');
  await elegirAsistente(page,'Animal');
  await page.waitForFunction(()=>/consultar/i.test((document.getElementById('asistente-precio-vivo')||{}).textContent||''));
  await page.evaluate(()=>{const c=document.querySelector('#asistente-pedido .asistente-cuerpo'); if(c) c.scrollTop=0;});
  await page.locator('#asistente-opciones .guia-card[data-value=Animal]').evaluate(el=>el.scrollIntoView({block:'center'}));
  await page.screenshot({path:'/workspace/escultura-animal-consultar.png'});
  await page.locator('#asistente-cerrar').click();

  await page.goto(base+'/index.html#cotizacion');
  await page.waitForSelector('#asistente-pedido:not([hidden])');
  await elegirAsistente(page,'oleo');
  await siguienteAsistente(page);
  await elegirAsistente(page,'Realista');await siguienteAsistente(page);
  await elegirAsistente(page,'Retrato');await siguienteAsistente(page);
  await elegirAsistente(page,'1');await siguienteAsistente(page);
  await elegirAsistente(page,'simple');await siguienteAsistente(page);
  await elegirAsistente(page,'Estandar');await siguienteAsistente(page);
  await page.waitForSelector('#asistente-extra #tamano_predefinido');
  await page.selectOption('#tamano_predefinido','50x70');
  await page.waitForFunction(()=>document.getElementById('ancho_cm')&&document.getElementById('ancho_cm').value==='50');
  assert.equal(await page.inputValue('#ancho_cm'),'50');
  assert.equal(await page.inputValue('#alto_cm'),'70');
  await page.locator('#tamano_manual_container, #ancho_cm').first().evaluate(el=>el.scrollIntoView({block:'center'}));
  await page.screenshot({path:'/workspace/ancho-50-fix.png'});
  await page.click('#btn-uni-in');
  await page.waitForFunction(()=>document.getElementById('btn-uni-in').classList.contains('active'));
  const inches=await page.inputValue('#ancho_cm');
  assert.ok(!/0000/.test(inches),inches);
  assert.match(inches,/^\d+(\.\d{1,2})?$/);
  await page.evaluate(()=>{const c=document.querySelector('#asistente-pedido .asistente-cuerpo'); if(c) c.scrollTop=0;});
  await page.locator('#ancho_cm').evaluate(el=>el.scrollIntoView({block:'center'}));
  await page.screenshot({path:'/workspace/unidades-pulgadas.png'});
  await page.locator('#asistente-cerrar').click();

  await page.evaluate(()=>{
    if(window.EstudioI18n){ EstudioI18n.setIdioma('en',{manual:true}); EstudioI18n.setPais('US',{sinIdioma:true}); }
  });
  await page.goto(base+'/index.html#cotizacion');
  await page.waitForSelector('#asistente-pedido:not([hidden])');
  await page.waitForFunction(()=>/Quote|Next|Language/i.test(document.body.innerText));
  await page.evaluate(()=>{if(window.EstudioI18n){ EstudioI18n.setIdioma('en',{manual:true}); EstudioI18n.setPais('US',{sinIdioma:true}); }});
  await page.waitForFunction(()=>document.getElementById('selector-pais')?.value==='US');
  await page.evaluate(()=>{const c=document.querySelector('#asistente-pedido .asistente-cuerpo'); if(c) c.scrollTop=0;});
  await page.screenshot({path:'/workspace/idioma-moneda.png'});
  assert.deepEqual(errors,[]);
  await context.close();
 });
 await test('Fallo del login de fotos cierra Firebase y conserva el panel bloqueado',async()=>{
  const {page,context}=await session({failStorageLogin:true});await page.goto(base+'/admin.html');await page.fill('#admin-password','clave-simulada-local');await page.click('#login-button');
  await page.waitForFunction(()=>document.getElementById('admin-status').textContent.includes('Sesión de fotos fallida'));
  assert.equal(await page.locator('#admin-workspace').isHidden(),true);assert.equal(await page.inputValue('#admin-password'),'');assert.equal(await page.evaluate(()=>window.__mock.storageSignedOut),true);await context.close();
 });
 await test('Vista móvil y rutas de galería sin desbordamiento',async()=>{
  const {page,context}=await session();await page.setViewportSize({width:390,height:844});await quote(page);await page.setInputFiles('#referencias_archivos',photo());
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:'/workspace/harold-cotizador-mobile.png',fullPage:true});
  await page.goto(base+'/admin.html');await page.fill('#admin-password','clave-simulada-local');await page.click('#login-button');await page.waitForSelector('#admin-workspace:not([hidden])');assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:'/workspace/harold-admin-mobile.png',fullPage:false});await context.close();
 });
 
 await test('Álbumes como carpetas en admin y nombres traducidos en la galería pública',async()=>{
  const {page,context}=await session();
  await page.goto(base+'/index.html');
  await page.waitForSelector('[data-album="retrato"] .album-title');
  await page.evaluate(()=>{ if(window.EstudioI18n) EstudioI18n.setPais('US'); });
  await page.waitForFunction(()=>document.querySelector('[data-album="retrato"] .album-title')?.textContent==='Portraits');
  assert.ok(await page.locator('[data-album="animales"]').count());
  assert.ok(await page.locator('[data-album="bodegones"]').count());
  await page.locator('#vista-albumes').scrollIntoViewIfNeeded();
  await page.locator('[data-album="retrato"]').scrollIntoViewIfNeeded();
  await page.screenshot({path:'/workspace/galeria-albumes-en.png'});
  await context.close();
  const s=await session();
  await s.page.goto(base+'/admin.html');await s.page.fill('#admin-password','clave-simulada-local');await s.page.click('#login-button');await s.page.waitForSelector('#admin-workspace:not([hidden])');
  assert.ok(await s.page.locator('.admin-album-folder[data-album="retrato"]').count());
  await s.page.locator('#galeria-folders').scrollIntoViewIfNeeded();
  await s.page.screenshot({path:'/workspace/admin-albumes-carpetas.png'});
  await abrirCarpetaAdmin(s.page,'retrato');
  assert.equal(await s.page.locator('#galeria-folders').isVisible(),false);
  assert.ok(await s.page.locator('.admin-image-card').count()>=1);
  assert.ok(await s.page.locator('#galeria-volver').isVisible());
  await s.page.locator('#galeria-folder-bar').scrollIntoViewIfNeeded();
  await s.page.screenshot({path:'/workspace/admin-album-interior.png'});
  await s.page.locator('#galeria-volver').click();
  await s.page.waitForSelector('#galeria-folders:not([hidden])');
  assert.equal(await s.page.locator('.admin-image-card').count(),0);
  await s.context.close();
 });


 await test('Imágenes distintas en un mismo paso: mural, restauración y color',async()=>{
  const {page,context,errors}=await session();
  await page.goto(base+'/index.html#cotizacion');
  await page.waitForSelector('#asistente-opciones .guia-card[data-value=mural]');
  await elegirAsistente(page,'mural');await siguienteAsistente(page);
  await page.waitForSelector('#asistente-opciones .guia-card[data-value="Ilustracion Mural"]');
  const mural=await page.locator('#asistente-opciones .guia-card').evaluateAll(els=>els.map(e=>({v:e.getAttribute('data-value'),src:e.querySelector('img')&&e.querySelector('img').getAttribute('src')})));
  assert.equal(new Set(mural.map(o=>o.src)).size,mural.length,JSON.stringify(mural));
  assert.ok(mural.some(o=>o.v==='Ilustracion Mural'&&/mural-estilo-ilustracion/.test(o.src)));
  assert.ok(mural.some(o=>o.v==='Bocetado'&&/mural-estilo-bocetado/.test(o.src)));
  await page.locator('#asistente-cerrar').click();
  await page.goto(base+'/index.html#cotizacion');
  await page.waitForSelector('#asistente-opciones .guia-card[data-value=restauracion]');
  await elegirAsistente(page,'restauracion');await siguienteAsistente(page);
  await page.waitForSelector('#asistente-opciones .guia-card[data-value=Digital]');
  const rest=await page.locator('#asistente-opciones .guia-card').evaluateAll(els=>els.map(e=>({v:e.getAttribute('data-value'),src:e.querySelector('img')&&e.querySelector('img').getAttribute('src')})));
  assert.equal(new Set(rest.map(o=>o.src)).size,rest.length,JSON.stringify(rest));
  await page.locator('#asistente-cerrar').click();
  await page.goto(base+'/index.html#cotizacion');
  await elegirAsistente(page,'carbonilla');await siguienteAsistente(page);
  await elegirAsistente(page,'Realista');await siguienteAsistente(page);
  await elegirAsistente(page,'Paisaje');await siguienteAsistente(page);
  await page.waitForSelector('#asistente-opciones .guia-card[data-value="A color"]');
  const col=await page.locator('#asistente-opciones .guia-card').evaluateAll(els=>els.map(e=>e.querySelector('img')&&e.querySelector('img').getAttribute('src')));
  assert.equal(new Set(col).size,col.length,JSON.stringify(col));
  assert.deepEqual(errors,[]);await context.close();
 });


 await test('Atrás del sistema vuelve un paso en el cotizador, el álbum y el visor',async()=>{
  const {page,context,errors}=await session();
  await page.setViewportSize({width:390,height:844});
  await page.goto(base+'/index.html');
  const origin=new URL(page.url()).origin;
  await page.click('.tab-btn[data-tab="cotizacion"]');
  await page.waitForSelector('#asistente-pedido:not([hidden]) #asistente-opciones .guia-card[data-value=oleo]');
  await elegirAsistente(page,'oleo');
  await siguienteAsistente(page);
  await page.waitForSelector('#asistente-opciones .guia-card[data-value=Realista]');
  assert.equal(new URL(page.url()).hash,'#cotizacion/estilo');
  await page.goBack();
  await page.waitForFunction(()=>location.hash==='#cotizacion'&&!document.getElementById('asistente-pedido').hidden);
  assert.equal(await page.locator('#asistente-pedido').isVisible(),true);
  assert.equal(await page.locator('#asistente-opciones .guia-card[data-value=oleo]').getAttribute('aria-selected'),'true');
  await page.screenshot({path:'/workspace/wizard-atras-t53u.png',animations:'disabled'});
  await page.goBack();
  await page.waitForFunction(()=>location.hash==='#inicio'&&document.getElementById('asistente-pedido').hidden);
  assert.equal(new URL(page.url()).origin,origin);
  assert.equal(await page.locator('#asistente-pedido').isVisible(),false);
  assert.equal(await page.locator('#tab-inicio').isVisible(),true);
  await page.locator('[data-album="retrato"]').click();
  await page.waitForFunction(()=>location.hash==='#galeria/retrato');
  await page.waitForSelector('#mainGallery .gallery-item.show');
  await page.locator('#mainGallery .gallery-item.show').first().click();
  await page.waitForSelector('#imageModal:not([hidden])');
  assert.match(new URL(page.url()).hash,/^#galeria\/retrato\/\d+$/);
  await page.goBack();
  await page.waitForFunction(()=>document.getElementById('imageModal').hidden&&location.hash==='#galeria/retrato');
  assert.equal(await page.locator('#imageModal').isHidden(),true);
  assert.equal(await page.locator('#titulo-album-abierto').isVisible(),true);
  await page.screenshot({path:'/workspace/album-atras-t53u.png',animations:'disabled'});
  await page.goBack();
  await page.waitForFunction(()=>location.hash==='#galeria'||location.hash==='#inicio');
  assert.equal(new URL(page.url()).origin,origin);
  assert.equal(await page.locator('#vista-albumes').isVisible(),true);
  assert.deepEqual(errors,[]);
  await context.close();
 });


 await test('Las imágenes de Tema siguen el estilo elegido (Hiperrealista, Realista, Abstracto)',async()=>{
  const {page,context,errors}=await session();
  await page.setViewportSize({width:390,height:844});
  await page.goto(base+'/index.html');
  await page.click('.tab-btn[data-tab="cotizacion"]');
  await page.waitForSelector('#asistente-pedido:not([hidden]) #asistente-opciones .guia-card[data-value=oleo]');
  await elegirAsistente(page,'oleo');
  await siguienteAsistente(page);
  await page.waitForSelector('#asistente-opciones .guia-card[data-value=Hiperrealista]');
  await elegirAsistente(page,'Hiperrealista');
  await siguienteAsistente(page);
  await page.waitForSelector('#asistente-opciones .guia-card[data-value=Retrato] img');
  const hiper=await page.locator('#asistente-opciones .guia-card').evaluateAll(els=>Object.fromEntries(els.map(e=>[e.dataset.value,e.querySelector('img')?.getAttribute('src')||''])));
  assert.ok(/tema-retrato-hiperrealista\.webp/.test(hiper.Retrato),JSON.stringify(hiper));
  assert.ok(/tema-paisaje-hiperrealista\.webp/.test(hiper.Paisaje),JSON.stringify(hiper));
  assert.ok(/tema-bodegon-hiperrealista\.webp/.test(hiper.Bodegon),JSON.stringify(hiper));
  await page.screenshot({path:'/workspace/tema-hiperrealista-t56u.png',animations:'disabled'});
  await page.goBack();
  await page.waitForSelector('#asistente-opciones .guia-card[data-value=Realista]');
  await elegirAsistente(page,'Realista');
  await siguienteAsistente(page);
  await page.waitForSelector('#asistente-opciones .guia-card[data-value=Retrato] img');
  const real=await page.locator('#asistente-opciones .guia-card').evaluateAll(els=>Object.fromEntries(els.map(e=>[e.dataset.value,e.querySelector('img')?.getAttribute('src')||''])));
  assert.ok(/tema-retrato\.webp$/.test(real.Retrato),JSON.stringify(real));
  assert.ok(/tema-paisaje\.webp$/.test(real.Paisaje),JSON.stringify(real));
  await page.screenshot({path:'/workspace/tema-realista-t56u.png',animations:'disabled'});
  await page.goBack();
  await page.waitForSelector('#asistente-opciones .guia-card[data-value=Abstracto]');
  await elegirAsistente(page,'Abstracto');
  await siguienteAsistente(page);
  await page.waitForSelector('#asistente-opciones .guia-card[data-value=CampoColor] img');
  const abs=await page.locator('#asistente-opciones .guia-card').evaluateAll(els=>els.map(e=>e.dataset.value));
  assert.deepEqual(abs.slice().sort(),['CampoColor','Emocion','Geometrico','Gestual','Materia'].sort());
  const absSrc=await page.locator('#asistente-opciones .guia-card').evaluateAll(els=>Object.fromEntries(els.map(e=>[e.dataset.value,e.querySelector('img')?.getAttribute('src')||''])));
  assert.ok(/tema-abstracto-campo-color\.webp/.test(absSrc.CampoColor),JSON.stringify(absSrc));
  await page.screenshot({path:'/workspace/tema-abstracto-t56u.png',animations:'disabled'});
  assert.deepEqual(errors,[]);
  await context.close();
 });


 await test('El resumen aclara que las obras van sin enmarcar y muestra los dos contactos',async()=>{
  const {page,context,errors}=await session();
  await page.setViewportSize({width:390,height:844});
  await page.goto(base+'/index.html#cotizacion');
  await page.waitForSelector('#asistente-pedido:not([hidden]) #asistente-opciones .guia-card[data-value=oleo]');
  await elegirAsistente(page,'oleo'); await siguienteAsistente(page);
  await elegirAsistente(page,'Realista'); await siguienteAsistente(page);
  await elegirAsistente(page,'Retrato'); await siguienteAsistente(page);
  await elegirAsistente(page,'1'); await siguienteAsistente(page);
  await elegirAsistente(page,'simple'); await siguienteAsistente(page);
  await elegirAsistente(page,'Estandar'); await siguienteAsistente(page);
  await page.waitForSelector('#tamano_predefinido');
  await page.selectOption('#tamano_predefinido','30x40');
  await siguienteAsistente(page);
  await page.waitForSelector('#fotos_guia');
  assert.equal(await page.locator('#asistente-opciones .guia-card[data-value=SinMarco]').count(),0);
  await siguienteAsistente(page);
  await page.waitForSelector('#envio_nombre');
  await page.fill('#envio_nombre','Prueba local'); await siguienteAsistente(page);
  await page.waitForSelector('#asistente-pedido .nota-enmarcado');
  const box=page.locator('#asistente-pedido .nota-enmarcado');
  await box.evaluate(el=>el.scrollIntoView({block:'center'}));
  assert.match(await box.textContent(),/sin enmarcar/i);
  assert.match(await box.textContent(),/Lidia Martínez/);
  assert.match(await box.textContent(),/Nuevo Arte Galería/);
  assert.ok(await page.locator('#asistente-pedido a.nota-enmarcado-tel[href="https://wa.me/595981714306"]').count());
  assert.ok(await page.locator('#asistente-pedido a.nota-enmarcado-tel[href="https://wa.me/595986185056"]').count());
  await page.screenshot({path:'/workspace/resumen-enmarcado-t58u.png',animations:'disabled'});
  await page.locator('#enviar-obra').click();
  await page.waitForFunction(()=>window.__opened.some(u=>String(u).includes('wa.me')));
  const link=await page.evaluate(()=>window.__opened.find(u=>String(u).includes('wa.me')));
  const txt=decodeURIComponent(String(link).split('text=')[1]||'');
  assert.match(txt,/sin enmarcar/i);
  assert.match(txt,/Lidia Martínez/);
  assert.match(txt,/Nuevo Arte Galería/);
  assert.match(txt,/\+595 981 714 306/);
  assert.match(txt,/\+595 986 185 056/);
  const sitio=page.locator('#nota-enmarcado-sitio');
  assert.match(await sitio.textContent(),/Lidia Martínez/);
  assert.deepEqual(errors,[]);
  await context.close();
 });



 await test('En Forma, las opciones muestran la misma imagen del Tema recortada a cada forma',async()=>{
  const {page,context,errors}=await session();
  await page.setViewportSize({width:390,height:844});
  await page.goto(base+'/index.html#cotizacion');
  await page.waitForSelector('#asistente-pedido:not([hidden]) #asistente-opciones .guia-card[data-value=oleo]');
  await elegirAsistente(page,'oleo');
  await page.waitForFunction(()=>location.hash==='#cotizacion/estilo');
  await elegirAsistente(page,'Hiperrealista');
  await page.waitForFunction(()=>location.hash==='#cotizacion/tema');
  await elegirAsistente(page,'Paisaje');
  await page.waitForFunction(()=>location.hash==='#cotizacion/forma');
  await page.waitForSelector('#asistente-opciones .guia-card[data-value=Estandar] img');
  await page.waitForFunction(()=>{
    const imgs=[...document.querySelectorAll('#asistente-opciones .guia-card img')];
    return imgs.length===4 && imgs.every(i=>i.complete && i.naturalWidth>0);
  });
  async function leerForma(){
    return page.locator('#asistente-opciones .guia-card').evaluateAll(els=>els.map(e=>({
      v:e.dataset.value,
      shape:e.getAttribute('data-forma-shape'),
      src:e.querySelector('img')?.getAttribute('src')||'',
      mask:!!e.querySelector('.forma-canvas--'+(e.dataset.value||'').toLowerCase()),
      wall:!!e.querySelector('.guia-media-forma')
    })));
  }
  const paisaje=await leerForma();
  assert.equal(paisaje.length,4,JSON.stringify(paisaje));
  assert.ok(paisaje.every(o=>/tema-paisaje-hiperrealista\.webp$/.test(o.src) && o.shape===o.v && o.mask && o.wall),JSON.stringify(paisaje));
  assert.deepEqual(paisaje.map(o=>o.v).sort(),['Circular','Estandar','Hexagonal','Ovalado'].sort());
  await page.evaluate(()=>{const c=document.querySelector('#asistente-pedido .asistente-cuerpo'); if(c) c.scrollTop=0;});
  await page.screenshot({path:'/workspace/forma-paisaje-hiperrealista-t59u.png',animations:'disabled'});
  await page.goBack();
  await page.waitForFunction(()=>location.hash==='#cotizacion/tema');
  await elegirAsistente(page,'Bodegon');
  await page.waitForFunction(()=>location.hash==='#cotizacion/forma');
  await page.waitForFunction(()=>{
    const imgs=[...document.querySelectorAll('#asistente-opciones .guia-card img')];
    return imgs.length===4 && imgs.every(i=>i.complete && i.naturalWidth>0 && /tema-bodegon-hiperrealista\.webp$/.test(i.getAttribute('src')||''));
  });
  const bodegon=await leerForma();
  assert.ok(bodegon.every(o=>/tema-bodegon-hiperrealista\.webp$/.test(o.src) && o.mask && o.wall),JSON.stringify(bodegon));
  await page.evaluate(()=>{const c=document.querySelector('#asistente-pedido .asistente-cuerpo'); if(c) c.scrollTop=0;});
  await page.screenshot({path:'/workspace/forma-bodegon-t59u.png',animations:'disabled'});
  await page.goBack();
  await page.waitForFunction(()=>location.hash==='#cotizacion/tema');
  await page.goBack();
  await page.waitForFunction(()=>location.hash==='#cotizacion/estilo');
  await elegirAsistente(page,'Abstracto');
  await page.waitForFunction(()=>location.hash==='#cotizacion/tema');
  await elegirAsistente(page,'Geometrico');
  await page.waitForFunction(()=>location.hash==='#cotizacion/forma');
  await page.waitForFunction(()=>{
    const imgs=[...document.querySelectorAll('#asistente-opciones .guia-card img')];
    return imgs.length===4 && imgs.every(i=>i.complete && i.naturalWidth>0 && /tema-abstracto-geometrico\.webp$/.test(i.getAttribute('src')||''));
  });
  const abs=await leerForma();
  assert.ok(abs.every(o=>/tema-abstracto-geometrico\.webp$/.test(o.src) && o.mask && o.wall),JSON.stringify(abs));
  await page.evaluate(()=>{const c=document.querySelector('#asistente-pedido .asistente-cuerpo'); if(c) c.scrollTop=0;});
  await page.screenshot({path:'/workspace/forma-abstracto-t59u.png',animations:'disabled'});
  assert.deepEqual(errors,[]);
  await context.close();
 });



 await test('En Tamaño no hay tarjetas de formato, y la lista cambia la forma',async()=>{
  const {page,context,errors}=await session();
  await page.setViewportSize({width:390,height:844});
  await page.goto(base+'/index.html#cotizacion');
  await page.waitForSelector('#asistente-pedido:not([hidden]) #asistente-opciones .guia-card[data-value=oleo]');
  await elegirAsistente(page,'oleo');
  await page.waitForFunction(()=>location.hash==='#cotizacion/estilo');
  await elegirAsistente(page,'Hiperrealista');
  await page.waitForFunction(()=>location.hash==='#cotizacion/tema');
  await elegirAsistente(page,'Paisaje');
  await page.waitForFunction(()=>location.hash==='#cotizacion/forma');
  await elegirAsistente(page,'Estandar');
  await page.waitForFunction(()=>location.hash==='#cotizacion/tamano');
  await page.waitForSelector('#asistente-extra #tamano_predefinido, #asistente-formato-linea');
  await page.selectOption('#tamano_predefinido','50x70');
  assert.equal(await page.locator('#asistente-pedido #guias-forma_lienzo, #asistente-extra #formato-lienzo-container, #asistente-extra .guia-card').count(),0);
  assert.equal(await page.locator('#asistente-formato-linea').isVisible(),true);
  assert.match(await page.locator('#asistente-formato-linea').textContent(),/Formato:\s*Estándar/);
  assert.equal(await page.locator('#asistente-formato-sheet').isVisible(),false);
  await page.evaluate(()=>{const c=document.querySelector('#asistente-pedido .asistente-cuerpo'); if(c) c.scrollTop=0;});
  await page.locator('#asistente-formato-linea').scrollIntoViewIfNeeded();
  await page.screenshot({path:'/workspace/tamano-formato-compacto-t60u.png',animations:'disabled'});
  await page.locator('#asistente-formato-cambiar').click();
  await page.waitForSelector('#asistente-formato-sheet:not([hidden])');
  const opts=await page.locator('#asistente-formato-sheet .asistente-formato-opcion').evaluateAll(els=>els.map(e=>({v:e.dataset.value,t:e.textContent,img:!!e.querySelector('img')})));
  assert.deepEqual(opts.map(o=>o.v),['Estandar','Circular','Ovalado','Hexagonal']);
  assert.ok(opts.every(o=>!o.img),JSON.stringify(opts));
  await page.screenshot({path:'/workspace/tamano-formato-lista-t60u.png',animations:'disabled'});
  const precio1=await page.locator('#asistente-precio-vivo').textContent();
  await page.locator('#asistente-formato-sheet .asistente-formato-opcion[data-value=Circular]').click();
  await page.waitForFunction(()=>document.getElementById('forma_lienzo').value==='Circular'&&document.getElementById('asistente-formato-sheet').hidden);
  assert.match(await page.locator('#asistente-formato-valor').textContent(),/Circular/);
  assert.equal(await page.locator('#asistente-formato-sheet').isVisible(),false);
  const vals=await page.locator('#tamano_predefinido option').evaluateAll(els=>els.map(o=>o.value));
  assert.ok(vals.includes('50x50')&&!vals.includes('50x70'),JSON.stringify(vals));
  await page.selectOption('#tamano_predefinido','50x50');
  await page.waitForFunction(()=>document.getElementById('tamano_predefinido').value==='50x50');
  const precio2=await page.locator('#asistente-precio-vivo').textContent();
  assert.notEqual(precio2.trim(),precio1.trim());
  assert.deepEqual(errors,[]);
  await context.close();
 });



 await test('Acrílico no comparte fotos con el óleo, y el relieve muestra materiales en 2.5D',async()=>{
  const {page,context,errors}=await session();
  await page.setViewportSize({width:390,height:844});
  await page.goto(base+'/index.html#cotizacion');
  await page.waitForSelector('#asistente-pedido:not([hidden]) #asistente-opciones .guia-card[data-value=oleo]');
  await elegirAsistente(page,'oleo');
  await page.waitForFunction(()=>location.hash==='#cotizacion/estilo');
  await elegirAsistente(page,'Realista');
  await page.waitForFunction(()=>location.hash==='#cotizacion/tema');
  const oil=await page.locator('#asistente-opciones .guia-card').evaluateAll(els=>Object.fromEntries(els.map(c=>[c.getAttribute('data-value'),(c.querySelector('img')||{}).getAttribute('src')||''])));
  assert.ok(/tema-paisaje\.webp$/.test(oil.Paisaje),JSON.stringify(oil));
  await page.evaluate(()=>AsistentePedido.irA('trabajo'));
  await elegirAsistente(page,'acrilico');
  await page.waitForFunction(()=>location.hash==='#cotizacion/estilo');
  await elegirAsistente(page,'Realista');
  await page.waitForFunction(()=>location.hash==='#cotizacion/tema');
  const acr=await page.locator('#asistente-opciones .guia-card').evaluateAll(els=>Object.fromEntries(els.map(c=>[c.getAttribute('data-value'),(c.querySelector('img')||{}).getAttribute('src')||''])));
  assert.ok(/acrilico-tema-paisaje/.test(acr.Paisaje),JSON.stringify(acr));
  assert.notEqual(acr.Paisaje,oil.Paisaje);
  assert.ok(/acrilico-tema-retrato/.test(acr.Retrato),JSON.stringify(acr));
  assert.notEqual(acr.Retrato,oil.Retrato);
  await elegirAsistente(page,'Retrato');
  await page.waitForFunction(()=>location.hash==='#cotizacion/sujetos'||document.querySelector('#asistente-opciones .guia-card[data-value="1"]'));
  await page.evaluate(()=>AsistentePedido.irA('fondo'));
  await page.waitForFunction(()=>!!document.querySelector('#asistente-opciones .guia-card[data-value="simple"]'));
  const acF=await page.locator('#asistente-opciones .guia-card').evaluateAll(els=>Object.fromEntries(els.map(c=>[c.getAttribute('data-value'),(c.querySelector('img')||{}).getAttribute('src')||''])));
  assert.ok(/acrilico-fondo-/.test(acF.simple),JSON.stringify(acF));
  await page.evaluate(()=>AsistentePedido.irA('trabajo'));
  await elegirAsistente(page,'escultura');
  await page.waitForFunction(()=>location.hash==='#cotizacion/tipo_escultura');
  await elegirAsistente(page,'Relieve');
  await page.waitForFunction(()=>location.hash==='#cotizacion/material_escultura');
  const mat=await page.locator('#asistente-opciones .guia-card').evaluateAll(els=>Object.fromEntries(els.map(c=>[c.getAttribute('data-value'),(c.querySelector('img')||{}).getAttribute('src')||''])));
  assert.ok(/arcilla-relieve/.test(mat.Arcilla),JSON.stringify(mat));
  assert.ok(/cemento-relieve/.test(mat.Cemento),JSON.stringify(mat));
  assert.ok(/fibra-relieve/.test(mat.Fibra),JSON.stringify(mat));
  assert.ok(/chapa-relieve/.test(mat.Chapa),JSON.stringify(mat));
  assert.ok(/chatarra-relieve/.test(mat.Chatarra),JSON.stringify(mat));
  await elegirAsistente(page,'Arcilla');
  await page.waitForFunction(()=>location.hash==='#cotizacion/altura_escultura');
  assert.equal(await page.locator('#grupo-escultura-ancho').isVisible(),true);
  assert.match(await page.locator('#asistente-pregunta').textContent(),/panel/i);
  assert.deepEqual(errors,[]);
  await context.close();
 });



 await test('Escala: figura fotoreal de 1,70 m, centro a 158 cm y regla de curador',async()=>{
  const {page,context,errors}=await session();
  await page.setViewportSize({width:390,height:844});
  await page.goto(base+'/index.html#cotizacion');
  await page.waitForSelector('#asistente-pedido:not([hidden]) #asistente-opciones .guia-card[data-value=oleo]');
  await elegirAsistente(page,'oleo');
  await page.waitForFunction(()=>location.hash==='#cotizacion/estilo');
  await elegirAsistente(page,'Realista');
  await page.waitForFunction(()=>location.hash==='#cotizacion/tema');
  await elegirAsistente(page,'Paisaje');
  await page.waitForFunction(()=>location.hash==='#cotizacion/forma'||document.querySelector('#asistente-opciones .guia-card[data-value=Estandar]'));
  await elegirAsistente(page,'Estandar');
  await page.waitForSelector('#asistente-extra #tamano_predefinido, #tamano_predefinido');
  const leer=()=>page.evaluate(()=>{
    const host=document.getElementById('vista-escala')||document.getElementById('vista-escala-escultura');
    const svg=host&&host.querySelector('svg');
    const img=svg&&(svg.querySelector('image[href*="persona-escala-170"]')||svg.querySelector('image'));
    if(!svg||!img) return null;
    const scale=Number(svg.getAttribute('data-scale'));
    return {
      modo:svg.getAttribute('data-modo'),
      persona:Number(svg.getAttribute('data-persona-cm')),
      center:Number(svg.getAttribute('data-art-center-cm')),
      bottom:Number(svg.getAttribute('data-art-bottom-cm')),
      top:Number(svg.getAttribute('data-art-top-cm')),
      scale,
      figH:Number(img.getAttribute('height'))/scale,
      txt:host.textContent,
      hasCircle:!!svg.querySelector('circle'),
      hasRect:!!svg.querySelector('rect[stroke]')
    };
  });
  await page.selectOption('#tamano_predefinido','30x40');
  await page.waitForFunction(()=>document.querySelector('#vista-escala svg'));
  let v=await leer();
  assert.equal(v.persona,170);
  assert.ok(Math.abs(v.figH-170)<0.1, JSON.stringify(v));
  assert.equal(v.center,158);
  assert.match(v.txt,/Persona de 1,70 m/);
  assert.match(v.txt,/Centro a 158 cm/);
  assert.match(v.txt,/30\s*[×x]\s*40/);
  await page.locator('#vista-escala svg').scrollIntoViewIfNeeded();
  await page.evaluate(()=>{const c=document.querySelector('#asistente-pedido .asistente-cuerpo'); if(c) c.scrollTop=c.scrollHeight;});
  await page.screenshot({path:'/workspace/escala-30x40-estandar-t62u.png',animations:'disabled'});

  await page.locator('#asistente-formato-cambiar').click();
  await page.waitForSelector('#asistente-formato-sheet:not([hidden])');
  await page.locator('#asistente-formato-sheet .asistente-formato-opcion[data-value=Circular]').click();
  await page.waitForFunction(()=>document.getElementById('forma_lienzo').value==='Circular');
  await page.selectOption('#tamano_predefinido','50x50');
  await page.waitForFunction(()=>{
    const svg=document.querySelector('#vista-escala svg');
    return svg&&svg.querySelector('circle')&&/50/.test(document.getElementById('vista-escala').textContent);
  });
  v=await leer();
  assert.equal(v.center,158);
  assert.equal(v.hasCircle,true);
  assert.ok(Math.abs(v.figH-170)<0.1, JSON.stringify(v));
  assert.match(v.txt,/Diámetro|Diametro|50/);
  assert.match(v.txt,/Centro a 158 cm/);
  await page.locator('#vista-escala svg').scrollIntoViewIfNeeded();
  await page.screenshot({path:'/workspace/escala-50x50-circular-t62u.png',animations:'disabled'});

  await page.locator('#asistente-formato-cambiar').click();
  await page.waitForSelector('#asistente-formato-sheet:not([hidden])');
  await page.locator('#asistente-formato-sheet .asistente-formato-opcion[data-value=Estandar]').click();
  await page.waitForFunction(()=>document.getElementById('forma_lienzo').value==='Estandar');
  await page.selectOption('#tamano_predefinido','personalizado');
  await page.fill('#ancho_cm','150');await page.fill('#alto_cm','100');
  await page.waitForFunction(()=>{
    const svg=document.querySelector('#vista-escala svg');
    return svg&&svg.getAttribute('data-art-center-cm')==='158'&&/150/.test(document.getElementById('vista-escala').textContent);
  });
  v=await leer();
  assert.equal(v.center,158);
  assert.equal(v.bottom,108);
  assert.match(v.txt,/150\s*[×x]\s*100/);
  await page.locator('#vista-escala svg').scrollIntoViewIfNeeded();
  await page.screenshot({path:'/workspace/escala-150x100-grande-t62u.png',animations:'disabled'});

  await page.fill('#ancho_cm','100');await page.fill('#alto_cm','260');
  await page.waitForFunction(()=>{
    const svg=document.querySelector('#vista-escala svg');
    return svg&&Number(svg.getAttribute('data-art-bottom-cm'))===30;
  });
  v=await leer();
  assert.equal(v.bottom,30);
  assert.equal(v.center,160);
  assert.ok(v.top>280, JSON.stringify(v));
  assert.ok(Math.abs(v.figH-170)<0.1, JSON.stringify(v));

  await page.evaluate(()=>AsistentePedido.irA('trabajo'));
  await elegirAsistente(page,'escultura');
  await page.waitForFunction(()=>location.hash==='#cotizacion/tipo_escultura');
  await elegirAsistente(page,'Relieve');
  await page.waitForFunction(()=>location.hash==='#cotizacion/material_escultura');
  await elegirAsistente(page,'Arcilla');
  await page.waitForFunction(()=>location.hash==='#cotizacion/altura_escultura');
  await page.waitForSelector('#vista-escala-escultura svg, #asistente-extra #vista-escala-escultura svg');
  await page.fill('#escultura_cm','80');
  await page.evaluate(()=>{const e=document.getElementById('escultura_cm');e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));if(window.onEsculturaCmBlur)onEsculturaCmBlur();if(window.calcular)calcular();});
  await page.waitForFunction(()=>{
    const svg=document.querySelector('#vista-escala-escultura svg');
    return svg&&svg.getAttribute('data-modo')==='relieve'&&Number(svg.getAttribute('data-art-center-cm'))===158;
  });
  const rel=await page.evaluate(()=>{
    const host=document.getElementById('vista-escala-escultura');
    const svg=host.querySelector('svg');
    const img=svg.querySelector('image[href*="persona-escala-170"]')||svg.querySelector('image');
    const scale=Number(svg.getAttribute('data-scale'));
    return {modo:svg.getAttribute('data-modo'),center:Number(svg.getAttribute('data-art-center-cm')),bottom:Number(svg.getAttribute('data-art-bottom-cm')),persona:Number(svg.getAttribute('data-persona-cm')),figH:Number(img.getAttribute('height'))/scale,txt:host.textContent};
  });
  assert.equal(rel.modo,'relieve');
  assert.equal(rel.center,158);
  assert.equal(rel.persona,170);
  assert.ok(Math.abs(rel.figH-170)<0.1, JSON.stringify(rel));
  assert.match(rel.txt,/Centro a 158 cm/);
  await page.locator('#vista-escala-escultura svg').scrollIntoViewIfNeeded();
  await page.screenshot({path:'/workspace/escala-relieve-t62u.png',animations:'disabled'});

  await page.evaluate(()=>AsistentePedido.irA('tipo_escultura'));
  await elegirAsistente(page,'Figura completa');
  await page.waitForFunction(()=>location.hash==='#cotizacion/material_escultura'||document.querySelector('#asistente-opciones .guia-card[data-value=Fibra], #material_escultura'));
  const hash=await page.evaluate(()=>location.hash);
  if(hash.includes('material')){
    await elegirAsistente(page,'Fibra');
  }
  await page.waitForFunction(()=>location.hash==='#cotizacion/altura_escultura'||document.querySelector('#vista-escala-escultura svg'));
  await page.waitForSelector('#vista-escala-escultura svg');
  await page.evaluate(()=>{if(window.calcular)calcular();if(window.CotizadorVisual)CotizadorVisual.updateEscalaEscultura();});
  const scu=await page.evaluate(()=>{
    const host=document.getElementById('vista-escala-escultura');
    const svg=host.querySelector('svg');
    const img=svg.querySelector('image[href*="persona-escala-170"]')||svg.querySelector('image');
    const scale=Number(svg.getAttribute('data-scale'));
    return {modo:svg.getAttribute('data-modo'),bottom:Number(svg.getAttribute('data-art-bottom-cm')),persona:Number(svg.getAttribute('data-persona-cm')),figH:Number(img.getAttribute('height'))/scale,txt:host.textContent};
  });
  assert.equal(scu.modo,'escultura');
  assert.equal(scu.bottom,0);
  assert.equal(scu.persona,170);
  assert.ok(Math.abs(scu.figH-170)<0.1, JSON.stringify(scu));
  assert.equal(/Centro a /.test(scu.txt),false);
  assert.match(scu.txt,/Persona de 1,70 m/);
  await page.locator('#vista-escala-escultura svg').scrollIntoViewIfNeeded();
  await page.screenshot({path:'/workspace/escala-escultura-360-t62u.png',animations:'disabled'});
  assert.deepEqual(errors,[]);
  await context.close();
 });


 await test('Escultura: el material sigue el tipo (animal, busto, figura, relieve) y el IVA se oculta al consultar',async()=>{
  const {page,context,errors}=await session();
  await page.setViewportSize({width:390,height:844});
  await page.goto(base+'/index.html#cotizacion');
  await page.waitForSelector('#asistente-pedido:not([hidden]) #asistente-opciones .guia-card[data-value=escultura]');
  await elegirAsistente(page,'escultura');
  await page.waitForFunction(()=>location.hash==='#cotizacion/tipo_escultura');
  const leerMats=()=>page.locator('#asistente-opciones .guia-card').evaluateAll(els=>Object.fromEntries(els.map(c=>[c.getAttribute('data-value'),(c.querySelector('img')||{}).getAttribute('src')||''])));
  const assertTipo=async(tipo,re)=>{
    await page.evaluate(()=>AsistentePedido.irA('tipo_escultura'));
    await page.waitForSelector('#asistente-opciones .guia-card[data-value="'+tipo+'"]');
    await elegirAsistente(page,tipo);
    await page.waitForFunction(()=>location.hash==='#cotizacion/material_escultura');
    await page.waitForSelector('#asistente-opciones .guia-card[data-value=Arcilla] img');
    const mat=await leerMats();
    for(const k of ['Arcilla','Cemento','Fibra','Chapa','Chatarra']){
      assert.ok(mat[k],tipo+' falta '+k+' '+JSON.stringify(mat));
      assert.match(mat[k],re,tipo+' '+k+' '+mat[k]);
    }
    assert.equal(new Set(Object.values(mat)).size,5,tipo+' repetidas '+JSON.stringify(mat));
    return mat;
  };
  const animal=await assertTipo('Animal',/escultura-material-\w+-animal\.webp$/);
  const ivaHidden=await page.locator('#asistente-iva').evaluate(el=>el.hidden);
  const precio=await page.locator('#asistente-precio-vivo').textContent();
  assert.match(precio,/A consultar/);
  assert.equal(ivaHidden,true);
  await page.evaluate(()=>{const c=document.querySelector('#asistente-pedido .asistente-cuerpo'); if(c) c.scrollTop=0;});
  await page.screenshot({path:'/workspace/escultura-animal-material-t63u.png',animations:'disabled'});
  await assertTipo('Busto',/escultura-material-\w+-busto\.webp$/);
  await page.evaluate(()=>{const c=document.querySelector('#asistente-pedido .asistente-cuerpo'); if(c) c.scrollTop=0;});
  await page.screenshot({path:'/workspace/escultura-busto-material-t63u.png',animations:'disabled'});
  await assertTipo('Figura completa',/escultura-material-\w+-figura\.webp$/);
  await page.evaluate(()=>{const c=document.querySelector('#asistente-pedido .asistente-cuerpo'); if(c) c.scrollTop=0;});
  await page.screenshot({path:'/workspace/escultura-figura-material-t63u.png',animations:'disabled'});
  await assertTipo('Relieve',/escultura-material-\w+-relieve\.webp$/);
  await page.evaluate(()=>{const c=document.querySelector('#asistente-pedido .asistente-cuerpo'); if(c) c.scrollTop=0;});
  await page.screenshot({path:'/workspace/escultura-relieve-material-t63u.png',animations:'disabled'});
  // precio numérico vuelve a mostrar IVA
  await page.evaluate(()=>AsistentePedido.irA('trabajo'));
  await elegirAsistente(page,'oleo');
  await page.waitForFunction(()=>location.hash==='#cotizacion/estilo'||document.querySelector('#asistente-opciones .guia-card[data-value=Realista]'));
  await elegirAsistente(page,'Realista');
  await page.evaluate(()=>{
    const fire=(id,v)=>{const e=document.getElementById(id);if(!e)return;e.value=String(v);e.dispatchEvent(new Event('change',{bubbles:true}));};
    fire('tamano_predefinido','30x40');if(window.handleTamanoChange)handleTamanoChange();
    if(window.calcular)calcular();
    AsistentePedido.irA('tamano');
  });
  await page.waitForFunction(()=>/700/.test(document.getElementById('asistente-precio-vivo')?.textContent||''));
  assert.equal(await page.locator('#asistente-iva').evaluate(el=>el.hidden),false);
  assert.deepEqual(errors,[]);
  await context.close();
 });

console.log(JSON.stringify(results,null,2));fs.writeFileSync(path.join(root,'resultados-navegador.json'),JSON.stringify(results,null,2));
})().catch(error=>{console.error(error);process.exitCode=1;}).finally(async()=>{await browser?.close();server.close();});
