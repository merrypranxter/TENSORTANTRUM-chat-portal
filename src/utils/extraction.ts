import { ExtractedFeatures } from '../types';

/**
 * Extracts top 5 dominant colors from an image.
 */
export async function extractImageFeatures(file: File): Promise<ExtractedFeatures['image']> {
  return new Promise((resolve) => {
    const img = new Image();
    img.src = URL.createObjectURL(file);
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) return resolve(undefined);

      canvas.width = 100;
      canvas.height = (img.height / img.width) * 100;
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      const colors: Record<string, number> = {};

      for (let i = 0; i < imageData.length; i += 40) { // Sample every 10 pixels
        const r = imageData[i];
        const g = imageData[i + 1];
        const b = imageData[i + 2];
        const hex = `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
        colors[hex] = (colors[hex] || 0) + 1;
      }

      const palette = Object.entries(colors)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([hex]) => hex);

      resolve({
        width: img.width,
        height: img.height,
        aspectRatio: (img.width / img.height).toFixed(2),
        brightness: 0.5, // Placeholder
        palette,
      });
    };
  });
}

/**
 * Approximate BPM and loudness from audio.
 */
export async function extractAudioFeatures(file: File): Promise<ExtractedFeatures['audio']> {
  const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
  const arrayBuffer = await file.arrayBuffer();
  const audioBuffer = await audioCtx.decodeAudioData(arrayBuffer);
  
  // Very rough BPM estimation (peak detection)
  const data = audioBuffer.getChannelData(0);
  let peaks = 0;
  const threshold = 0.8;
  for (let i = 0; i < data.length; i++) {
    if (data[i] > threshold) {
      peaks++;
      i += 10000; // Skip a bit
    }
  }
  const durationMin = audioBuffer.duration / 60;
  const bpm = Math.round(peaks / durationMin) || 120;

  return {
    bpm,
    loudness: -14, // Placeholder
    energy: 0.7, // Placeholder
  };
}

/**
 * Extract keyframes from video.
 */
export async function extractVideoFeatures(file: File): Promise<ExtractedFeatures['video']> {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    const url = URL.createObjectURL(file);
    video.src = url;
    video.muted = true;
    video.playsInline = true;
    video.load();

    const timeout = setTimeout(() => {
      video.src = "";
      URL.revokeObjectURL(url);
      resolve(undefined);
    }, 10000); // 10s timeout

    video.onerror = () => {
      clearTimeout(timeout);
      URL.revokeObjectURL(url);
      resolve(undefined);
    };

    video.onloadedmetadata = async () => {
      try {
        const keyframes: string[] = [];
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          clearTimeout(timeout);
          URL.revokeObjectURL(url);
          return resolve(undefined);
        }

        const duration = video.duration;
        const count = 4;
        
        for (let i = 1; i <= count; i++) {
          video.currentTime = (duration / (count + 1)) * i;
          await new Promise(r => video.onseeked = r);
          canvas.width = 160;
          canvas.height = (video.videoHeight / video.videoWidth) * 160;
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          keyframes.push(canvas.toDataURL('image/jpeg', 0.7));
        }

        clearTimeout(timeout);
        URL.revokeObjectURL(url);
        resolve({
          keyframes,
          keyframeCount: keyframes.length,
        });
      } catch (err) {
        clearTimeout(timeout);
        URL.revokeObjectURL(url);
        resolve(undefined);
      }
    };
  });
}

/**
 * Basic PDF stats.
 */
export async function extractDocumentFeatures(file: File): Promise<ExtractedFeatures['document']> {
  const text = await file.text();
  return {
    pageCount: 1, // Need pdf.js for real count
    charCount: text.length,
    tokenEstimate: Math.ceil(text.length / 4),
  };
}
