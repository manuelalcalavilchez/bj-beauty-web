import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TREATMENT_PHOTOS, treatmentPhotoId, validTreatmentPhoto } from '../website.js';

test('los servicios existentes muestran una foto sin reescribir el catálogo', () => {
  for (const [icon, category] of [['brows', 'cejas'], ['manicure', 'manicura'], ['pedicure', 'pedicura']]) {
    assert.equal(treatmentPhotoId(icon), category);
    assert.equal(treatmentPhotoId('', category), category);
  }
  assert.equal(treatmentPhotoId('sparkles', 'diseno_personalizado'), 'esmaltes');
  assert.equal(treatmentPhotoId('photo:cejas', 'manicura'), 'cejas');
  assert.equal(treatmentPhotoId('photo:desconocido', 'manicura'), 'manicura');
  assert.equal(treatmentPhotoId('photo:../../etc', 'desconocido'), 'esmaltes');
});

test('cada opción de Staff corresponde a una foto WebP local', () => {
  assert.equal(TREATMENT_PHOTOS.length, 4);
  for (const { id } of TREATMENT_PHOTOS) {
    assert.ok(validTreatmentPhoto('photo:' + id));
    const file = readFileSync(new URL('../public/tratamientos/' + id + '.webp', import.meta.url));
    assert.equal(file.toString('ascii', 0, 4), 'RIFF');
    assert.equal(file.toString('ascii', 8, 12), 'WEBP');
  }
});

test('el selector admite restaurar la categoría o subir una imagen y rechaza enlaces y formatos no admitidos', () => {
  assert.ok(validTreatmentPhoto(''));
  for (const mime of ['webp', 'jpeg', 'png']) assert.ok(validTreatmentPhoto('data:image/' + mime + ';base64,QUJD'));
  for (const bad of [false, null, {}, 'photo:otra', 'https://example.test/a.jpg', 'data:image/svg+xml;base64,QUJD', 'data:image/webp;base64,' + 'A'.repeat(2000000)]) {
    assert.equal(validTreatmentPhoto(bad), false);
  }
});
