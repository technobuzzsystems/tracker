export type ScanPurpose = 'login' | 'in' | 'out' | 'supervisor' | 'enroll' | 'ess-in' | 'ess-out' | 'kiosk' | 'bulk';
export interface LiveProof { id: string; frames: string[] }
export interface LiveCapture { descriptor: number[]; photoDataUrl: string; proof: LiveProof }
export const scanPrompts = {
  start: 'Opening camera',
  front: '🙂 Look straight • समोर बघा',
  blink: '👀 Blink slowly • डोळे मिचकावा',
  left: '← Turn a little • डावीकडे वळा',
  right: '→ Turn a little • उजवीकडे वळा',
  one: 'Only one face • एकच चेहरा',
  center: 'Face inside the oval • चेहरा वर्तुळात ठेवा',
  closer: 'Move closer • जवळ या',
  checking: 'Checking • तपासत आहोत'
};
export type ScanStep = keyof typeof scanPrompts;

export function readPose(result: any, step: ScanStep): { prompt: ScanStep; ready: boolean } {
  const wait = (prompt: ScanStep) => ({ prompt, ready: false });
  if (result.faceLandmarks?.length > 1) return wait('one');
  const pts = result.faceLandmarks?.[0];
  if (!pts?.[263] || pts.some((p: {x: number; y: number}) => p.x < .015 || p.x > .985 || p.y < .015 || p.y > .985)) return wait('center');
  const width = pts[263].x - pts[33].x;
  if (width < .075) return wait('closer');
  const yaw = (pts[1].x - pts[33].x) / width - .5;
  const scores = result.faceBlendshapes?.[0]?.categories;
  const blink = (side: string) => scores?.find((c: {categoryName: string}) => c.categoryName === 'eyeBlink' + side)?.score;
  const l = blink('Left'), r = blink('Right');
  if (![yaw, l, r].every(Number.isFinite)) return wait('center');
  // Smooth field-friendly thresholds aligned with backend app.py so valid scans pass smoothly in low light
  const ready = (step === 'front' && Math.abs(yaw) <= .17 && Math.max(l, r) <= .30)
    || (step === 'blink' && Math.abs(yaw) <= .21 && Math.min(l, r) >= .36)
    || (step === 'left' && yaw <= -.17) || (step === 'right' && yaw >= .17);
  return { prompt: step, ready };
}
