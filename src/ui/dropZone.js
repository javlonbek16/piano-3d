// Butun oynaga MIDI drag & drop (TZ F6). Fayl faqat lokal o'qiladi — hech qayerga yuborilmaydi.
// Brauzer tashlangan faylni ochib (navigatsiya) yubormasligi uchun dragover/drop doim preventDefault.
const hasFiles = (e) => Array.from(e.dataTransfer?.types ?? []).includes('Files');

export function attachDropZone({ onFile }) {
  const overlay = document.createElement('div');
  overlay.className = 'drop-overlay';
  overlay.textContent = '.mid / .midi faylni shu yerga tashlang';
  overlay.hidden = true;
  document.body.append(overlay);

  let depth = 0; // ichki elementlar orasida dragenter/dragleave juft keladi
  const hide = () => {
    depth = 0;
    overlay.hidden = true;
  };
  window.addEventListener('dragenter', (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    depth++;
    overlay.hidden = false;
  });
  window.addEventListener('dragover', (e) => {
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = hasFiles(e) ? 'copy' : 'none';
  });
  window.addEventListener('dragleave', (e) => {
    if (!hasFiles(e)) return;
    depth = Math.max(0, depth - 1);
    if (!depth) overlay.hidden = true;
  });
  window.addEventListener('drop', (e) => {
    e.preventDefault();
    const files = hasFiles(e);
    hide();
    if (files) onFile(e.dataTransfer.files[0] ?? null);
  });
}
