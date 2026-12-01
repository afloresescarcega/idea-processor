const audioUrlRegistry = new Map<string, string>();

export function setVoiceAudioUrl(blobId: string, url: string): void {
  const prev = audioUrlRegistry.get(blobId);
  if (prev) URL.revokeObjectURL(prev);
  audioUrlRegistry.set(blobId, url);
}

export function getVoiceAudioUrl(blobId: string): string | undefined {
  return audioUrlRegistry.get(blobId);
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string };
  }>;
}

export interface VoiceSessionHandle {
  stop: () => void;
  usingSpeechApi: boolean;
}

export async function startVoiceCapture(options: {
  blobId: string;
  onTranscriptUpdate: (transcript: string, durationSec: number) => void;
  onFinish: (finalTranscript: string, durationSec: number, audioUrl?: string) => void;
  onStatusNotice?: (msg: string) => void;
}): Promise<VoiceSessionHandle> {
  const startedAt = Date.now();
  let latestTranscript = '';
  let stopped = false;

  const getElapsed = () => Math.max(1, Math.round((Date.now() - startedAt) / 1000));

  const timer = window.setInterval(() => {
    if (!stopped) {
      options.onTranscriptUpdate(latestTranscript, getElapsed());
    }
  }, 500);

  let mediaRecorder: MediaRecorder | null = null;
  let mediaStream: MediaStream | null = null;
  const chunks: Blob[] = [];

  if (navigator.mediaDevices?.getUserMedia) {
    try {
      mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (typeof MediaRecorder !== 'undefined') {
        mediaRecorder = new MediaRecorder(mediaStream);
        mediaRecorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) chunks.push(ev.data);
        };
        mediaRecorder.start();
      }
    } catch {
      options.onStatusNotice?.(
        'Microphone unavailable—voice blob inserted at cursor so you can type or paste raw speech notes in the side card.'
      );
    }
  }

  const SpeechCtor =
    (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike }).SpeechRecognition ??
    (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionLike })
      .webkitSpeechRecognition;

  let recognition: SpeechRecognitionLike | null = null;
  if (SpeechCtor) {
    try {
      recognition = new SpeechCtor();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = navigator.language || 'en-US';
      recognition.onresult = (event) => {
        const parts: string[] = [];
        for (let i = 0; i < event.results.length; i++) {
          parts.push(event.results[i][0].transcript);
        }
        latestTranscript = parts.join(' ').replace(/\s+/g, ' ').trim();
        options.onTranscriptUpdate(latestTranscript, getElapsed());
      };
      recognition.onerror = () => {
        // Keep graceful fallback; author can still refine in side card
      };
      recognition.start();
    } catch {
      recognition = null;
    }
  }

  const stop = () => {
    if (stopped) return;
    stopped = true;
    window.clearInterval(timer);

    try {
      recognition?.stop();
    } catch {
      // ignore
    }

    const finalize = (audioUrl?: string) => {
      if (audioUrl) setVoiceAudioUrl(options.blobId, audioUrl);
      mediaStream?.getTracks().forEach((t) => t.stop());
      options.onFinish(latestTranscript, getElapsed(), audioUrl);
    };

    if (mediaRecorder && mediaRecorder.state !== 'inactive') {
      mediaRecorder.onstop = () => {
        const audioBlob = chunks.length > 0 ? new Blob(chunks, { type: 'audio/webm' }) : null;
        const url = audioBlob ? URL.createObjectURL(audioBlob) : undefined;
        finalize(url);
      };
      mediaRecorder.stop();
    } else {
      finalize(undefined);
    }
  };

  return {
    stop,
    usingSpeechApi: Boolean(recognition),
  };
}
