const BASE_VIDEO: MediaTrackConstraints = { width: { ideal: 1280 }, height: { ideal: 720 } };

/**
 * Opens the booth webcam. A chosen device is tried first; if it is unplugged or
 * fails, falls back to the default front camera so the booth keeps working.
 */
export const openBoothWebcam = async (deviceId?: string | null): Promise<MediaStream> => {
  if (deviceId) {
    try {
      return await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { ...BASE_VIDEO, deviceId: { exact: deviceId } },
      });
    } catch {
      // fall through to automatic selection
    }
  }
  return navigator.mediaDevices.getUserMedia({ audio: false, video: { ...BASE_VIDEO, facingMode: 'user' } });
};
