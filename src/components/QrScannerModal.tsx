import React, { useEffect, useRef, useState } from 'react';
import { Camera, Search, QrCode, AlertTriangle } from 'lucide-react';
import { Modal, inputCls, btnPrimary, btnSecondary, ErrorBanner } from './ui';
import { api } from '../api';

export interface QrResolvedPayload {
  entity_type: 'asset' | 'checklist_template' | 'round';
  entity: Record<string, unknown>;
}

export function QrScannerModal({
  open,
  onClose,
  onResolved,
}: {
  open: boolean;
  onClose: () => void;
  onResolved: (result: QrResolvedPayload) => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [manualCode, setManualCode] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraNote, setCameraNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    if (!open) {
      stopCamera();
      setError(null);
      setManualCode('');
      setCameraNote(null);
    }
    return () => stopCamera();
  }, [open]);

  const resolveCode = async (code: string) => {
    const clean = code.trim();
    if (!clean) return;
    setLoading(true);
    setError(null);
    try {
      const result = await api.get<QrResolvedPayload>(`/api/qr/resolve/${encodeURIComponent(clean)}`);
      stopCamera();
      onResolved(result);
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to resolve QR code');
    } finally {
      setLoading(false);
    }
  };

  const startCamera = async () => {
    setError(null);
    setCameraNote(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraNote('Camera API is unavailable in this browser. Enter or paste the QR code manually below.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);

      const BarcodeDetectorCtor = (window as unknown as { BarcodeDetector?: any }).BarcodeDetector;
      if (!BarcodeDetectorCtor) {
        setCameraNote('Live auto-decode is unsupported in this browser; please enter the printed QR tag code below.');
        return;
      }
      const detector = new BarcodeDetectorCtor({ formats: ['qr_code'] });
      const tick = async () => {
        if (!streamRef.current || !videoRef.current) return;
        try {
          const codes = await detector.detect(videoRef.current);
          if (codes && codes.length > 0 && codes[0].rawValue) {
            await resolveCode(codes[0].rawValue);
            return;
          }
        } catch {
          // continue scanning
        }
        if (streamRef.current) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    } catch {
      setCameraNote('Camera permission denied or no camera available. Enter the QR code manually below.');
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="QR Scanner & Tag Lookup" maxWidth="max-w-md">
      <ErrorBanner message={error} onDismiss={() => setError(null)} />

      <div className="space-y-4">
        <div className="rounded-2xl overflow-hidden bg-slate-950 border border-slate-800 relative aspect-video flex items-center justify-center">
          <video ref={videoRef} className={`w-full h-full object-cover ${cameraActive ? '' : 'hidden'}`} muted playsInline />
          {!cameraActive && (
            <div className="text-center p-4 text-slate-400">
              <QrCode className="w-10 h-10 mx-auto mb-2 text-sky-400" />
              <p className="text-xs">Start camera to scan any Asset, Checklist, or Round QR code</p>
              <button type="button" onClick={startCamera} className={`${btnPrimary} mt-3`}>
                <Camera className="w-4 h-4" /> Enable Camera
              </button>
            </div>
          )}
        </div>

        {cameraNote && (
          <div className="flex items-start gap-2 text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 rounded-xl p-3">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{cameraNote}</span>
          </div>
        )}

        <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
            Manual QR Token / Asset Code
          </label>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              resolveCode(manualCode);
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder="e.g. AST-1A2B3C or CHK-..."
              className={inputCls}
            />
            <button type="submit" disabled={loading || !manualCode.trim()} className={btnPrimary}>
              <Search className="w-4 h-4" /> Go
            </button>
          </form>
        </div>

        <div className="flex justify-end">
          <button type="button" onClick={onClose} className={btnSecondary}>
            Close
          </button>
        </div>
      </div>
    </Modal>
  );
}
