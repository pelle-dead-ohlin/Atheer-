const LONGEST = 1600; // pixels, enough to read small print

/**
 * A photo as a small JPEG, in base64. It is drawn anew, so what a camera saves along with it, such as the place,
 * stays on the device. Throws if this browser can't open it.
 */
export async function shrink(file: Blob): Promise<string> {
  const photo = await createImageBitmap(file);
  const scale = Math.min(1, LONGEST / Math.max(photo.width, photo.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(photo.width * scale);
  canvas.height = Math.round(photo.height * scale);
  const draw = canvas.getContext('2d')!;
  draw.fillStyle = '#fff'; // behind a picture that is partly see-through
  draw.fillRect(0, 0, canvas.width, canvas.height);
  draw.drawImage(photo, 0, 0, canvas.width, canvas.height);
  photo.close();
  return canvas.toDataURL('image/jpeg', 0.85).split(',')[1];
}
