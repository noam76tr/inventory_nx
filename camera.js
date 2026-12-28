/* Camera du telephone comme lecteur de codes-barres : window.InventoryCamera.
   Lecteur du navigateur s'il existe (Android), sinon zxing.min.js (iPhone), charge seulement a la premiere utilisation. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const tr = text => window.InventoryI18n ? InventoryI18n.t(text) : text;
  const EVERY = 150, AGAIN = 1500; // Un code doit quitter l'image pendant 1,5 s avant d'etre compte de nouveau.
  const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'code_93', 'itf', 'codabar', 'qr_code', 'data_matrix'];
  let reader = null, stream = null, session = 0;

  const isPhone = () => navigator.maxTouchPoints > 0 && matchMedia('(pointer: coarse)').matches;
  function load(src) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = src; script.onload = resolve; script.onerror = () => reject(new Error(src));
      document.head.append(script);
    });
  }
  // Reponse : fonction qui lit l'image de la video et rend le code, ou ''.
  async function makeReader() {
    if (window.BarcodeDetector) {
      const known = await BarcodeDetector.getSupportedFormats().catch(() => []);
      if (known.includes('ean_13') && known.includes('code_128')) {
        const detector = new BarcodeDetector({ formats: FORMATS.filter(format => known.includes(format)) });
        return async video => (await detector.detect(video))[0]?.rawValue || '';
      }
    }
    if (!window.ZXing) await load('zxing.min.js');
    const { BarcodeFormat: F, DecodeHintType, MultiFormatReader, BinaryBitmap, HybridBinarizer, HTMLCanvasElementLuminanceSource } = ZXing;
    const hints = new Map([[DecodeHintType.POSSIBLE_FORMATS, [F.EAN_13, F.EAN_8, F.UPC_A, F.UPC_E, F.CODE_128, F.CODE_39, F.CODE_93, F.ITF, F.CODABAR, F.QR_CODE, F.DATA_MATRIX]], [DecodeHintType.TRY_HARDER, true]]);
    const decoder = new MultiFormatReader(), canvas = document.createElement('canvas');
    decoder.setHints(hints);
    return async video => {
      const scale = Math.min(1, 1000 / video.videoWidth);
      canvas.width = Math.round(video.videoWidth * scale); canvas.height = Math.round(video.videoHeight * scale);
      canvas.getContext('2d', { willReadFrequently: true }).drawImage(video, 0, 0, canvas.width, canvas.height);
      try { return decoder.decodeWithState(new BinaryBitmap(new HybridBinarizer(new HTMLCanvasElementLuminanceSource(canvas)))).getText(); }
      catch { return ''; } // Aucun code dans cette image.
    };
  }
  function stop() {
    session++;
    stream?.getTracks().forEach(track => track.stop());
    stream = null; $('cameraVideo').srcObject = null;
  }
  const say = message => { $('cameraMessage').textContent = message; };
  const REFUSED = { NotAllowedError: 'Accès à la caméra refusé. Autorisez-la dans les réglages du navigateur.', NotFoundError: 'Aucune caméra trouvée.', NotReadableError: 'La caméra est déjà utilisée par une autre application.' };

  // onCode(code) rend { message, more } ; more : continuer a scanner.
  async function open(onCode) {
    const dialog = $('cameraDialog'), video = $('cameraVideo');
    stop();
    const mine = session;
    say(tr('Ouverture de la caméra…'));
    if (!dialog.open) dialog.showModal();
    if (!navigator.mediaDevices?.getUserMedia) { say(tr('La caméra demande une adresse HTTPS.')); return; }
    try {
      const opened = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } });
      if (mine !== session) { opened.getTracks().forEach(track => track.stop()); return; } // Fermee entre-temps.
      stream = opened; video.srcObject = stream;
      await video.play();
      reader ||= await makeReader();
    } catch (error) {
      if (mine !== session) return;
      console.warn('Camera :', error);
      stop(); say(tr(REFUSED[error.name] || 'La caméra n’a pas pu être ouverte.'));
      return;
    }
    say(tr('Placez le code-barres dans le cadre.'));
    let previous = '', accepted = '', seen = 0;
    while (mine === session) {
      let code = '';
      if (video.readyState >= 2 && video.videoWidth) code = String(await reader(video).catch(() => '')).trim();
      if (mine !== session) return;
      const now = performance.now();
      if (code && code === accepted && now - seen < AGAIN) seen = now;
      else if (code && code === previous) { // Lu deux fois de suite : pas une erreur de lecture.
        accepted = code; seen = now;
        navigator.vibrate?.(80);
        const { message, more } = onCode(code);
        if (!more) { shut(); return; }
        say(`${code} : ${message}`);
      }
      previous = code;
      await new Promise(done => setTimeout(done, EVERY));
    }
  }
  $('cameraDialog').addEventListener('close', stop);
  const shut = () => { stop(); $('cameraDialog').close(); };
  $('cameraClose').addEventListener('click', shut);
  document.addEventListener('visibilitychange', () => { if (document.hidden && $('cameraDialog').open) shut(); });
  window.InventoryCamera = { isPhone, open };
})();
