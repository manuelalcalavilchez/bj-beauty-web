export const readImage = (file: File | undefined, onLoad: (dataUrl: string) => void, maxSize = 512) => {
  if (!file) return;
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
    alert('Usa una imagen PNG, JPG o WebP.');
    return;
  }
  if (file.size > 5000000) {
    alert('La imagen original no debe superar 5 MB.');
    return;
  }
  const reader = new FileReader();
  reader.onerror = () => alert('No se pudo leer la imagen. Prueba con otro archivo.');
  reader.onload = () => {
    if (typeof reader.result !== 'string') return;
    const image = document.createElement("img");
    image.onerror = () => alert('El archivo no contiene una imagen válida.');
    image.onload = () => {
      const scale = Math.min(1, maxSize / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const context = canvas.getContext('2d');
      if (!context) { alert('No se pudo procesar la imagen en este dispositivo.'); return; }
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const webp = canvas.toDataURL('image/webp', 0.82);
      const data = webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/png');
      if (data.length > 2000000) { alert('La foto pesa demasiado. Prueba con otra más pequeña.'); return; }
      onLoad(data);
    };
    image.src = reader.result;
  };
  reader.readAsDataURL(file);
};
