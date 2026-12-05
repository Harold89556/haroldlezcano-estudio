 'use strict';
(() => {
 const $ = id => document.getElementById(id);
 const defaults = window.ESTUDIO_DEFAULTS;
 const data = window.EstudioDatos;
 let apiPromise;
 const firebase = () => apiPromise || (apiPromise = import('./firebase-client.js').catch(error => { apiPromise = null; throw error; }));
 let references = [];
 let uploading = false;
 let lockedControls = [];
 let pedidoId = '';
 const SI_FOTO = 'Sí, quiero cargar fotos de guía';
 const NO_FOTO = 'No, necesito asesoramiento';
 function lockQuote(value) {
  if(value) { lockedControls=[...document.querySelectorAll('#tab-cotizacion input,#tab-cotizacion select,#tab-cotizacion textarea,#tab-cotizacion button,#sticky-footer input,#sticky-footer select,#sticky-footer button')].map(control=>[control,control.disabled]);for(const [control] of lockedControls)control.disabled=true; }
  else {for(const [control,disabled] of lockedControls)control.disabled=disabled;lockedControls=[];}
 }
 const status = text => { const el=$('referencias-estado'); if(el) el.textContent = text; };
 const photoChoice = $('fotos_referencia');
 const photoCheck = $('fotos_guia');
 const picker = $('referencias_archivos');
 const uploadZone = $('referencias-zona');
 const shareBtn = $('referencias-compartir');
 const hideWhatsAppActions = () => { const c=$('whatsapp-continuar'); if(c) c.hidden = true; if(shareBtn) shareBtn.hidden = true; };
 function tFoto(key, fallback, vars) {
  if (window.EstudioI18n && typeof EstudioI18n.t === 'function') {
   const s = EstudioI18n.t(key, vars || {});
   if (s && s !== key) return s;
  }
  if (vars && fallback) return String(fallback).replace(/\{(\w+)\}/g, (_,k)=> vars[k] != null ? String(vars[k]) : '');
  return fallback || key;
 }
 function fotoMarcada() { return !!(photoCheck && photoCheck.checked); }
 function referenciasSubiendo() { return references.some(r => r.status==='uploading' || r.status==='queued'); }
 function fotosListas() { return references.filter(r => r.status==='ok' && r.url); }
 function fotosFallidas() { return references.filter(r => r.status==='error'); }
 function refreshAcciones() {
  const root = document.getElementById('asistente-pedido');
  if (root && !root.hidden) root.dispatchEvent(new Event('change', {bubbles:true}));
 }
 function syncBloqueoEnvio() {
  uploading = referenciasSubiendo();
  const btn = $('enviar-obra');
  if (btn && btn.getAttribute('aria-busy') !== 'true') btn.disabled = uploading;
  refreshAcciones();
 }
 function pedidoReferencia() {
  if (!pedidoId) {
   if (crypto.randomUUID) pedidoId = crypto.randomUUID();
   else pedidoId = 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, ch => {
    const r = Math.random() * 16 | 0;
    return (ch === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
   });
  }
  return pedidoId;
 }
 function siguienteSlot() {
  const used = new Set(references.map(r => r.slot).filter(Boolean));
  for (let i = 1; i <= 5; i++) if (!used.has(i)) return i;
  return null;
 }
 function vaciarReferencias() {
  references.forEach(item => { if (item.preview) URL.revokeObjectURL(item.preview); });
  references = [];
  pedidoId = '';
  renderPreviews();
 }
 function aplicarCasilla(fromUser) {
  const on = fotoMarcada();
  if (photoChoice) photoChoice.value = on ? SI_FOTO : NO_FOTO;
  if (uploadZone) uploadZone.hidden = !on;
  if (!on) {
   vaciarReferencias();
   hideWhatsAppActions();
   if (fromUser) status('');
  }
  if (typeof errorCampo === 'function') errorCampo('fotos_referencia','');
  if (typeof calcular === 'function') calcular();
  syncBloqueoEnvio();
 }
 function referenceFiles() {
  return references.filter(item => item.status !== 'ok').map((item, n) => {
   const raw = (item.file.name.split('.').pop() || 'jpg').toLowerCase();
   const ext = /^[a-zA-Z0-9]{1,5}$/.test(raw) ? raw : 'jpg';
   return new File([item.file], 'referencia-' + (n + 1) + '.' + ext, { type: item.file.type || 'image/jpeg' });
  });
 }
 function canSharePhotos(files, text) {
  try { return !!(files.length && navigator.canShare && navigator.canShare({ files, text })); }
  catch { return false; }
 }
 function withPhotoNote(text, count) {
  const n = count == null ? (fotosFallidas().length || references.length) : count;
  if (!n) return text;
  return text + '\n📸 Te envío ' + (n === 1 ? 'la foto de referencia' : 'las fotos de referencia') + ' en este chat, porque no ' + (n===1?'llegó':'llegaron') + ' a cargarse al 100%.\n';
 }
 function withPhotoLinks(text, urls) {
  if (!urls.length) return text;
  return text + '\n📸 *Foto' + (urls.length===1?'':'s') + ' de referencia:*\n' + urls.map((u,i)=> (urls.length>1? (i+1)+'. ' : '') + u).join('\n') + '\n';
 }
 function mensajeConFotos(text) {
  const ok = fotosListas();
  const failed = fotosFallidas();
  let msg = ok.length ? withPhotoLinks(text, ok.map(r => r.url)) : text;
  if (failed.length) msg = withPhotoNote(msg, failed.length);
  return msg;
 }
 async function compressReference(file) {
  const maxSide = 2000;
  let bitmap = null;
  try { bitmap = await createImageBitmap(file); } catch {}
  if (!bitmap) {
   const url = URL.createObjectURL(file);
   try {
    const img = await new Promise((resolve, reject) => { const i=new Image(); i.onload=()=>resolve(i); i.onerror=reject; i.src=url; });
    const c = document.createElement('canvas'); const scale=Math.min(1, maxSide/Math.max(img.naturalWidth, img.naturalHeight));
    c.width=Math.max(1, Math.round(img.naturalWidth*scale)); c.height=Math.max(1, Math.round(img.naturalHeight*scale));
    c.getContext('2d').drawImage(img,0,0,c.width,c.height);
    const blob = await new Promise((res,rej)=>c.toBlob(b=>b?res(b):rej(Error('No se pudo comprimir.')),'image/webp',0.85)).catch(()=>new Promise((res,rej)=>c.toBlob(b=>b?res(b):rej(Error('No se pudo comprimir.')),'image/jpeg',0.88)));
    return new File([blob], 'referencia.webp', { type: blob.type || 'image/webp' });
   } finally { URL.revokeObjectURL(url); }
  }
  try {
   const scale=Math.min(1, maxSide/Math.max(bitmap.width, bitmap.height));
   const c=document.createElement('canvas'); c.width=Math.max(1,Math.round(bitmap.width*scale)); c.height=Math.max(1,Math.round(bitmap.height*scale));
   c.getContext('2d').drawImage(bitmap,0,0,c.width,c.height);
   const blob = await new Promise((res,rej)=>c.toBlob(b=>b?res(b):rej(Error('No se pudo comprimir.')),'image/webp',0.85)).catch(()=>new Promise((res,rej)=>c.toBlob(b=>b?res(b):rej(Error('No se pudo comprimir.')),'image/jpeg',0.88)));
   const ext = (blob.type||'').includes('jpeg') ? 'jpg' : 'webp';
   return new File([blob], 'referencia.'+ext, { type: blob.type || 'image/webp' });
  } finally { bitmap.close?.(); }
 }
 function openWhatsAppSafely(url) {
  // Misma pestaña: en Android, iOS y WebViews no se abre about:blank ni un popup bloqueado.
  // location.assign deja el paso de resumen en el historial, así el atrás del celular vuelve al pedido.
  if (Array.isArray(window.__opened)) window.__opened.push(url);
  if (window.__bloquearSalidaWhatsApp) return true;
  try { window.location.assign(url); return true; }
  catch {
   try { window.location.href = url; return true; }
   catch { return false; }
  }
 }
 function whatsappUrl(message) {
  return 'https://wa.me/' + (window.sitioActual?.whatsapp || '595972173847') + '?text=' + encodeURIComponent(message);
 }
 function revealWhatsApp(url, allowShare) {
  const cont = $('whatsapp-continuar');
  if (cont) {
   cont.href = url;
   cont.removeAttribute('target');
   cont.hidden = false;
  }
  if (shareBtn) shareBtn.hidden = !allowShare;
 }
 function etiquetaEnviar() {
  const btn = $('enviar-obra');
  if (!btn) return 'Enviar pedido';
  if (window.EstudioI18n && typeof EstudioI18n.t === 'function') {
   const s = EstudioI18n.t('comun.enviar');
   if (s && s !== 'comun.enviar') return s;
  }
  return btn.dataset.etiqueta || 'Enviar pedido';
 }
 function setEnviando(on, label) {
  const btn = $('enviar-obra');
  if (!btn) return;
  if (on) {
   if (!btn.dataset.etiqueta) btn.dataset.etiqueta = btn.textContent.trim() || etiquetaEnviar();
   btn.disabled = true;
   btn.setAttribute('aria-busy', 'true');
   if (label) btn.textContent = label;
  } else {
   btn.disabled = referenciasSubiendo();
   btn.removeAttribute('aria-busy');
   btn.textContent = etiquetaEnviar();
   delete btn.dataset.etiqueta;
  }
 }
 function renderPreviews() {
  const box = $('referencias-previews');
  if (!box) return;
  box.replaceChildren();
  references.forEach((item, n) => {
   const card = document.createElement('div');
   card.className = 'upload-preview' + (item.status==='ok'?' is-ok':'') + (item.status==='error'?' is-error':'');
   const img = document.createElement('img'); img.src=item.preview; img.alt='Vista previa de la referencia ' + (n+1);
   const label = document.createElement('span'); label.textContent=item.file.name;
   const bar = document.createElement('div'); bar.className='upload-progress'; bar.setAttribute('aria-hidden','true');
   const fill = document.createElement('i'); fill.style.width = Math.max(0, Math.min(100, item.progress||0)) + '%';
   bar.append(fill);
   const pct = document.createElement('div'); pct.className='upload-pct';
   const shown = Math.max(0, Math.min(100, item.progress||0));
   if (item.status==='ok') {
    pct.innerHTML = tFoto('form.fotoListo','Cargó al 100%') + ' <span class="upload-check" aria-hidden="true">✓</span>';
   } else if (item.status==='error') {
    pct.textContent = shown ? shown + '%' : '';
   } else {
    pct.textContent = (item.status==='uploading' || item.status==='queued') ? (tFoto('form.fotoSubiendo','Subiendo…') + ' ' + shown + '%') : (shown + '%');
   }
   card.append(img, label, bar, pct);
   if (item.status==='error') {
    const err = document.createElement('p'); err.className='upload-error';
    err.textContent = tFoto('form.fotoFallo','No se pudo cargar esta foto. Cuando se abra el chat de WhatsApp, envialá ahí.');
    const retry = document.createElement('button'); retry.type='button'; retry.className='btn-reintentar';
    retry.textContent = tFoto('form.fotoReintentar','Reintentar');
    retry.onclick = () => { startUpload(item); };
    card.append(err, retry);
   }
   const remove = document.createElement('button');
   remove.type='button';
   remove.textContent=tFoto('comun.quitar','Quitar');
   remove.disabled = item.status==='uploading' || item.status==='queued';
   remove.setAttribute('aria-label', tFoto('comun.quitar','Quitar') + ' ' + item.file.name);
   remove.onclick = () => {
    if (item.preview) URL.revokeObjectURL(item.preview);
    references=references.filter(r=>r!==item);
    renderPreviews();
    hideWhatsAppActions();
    status('Imagen quitada.');
    syncBloqueoEnvio();
   };
   card.append(remove);
   box.append(card);
  });
 }
 async function startUpload(item) {
  if (!item || !fotoMarcada()) return;
  item.status = 'uploading';
  item.progress = item.progress || 0;
  item.error = '';
  renderPreviews();
  syncBloqueoEnvio();
  try {
   const compressed = await compressReference(item.file);
   if (compressed.size > 8*1024*1024) throw Error('La foto comprimida supera 8 MB.');
   if (!item.slot) item.slot = siguienteSlot();
   if (!item.slot) throw Error('Podés cargar hasta 5 imágenes.');
   const ext = (compressed.type||'').includes('jpeg') ? 'jpg' : 'webp';
   const path = 'pedidos/' + pedidoReferencia() + '/' + item.slot + '.' + ext;
   item.path = path;
   const api = await firebase();
   const url = await api.uploadReference(compressed, path, p => {
    item.progress = Math.max(0, Math.min(99, Number(p)||0));
    renderPreviews();
   });
   if (!url) throw Error('La foto no quedó disponible en el sitio.');
   item.url = url;
   item.progress = 100;
   item.status = 'ok';
   status(tFoto('form.fotoListo','Cargó al 100%'));
  } catch (error) {
   item.status = 'error';
   if (item.progress >= 100) item.progress = 0;
   item.error = (error && error.message) ? error.message : 'sin conexión';
   status(tFoto('form.fotoFallo','No se pudo cargar esta foto. Cuando se abra el chat de WhatsApp, envialá ahí.'));
  } finally {
   renderPreviews();
   syncBloqueoEnvio();
  }
 }
 if (picker) picker.addEventListener('change', () => {
  if (!fotoMarcada()) {
   if (photoCheck) photoCheck.checked = true;
   aplicarCasilla(false);
  }
  const errors = [];
  for (const file of picker.files) {
   if (references.length >= 5) { errors.push('Podés cargar hasta 5 imágenes.'); break; }
   if (!/^image\/(jpeg|png|webp|gif|avif|heic|heif|bmp|tiff)$/i.test(file.type)) { errors.push(file.name + ': formato no compatible. Usá JPG, PNG, WEBP, GIF, AVIF, HEIC o TIFF.'); continue; }
   if (!file.size || file.size > 8*1024*1024) { errors.push(file.name + ': el límite es 8 MB por imagen.'); continue; }
   if (references.some(r=>r.file.name===file.name && r.file.size===file.size && r.file.lastModified===file.lastModified)) continue;
   const item = {file, preview:URL.createObjectURL(file), url:null, path:null, slot:null, status:'queued', progress:0};
   references.push(item);
   startUpload(item);
  }
  picker.value='';
  hideWhatsAppActions();
  renderPreviews();
  status(errors.join(' ') || (references.some(r=>r.status==='uploading'||r.status==='queued') ? tFoto('form.fotoSubiendo','Subiendo…') : ''));
  syncBloqueoEnvio();
 });
 if (photoCheck) photoCheck.addEventListener('change', () => aplicarCasilla(true));
 if (photoChoice) photoChoice.addEventListener('change', () => {
  const yes = photoChoice.value === SI_FOTO;
  if (photoCheck && photoCheck.checked !== yes) {
   photoCheck.checked = yes;
   aplicarCasilla(true);
  }
  hideWhatsAppActions();
 });
 aplicarCasilla(false);
 window.referenciasSubiendo = referenciasSubiendo;
 window.referenciasResumen = function() {
  return {
   marcada: fotoMarcada(),
   urls: fotosListas().map(r => r.url),
   failed: fotosFallidas().length,
   pending: referenciasSubiendo()
  };
 };
 window.enviarObra = async function() {
  if (referenciasSubiendo()) {
   status(tFoto('form.fotoEsperar','Esperá a que terminen de cargar las fotos.'));
   if (typeof errorCampo === 'function') errorCampo('fotos_referencia', tFoto('form.fotoEsperar','Esperá a que terminen de cargar las fotos.'));
   return;
  }
  if (!validarObra()) return;
  const text = prepararMensajeObra(); if (!text) return;
  hideWhatsAppActions();
  const failed = fotosFallidas();
  const ok = fotosListas();
  const include = fotoMarcada();
  const message = include ? mensajeConFotos(text) : text;
  const wa = whatsappUrl(message);
  if (failed.length) {
   const files = referenceFiles();
   const sharable = canSharePhotos(files, message);
   revealWhatsApp(wa, sharable);
   const aviso = tFoto('form.fotoAvisoResumen','Si alguna foto no llegó al 100%, envialá en el chat de WhatsApp cuando se abra.');
   status(aviso);
  } else if (ok.length) {
   status('Se abrió WhatsApp con el pedido y el enlace de ' + (ok.length===1?'tu foto':'tus fotos') + ' de referencia. Revisá el mensaje antes de enviarlo.');
  } else {
   status('Revisá el mensaje en WhatsApp antes de enviarlo.');
  }
  if (!openWhatsAppSafely(wa) && !failed.length) revealWhatsApp(wa, false);
 };
 if (shareBtn) shareBtn.addEventListener('click', async () => {
  if (referenciasSubiendo() || !fotosFallidas().length) return;
  const text = prepararMensajeObra(); if (!text) return;
  const message = mensajeConFotos(text);
  const files = referenceFiles();
  if (!canSharePhotos(files, message)) {
   status('Este navegador no puede adjuntar las fotos. Abrí el chat y envialas ahí.');
   return;
  }
  try {
   await navigator.share({ files, text: message });
   status('Revisá el mensaje en WhatsApp antes de enviarlo.');
  } catch (error) {
   if (error && error.name === 'AbortError') status('No se envió. Si cancelaste, podés intentar de nuevo.');
   else status('No se pudieron compartir las fotos. Abrí el chat de WhatsApp y envialas ahí.');
  }
 });
 for(const event of ['input','change']) $('tab-cotizacion').addEventListener(event,()=>{hideWhatsAppActions();});

 window.sitioActual = data.clone(defaults.sitio);
 let seed = [...document.querySelectorAll('#mainGallery .gallery-item')].map((button, order) => ({
  id: button.dataset.galleryId, category:[...button.classList].find(c => c !== 'gallery-item'),
  url:button.querySelector('img').src, alt:button.querySelector('img').alt,
  caption:'', order, cover:button.dataset.cover==='true', hidden:false, storagePath:''
 }));
 let categories = data.clone(defaults.categorias);
 let gallery = seed;
 function direccionEstudio(sitio){
  const txt=(sitio&&sitio.textos)||{};
  let raw=(txt.direccionCurso||txt.contacto||'Las Residentas 460, Fernando de la Mora, Paraguay');
  return String(raw).replace(/📍/g,'').replace(/^Harold Lezcano\s*[·•]\s*/i,'').replace(/\.\s*$/,'').trim();
 }
 function mapsDesdeSitio(sitio){
  const address=direccionEstudio(sitio);
  let query=address;
  try{
    const u=new URL(sitio&&sitio.mapaCurso||'');
    if(/google\.com$|maps\.google\.|goo\.gl$|maps\.app\.goo\.gl/.test(u.hostname)){
      const q=u.searchParams.get('q');
      if(q) query=q;
      const place=u.pathname.match(/\/maps\/place\/([^/]+)/);
      if(place) query=decodeURIComponent(place[1].replace(/\+/g,' '));
    }
  }catch{}
  const enc=encodeURIComponent(query);
  return {address, query, embed:'https://www.google.com/maps?q='+enc+'&output=embed', dir:'https://www.google.com/maps/dir/?api=1&destination='+enc};
 }
 function aplicarMapa(sitio){
  const m=mapsDesdeSitio(sitio||window.sitioActual||window.ESTUDIO_DEFAULTS.sitio);
  for(const iframe of document.querySelectorAll('.mapa-embed')) iframe.src=m.embed;
  for(const a of document.querySelectorAll('.btn-como-llegar')){ a.href=m.dir; a.hidden=false; }
 }

 function textoSitio(key){
  if(window.EstudioI18n&&typeof EstudioI18n.textoSitio==='function') return EstudioI18n.textoSitio(key);
  const sitio=window.sitioActual||window.ESTUDIO_DEFAULTS.sitio;
  return (sitio&&sitio.textos&&sitio.textos[key])||'';
 }
 function aplicarTextosSitio(){
  const sitio=window.sitioActual||window.ESTUDIO_DEFAULTS.sitio;
  if(!sitio||!sitio.textos) return;
  for (const el of document.querySelectorAll('[data-setting]')) {
   const value=textoSitio(el.dataset.setting);if (typeof value==='string') el.textContent=value;
  }
  if($('bioText')) $('bioText').textContent=textoSitio('biografia');
  if($('bioCurso')){$('bioCurso').textContent=textoSitio('introduccionCurso');$('bioCurso').dataset.listo='1';}
  const notaSitio=document.getElementById('nota-enmarcado-sitio');
  if(notaSitio && window.NotaEnmarcado) NotaEnmarcado.pintar(notaSitio);
  const matricula=document.getElementById('curso-matricula-unica');
  if(matricula && window.preciosActuales){
   const n=window.preciosActuales.cursos.matricula.toLocaleString((window.EstudioI18n&&EstudioI18n.locale&&EstudioI18n.locale())||'es-PY');
   matricula.textContent=(window.EstudioI18n&&EstudioI18n.t)?EstudioI18n.t('curso.matriculaUnica',{n}):('(Matrícula única: '+n+' Gs.)');
  }
 }
 function applySite(config) {
  window.sitioActual=data.validateSite(config);
  const foto=document.querySelector('img.artista-foto');if(foto&&window.sitioActual.fotoArtista){foto.src=window.sitioActual.fotoArtista;foto.classList.add('artista-foto-propia');}
    const bg=document.querySelector('.page-background');
  if(bg){
   const url=window.sitioActual.fondoImagen||window.ESTUDIO_FONDO_DEFAULT;
   const op=Number.isFinite(window.sitioActual.fondoOpacidad)?window.sitioActual.fondoOpacidad:window.ESTUDIO_FONDO_OPACIDAD_DEFAULT;
   const vent=Number.isFinite(window.sitioActual.ventanasOpacidad)?window.sitioActual.ventanasOpacidad:window.ESTUDIO_VENTANAS_OPACIDAD_DEFAULT;
   const blur=Number.isFinite(window.sitioActual.fondoDesenfoque)?window.sitioActual.fondoDesenfoque:window.ESTUDIO_FONDO_DESENFOQUE_DEFAULT;
   bg.style.setProperty('--fondo-url','url("'+url.replace(/\\/g,'\\\\').replace(/"/g,'\\"')+'")');
   bg.style.setProperty('--fondo-opacidad',String(op));
   bg.style.setProperty('--fondo-desenfoque',blur+'px');
   document.documentElement.style.setProperty('--ventanas-opacidad',String(vent));
  }
  aplicarTextosSitio();
  aplicarMapa(window.sitioActual);
 }
 function applyCoursePrices() {
  for (const el of document.querySelectorAll('[data-price]')) el.textContent=preciosActuales.cursos[el.dataset.price].toLocaleString('es-PY');
  const pagPh=document.querySelector('#c_pag option[value=""]');
  if(pagPh){
   const n=preciosActuales.cursos.matricula.toLocaleString((window.EstudioI18n&&EstudioI18n.locale&&EstudioI18n.locale())||'es-PY');
   pagPh.textContent=(window.EstudioI18n&&EstudioI18n.t)?EstudioI18n.t('opt.pago.ph',{n}):('Pago de Matrícula ('+n+' Gs.)...');
  }
  aplicarTextosSitio();
 }
 if($('mapa-curso')) $('mapa-curso').addEventListener('click',()=>window.open(window.sitioActual.mapaCurso,'_blank','noopener,noreferrer'));
 function renderGallery() {
  const visible=gallery.filter(item=>!item.hidden);
  const albumGrid=$('vista-albumes');albumGrid.replaceChildren();
  const allCategories=[...categories];
  for (const item of visible) if (!allCategories.some(c=>c.id===item.category)) allCategories.push({id:item.category,name:item.category});
  for (const cat of allCategories) {
   const items=visible.filter(item=>item.category===cat.id);
   const cover=items.find(item=>item.cover)||items[0];
   const albumName=(window.EstudioI18n&&EstudioI18n.nombreDeAlbum)?EstudioI18n.nombreDeAlbum(cat):((window.EstudioI18n&&EstudioI18n.t&&EstudioI18n.t('album.'+cat.id) && EstudioI18n.t('album.'+cat.id)!=='album.'+cat.id)?EstudioI18n.t('album.'+cat.id):cat.name);
   nombresAlbum[cat.id]=albumName;
   const button=document.createElement('button');button.type='button';button.className='album-book';button.dataset.album=cat.id;
   button.addEventListener('click',()=>openAlbum(cat.id,nombresAlbum[cat.id]||cat.name));
   if (cover) { const img=document.createElement('img');img.src=cover.url;img.alt=albumName;img.className='album-cover-img';img.loading='lazy';window.EstudioRecorte?.aplicar(img,cover.edit);button.append(img); }
   else { const empty=document.createElement('div');empty.className='album-cover-img album-cover-empty';empty.setAttribute('aria-hidden','true');empty.innerHTML='<i class="fas fa-images"></i>';button.append(empty); }
   const title=document.createElement('div');title.className='album-title';title.textContent=albumName;
   const fotoPal=(window.EstudioI18n&&EstudioI18n.t)?(items.length===1?EstudioI18n.t('comun.foto'):EstudioI18n.t('comun.fotos')):(items.length===1?' foto':' fotos');
   const count=document.createElement('span');count.className='album-count';count.textContent=items.length+' '+fotoPal;button.append(title,count);albumGrid.append(button);
  }
  const main=$('mainGallery');main.replaceChildren();
  for (const item of visible) {
   const button=document.createElement('button');button.type='button';button.className='gallery-item '+item.category;button.dataset.galleryId=item.id;
   const cap=(window.EstudioI18n&&EstudioI18n.captionDe)?EstudioI18n.captionDe(item):(item.caption||'');
   const img=document.createElement('img');img.src=item.url;img.alt=cap || item.alt || 'Obra de Harold Lezcano';img.loading='lazy';window.EstudioRecorte?.aplicar(img,item.edit);button.append(img);
   if (cap) { const caption=document.createElement('span');caption.className='gallery-caption';caption.textContent=cap;button.append(caption); }
   button.addEventListener('click',()=>openModal(img.src));main.append(button);
  }
  if (window.albumActual && nombresAlbum[window.albumActual]) {
   const titulo=document.getElementById('titulo-album-abierto');
   const hojas=document.getElementById('vista-hojas');
   if (titulo && hojas && hojas.style.display==='block') titulo.textContent=nombresAlbum[window.albumActual];
  }
  const route=location.hash.split('/');
  if (route[0]==='#galeria' && route[1] && nombresAlbum[route[1]]) restaurarRuta();
 }
 window.renderGaleriaPublica=renderGallery;
 async function loadRemote() {
  // El catálogo local no depende de Firebase: también funciona sin conexión al SDK.
  try {
   const response = await fetch('./galeria-ig.json');
   if (!response.ok) throw Error('Catálogo no disponible');
   const items = await response.json();
   if (!Array.isArray(items)) throw Error('Catálogo inválido');
   seed = data.mergeGallery(seed, items);
  } catch { /* Si falla la descarga, conservar las 152 fotos originales. */ }
  gallery = seed;
  renderGallery();
  try {
   const api=await firebase();
   await Promise.allSettled([
    api.readConfig('precios').then(config=>{if(config) aplicarPrecios(data.validatePrices(config));applyCoursePrices();}),
    api.readConfig('sitio').then(config=>{if(config) applySite(config);}),
    api.readConfig('categorias').then(config=>{if(config) categories=data.validateCategories(config.items);}),
    api.readConfig('guias').then(config=>{if(config){window.guiasActual=data.validateGuias(config);if(window.CotizadorVisual)CotizadorVisual.refreshAll();}}),
    api.readGallery().then(items=>{gallery=data.mergeGallery(seed,items);})
   ]);
   renderGallery();
  } catch { /* El HTML original y los precios de respaldo permanecen disponibles. */ }
 }
 window.aplicarTextosSitio=aplicarTextosSitio;window.textoSitio=textoSitio;
 applyCoursePrices();
 loadRemote();
})();
