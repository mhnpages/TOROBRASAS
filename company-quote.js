'use strict';

(() => {
  const form = document.getElementById('companyForm');
  const amount = new Intl.NumberFormat('es-HN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const formatAmount = value => `L ${amount.format(value)}`;
  const width = 1020;
  const height = 1320;
  const exportSettings = {
    pdf: { scale: 2.5, quality: 0.87 },
    jpg: { scale: 2, quality: 0.86 }
  };
  const margin = 64;
  const gold = '#986117';
  const dark = '#27231e';
  const options = [
    { input: form.querySelector('#extraDessert'), label: 'Rosquilla en miel', unit: 'por persona', price: 80, priceId: 'dessertPrice' },
    { input: form.querySelector('#extraWine'), label: 'Botella de vino', unit: 'por botella', price: 600, priceId: 'winePrice' }
  ].filter(option => option.input);

  function readExtras() {
    const lines = [];
    let subtotal = 0;
    for (const { input, label, price } of options) {
      const quantity = input.value === '' ? 0 : input.valueAsNumber;
      const total = quantity * price;
      if (!input.validity.valid || !Number.isSafeInteger(total) || !Number.isSafeInteger(subtotal + total)) return null;
      if (quantity > 0) lines.push({ label, quantity, price, total });
      subtotal += total;
    }
    return { lines, subtotal };
  }

  const extrasSubtotal = form.querySelector('#extrasSubtotal');
  function updateExtrasSubtotal() {
    const extras = readExtras();
    if (extrasSubtotal) extrasSubtotal.value = extras ? formatAmount(extras.subtotal) : 'Revisa las cantidades';
  }

  for (const { input, unit, price, priceId } of options) {
    document.getElementById(priceId).textContent = `· ${formatAmount(price)} ${unit}`;
    input.addEventListener('input', updateExtrasSubtotal);
  }
  form.addEventListener('reset', () => queueMicrotask(updateExtrasSubtotal));

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = reject;
      image.src = src;
    });
  }

  function cover(ctx, image, x, y, w, h) {
    const scale = Math.max(w / image.width, h / image.height);
    const sw = w / scale;
    const sh = h / scale;
    ctx.drawImage(image, (image.width - sw) / 2, (image.height - sh) / 2, sw, sh, x, y, w, h);
  }

  async function buildImage(company, rtn, extras, { scale, quality }) {
    const quote = quoteDetails();
    const total = quote.total === null ? null : quote.total + extras.subtotal;
    if (total !== null && !Number.isSafeInteger(total)) throw new Error('El total supera el importe admitido.');
    const space = selectedSpace();
    const event = eventName();
    const date = formatDate(state.date);
    const time = state.time;
    const adults = state.adults;
    const children = state.children;
    const duration = durationInfo().label;
    const source = document.createElement('template');
    source.innerHTML = quote.special ? '' : policiesHTML();
    const conditions = Array.from(source.content.querySelectorAll('li, p'), el => el.textContent);
    const summary = quote.special ? null : resultDetails();
    const [logo, photo] = await Promise.all([
      loadImage('assets/logo.jpg'),
      space ? loadImage(space.img) : null
    ]);

    const canvas = document.createElement('canvas');
    canvas.width = width * scale;
    canvas.height = height * scale;
    const ctx = canvas.getContext('2d', { alpha: false });
    ctx.scale(scale, scale);
    ctx.imageSmoothingQuality = 'high';
    const text = (value, x, y, size, weight = 400, color = dark) => {
      ctx.font = `${weight} ${size}px Arial, sans-serif`;
      ctx.fillStyle = color;
      ctx.fillText(value, x, y);
    };
    function block(value, x, y, maxWidth, size, weight = 400, color = dark) {
      ctx.font = `${weight} ${size}px Arial, sans-serif`;
      let line = '';
      const step = Math.ceil(size * 1.25);
      const flush = () => {
        text(line, x, y, size, weight, color);
        y += step;
        line = '';
      };
      for (const word of value.split(/\s+/)) {
        if (line && ctx.measureText(`${line} ${word}`).width > maxWidth) flush();
        if (ctx.measureText(word).width <= maxWidth) {
          line += line ? ` ${word}` : word;
          continue;
        }
        for (const character of word) {
          if (ctx.measureText(line + character).width > maxWidth) flush();
          line += character;
        }
      }
      if (line) flush();
      return y;
    }

    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = dark; ctx.fillRect(0, 0, width, 154);
    ctx.fillStyle = '#d9a34e'; ctx.fillRect(0, 154, width, 4);
    const logoHeight = 100;
    const logoWidth = Math.min(106, logo.width * logoHeight / logo.height);
    const logoDrawHeight = logoWidth * logo.height / logo.width;
    ctx.drawImage(logo, margin, (154 - logoDrawHeight) / 2, logoWidth, logoDrawHeight);
    const headerX = margin + logoWidth + 27;
    text('TORO BRASAS Y CARBÓN', headerX, 54, 22, 700, '#f2be66');
    text('Cotización empresarial', headerX, 110, 43, 700, '#fff');

    const bodyWidth = width - 2 * margin;
    const nameSize = company.length > 72 ? 27 : 34;
    let y = block(company, margin, 209, bodyWidth, nameSize, 700);
    text(`RTN ${rtn}`, margin, y + 2, 21, 400, '#61584c');
    y += 42;
    text(`${event} · ${date}`, margin, y, 20, 700);
    text(`${time} · ${duration}   |   ${adults} adultos · ${children} niños`, margin, y + 29, 20);
    y += 49;

    ctx.fillStyle = '#f5efe4'; ctx.fillRect(margin, y, bodyWidth, 90);
    text(quote.special ? 'TOTAL' : 'TOTAL ESTIMADO', margin + 20, y + 32, 17, 700, gold);
    text(total === null ? 'Por confirmar' : formatAmount(total), margin + 20, y + 72, 37, 700);
    if (!quote.special) text(`Anticipo ${formatAmount(1000)}`, 640, y + 52, 22, 700);
    y += 126;

    const columnsGap = 38;
    const columnWidth = (bodyWidth - columnsGap) / 2;
    const right = margin + columnWidth + columnsGap;
    let menuY = block(quote.title, margin, y, columnWidth, 23, 700, gold) + 2;
    for (const item of quote.lines) menuY = block(item, margin, menuY, columnWidth, 18) + 3;
    if (summary) {
      menuY += 7;
      menuY = block(`Incluye: ${summary.included.join('; ')}.`, margin, menuY, columnWidth, 17) + 6;
      menuY = block(`No incluye: ${summary.excluded.join('; ')}.`, margin, menuY, columnWidth, 17);
    }
    let spaceY = block(space?.name || 'Espacio por confirmar', right, y, columnWidth, 23, 700, gold);
    if (photo) {
      cover(ctx, photo, right, spaceY, columnWidth, 206);
      spaceY += 227;
      spaceY = block('Foto de referencia · Espacio sujeto a disponibilidad.', right, spaceY, columnWidth, 16, 400, '#61584c');
    }
    if (extras.lines.length) {
      spaceY = block('Opciones adicionales', right, spaceY + 13, columnWidth, 19, 700, gold);
      for (const item of extras.lines) {
        spaceY = block(`${item.quantity} × ${item.label} a ${formatAmount(item.price)} = ${formatAmount(item.total)}`, right, spaceY, columnWidth, 17) + 2;
      }
      spaceY = block(`Subtotal de adicionales ${formatAmount(extras.subtotal)}`, right, spaceY + 3, columnWidth, 17, 700);
      if (quote.total !== null) spaceY = block(`Subtotal del menú ${formatAmount(quote.total)}`, right, spaceY, columnWidth, 17);
    }
    y = Math.max(menuY, spaceY) + 28;

    if (conditions.length) {
      text('CONDICIONES DE RESERVA', margin, y, 19, 700, gold);
      y += 28;
      for (const item of conditions) {
        text('•', margin, y, 16, 700, gold);
        y = block(item, margin + 17, y, bodyWidth - 17, 17) + 3;
      }
    }
    text('Disponibilidad y precio final sujetos a confirmación de Administración.', margin, 1247, 16, 400, '#61584c');
    ctx.fillStyle = '#e7dbc7'; ctx.fillRect(margin, 1261, bodyWidth, 2);
    text(`TORO BRASAS Y CARBÓN  ·  Reservas +${WHATSAPP.slice(0, 3)} ${WHATSAPP.slice(3, 7)}-${WHATSAPP.slice(7)}`, margin, 1291, 18, 700);
    return new Promise((resolve, reject) => {
      canvas.toBlob(blob => {
        if (blob) resolve({ blob, pixelWidth: canvas.width, pixelHeight: canvas.height });
        else reject(new Error('No se pudo generar la imagen.'));
      }, 'image/jpeg', quality);
    });
  }

  // Embed the compressed quote image on a single Letter page without external libraries.
  function buildPdf({ blob, pixelWidth, pixelHeight }) {
    const encoder = new TextEncoder();
    const parts = [];
    const offsets = [0];
    let length = 0;
    function append(value) {
      const bytes = typeof value === 'string' ? encoder.encode(value) : value;
      parts.push(bytes);
      length += bytes instanceof Blob ? bytes.size : bytes.byteLength;
    }
    function object(number, content, binary) {
      offsets[number] = length;
      append(`${number} 0 obj\n${content}`);
      if (binary) {
        append('\nstream\n'); append(binary); append('\nendstream');
      }
      append('\nendobj\n');
    }
    append('%PDF-1.4\n');
    append(new Uint8Array([37, 226, 227, 207, 211, 10]));
    object(1, '<< /Type /Catalog /Pages 2 0 R >>');
    object(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
    object(3, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /XObject << /Quote 4 0 R >> >> /Contents 5 0 R >>');
    object(4, `<< /Type /XObject /Subtype /Image /Width ${pixelWidth} /Height ${pixelHeight} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${blob.size} >>`, blob);
    const commands = 'q\n612 0 0 792 0 0 cm\n/Quote Do\nQ\n';
    object(5, `<< /Length ${commands.length} >>`, encoder.encode(commands));
    const xref = length;
    append('xref\n0 6\n0000000000 65535 f \n');
    for (const offset of offsets.slice(1)) append(`${String(offset).padStart(10, '0')} 00000 n \n`);
    append(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    return new Blob(parts, { type: 'application/pdf' });
  }

  function download(file) {
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = file.name;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const company = document.getElementById('companyName').value.trim();
    const rtn = document.getElementById('companyRtn').value.trim();
    if (!company || !rtn) {
      showToast('Escribe el nombre de la empresa y el RTN.');
      return;
    }
    const extras = readExtras();
    if (!extras) {
      showToast('Revisa las cantidades de los adicionales.');
      return;
    }
    const format = event.submitter?.value === 'jpg' ? 'jpg' : 'pdf';
    const image = format === 'jpg';
    const buttons = [...form.querySelectorAll('button')];
    buttons.forEach(button => { button.disabled = true; });
    try {
      const jpeg = await buildImage(company, rtn, extras, exportSettings[format]);
      const stem = 'Cotizacion-Toro-Brasas';
      const blob = image ? jpeg.blob : buildPdf(jpeg);
      const file = new File([blob], `${stem}.${format}`, { type: blob.type });
      if (image && navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: 'Cotización Toro Brasas' });
          return;
        } catch (error) {
          if (error.name === 'AbortError') return;
        }
      }
      download(file);
      showToast(image ? 'Imagen descargada. Puedes adjuntarla en WhatsApp.' : 'PDF descargado.');
    } catch {
      showToast('No pudimos generar el archivo. Intenta de nuevo.');
    } finally {
      buttons.forEach(button => { button.disabled = false; });
    }
  });
})();
