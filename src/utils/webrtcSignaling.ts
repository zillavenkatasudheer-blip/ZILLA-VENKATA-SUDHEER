import {
  collection,
  doc,
  addDoc,
  setDoc,
  onSnapshot,
  getDoc,
  runTransaction,
  Unsubscribe,
} from 'firebase/firestore';
import { db } from '../firebase';

export type CallType = 'voice' | 'video';
export type CallStatus = 'ringing' | 'accepted' | 'rejected' | 'ended' | 'missed';
export type PeerConnectionPhase =
  | 'idle'
  | 'requesting_media'
  | 'ringing'
  | 'connecting'
  | 'connected'
  | 'disconnected'
  | 'failed'
  | 'ended';

export const CALL_RING_TIMEOUT_MS = 60_000;
export const CALL_STALE_GRACE_MS = 5_000;
const ICE_DISCONNECT_GRACE_MS = 5_000;

export interface CallDocument {
  id: string;
  groupId: string;
  type: CallType;
  callerUid: string;
  callerName: string;
  callerRollNumber: string;
  callerBranch: string;
  calleeUid?: string;
  calleeName?: string;
  status: CallStatus;
  rejectedBy?: string[];
  offer?: { type: RTCSdpType; sdp: string };
  answer?: { type: RTCSdpType; sdp: string };
  createdAt: string;
  createdAtMs?: number;
  expiresAt?: string;
  acceptedAt?: string;
  endedAt?: string;
}

export interface IceServerFetchResult {
  iceServers: RTCIceServer[];
  turnConfigured: boolean;
  turnMode: 'ephemeral-hmac' | 'static-env' | 'none';
  message: string;
}

export interface ActiveCallSession {
  callId: string;
  groupId: string;
  type: CallType;
  pc: RTCPeerConnection;
  localStream: MediaStream;
  unsubscribers: Unsubscribe[];
  endedByRemote: boolean;
  terminated: boolean;
  ringTimeoutId: ReturnType<typeof setTimeout> | null;
  disconnectGraceTimer: ReturnType<typeof setTimeout> | null;
  iceRestartAttempted: boolean;
  facingMode: 'user' | 'environment';
  turnConfigured: boolean;
}

export const DEFAULT_STUN_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
];

export function isRestrictedPreviewIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function isCallStale(
  call: Pick<CallDocument, 'createdAt' | 'createdAtMs' | 'expiresAt'>,
  nowMs: number = Date.now()
): boolean {
  if (call.expiresAt) {
    const expMs = Date.parse(call.expiresAt);
    if (!Number.isNaN(expMs) && nowMs > expMs + CALL_STALE_GRACE_MS) {
      return true;
    }
  }
  const createdMs =
    typeof call.createdAtMs === 'number' && Number.isFinite(call.createdAtMs)
      ? call.createdAtMs
      : Date.parse(call.createdAt || '');
  if (!Number.isNaN(createdMs) && nowMs - createdMs > CALL_RING_TIMEOUT_MS + CALL_STALE_GRACE_MS) {
    return true;
  }
  return false;
}

export async function fetchIceServers(idToken?: string): Promise<IceServerFetchResult> {
  const fallback: IceServerFetchResult = {
    iceServers: [...DEFAULT_STUN_SERVERS],
    turnConfigured: false,
    turnMode: 'none',
    message:
      'TURN server is not configured. Calls currently use Google STUN servers only and may fail across different networks or strict firewalls.',
  };

  if (!idToken || typeof fetch === 'undefined') {
    return fallback;
  }

  try {
    const response = await fetch('/api/webrtc/ice-servers', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
      cache: 'no-store',
    });

    if (!response.ok) {
      return fallback;
    }

    const data = await response.json();
    if (!Array.isArray(data?.iceServers) || data.iceServers.length === 0) {
      return fallback;
    }

    return {
      iceServers: data.iceServers as RTCIceServer[],
      turnConfigured: Boolean(data.turnConfigured),
      turnMode:
        data.turnMode === 'ephemeral-hmac' || data.turnMode === 'static-env'
          ? data.turnMode
          : 'none',
      message: typeof data.message === 'string' ? data.message : fallback.message,
    };
  } catch {
    return fallback;
  }
}

export function diagnoseMediaError(err: any, type: CallType): string {
  const name = err?.name || '';
  const inIframe = isRestrictedPreviewIframe();

  if (name === 'PreviewIframeBlockedError') {
    return `Cannot start ${type} call inside the embedded preview iframe: browser Permissions Policy blocks ${
      type === 'video' ? 'camera and microphone' : 'microphone'
    } access here. Open ZILLA CAMPUS in a normal HTTPS browser tab to test live calls.`;
  }

  if (typeof window !== 'undefined' && !window.isSecureContext) {
    return 'WebRTC calling requires a secure HTTPS connection.';
  }

  if (name === 'WebRTCUnsupportedError') {
    return 'Your browser does not support WebRTC (RTCPeerConnection). Please use a modern Chrome, Edge, Safari, or Firefox browser.';
  }

  if (typeof navigator === 'undefined' || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    return inIframe
      ? 'This embedded preview blocks browser mediaDevices access. Open ZILLA CAMPUS in a normal HTTPS browser tab to use calling.'
      : 'Your browser does not support navigator.mediaDevices.getUserMedia.';
  }

  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    if (inIframe) {
      return `Cannot start ${type} call: The embedded preview iframe policy blocked ${
        type === 'video' ? 'camera/microphone' : 'microphone'
      } permissions. Open ZILLA CAMPUS in a normal HTTPS browser tab.`;
    }
    return type === 'video'
      ? 'Camera and microphone permission was denied. Please allow access in your browser site settings and try again.'
      : 'Microphone permission was denied. Please allow microphone access in your browser site settings and try again.';
  }

  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return type === 'video'
      ? 'No camera or microphone hardware was found on this device.'
      : 'No microphone hardware was found on this device.';
  }

  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return `Your ${
      type === 'video' ? 'camera or microphone' : 'microphone'
    } is currently in use by another application.`;
  }

  if (err?.message) {
    return err.message;
  }

  return `Unable to start ${type} call: Media access failed.`;
}

async function requestMediaStream(
  type: CallType,
  facingMode: 'user' | 'environment' = 'user'
): Promise<MediaStream> {
  // Detect restricted AI Studio preview iframe BEFORE invoking getUserMedia
  // to avoid repeated NotAllowedError permission requests.
  if (isRestrictedPreviewIframe()) {
    throw {
      name: 'PreviewIframeBlockedError',
      message: 'Embedded preview iframe blocks microphone/camera access.',
    };
  }

  if (typeof RTCPeerConnection === 'undefined') {
    throw {
      name: 'WebRTCUnsupportedError',
      message: 'RTCPeerConnection is not supported in this browser.',
    };
  }

  if (typeof navigator === 'undefined' || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    throw { name: 'NotSupportedError', message: 'MediaDevices API unavailable.' };
  }

  return navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    video:
      type === 'video'
        ? { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode }
        : false,
  });
}

function createPeerConnection(params: {
  iceServers: RTCIceServer[];
  localStream: MediaStream;
  onRemoteStream: (stream: MediaStream) => void;
  onPhaseChange: (phase: PeerConnectionPhase) => void;
  getSession: () => ActiveCallSession | null;
}): RTCPeerConnection {
  if (typeof RTCPeerConnection === 'undefined') {
    throw {
      name: 'WebRTCUnsupportedError',
      message: 'RTCPeerConnection is not supported in this browser.',
    };
  }

  const pc = new RTCPeerConnection({ iceServers: params.iceServers });

  params.localStream.getTracks().forEach((track) => {
    pc.addTrack(track, params.localStream);
  });

  // Maintain track list and emit a fresh MediaStream instance on every track
  // update so React state always detects audio + video track additions.
  const remoteTracks: MediaStreamTrack[] = [];
  const emitFreshRemoteStream = () => {
    const activeTracks = remoteTracks.filter((t) => t.readyState !== 'ended');
    params.onRemoteStream(new MediaStream(activeTracks));
  };

  pc.ontrack = (event) => {
    const incomingTracks =
      event.streams && event.streams[0] && event.streams[0].getTracks().length > 0
        ? event.streams[0].getTracks()
        : event.track
        ? [event.track]
        : [];

    let changed = false;
    incomingTracks.forEach((track) => {
      if (!remoteTracks.some((existing) => existing.id === track.id)) {
        remoteTracks.push(track);
        changed = true;
        track.onunmute = () => {
          emitFreshRemoteStream();
        };
      }
    });

    if (changed || incomingTracks.length > 0) {
      emitFreshRemoteStream();
    }
  };

  let lastEmittedPhase: PeerConnectionPhase | null = null;
  const emitPhase = (phase: PeerConnectionPhase) => {
    const session = params.getSession();
    if (session?.terminated && phase !== 'ended') return;
    if (lastEmittedPhase !== phase) {
      lastEmittedPhase = phase;
      params.onPhaseChange(phase);
    }
  };

  const clearDisconnectTimer = () => {
    const session = params.getSession();
    if (session?.disconnectGraceTimer) {
      clearTimeout(session.disconnectGraceTimer);
      session.disconnectGraceTimer = null;
    }
  };

  const handleTransientDisconnect = () => {
    const session = params.getSession();
    if (!session || session.terminated) return;
    emitPhase('disconnected');

    if (session.disconnectGraceTimer) return;
    session.disconnectGraceTimer = setTimeout(() => {
      session.disconnectGraceTimer = null;
      if (session.terminated || pc.signalingState === 'closed') return;

      const stillDisconnected =
        pc.iceConnectionState === 'disconnected' || pc.connectionState === 'disconnected';
      if (stillDisconnected && !session.iceRestartAttempted) {
        session.iceRestartAttempted = true;
        try {
          if (typeof pc.restartIce === 'function') {
            pc.restartIce();
          }
        } catch (err) {
          console.warn('ICE restart attempt failed:', err);
        }
      }
    }, ICE_DISCONNECT_GRACE_MS);
  };

  pc.onconnectionstatechange = () => {
    switch (pc.connectionState) {
      case 'connecting':
        clearDisconnectTimer();
        emitPhase('connecting');
        break;
      case 'connected':
        clearDisconnectTimer();
        emitPhase('connected');
        break;
      case 'disconnected':
        handleTransientDisconnect();
        break;
      case 'failed':
        clearDisconnectTimer();
        emitPhase('failed');
        break;
      case 'closed':
        clearDisconnectTimer();
        emitPhase('ended');
        break;
    }
  };

  // Monitor ICE connection state as well (essential for Safari/WebKit where
  // iceConnectionState often updates ahead of or instead of connectionState).
  pc.oniceconnectionstatechange = () => {
    switch (pc.iceConnectionState) {
      case 'checking':
        if (lastEmittedPhase !== 'connected') {
          emitPhase('connecting');
        }
        break;
      case 'connected':
      case 'completed':
        clearDisconnectTimer();
        emitPhase('connected');
        break;
      case 'disconnected':
        handleTransientDisconnect();
        break;
      case 'failed':
        clearDisconnectTimer();
        emitPhase('failed');
        break;
      case 'closed':
        clearDisconnectTimer();
        emitPhase('ended');
        break;
    }
  };

  return pc;
}

export async function startOutgoingCall(params: {
  groupId: string;
  type: CallType;
  callerUid: string;
  callerName: string;
  callerRollNumber: string;
  callerBranch: string;
  idToken?: string;
  iceServers?: RTCIceServer[];
  turnConfigured?: boolean;
  ringTimeoutMs?: number;
  onRemoteStream: (stream: MediaStream) => void;
  onPhaseChange: (phase: PeerConnectionPhase) => void;
  onRemoteEnded: (reason: 'rejected' | 'ended' | 'missed') => void;
  onCalleeJoined?: (calleeName: string) => void;
  onSignalingError?: (message: string) => void;
}): Promise<ActiveCallSession> {
  params.onPhaseChange('requesting_media');
  const localStream = await requestMediaStream(params.type, 'user');

  let iceServers = params.iceServers;
  let turnConfigured = Boolean(params.turnConfigured);
  if (!iceServers) {
    const iceResult = await fetchIceServers(params.idToken);
    iceServers = iceResult.iceServers;
    turnConfigured = iceResult.turnConfigured;
  }

  let sessionRef: ActiveCallSession | null = null;
  let pc: RTCPeerConnection;
  try {
    pc = createPeerConnection({
      iceServers,
      localStream,
      onRemoteStream: params.onRemoteStream,
      onPhaseChange: params.onPhaseChange,
      getSession: () => sessionRef,
    });
  } catch (err) {
    localStream.getTracks().forEach((t) => t.stop());
    throw err;
  }

  const callsCollection = collection(db, 'groups', params.groupId, 'calls');
  const callDocRef = doc(callsCollection);
  const offerCandidatesCol = collection(callDocRef, 'offerCandidates');
  const answerCandidatesCol = collection(callDocRef, 'answerCandidates');

  const unsubscribers: Unsubscribe[] = [];
  const pendingIceCandidates: RTCIceCandidateInit[] = [];
  let isApplyingRemoteAnswer = false;
  let remoteDescriptionApplied = false;

  const session: ActiveCallSession = {
    callId: callDocRef.id,
    groupId: params.groupId,
    type: params.type,
    pc,
    localStream,
    unsubscribers,
    endedByRemote: false,
    terminated: false,
    ringTimeoutId: null,
    disconnectGraceTimer: null,
    iceRestartAttempted: false,
    facingMode: 'user',
    turnConfigured,
  };
  sessionRef = session;

  // Buffer local offer ICE candidates until call document is created
  let callDocCreated = false;
  const bufferedLocalCandidates: RTCIceCandidateInit[] = [];

  const flushLocalCandidates = () => {
    while (bufferedLocalCandidates.length > 0 && !session.terminated) {
      const candidate = bufferedLocalCandidates.shift();
      if (candidate) {
        addDoc(offerCandidatesCol, candidate).catch((err) =>
          console.warn('Failed to write offer ICE candidate:', err)
        );
      }
    }
  };

  pc.onicecandidate = (event) => {
    if (!event.candidate || session.terminated) return;
    const json = event.candidate.toJSON();
    if (!callDocCreated) {
      bufferedLocalCandidates.push(json);
    } else {
      addDoc(offerCandidatesCol, json).catch((err) =>
        console.warn('Failed to write offer ICE candidate:', err)
      );
    }
  };

  try {
    const offerDescription = await pc.createOffer();
    await pc.setLocalDescription(offerDescription);

    const nowMs = Date.now();
    const timeoutMs = params.ringTimeoutMs ?? CALL_RING_TIMEOUT_MS;
    await setDoc(callDocRef, {
      groupId: params.groupId,
      type: params.type,
      callerUid: params.callerUid,
      callerName: params.callerName,
      callerRollNumber: params.callerRollNumber,
      callerBranch: params.callerBranch,
      status: 'ringing',
      rejectedBy: [],
      offer: {
        type: offerDescription.type,
        sdp: offerDescription.sdp || '',
      },
      createdAt: new Date(nowMs).toISOString(),
      createdAtMs: nowMs,
      expiresAt: new Date(nowMs + timeoutMs).toISOString(),
    });

    callDocCreated = true;
    flushLocalCandidates();
    params.onPhaseChange('ringing');

    // Automatic unanswered call timeout (default 60s)
    session.ringTimeoutId = setTimeout(async () => {
      session.ringTimeoutId = null;
      if (session.terminated || remoteDescriptionApplied || isApplyingRemoteAnswer) return;

      try {
        let markedMissed = false;
        await runTransaction(db, async (tx) => {
          const snap = await tx.get(callDocRef);
          const data = snap.data() as Omit<CallDocument, 'id'> | undefined;
          if (snap.exists() && data?.status === 'ringing') {
            tx.update(callDocRef, {
              status: 'missed',
              endedAt: new Date().toISOString(),
            });
            markedMissed = true;
          }
        });
        if (markedMissed && !session.terminated) {
          session.endedByRemote = true;
          params.onRemoteEnded('missed');
        }
      } catch (err) {
        console.warn('Failed to mark unanswered call as missed:', err);
        if (!session.terminated) {
          params.onRemoteEnded('missed');
        }
      }
    }, timeoutMs);

    const unsubCall = onSnapshot(
      callDocRef,
      async (snapshot) => {
        if (session.terminated) return;
        const data = snapshot.data() as Omit<CallDocument, 'id'> | undefined;
        if (!data) return;

        if (data.calleeName) {
          params.onCalleeJoined?.(data.calleeName);
        }

        if (data.status === 'rejected' || data.status === 'ended' || data.status === 'missed') {
          if (session.ringTimeoutId) {
            clearTimeout(session.ringTimeoutId);
            session.ringTimeoutId = null;
          }
          session.endedByRemote = true;
          params.onRemoteEnded(data.status);
          return;
        }

        if (
          data.answer &&
          !isApplyingRemoteAnswer &&
          !remoteDescriptionApplied &&
          pc.signalingState !== 'closed'
        ) {
          isApplyingRemoteAnswer = true;
          if (session.ringTimeoutId) {
            clearTimeout(session.ringTimeoutId);
            session.ringTimeoutId = null;
          }
          try {
            params.onPhaseChange('connecting');
            // CRITICAL: Await setRemoteDescription BEFORE marking remoteDescriptionApplied = true
            // so buffered answer ICE candidates never race with setRemoteDescription.
            await pc.setRemoteDescription(new RTCSessionDescription(data.answer));
            remoteDescriptionApplied = true;

            while (
              pendingIceCandidates.length > 0 &&
              !session.terminated &&
              (pc.signalingState as RTCSignalingState) !== 'closed'
            ) {
              const c = pendingIceCandidates.shift();
              if (c) {
                try {
                  await pc.addIceCandidate(new RTCIceCandidate(c));
                } catch (iceErr) {
                  console.warn('Error flushing buffered answer ICE candidate:', iceErr);
                }
              }
            }
          } catch (err: any) {
            isApplyingRemoteAnswer = false;
            console.warn('Error applying remote answer:', err);
            params.onSignalingError?.(
              `Failed to apply remote WebRTC answer: ${err?.message || 'Unknown error'}`
            );
          }
        }
      },
      (err) => {
        console.warn('Call status listener error:', err);
        params.onSignalingError?.(`Firestore call signaling error: ${err.message}`);
      }
    );
    unsubscribers.push(unsubCall);

    const unsubAnswerCandidates = onSnapshot(
      answerCandidatesCol,
      (snapshot) => {
        if (session.terminated) return;
        snapshot.docChanges().forEach(async (change) => {
          if (change.type === 'added') {
            const candidateData = change.doc.data() as RTCIceCandidateInit;
            if (remoteDescriptionApplied && !session.terminated && pc.signalingState !== 'closed') {
              try {
                await pc.addIceCandidate(new RTCIceCandidate(candidateData));
              } catch (err) {
                console.warn('Error adding answer ICE candidate:', err);
              }
            } else {
              pendingIceCandidates.push(candidateData);
            }
          }
        });
      },
      (err) => {
        console.warn('Answer ICE candidate listener error:', err);
        params.onSignalingError?.(`ICE candidate sync error: ${err.message}`);
      }
    );
    unsubscribers.push(unsubAnswerCandidates);

    return session;
  } catch (err) {
    await terminateCallSession(session);
    throw err;
  }
}

export async function acceptIncomingCall(params: {
  call: CallDocument;
  calleeUid: string;
  calleeName: string;
  idToken?: string;
  iceServers?: RTCIceServer[];
  turnConfigured?: boolean;
  onRemoteStream: (stream: MediaStream) => void;
  onPhaseChange: (phase: PeerConnectionPhase) => void;
  onRemoteEnded: (reason: 'rejected' | 'ended' | 'missed') => void;
  onSignalingError?: (message: string) => void;
}): Promise<ActiveCallSession> {
  const callDocRef = doc(db, 'groups', params.call.groupId, 'calls', params.call.id);

  // Fast pre-check before requesting camera/microphone permission
  const preSnap = await getDoc(callDocRef);
  const preData = preSnap.data() as Omit<CallDocument, 'id'> | undefined;
  if (
    !preSnap.exists() ||
    !preData ||
    !preData.offer ||
    preData.status !== 'ringing' ||
    preData.calleeUid ||
    isCallStale(preData)
  ) {
    throw new Error('This call has already been answered or is no longer active.');
  }

  params.onPhaseChange('requesting_media');
  const localStream = await requestMediaStream(params.call.type, 'user');

  let iceServers = params.iceServers;
  let turnConfigured = Boolean(params.turnConfigured);
  if (!iceServers) {
    const iceResult = await fetchIceServers(params.idToken);
    iceServers = iceResult.iceServers;
    turnConfigured = iceResult.turnConfigured;
  }

  let sessionRef: ActiveCallSession | null = null;
  let pc: RTCPeerConnection;
  try {
    pc = createPeerConnection({
      iceServers,
      localStream,
      onRemoteStream: params.onRemoteStream,
      onPhaseChange: params.onPhaseChange,
      getSession: () => sessionRef,
    });
  } catch (err) {
    localStream.getTracks().forEach((t) => t.stop());
    throw err;
  }

  const offerCandidatesCol = collection(callDocRef, 'offerCandidates');
  const answerCandidatesCol = collection(callDocRef, 'answerCandidates');

  const unsubscribers: Unsubscribe[] = [];
  const pendingOfferCandidates: RTCIceCandidateInit[] = [];
  let remoteOfferApplied = false;

  const session: ActiveCallSession = {
    callId: params.call.id,
    groupId: params.call.groupId,
    type: params.call.type,
    pc,
    localStream,
    unsubscribers,
    endedByRemote: false,
    terminated: false,
    ringTimeoutId: null,
    disconnectGraceTimer: null,
    iceRestartAttempted: false,
    facingMode: 'user',
    turnConfigured,
  };
  sessionRef = session;

  // Buffer local answer candidates until Firestore acceptance transaction succeeds
  let acceptedInFirestore = false;
  const bufferedAnswerCandidates: RTCIceCandidateInit[] = [];

  pc.onicecandidate = (event) => {
    if (!event.candidate || session.terminated) return;
    const json = event.candidate.toJSON();
    if (!acceptedInFirestore) {
      bufferedAnswerCandidates.push(json);
    } else {
      addDoc(answerCandidatesCol, json).catch((err) =>
        console.warn('Failed to write answer ICE candidate:', err)
      );
    }
  };

  try {
    params.onPhaseChange('connecting');
    await pc.setRemoteDescription(new RTCSessionDescription(preData.offer));
    remoteOfferApplied = true;

    const answerDescription = await pc.createAnswer();
    await pc.setLocalDescription(answerDescription);

    // Atomic Firestore transaction prevents duplicate call acceptance by two group members
    await runTransaction(db, async (tx) => {
      const latestSnap = await tx.get(callDocRef);
      const latestData = latestSnap.data() as Omit<CallDocument, 'id'> | undefined;

      if (!latestSnap.exists() || !latestData) {
        throw new Error('This call is no longer active.');
      }
      if (latestData.status !== 'ringing' || latestData.calleeUid) {
        throw new Error('Another group member already answered or ended this call.');
      }
      if (isCallStale(latestData)) {
        throw new Error('This call expired before it could be answered.');
      }

      tx.update(callDocRef, {
        answer: {
          type: answerDescription.type,
          sdp: answerDescription.sdp || '',
        },
        calleeUid: params.calleeUid,
        calleeName: params.calleeName,
        status: 'accepted',
        acceptedAt: new Date().toISOString(),
      });
    });

    acceptedInFirestore = true;
    while (bufferedAnswerCandidates.length > 0 && !session.terminated) {
      const candidate = bufferedAnswerCandidates.shift();
      if (candidate) {
        addDoc(answerCandidatesCol, candidate).catch((err) =>
          console.warn('Failed to write answer ICE candidate:', err)
        );
      }
    }

    const unsubOfferCandidates = onSnapshot(
      offerCandidatesCol,
      (snapshot) => {
        if (session.terminated) return;
        snapshot.docChanges().forEach(async (change) => {
          if (change.type === 'added') {
            const candidateData = change.doc.data() as RTCIceCandidateInit;
            if (remoteOfferApplied && !session.terminated && pc.signalingState !== 'closed') {
              try {
                await pc.addIceCandidate(new RTCIceCandidate(candidateData));
              } catch (err) {
                console.warn('Error adding offer ICE candidate:', err);
              }
            } else {
              pendingOfferCandidates.push(candidateData);
            }
          }
        });
      },
      (err) => {
        console.warn('Offer ICE candidate listener error:', err);
        params.onSignalingError?.(`ICE candidate sync error: ${err.message}`);
      }
    );
    unsubscribers.push(unsubOfferCandidates);

    const unsubCall = onSnapshot(
      callDocRef,
      (snapshot) => {
        if (session.terminated) return;
        const data = snapshot.data() as Omit<CallDocument, 'id'> | undefined;
        if (data && (data.status === 'ended' || data.status === 'rejected' || data.status === 'missed')) {
          session.endedByRemote = true;
          params.onRemoteEnded(data.status);
        }
      },
      (err) => {
        console.warn('Callee call status listener error:', err);
        params.onSignalingError?.(`Firestore call signaling error: ${err.message}`);
      }
    );
    unsubscribers.push(unsubCall);

    return session;
  } catch (err) {
    // Do NOT overwrite Firestore call status if we failed to claim the call
    session.endedByRemote = true;
    await terminateCallSession(session);
    throw err;
  }
}

export async function rejectIncomingCall(
  groupId: string,
  callId: string,
  rejectorUid: string,
  groupMemberCount: number
): Promise<'dismissed_locally' | 'rejected_for_all'> {
  const callDocRef = doc(db, 'groups', groupId, 'calls', callId);
  let outcome: 'dismissed_locally' | 'rejected_for_all' = 'dismissed_locally';

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(callDocRef);
    const data = snap.data() as Omit<CallDocument, 'id'> | undefined;
    if (!snap.exists() || !data || data.status !== 'ringing') {
      outcome = 'dismissed_locally';
      return;
    }

    const existingRejected = Array.isArray(data.rejectedBy) ? data.rejectedBy : [];
    const nextRejected = existingRejected.includes(rejectorUid)
      ? existingRejected
      : [...existingRejected, rejectorUid];

    // Only reject the call for everyone if this is a 2-person group or all other members declined
    const otherMembersCount = Math.max(1, groupMemberCount - 1);
    if (groupMemberCount <= 2 || nextRejected.length >= otherMembersCount) {
      tx.update(callDocRef, {
        rejectedBy: nextRejected,
        status: 'rejected',
        endedAt: new Date().toISOString(),
      });
      outcome = 'rejected_for_all';
    } else {
      tx.update(callDocRef, {
        rejectedBy: nextRejected,
      });
      outcome = 'dismissed_locally';
    }
  });

  return outcome;
}

export async function switchCallCamera(
  session: ActiveCallSession
): Promise<{ nextStream: MediaStream; facingMode: 'user' | 'environment' }> {
  if (session.terminated || session.type !== 'video') {
    throw new Error('Camera switching is only available during an active video call.');
  }
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    throw new Error('Camera switching is not supported in this browser.');
  }

  const nextFacing: 'user' | 'environment' =
    session.facingMode === 'user' ? 'environment' : 'user';

  const newVideoStream = await navigator.mediaDevices.getUserMedia({
    video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: { ideal: nextFacing } },
    audio: false,
  });

  const newVideoTrack = newVideoStream.getVideoTracks()[0];
  if (!newVideoTrack) {
    throw new Error('Could not access alternate camera.');
  }

  const sender = session.pc.getSenders().find((s) => s.track && s.track.kind === 'video');
  if (sender && typeof sender.replaceTrack === 'function') {
    await sender.replaceTrack(newVideoTrack);
  }

  // Stop old video tracks and assemble a fresh local MediaStream reference
  const preservedAudioTracks = session.localStream.getAudioTracks();
  session.localStream.getVideoTracks().forEach((oldTrack) => {
    try {
      oldTrack.stop();
    } catch {
      // Ignore
    }
  });

  const nextStream = new MediaStream([...preservedAudioTracks, newVideoTrack]);
  session.localStream = nextStream;
  session.facingMode = nextFacing;
  return { nextStream, facingMode: nextFacing };
}

export async function terminateCallSession(session: ActiveCallSession | null): Promise<void> {
  if (!session || session.terminated) return;
  // Mark terminated synchronously FIRST so concurrent calls are idempotent no-ops
  session.terminated = true;

  if (session.ringTimeoutId) {
    clearTimeout(session.ringTimeoutId);
    session.ringTimeoutId = null;
  }
  if (session.disconnectGraceTimer) {
    clearTimeout(session.disconnectGraceTimer);
    session.disconnectGraceTimer = null;
  }

  session.unsubscribers.forEach((unsub) => {
    try {
      unsub();
    } catch {
      // Ignore cleanup errors
    }
  });
  session.unsubscribers.length = 0;

  session.localStream.getTracks().forEach((track) => {
    try {
      track.stop();
    } catch {
      // Ignore cleanup errors
    }
  });

  try {
    session.pc.onicecandidate = null;
    session.pc.ontrack = null;
    session.pc.onconnectionstatechange = null;
    session.pc.oniceconnectionstatechange = null;
    if (session.pc.signalingState !== 'closed') {
      session.pc.close();
    }
  } catch {
    // Ignore cleanup errors
  }

  if (!session.endedByRemote) {
    try {
      const callDocRef = doc(db, 'groups', session.groupId, 'calls', session.callId);
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(callDocRef);
        const data = snap.data() as Omit<CallDocument, 'id'> | undefined;
        if (snap.exists() && (data?.status === 'ringing' || data?.status === 'accepted')) {
          tx.update(callDocRef, {
            status: 'ended',
            endedAt: new Date().toISOString(),
          });
        }
      });
    } catch (err) {
      console.warn('Failed to mark call ended in Firestore:', err);
    }
  }
}
