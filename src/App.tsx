import React, { useState, useEffect, useRef } from 'react';
import { 
  Users, 
  PlusCircle, 
  LogIn, 
  BookOpen, 
  MessageSquare, 
  CheckSquare, 
  Sparkles, 
  Hash, 
  Lock, 
  Globe, 
  ArrowRight, 
  Search, 
  Copy, 
  Check, 
  Send, 
  BookMarked, 
  Bot, 
  X, 
  ChevronRight, 
  Sparkle,
  GraduationCap,
  Shield,
  Clock,
  UserPlus,
  Share2,
  CheckCircle2,
  Smile,
  Paperclip,
  Image as ImageIcon,
  FileText,
  CheckCheck,
  Info,
  Phone,
  Video,
  MoreVertical,
  Calendar,
  Bell,
  MapPin,
  UserCheck,
  AlertCircle,
  HelpCircle,
  XCircle,
  Mic,
  MicOff,
  VideoOff,
  Volume2,
  VolumeX,
  PhoneOff,
  RefreshCw,
  Radio,
  History,
  ShieldCheck,
  User,
  Settings,
  Eye,
  EyeOff,
  Layers,
  Book,
  Code2,
  Trash2,
  MessageCircle,
  Upload,
  Brain,
  LogOut,
  Download,
  FileSpreadsheet,
  Pin,
  Star,
  ThumbsUp,
  BarChart2,
  Maximize2,
  RotateCw,
  ZoomIn,
  ZoomOut,
  Edit2,
  CornerUpLeft,
  Share,
  ShieldAlert,
  Volume1,
  Mail,
  Key,
  Sun,
  Moon,
  Monitor,
  Volume,
  HardDrive,
  PhoneIncoming,
  PhoneCall,
  Loader2,
  Play,
  Pause
} from 'lucide-react';
import { db, auth } from './firebase';
import firebaseConfig from '../firebase-applet-config.json';
import {
  DEFAULT_SOUND_PREFERENCES,
  NotificationToneStyle,
  SoundPreferences,
  playNotificationSound,
  playTouchSound,
  startIncomingRingtone,
  stopIncomingRingtone,
} from './utils/soundEngine';
import {
  SUPPORTED_DOCUMENT_ACCEPT,
  formatFileSize,
  uploadFileToStorage,
} from './utils/storage';
import {
  ActiveCallSession,
  CallDocument,
  CallType,
  IceServerFetchResult,
  PeerConnectionPhase,
  acceptIncomingCall,
  diagnoseMediaError,
  fetchIceServers,
  isCallStale,
  isRestrictedPreviewIframe,
  rejectIncomingCall,
  startOutgoingCall,
  switchCallCamera,
  terminateCallSession,
} from './utils/webrtcSignaling';
import { 
  onAuthStateChanged, 
  createUserWithEmailAndPassword, 
  signInWithEmailAndPassword, 
  sendPasswordResetEmail, 
  signOut,
  User as FirebaseUser 
} from 'firebase/auth';
import { 
  collection, 
  doc, 
  addDoc, 
  setDoc, 
  updateDoc, 
  deleteDoc, 
  getDocs, 
  getDoc, 
  query, 
  where, 
  limit,
  arrayUnion,
  onSnapshot
} from 'firebase/firestore';
import {
  canDeleteChatMessage,
  canEditChatMessage,
  formatAudioDuration,
  getMessageReadReceiptInfo,
  getUnreadIncomingMessageIds,
  pickSupportedAudioMimeType,
  sortMessagesChronologically,
} from './utils/chatHelpers';

const BRANCH_OPTIONS = [
  'CSE(AI)',
  'CSE(DS)',
  'CSE(AIML)',
  'CSE',
  'ECE',
  'EEE',
  'CIVIL',
  'MECH'
];

interface PollOption {
  id: string;
  text: string;
  votes: string[];
}

interface Poll {
  id: string;
  question: string;
  options: PollOption[];
  createdBy: string;
  createdAt: string;
  isMultipleChoice: boolean;
  isClosed: boolean;
}

interface Message {
  id: string;
  sender: string;
  senderUid?: string;
  text: string;
  timestamp: string;
  createdAtMs?: number;
  type?: 'text' | 'image' | 'document' | 'audio' | 'poll';
  mediaUrl?: string;
  fileName?: string;
  reactions?: Record<string, string[]>;
  replyTo?: { id: string; sender: string; text: string };
  isStarred?: boolean;
  isPinned?: boolean;
  isEdited?: boolean;
  isForwarded?: boolean;
  readBy?: string[];
  poll?: Poll;
  audioDuration?: string;
}

interface AssignmentFile {
  id: string;
  title: string;
  subject: string;
  description: string;
  fileName: string;
  fileType: string;
  uploader: string;
  uploaderUid?: string;
  date: string;
  fileUrl: string;
  fileSize?: number;
  mimeType?: string;
  storagePath?: string;
}

interface AssignmentDeadline {
  id: string;
  title: string;
  subject: string;
  dueDate: string;
  status: 'pending' | 'completed' | 'overdue';
}

interface UserProfile {
  fullName: string;
  rollNumber: string;
  branch: string;
  collegeName: string;
  bio: string;
  avatarUrl: string;
  status: 'online' | 'offline' | 'busy';
  lastSeen: string;
  uid?: string;
  docId?: string;
}

type ThemeMode = 'dark' | 'light' | 'system';

interface PrivacySettings {
  showOnlineStatus: boolean;
  showLastSeen: boolean;
  showRollNumber: boolean;
  allowIncomingCalls: boolean;
  readReceipts: boolean;
}

const DEFAULT_PRIVACY_SETTINGS: PrivacySettings = {
  showOnlineStatus: true,
  showLastSeen: true,
  showRollNumber: true,
  allowIncomingCalls: true,
  readReceipts: true,
};

interface NotificationItem {
  id: string;
  title: string;
  description: string;
  time: string;
  read: boolean;
  type: 'message' | 'poll' | 'call' | 'assignment' | 'deadline' | 'timetable';
}

interface StudyGroup {
  id: string;
  name: string;
  branch: string;
  host: string;
  hostUid: string;
  joinCode: string;
  membersCount: number;
  members: string[];
  createdAt: string;
  messages: Message[];
  timetablePhotoUrl: string;
  timetableUploader: string;
  timetableDate: string;
  files: AssignmentFile[];
  deadlines: AssignmentDeadline[];
  profiles: Record<string, UserProfile>;
  callHistory: { id: string; type: 'voice' | 'video'; direction: 'incoming' | 'outgoing' | 'missed'; callerName: string; timestamp: string; duration: string }[];
  notifications: NotificationItem[];
  isMuted?: boolean;
}

const QUICK_EMOJIS = ['👍', '❤️', '🔥', '😂', '💡', '✨', '🚀', '👏', '🎯', '📚'];

export default function App() {
  // Auth navigation state: 'splash' | 'welcome' | 'login' | 'signup' | 'forgot' | 'group_setup' | 'app'
  const [authScreen, setAuthScreen] = useState<'splash' | 'welcome' | 'login' | 'signup' | 'forgot' | 'group_setup' | 'app'>('splash');
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);

  // Form states for login / signup
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authConfirmPassword, setAuthConfirmPassword] = useState('');
  const [authFullName, setAuthFullName] = useState('');
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  const [activeGroupId, setActiveGroupId] = useState<string | null>(() => {
    return localStorage.getItem('zilla_active_group_id') || null;
  });

  const [currentGroup, setCurrentGroup] = useState<StudyGroup | null>(null);
  const [loadingGroup, setLoadingGroup] = useState(false);

  const [userName, setUserName] = useState(() => localStorage.getItem('zilla_user_name') || 'Alex Rivers');
  const [userRollNumber, setUserRollNumber] = useState(() => localStorage.getItem('zilla_user_roll') || '22BCSE01');
  const [userBranch, setUserBranch] = useState(() => localStorage.getItem('zilla_user_branch') || 'CSE(AI)');

  // Welcome screen mode inside group_setup: 'choice' | 'create' | 'join'
  const [groupSetupMode, setGroupSetupMode] = useState<'choice' | 'create' | 'join'>('choice');

  // Create Form inputs
  const [createFullName, setCreateFullName] = useState('');
  const [createRollNumber, setCreateRollNumber] = useState('');
  const [createBranch, setCreateBranch] = useState('CSE(AI)');
  const [createGroupName, setCreateGroupName] = useState('');

  // Join Form inputs
  const [joinFullName, setJoinFullName] = useState('');
  const [joinRollNumber, setJoinRollNumber] = useState('');
  const [joinBranch, setJoinBranch] = useState('CSE(AI)');
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [joinError, setJoinError] = useState('');

  // Navigation state
  const [bottomNavTab, setBottomNavTab] = useState<'home' | 'chats' | 'timetable'>('home');
  const [chatsSubTab, setChatsSubTab] = useState<'group' | 'voice' | 'video'>('group');
  const [timetableSubView, setTimetableSubView] = useState<'photo' | 'files' | 'deadlines'>('photo');

  // Toasts & Modals
  const [successToast, setSuccessToast] = useState<string | null>(null);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showMembersModal, setShowMembersModal] = useState(false);
  const [showNotificationsModal, setShowNotificationsModal] = useState(false);
  const [showCreatePollModal, setShowCreatePollModal] = useState(false);
  const [showUploadFileModal, setShowUploadFileModal] = useState(false);
  const [fullScreenImage, setFullScreenImage] = useState<string | null>(null);
  const [imageZoomLevel, setImageZoomLevel] = useState(1);
  const [imageRotation, setImageRotation] = useState(0);

  // Advanced Chat states
  const [chatInput, setChatInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showAttachmentMenu, setShowAttachmentMenu] = useState(false);
  const [replyingTo, setReplyingTo] = useState<Message | null>(null);
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [sendingMessage, setSendingMessage] = useState(false);
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editingMessageText, setEditingMessageText] = useState('');
  const [savingMessageEdit, setSavingMessageEdit] = useState(false);
  const [activeMessageActionsId, setActiveMessageActionsId] = useState<string | null>(null);
  const [isRecordingAudio, setIsRecordingAudio] = useState(false);
  const [audioRecordTimer, setAudioRecordTimer] = useState(0);
  const [uploadingAudio, setUploadingAudio] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);
  const [audioPlaybackProgress, setAudioPlaybackProgress] = useState<Record<string, number>>({});
  const audioTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const audioRecordSecondsRef = useRef<number>(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordingStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordingCancelledRef = useRef<boolean>(false);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);
  const markedReadIdsRef = useRef<Set<string>>(new Set());
  const chatBottomRef = useRef<HTMLDivElement>(null);

  // Poll creation states
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState<string[]>(['Yes', 'No', 'Not Sure']);
  const [pollIsMultiple, setPollIsMultiple] = useState(false);

  // Calling state (real WebRTC + Firestore signaling)
  const [activeCallType, setActiveCallType] = useState<CallType | null>(null);
  const [callPhase, setCallPhase] = useState<PeerConnectionPhase>('idle');
  const [callError, setCallError] = useState<string | null>(null);
  const [callPeerName, setCallPeerName] = useState<string>('');
  const [callPeerInfo, setCallPeerInfo] = useState<string>('');
  const [incomingCall, setIncomingCall] = useState<CallDocument | null>(null);
  const [callMuted, setCallMuted] = useState(false);
  const [videoMuted, setVideoMuted] = useState(false);
  const [speakerOn, setSpeakerOn] = useState(true);
  const [callDuration, setCallDuration] = useState(0);
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const remoteAudioRef = useRef<HTMLAudioElement>(null);
  const activeCallSessionRef = useRef<ActiveCallSession | null>(null);
  const dismissedCallIdsRef = useRef<Set<string>>(new Set());
  const isStartingCallRef = useRef(false);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [audioAutoplayBlocked, setAudioAutoplayBlocked] = useState(false);
  const [canSwitchCamera, setCanSwitchCamera] = useState(false);
  const [switchingCamera, setSwitchingCamera] = useState(false);
  const [turnStatus, setTurnStatus] = useState<IceServerFetchResult | null>(null);
  const callConnected = callPhase === 'connected';

  // AI Chat State
  const [aiLanguage, setAiLanguage] = useState<'English' | 'Telugu'>('English');
  const [aiPromptInput, setAiPromptInput] = useState('');
  const [aiChatMessages, setAiChatMessages] = useState<{ role: 'user' | 'assistant'; text: string; time: string }[]>([
    { role: 'assistant', text: 'Namaste! I am your Gemini AI Study Assistant on Zilla Campus. Ask me any doubt, coding question, or request exam notes in English or Telugu!', time: 'Just now' }
  ]);
  const [aiLoading, setAiLoading] = useState(false);

  // File upload & personal file picker state
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadSubject, setUploadSubject] = useState('Data Structures');
  const [uploadDesc, setUploadDesc] = useState('');
  const [uploadFileName, setUploadFileName] = useState('');
  const [selectedUploadFile, setSelectedUploadFile] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [timetableUploadProgress, setTimetableUploadProgress] = useState<number | null>(null);
  const [timetableUploadError, setTimetableUploadError] = useState<string | null>(null);
  const [chatUploadProgress, setChatUploadProgress] = useState<number | null>(null);
  const [chatUploadError, setChatUploadError] = useState<string | null>(null);
  const timetableFileInputRef = useRef<HTMLInputElement>(null);
  const chatPhotoInputRef = useRef<HTMLInputElement>(null);
  const chatDocInputRef = useRef<HTMLInputElement>(null);

  // Appearance, Sound Notifications, Touch Sounds & Privacy Preferences
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem('zilla_theme_mode');
    return saved === 'light' || saved === 'dark' || saved === 'system' ? saved : 'dark';
  });
  const [notificationSoundsEnabled, setNotificationSoundsEnabled] = useState<boolean>(() => {
    const saved = localStorage.getItem('zilla_notif_sounds');
    return saved === null ? true : saved === 'true';
  });
  const [notificationToneStyle, setNotificationToneStyle] = useState<NotificationToneStyle>(() => {
    const saved = localStorage.getItem('zilla_notif_tone');
    return saved === 'chime' || saved === 'bell' || saved === 'soft' ? saved : 'chime';
  });
  const [soundPreferences, setSoundPreferences] = useState<SoundPreferences>(() => {
    try {
      const saved = localStorage.getItem('zilla_sound_prefs');
      return saved ? { ...DEFAULT_SOUND_PREFERENCES, ...JSON.parse(saved) } : DEFAULT_SOUND_PREFERENCES;
    } catch {
      return DEFAULT_SOUND_PREFERENCES;
    }
  });
  const [touchSoundsEnabled, setTouchSoundsEnabled] = useState<boolean>(() => {
    const saved = localStorage.getItem('zilla_touch_sounds');
    return saved === null ? true : saved === 'true';
  });
  const [privacySettings, setPrivacySettings] = useState<PrivacySettings>(() => {
    try {
      const saved = localStorage.getItem('zilla_privacy_settings');
      return saved ? { ...DEFAULT_PRIVACY_SETTINGS, ...JSON.parse(saved) } : DEFAULT_PRIVACY_SETTINGS;
    } catch {
      return DEFAULT_PRIVACY_SETTINGS;
    }
  });
  const [settingsTab, setSettingsTab] = useState<'account' | 'sounds' | 'appearance' | 'storage' | 'privacy' | 'about'>('account');
  const [savingProfile, setSavingProfile] = useState(false);

  // Deduplication refs for notification sounds
  const seenMessageIdsRef = useRef<Set<string> | null>(null);
  const seenDeadlineIdsRef = useRef<Set<string> | null>(null);
  const seenNotifIdsRef = useRef<Set<string> | null>(null);
  const soundConfigRef = useRef({
    notificationSoundsEnabled,
    notificationToneStyle,
    soundPreferences,
    isGroupMuted: false,
    currentUserName: userName,
    allowIncomingCalls: privacySettings.allowIncomingCalls,
  });

  useEffect(() => {
    soundConfigRef.current = {
      notificationSoundsEnabled,
      notificationToneStyle,
      soundPreferences,
      isGroupMuted: !!currentGroup?.isMuted,
      currentUserName: userName,
      allowIncomingCalls: privacySettings.allowIncomingCalls,
    };
    if (!privacySettings.allowIncomingCalls) {
      stopIncomingRingtone();
      setIncomingCall(null);
    }
  }, [notificationSoundsEnabled, notificationToneStyle, soundPreferences, currentGroup?.isMuted, userName, privacySettings.allowIncomingCalls]);

  // Helper to persist user preferences to localStorage & Firestore
  const persistPreferences = async (patch: {
    themeMode?: ThemeMode;
    notificationSoundsEnabled?: boolean;
    notificationToneStyle?: NotificationToneStyle;
    soundPreferences?: SoundPreferences;
    touchSoundsEnabled?: boolean;
    privacySettings?: PrivacySettings;
  }) => {
    const nextTheme = patch.themeMode ?? themeMode;
    const nextNotifEnabled = patch.notificationSoundsEnabled ?? notificationSoundsEnabled;
    const nextTone = patch.notificationToneStyle ?? notificationToneStyle;
    const nextSoundPrefs = patch.soundPreferences ?? soundPreferences;
    const nextTouch = patch.touchSoundsEnabled ?? touchSoundsEnabled;
    const nextPrivacy = patch.privacySettings ?? privacySettings;

    localStorage.setItem('zilla_theme_mode', nextTheme);
    localStorage.setItem('zilla_notif_sounds', String(nextNotifEnabled));
    localStorage.setItem('zilla_notif_tone', nextTone);
    localStorage.setItem('zilla_sound_prefs', JSON.stringify(nextSoundPrefs));
    localStorage.setItem('zilla_touch_sounds', String(nextTouch));
    localStorage.setItem('zilla_privacy_settings', JSON.stringify(nextPrivacy));

    if (firebaseUser) {
      try {
        await setDoc(
          doc(db, 'users', firebaseUser.uid),
          {
            preferences: {
              themeMode: nextTheme,
              notificationSoundsEnabled: nextNotifEnabled,
              notificationToneStyle: nextTone,
              soundPreferences: nextSoundPrefs,
              touchSoundsEnabled: nextTouch,
              privacySettings: nextPrivacy,
            },
          },
          { merge: true }
        );
      } catch (err) {
        console.warn('Could not sync preferences to Firestore:', err);
      }
    }
  };

  // Apply Dark / Light / System theme across entire app
  useEffect(() => {
    const applyTheme = () => {
      const resolved =
        themeMode === 'system'
          ? window.matchMedia('(prefers-color-scheme: dark)').matches
            ? 'dark'
            : 'light'
          : themeMode;
      document.documentElement.setAttribute('data-theme', resolved);
    };

    applyTheme();
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = () => {
      if (themeMode === 'system') applyTheme();
    };
    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, [themeMode]);

  // Global subtle Touch Sounds for buttons & navigation (never while typing)
  useEffect(() => {
    if (!touchSoundsEnabled) return;

    const handlePointerClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (
        target.closest('input[type="text"], input[type="email"], input[type="password"], input[type="search"], textarea, [contenteditable="true"]')
      ) {
        return;
      }
      const interactive = target.closest('button, a, [role="button"], select, input[type="checkbox"], input[type="radio"]');
      if (interactive && !(interactive as HTMLButtonElement).disabled) {
        playTouchSound();
      }
    };

    document.addEventListener('click', handlePointerClick, { capture: true });
    return () => document.removeEventListener('click', handlePointerClick, { capture: true });
  }, [touchSoundsEnabled]);

  // Firebase Auth State Listener & Splash
  useEffect(() => {
    let unsubscribeAuth: (() => void) | null = null;
    const timer = setTimeout(() => {
      unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
        setFirebaseUser(user);
        if (user) {
          try {
            const userDocRef = doc(db, 'users', user.uid);
            const userSnap = await getDoc(userDocRef);
            if (userSnap.exists()) {
              const data = userSnap.data();
              if (data.fullName) {
                setUserName(data.fullName);
                setJoinFullName((prev) => prev || data.fullName);
                setCreateFullName((prev) => prev || data.fullName);
              }
              if (data.rollNumber) {
                setUserRollNumber(data.rollNumber);
              }
              if (data.branch && BRANCH_OPTIONS.includes(data.branch)) {
                setUserBranch(data.branch);
              }
              if (data.preferences) {
                const p = data.preferences;
                if (p.themeMode === 'dark' || p.themeMode === 'light' || p.themeMode === 'system') {
                  setThemeMode(p.themeMode);
                  localStorage.setItem('zilla_theme_mode', p.themeMode);
                }
                if (typeof p.notificationSoundsEnabled === 'boolean') {
                  setNotificationSoundsEnabled(p.notificationSoundsEnabled);
                }
                if (p.notificationToneStyle === 'chime' || p.notificationToneStyle === 'bell' || p.notificationToneStyle === 'soft') {
                  setNotificationToneStyle(p.notificationToneStyle);
                }
                if (p.soundPreferences) {
                  setSoundPreferences({ ...DEFAULT_SOUND_PREFERENCES, ...p.soundPreferences });
                }
                if (typeof p.touchSoundsEnabled === 'boolean') {
                  setTouchSoundsEnabled(p.touchSoundsEnabled);
                }
                if (p.privacySettings) {
                  setPrivacySettings({ ...DEFAULT_PRIVACY_SETTINGS, ...p.privacySettings });
                }
              }
            }
          } catch (err) {
            console.warn('Error fetching user profile:', err);
          }

          if (activeGroupId) {
            setAuthScreen('app');
          } else {
            setAuthScreen('group_setup');
          }
        } else {
          setAuthScreen('welcome');
        }
      });
    }, 1200);

    return () => {
      clearTimeout(timer);
      if (unsubscribeAuth) unsubscribeAuth();
    };
  }, [activeGroupId]);

  // Real-time Firestore sync for active group (including calls & sound notifications)
  useEffect(() => {
    if (!activeGroupId || authScreen !== 'app') {
      setCurrentGroup(null);
      setIncomingCall(null);
      stopIncomingRingtone();
      seenMessageIdsRef.current = null;
      seenDeadlineIdsRef.current = null;
      seenNotifIdsRef.current = null;
      return;
    }

    setLoadingGroup(true);
    setChatLoading(true);
    setChatError(null);
    setEditingMessageId(null);
    setActiveMessageActionsId(null);
    localStorage.setItem('zilla_active_group_id', activeGroupId);
    seenMessageIdsRef.current = null;
    seenDeadlineIdsRef.current = null;
    seenNotifIdsRef.current = null;
    markedReadIdsRef.current.clear();

    const groupDocRef = doc(db, 'groups', activeGroupId);

    const unsubGroup = onSnapshot(groupDocRef, (groupSnap) => {
      if (!groupSnap.exists()) {
        setCurrentGroup(null);
        setLoadingGroup(false);
        setAuthScreen('group_setup');
        return;
      }
      const data = groupSnap.data();
      setCurrentGroup(prev => ({
        ...(prev || {
          id: groupSnap.id,
          name: data.name || 'Zilla Study Group',
          branch: data.branch || 'CSE(AI)',
          host: data.host || 'Host',
          hostUid: data.hostUid || '',
          joinCode: data.joinCode || '123456',
          membersCount: 1,
          members: [],
          createdAt: data.createdAt || '2026-03-01',
          messages: [],
          timetablePhotoUrl: data.timetablePhotoUrl || '',
          timetableUploader: data.timetableUploader || '',
          timetableDate: data.timetableDate || '',
          files: [],
          deadlines: [],
          profiles: {},
          callHistory: [],
          notifications: [],
          isMuted: false
        }),
        name: data.name || 'Zilla Study Group',
        branch: data.branch || 'CSE(AI)',
        host: data.host || 'Host',
        hostUid: data.hostUid || '',
        joinCode: data.joinCode || '123456',
        timetablePhotoUrl: data.timetablePhotoUrl || prev?.timetablePhotoUrl || '',
        timetableUploader: data.timetableUploader || prev?.timetableUploader || '',
        timetableDate: data.timetableDate || prev?.timetableDate || '',
      }));
      setLoadingGroup(false);

      // Silently ensure legacy groups created before invite-lookup hardening have a groupInvites/{joinCode} record
      const signedInUid = auth.currentUser?.uid;
      if (signedInUid && data.hostUid === signedInUid && typeof data.joinCode === 'string' && /^\d{6}$/.test(data.joinCode)) {
        const inviteRef = doc(db, 'groupInvites', data.joinCode);
        getDoc(inviteRef)
          .then((inviteSnap) => {
            if (!inviteSnap.exists()) {
              return setDoc(inviteRef, {
                groupId: groupSnap.id,
                name: data.name || 'Zilla Study Group',
                branch: data.branch || 'CSE(AI)',
                hostUid: data.hostUid,
                createdAt: data.createdAt || new Date().toISOString().split('T')[0],
              });
            }
          })
          .catch((err) => console.warn('Could not sync group invite lookup record:', err));
      }
    }, (err) => {
      console.error('Error syncing group:', err);
      setLoadingGroup(false);
    });

    const unsubMessages = onSnapshot(
      collection(db, 'groups', activeGroupId, 'messages'),
      (snapshot) => {
        const rawMessages: Message[] = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as Message));
        const messages = sortMessagesChronologically(rawMessages);

        if (seenMessageIdsRef.current === null) {
          seenMessageIdsRef.current = new Set(messages.map((m) => m.id));
        } else {
          const cfg = soundConfigRef.current;
          let playedPoll = false;
          let playedMsg = false;
          for (const msg of messages) {
            if (!seenMessageIdsRef.current.has(msg.id)) {
              seenMessageIdsRef.current.add(msg.id);
              if (
                cfg.notificationSoundsEnabled &&
                !cfg.isGroupMuted &&
                msg.sender !== cfg.currentUserName &&
                msg.sender !== 'Zilla System'
              ) {
                if (msg.type === 'poll' && cfg.soundPreferences.poll && !playedPoll) {
                  playNotificationSound('poll', cfg.notificationToneStyle);
                  playedPoll = true;
                } else if (msg.type !== 'poll' && cfg.soundPreferences.message && !playedMsg) {
                  playNotificationSound('message', cfg.notificationToneStyle);
                  playedMsg = true;
                }
              }
            }
          }
        }

        setChatLoading(false);
        setChatError(null);
        setCurrentGroup(prev => prev ? { ...prev, messages } : null);
      },
      (err) => {
        console.error('Error syncing group messages:', err);
        setChatLoading(false);
        setChatError(`Could not load group messages: ${err.message}`);
      }
    );

    const unsubMembers = onSnapshot(collection(db, 'groups', activeGroupId, 'members'), (snapshot) => {
      const membersList: string[] = [];
      const profiles: Record<string, UserProfile> = {};
      snapshot.docs.forEach(d => {
        const mData = d.data();
        const displayName = mData.fullName || d.id;
        if (!membersList.includes(displayName)) {
          membersList.push(displayName);
        }
        profiles[displayName] = {
          fullName: displayName,
          rollNumber: mData.rollNumber || '',
          branch: mData.branch || 'CSE(AI)',
          collegeName: 'Zilla Institute of Technology',
          bio: 'Verified student peer.',
          avatarUrl: '',
          status: mData.status === 'offline' ? 'offline' : 'online',
          lastSeen: mData.lastSeen || 'Active now',
          uid: mData.uid,
          docId: d.id,
        };
      });
      setCurrentGroup(prev => prev ? { ...prev, members: membersList, membersCount: membersList.length, profiles } : null);
    });

    const unsubFiles = onSnapshot(collection(db, 'groups', activeGroupId, 'files'), (snapshot) => {
      const files: AssignmentFile[] = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as AssignmentFile));
      setCurrentGroup(prev => prev ? { ...prev, files } : null);
    });

    const unsubDeadlines = onSnapshot(collection(db, 'groups', activeGroupId, 'deadlines'), (snapshot) => {
      const deadlines: AssignmentDeadline[] = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as AssignmentDeadline));
      if (seenDeadlineIdsRef.current === null) {
        seenDeadlineIdsRef.current = new Set(deadlines.map((d) => d.id));
      } else {
        const cfg = soundConfigRef.current;
        let playedDeadline = false;
        for (const item of deadlines) {
          if (!seenDeadlineIdsRef.current.has(item.id)) {
            seenDeadlineIdsRef.current.add(item.id);
            if (cfg.notificationSoundsEnabled && !cfg.isGroupMuted && cfg.soundPreferences.deadline && !playedDeadline) {
              playNotificationSound('deadline', cfg.notificationToneStyle);
              playedDeadline = true;
            }
          }
        }
      }
      setCurrentGroup(prev => prev ? { ...prev, deadlines } : null);
    });

    const unsubNotifications = onSnapshot(collection(db, 'groups', activeGroupId, 'notifications'), (snapshot) => {
      const notifications: NotificationItem[] = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as NotificationItem));
      if (seenNotifIdsRef.current === null) {
        seenNotifIdsRef.current = new Set(notifications.map((n) => n.id));
      } else {
        const cfg = soundConfigRef.current;
        let played = false;
        for (const n of notifications) {
          if (!seenNotifIdsRef.current.has(n.id)) {
            seenNotifIdsRef.current.add(n.id);
            if (
              cfg.notificationSoundsEnabled &&
              !cfg.isGroupMuted &&
              (n.type === 'assignment' || n.type === 'deadline') &&
              cfg.soundPreferences.deadline &&
              !played
            ) {
              playNotificationSound('deadline', cfg.notificationToneStyle);
              played = true;
            }
          }
        }
      }
      setCurrentGroup(prev => prev ? { ...prev, notifications } : null);
    });

    // Real-time Incoming Call signaling listener (respects privacy setting, freshness, and group rejections)
    const callsQuery = query(
      collection(db, 'groups', activeGroupId, 'calls'),
      where('status', '==', 'ringing'),
      limit(10)
    );
    const unsubCalls = onSnapshot(
      callsQuery,
      (snapshot) => {
        const myUid = auth.currentUser?.uid;
        const cfg = soundConfigRef.current;

        if (!cfg.allowIncomingCalls) {
          setIncomingCall(null);
          stopIncomingRingtone();
          return;
        }

        const incoming = snapshot.docs
          .map((d) => ({ id: d.id, ...d.data() } as CallDocument))
          .filter(
            (c) =>
              c.callerUid !== myUid &&
              c.status === 'ringing' &&
              !c.calleeUid &&
              !isCallStale(c) &&
              !(Array.isArray(c.rejectedBy) && myUid && c.rejectedBy.includes(myUid)) &&
              !dismissedCallIdsRef.current.has(c.id)
          )
          .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

        if (incoming.length > 0 && !activeCallSessionRef.current) {
          const newest = incoming[0];
          setIncomingCall((prev) => {
            if (prev?.id !== newest.id) {
              if (cfg.notificationSoundsEnabled && !cfg.isGroupMuted && cfg.soundPreferences.callRingtone) {
                startIncomingRingtone(cfg.notificationToneStyle);
              }
            }
            return newest;
          });
        } else {
          setIncomingCall(null);
          stopIncomingRingtone();
        }
      },
      (err) => {
        console.warn('Incoming calls listener error:', err);
        setCallError(`Call signaling listener error: ${err.message}`);
      }
    );

    return () => {
      unsubGroup();
      unsubMessages();
      unsubMembers();
      unsubFiles();
      unsubDeadlines();
      unsubNotifications();
      unsubCalls();
      stopIncomingRingtone();

      // Clean up any active voice-note recording or audio playback when switching groups
      recordingCancelledRef.current = true;
      if (audioTimerRef.current) {
        clearInterval(audioTimerRef.current);
        audioTimerRef.current = null;
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // ignore if recorder already stopped
        }
      }
      mediaRecorderRef.current = null;
      if (recordingStreamRef.current) {
        recordingStreamRef.current.getTracks().forEach((track) => track.stop());
        recordingStreamRef.current = null;
      }
      audioChunksRef.current = [];
      setIsRecordingAudio(false);
      setAudioRecordTimer(0);

      if (audioPlayerRef.current) {
        audioPlayerRef.current.pause();
        audioPlayerRef.current.src = '';
        audioPlayerRef.current = null;
      }
      setPlayingAudioId(null);
      setActiveMessageActionsId(null);
      setEditingMessageId(null);
      setEditingMessageText('');
      setReplyingTo(null);

      // Terminate any active call safely when switching groups or exiting app view
      const activeSession = activeCallSessionRef.current;
      if (activeSession) {
        activeCallSessionRef.current = null;
        void terminateCallSession(activeSession);
        setLocalStream(null);
        setRemoteStream(null);
        setActiveCallType(null);
        setCallPhase('idle');
        setAudioAutoplayBlocked(false);
      }
    };
  }, [activeGroupId, authScreen]);

  // Mark incoming group chat messages as read in Firestore when the user views Group Chat
  useEffect(() => {
    const uid = firebaseUser?.uid;
    if (
      authScreen !== 'app' ||
      !activeGroupId ||
      !uid ||
      bottomNavTab !== 'chats' ||
      chatsSubTab !== 'group' ||
      !privacySettings.readReceipts ||
      !currentGroup?.messages?.length
    ) {
      return;
    }

    const unreadIds = getUnreadIncomingMessageIds(
      currentGroup.messages,
      uid,
      userName,
      markedReadIdsRef.current
    );
    if (unreadIds.length === 0) return;

    for (const msgId of unreadIds) {
      markedReadIdsRef.current.add(msgId);
      updateDoc(doc(db, 'groups', activeGroupId, 'messages', msgId), {
        readBy: arrayUnion(uid),
      }).catch((err: any) => {
        const code = err?.code || '';
        // Do not retry in a loop if Firestore rules disallow readBy updates
        if (code !== 'permission-denied') {
          markedReadIdsRef.current.delete(msgId);
        }
        console.warn('Could not update message read receipt:', err);
      });
    }
  }, [
    authScreen,
    activeGroupId,
    firebaseUser?.uid,
    bottomNavTab,
    chatsSubTab,
    privacySettings.readReceipts,
    currentGroup?.messages,
    userName,
  ]);

  // Fetch backend ICE/TURN server configuration status once authenticated in app
  useEffect(() => {
    if (authScreen !== 'app' || !firebaseUser) return;
    let cancelled = false;
    firebaseUser
      .getIdToken()
      .then((token) => fetchIceServers(token))
      .then((result) => {
        if (!cancelled) setTurnStatus(result);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [authScreen, firebaseUser]);

  // Ensure active call session, audio recording & media streams clean up on pagehide / beforeunload / unmount
  useEffect(() => {
    const handleUnloadCleanup = () => {
      stopIncomingRingtone();
      recordingCancelledRef.current = true;
      if (audioTimerRef.current) {
        clearInterval(audioTimerRef.current);
        audioTimerRef.current = null;
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      mediaRecorderRef.current = null;
      if (recordingStreamRef.current) {
        recordingStreamRef.current.getTracks().forEach((track) => track.stop());
        recordingStreamRef.current = null;
      }
      if (audioPlayerRef.current) {
        audioPlayerRef.current.pause();
        audioPlayerRef.current = null;
      }
      const session = activeCallSessionRef.current;
      if (session) {
        activeCallSessionRef.current = null;
        void terminateCallSession(session);
      }
    };

    window.addEventListener('pagehide', handleUnloadCleanup);
    window.addEventListener('beforeunload', handleUnloadCleanup);
    return () => {
      window.removeEventListener('pagehide', handleUnloadCleanup);
      window.removeEventListener('beforeunload', handleUnloadCleanup);
      handleUnloadCleanup();
    };
  }, []);

  // Detect whether device supports switching between multiple cameras during video calls
  useEffect(() => {
    if (activeCallType !== 'video' || !localStream || !navigator.mediaDevices?.enumerateDevices) {
      setCanSwitchCamera(false);
      return;
    }
    let cancelled = false;
    navigator.mediaDevices
      .enumerateDevices()
      .then((devices) => {
        if (cancelled) return;
        const videoInputs = devices.filter((d) => d.kind === 'videoinput');
        setCanSwitchCamera(videoInputs.length > 1);
      })
      .catch(() => {
        if (!cancelled) setCanSwitchCamera(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeCallType, localStream]);

  useEffect(() => {
    localStorage.setItem('zilla_user_name', userName);
    localStorage.setItem('zilla_user_roll', userRollNumber);
    localStorage.setItem('zilla_user_branch', userBranch);
  }, [userName, userRollNumber, userBranch]);

  useEffect(() => {
    if (bottomNavTab === 'chats' && chatsSubTab === 'group') {
      chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [currentGroup?.messages, bottomNavTab, chatsSubTab]);

  // Call duration timer (runs ONLY when WebRTC peer connection is genuinely connected)
  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | null = null;
    if (activeCallType && callConnected) {
      setCallDuration(0);
      timer = setInterval(() => setCallDuration(prev => prev + 1), 1000);
    } else {
      setCallDuration(0);
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [activeCallType, callConnected]);

  // Bind local MediaStream cleanly whenever video element mounts or camera switches
  useEffect(() => {
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = localStream;
      if (localStream) {
        localVideoRef.current.play().catch(() => {});
      }
    }
  }, [localStream, activeCallType]);

  // Bind remote MediaStream cleanly — prevent double audio playback during video calls
  // and detect mobile autoplay blocks so user can unlock audio with one tap.
  useEffect(() => {
    const attemptPlay = (el: HTMLMediaElement | null) => {
      if (!el || !remoteStream) return;
      const playPromise = el.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise
          .then(() => setAudioAutoplayBlocked(false))
          .catch((err: any) => {
            if (err?.name === 'NotAllowedError') {
              setAudioAutoplayBlocked(true);
            }
          });
      }
    };

    if (activeCallType === 'video') {
      // During video calls, remoteVideoRef handles BOTH video and audio; keep remoteAudioRef silent
      if (remoteAudioRef.current) {
        remoteAudioRef.current.muted = true;
        remoteAudioRef.current.srcObject = null;
      }
      if (remoteVideoRef.current) {
        remoteVideoRef.current.srcObject = remoteStream;
        remoteVideoRef.current.muted = !speakerOn;
        if (remoteStream && speakerOn) {
          attemptPlay(remoteVideoRef.current);
        }
      }
    } else if (activeCallType === 'voice') {
      if (remoteVideoRef.current) {
        remoteVideoRef.current.muted = true;
        remoteVideoRef.current.srcObject = null;
      }
      if (remoteAudioRef.current) {
        remoteAudioRef.current.srcObject = remoteStream;
        remoteAudioRef.current.muted = !speakerOn;
        if (remoteStream && speakerOn) {
          attemptPlay(remoteAudioRef.current);
        }
      }
    } else {
      if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
      if (remoteAudioRef.current) remoteAudioRef.current.srcObject = null;
      setAudioAutoplayBlocked(false);
    }
  }, [remoteStream, speakerOn, activeCallType]);

  useEffect(() => {
    if (localStream) {
      localStream.getAudioTracks().forEach(track => {
        track.enabled = !callMuted;
      });
    }
  }, [callMuted, localStream]);

  useEffect(() => {
    if (localStream) {
      localStream.getVideoTracks().forEach(track => {
        track.enabled = !videoMuted;
      });
    }
  }, [videoMuted, localStream]);

  const formatCallTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const triggerToast = (msg: string) => {
    setSuccessToast(msg);
    setTimeout(() => setSuccessToast(null), 3500);
  };

  // ==================== AUTHENTICATION ACTIONS ====================
  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (!authFullName.trim() || !authEmail.trim() || !authPassword.trim()) {
      setAuthError('Please fill in all fields.');
      return;
    }
    if (authPassword !== authConfirmPassword) {
      setAuthError('Passwords do not match.');
      return;
    }

    setAuthLoading(true);
    try {
      const userCred = await createUserWithEmailAndPassword(auth, authEmail.trim(), authPassword.trim());
      const user = userCred.user;

      // Store student profile in Firestore
      await setDoc(doc(db, 'users', user.uid), {
        fullName: authFullName.trim(),
        email: authEmail.trim(),
        createdAt: new Date().toISOString()
      });

      setUserName(authFullName.trim());
      setAuthLoading(false);
      triggerToast('Account created successfully!');
      setAuthScreen('group_setup');
    } catch (err: any) {
      console.error(err);
      setAuthLoading(false);
      setAuthError(err.message || 'Failed to create account.');
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (!authEmail.trim() || !authPassword.trim()) {
      setAuthError('Please enter email and password.');
      return;
    }

    setAuthLoading(true);
    try {
      const userCred = await signInWithEmailAndPassword(auth, authEmail.trim(), authPassword.trim());
      const user = userCred.user;

      // Fetch user profile
      const userSnap = await getDoc(doc(db, 'users', user.uid));
      if (userSnap.exists() && userSnap.data().fullName) {
        setUserName(userSnap.data().fullName);
      }

      setAuthLoading(false);
      triggerToast('Logged in successfully!');
      
      if (activeGroupId) {
        setAuthScreen('app');
      } else {
        setAuthScreen('group_setup');
      }
    } catch (err: any) {
      console.error(err);
      setAuthLoading(false);
      setAuthError(err.message || 'Invalid email or password.');
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (!authEmail.trim()) {
      setAuthError('Please enter your account email.');
      return;
    }

    setAuthLoading(true);
    try {
      await sendPasswordResetEmail(auth, authEmail.trim());
      setAuthLoading(false);
      triggerToast('Password reset email sent! Check your inbox.');
      setAuthScreen('login');
    } catch (err: any) {
      console.error(err);
      setAuthLoading(false);
      setAuthError(err.message || 'Failed to send reset email.');
    }
  };

  const handleLogout = async () => {
    try {
      stopIncomingRingtone();
      const activeSession = activeCallSessionRef.current;
      activeCallSessionRef.current = null;
      if (activeSession) {
        await terminateCallSession(activeSession);
      }
      dismissedCallIdsRef.current.clear();
      setTurnStatus(null);
      setLocalStream(null);
      setRemoteStream(null);
      setActiveCallType(null);
      setCallPhase('idle');
      setIncomingCall(null);
      setAudioAutoplayBlocked(false);
      setShowSettingsModal(false);

      await signOut(auth);
      setActiveGroupId(null);
      localStorage.removeItem('zilla_active_group_id');
      // Intentionally preserve zilla_theme_mode & sound preferences across logout/login
      setCurrentGroup(null);
      setAuthScreen('welcome');
      triggerToast('Logged out successfully.');
    } catch (err: any) {
      console.error(err);
    }
  };

  // ==================== CREATE GROUP IN FIRESTORE ====================
  const handleCreateGroupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const hostName = createFullName.trim();
    const rollNum = createRollNumber.trim().toUpperCase();
    const groupName = createGroupName.trim();

    if (!hostName || !groupName || !rollNum) {
      setJoinError('Please fill in your full name, roll number, and group name.');
      return;
    }

    try {
      const hostUid = firebaseUser?.uid || auth.currentUser?.uid || '';
      if (!hostUid) {
        setJoinError('You must be signed in to create a group.');
        return;
      }

      // Generate a unique 6-digit invite code (check exact-code lookup to avoid collisions)
      let code = Math.floor(100000 + Math.random() * 900000).toString();
      for (let attempt = 0; attempt < 3; attempt++) {
        const existingInvite = await getDoc(doc(db, 'groupInvites', code));
        if (!existingInvite.exists()) break;
        code = Math.floor(100000 + Math.random() * 900000).toString();
      }

      setUserName(hostName);
      setUserRollNumber(rollNum);
      setUserBranch(createBranch);

      const createdDate = new Date().toISOString().split('T')[0];
      const groupRef = await addDoc(collection(db, 'groups'), {
        name: groupName,
        branch: createBranch,
        host: hostName,
        hostUid,
        joinCode: code,
        createdAt: createdDate,
        timetablePhotoUrl: 'https://images.unsplash.com/photo-1506784983877-45594efa4cbe?auto=format&fit=crop&w=1400&q=80',
        timetableUploader: hostName,
        timetableDate: 'Today'
      });

      // Publish exact-code invite lookup document so joining never requires listing all groups
      await setDoc(doc(db, 'groupInvites', code), {
        groupId: groupRef.id,
        name: groupName,
        branch: createBranch,
        hostUid,
        createdAt: createdDate,
      });

      await setDoc(doc(db, 'groups', groupRef.id, 'members', hostUid), {
        fullName: hostName,
        rollNumber: rollNum,
        branch: createBranch,
        status: 'online',
        lastSeen: 'Active now',
        uid: hostUid,
        joinedAt: new Date().toISOString(),
        role: 'host'
      });

      await setDoc(doc(db, 'users', hostUid), {
        fullName: hostName,
        rollNumber: rollNum,
        branch: createBranch,
      }, { merge: true });

      setActiveGroupId(groupRef.id);
      setAuthScreen('app');
      triggerToast(`Group created successfully! 6-digit code: ${code}`);
    } catch (err: any) {
      console.error('Error creating group:', err);
      setJoinError('Failed to create group in Firestore: ' + err.message);
    }
  };

  // ==================== JOIN GROUP IN FIRESTORE ====================
  const handleJoinGroupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setJoinError('');

    const fullName = joinFullName.trim();
    const rollNumber = joinRollNumber.trim().toUpperCase();
    const code = joinCodeInput.trim();

    if (!fullName) {
      setJoinError('Please enter your full name.');
      return;
    }
    if (!rollNumber) {
      setJoinError('Please enter your roll number.');
      return;
    }
    if (rollNumber.length < 3) {
      setJoinError('Please enter a valid roll number (at least 3 characters).');
      return;
    }
    if (!/^\d{6}$/.test(code)) {
      setJoinError('Please enter a valid 6-digit group code.');
      return;
    }

    try {
      const userUid = firebaseUser?.uid || auth.currentUser?.uid || '';
      if (!userUid) {
        setJoinError('You must be signed in to join a group.');
        return;
      }

      // Exact-code lookup in groupInvites/{code} (no unrestricted listing of /groups)
      const inviteSnap = await getDoc(doc(db, 'groupInvites', code));
      if (!inviteSnap.exists()) {
        setJoinError('Invalid 6-digit group code, or ask your group host to open the group once to activate the invite code.');
        return;
      }

      const inviteData = inviteSnap.data();
      const groupId = inviteData.groupId;
      const joinedGroupName = inviteData.name || 'Study Group';
      if (!groupId || typeof groupId !== 'string') {
        setJoinError('Invalid group invite record. Please ask your group host for a valid code.');
        return;
      }

      setUserName(fullName);
      setUserRollNumber(rollNumber);
      setUserBranch(joinBranch);

      // Deduplicate by Firebase Auth UID (not roll number), so rejoining updates the member record cleanly
      const memberByUidRef = doc(db, 'groups', groupId, 'members', userUid);
      const memberByUidSnap = await getDoc(memberByUidRef);

      if (!memberByUidSnap.exists()) {
        await setDoc(memberByUidRef, {
          fullName,
          rollNumber,
          branch: joinBranch,
          status: 'online',
          lastSeen: 'Active now',
          uid: userUid,
          joinedAt: new Date().toISOString(),
          role: 'member',
          joinCode: code,
        });

        await addDoc(collection(db, 'groups', groupId, 'notifications'), {
          title: 'Member Joined',
          description: `${fullName} (${rollNumber}) joined the group.`,
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          read: false,
          type: 'message'
        });
      } else {
        await updateDoc(memberByUidRef, {
          fullName,
          rollNumber,
          branch: joinBranch,
          status: 'online',
          lastSeen: 'Active now',
        });
      }

      await setDoc(doc(db, 'users', userUid), {
        fullName,
        rollNumber,
        branch: joinBranch,
      }, { merge: true });

      setActiveGroupId(groupId);
      setAuthScreen('app');
      triggerToast(`Successfully joined group "${joinedGroupName}"!`);
    } catch (err: any) {
      console.error('Error joining group:', err);
      setJoinError('Error connecting to Firestore: ' + err.message);
    }
  };

  // ==================== ADVANCED CHAT ACTIONS ====================
  const handleSendChatMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanText = chatInput.trim();
    if (!cleanText || !activeGroupId || !currentGroup || sendingMessage) return;
    if (cleanText.length > 4000) {
      setChatError('Message exceeds the 4,000-character limit.');
      return;
    }

    const senderUid = firebaseUser?.uid || auth.currentUser?.uid;
    if (!senderUid) {
      triggerToast('Please sign in to send messages.');
      return;
    }

    setSendingMessage(true);
    setChatError(null);
    try {
      const nowMs = Date.now();
      await addDoc(collection(db, 'groups', activeGroupId, 'messages'), {
        sender: userName,
        senderUid,
        text: cleanText,
        timestamp: new Date(nowMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        createdAtMs: nowMs,
        type: 'text',
        replyTo: replyingTo ? { id: replyingTo.id, sender: replyingTo.sender, text: replyingTo.text } : null,
        reactions: {},
        isStarred: false,
        isPinned: false,
        readBy: [senderUid],
      });

      await addDoc(collection(db, 'groups', activeGroupId, 'notifications'), {
        title: `New message from ${userName}`,
        description: cleanText.substring(0, 60),
        time: 'Just now',
        read: false,
        type: 'message'
      });

      setChatInput('');
      setReplyingTo(null);
      setShowEmojiPicker(false);
      setShowAttachmentMenu(false);
    } catch (err: any) {
      console.error(err);
      setChatError(`Failed to send message: ${err.message || 'Please check your connection.'}`);
      triggerToast('Failed to send message: ' + err.message);
    } finally {
      setSendingMessage(false);
    }
  };

  const handleStartEditMessage = (msg: Message) => {
    const currentUid = firebaseUser?.uid || auth.currentUser?.uid;
    if (!canEditChatMessage(msg, currentUid)) {
      triggerToast('Only the original author can edit a text message.');
      return;
    }
    setEditingMessageId(msg.id);
    setEditingMessageText(msg.text);
    setActiveMessageActionsId(null);
    setChatError(null);
  };

  const handleCancelEditMessage = () => {
    setEditingMessageId(null);
    setEditingMessageText('');
  };

  const handleSaveEditMessage = async (msg: Message) => {
    if (!activeGroupId || savingMessageEdit) return;
    const currentUid = firebaseUser?.uid || auth.currentUser?.uid;
    if (!canEditChatMessage(msg, currentUid)) {
      triggerToast('You do not have permission to edit this message.');
      return;
    }

    const updatedText = editingMessageText.trim();
    if (!updatedText) {
      setChatError('Edited message cannot be empty.');
      return;
    }
    if (updatedText.length > 4000) {
      setChatError('Message exceeds the 4,000-character limit.');
      return;
    }
    if (updatedText === msg.text) {
      handleCancelEditMessage();
      return;
    }

    setSavingMessageEdit(true);
    setChatError(null);
    try {
      await updateDoc(doc(db, 'groups', activeGroupId, 'messages', msg.id), {
        text: updatedText,
        isEdited: true,
      });
      setEditingMessageId(null);
      setEditingMessageText('');
      triggerToast('Message updated.');
    } catch (err: any) {
      console.error('Error editing message:', err);
      setChatError(`Failed to edit message: ${err.message || 'Permission denied.'}`);
    } finally {
      setSavingMessageEdit(false);
    }
  };

  const handleForwardMessage = async (msg: Message) => {
    if (!activeGroupId || !currentGroup) return;
    const senderUid = firebaseUser?.uid || auth.currentUser?.uid;
    if (!senderUid) {
      triggerToast('Please sign in to forward messages.');
      return;
    }
    if (msg.type === 'poll') {
      triggerToast('Polls cannot be forwarded.');
      return;
    }

    setChatError(null);
    try {
      const nowMs = Date.now();
      const payload: Record<string, any> = {
        sender: userName,
        senderUid,
        text: msg.text,
        timestamp: new Date(nowMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        createdAtMs: nowMs,
        type: msg.type || 'text',
        reactions: {},
        isStarred: false,
        isPinned: false,
        isForwarded: true,
        readBy: [senderUid],
      };
      if (msg.mediaUrl) payload.mediaUrl = msg.mediaUrl;
      if (msg.fileName) payload.fileName = msg.fileName;
      if (msg.audioDuration) payload.audioDuration = msg.audioDuration;

      await addDoc(collection(db, 'groups', activeGroupId, 'messages'), payload);
      setActiveMessageActionsId(null);
      triggerToast('Message forwarded to group chat.');
    } catch (err: any) {
      console.error('Error forwarding message:', err);
      setChatError(`Failed to forward message: ${err.message}`);
    }
  };

  const handleAddReaction = async (msgId: string, emoji: string) => {
    if (!activeGroupId || !currentGroup) return;
    const msg = currentGroup.messages.find(m => m.id === msgId);
    if (!msg) return;

    try {
      const reactions = { ...(msg.reactions || {}) };
      const existingUsers = reactions[emoji] || [];
      if (existingUsers.includes(userName)) {
        reactions[emoji] = existingUsers.filter(u => u !== userName);
        if (reactions[emoji].length === 0) delete reactions[emoji];
      } else {
        reactions[emoji] = [...existingUsers, userName];
      }

      await updateDoc(doc(db, 'groups', activeGroupId, 'messages', msgId), { reactions });
      setActiveMessageActionsId(null);
    } catch (err: any) {
      console.error(err);
      setChatError(`Failed to update reaction: ${err.message}`);
    }
  };

  const handleTogglePinMessage = async (msgId: string, currentPinned?: boolean) => {
    if (!activeGroupId) return;
    try {
      await updateDoc(doc(db, 'groups', activeGroupId, 'messages', msgId), { isPinned: !currentPinned });
      setActiveMessageActionsId(null);
      triggerToast(currentPinned ? 'Message unpinned.' : 'Message pinned.');
    } catch (err: any) {
      console.error(err);
      setChatError(`Failed to update pin status: ${err.message}`);
    }
  };

  const handleToggleStarMessage = async (msgId: string, currentStarred?: boolean) => {
    if (!activeGroupId) return;
    try {
      await updateDoc(doc(db, 'groups', activeGroupId, 'messages', msgId), { isStarred: !currentStarred });
      setActiveMessageActionsId(null);
      triggerToast(currentStarred ? 'Removed from starred messages.' : 'Message starred.');
    } catch (err: any) {
      console.error(err);
      setChatError(`Failed to update starred status: ${err.message}`);
    }
  };

  const handleDeleteMessage = async (msg: Message) => {
    if (!activeGroupId) return;
    const currentUid = firebaseUser?.uid || auth.currentUser?.uid;
    if (!canDeleteChatMessage(msg, currentUid, isHost)) {
      triggerToast('Only the message author or group host can delete this message.');
      return;
    }

    try {
      await deleteDoc(doc(db, 'groups', activeGroupId, 'messages', msg.id));
      if (editingMessageId === msg.id) handleCancelEditMessage();
      if (activeMessageActionsId === msg.id) setActiveMessageActionsId(null);
      if (playingAudioId === msg.id && audioPlayerRef.current) {
        audioPlayerRef.current.pause();
        audioPlayerRef.current = null;
        setPlayingAudioId(null);
      }
      triggerToast(isHost && msg.senderUid !== currentUid ? 'Message removed by host.' : 'Message deleted.');
    } catch (err: any) {
      console.error(err);
      setChatError(`Failed to delete message: ${err.message}`);
    }
  };

  const cleanupAudioRecordingResources = () => {
    if (audioTimerRef.current) {
      clearInterval(audioTimerRef.current);
      audioTimerRef.current = null;
    }
    if (recordingStreamRef.current) {
      recordingStreamRef.current.getTracks().forEach((track) => {
        try { track.stop(); } catch { /* ignore */ }
      });
      recordingStreamRef.current = null;
    }
    mediaRecorderRef.current = null;
  };

  const cancelAudioRecording = () => {
    recordingCancelledRef.current = true;
    if (audioTimerRef.current) {
      clearInterval(audioTimerRef.current);
      audioTimerRef.current = null;
    }
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        // Ignore stop errors during cancel
      }
    }
    cleanupAudioRecordingResources();
    audioChunksRef.current = [];
    audioRecordSecondsRef.current = 0;
    setIsRecordingAudio(false);
    setAudioRecordTimer(0);
    setAudioError(null);
  };

  const startAudioRecording = async () => {
    setAudioError(null);
    setChatError(null);

    // Strict check for embedded iframe preview restriction where microphone permission is blocked by browser policy
    if (isRestrictedPreviewIframe()) {
      setAudioError(
        'Microphone recording is blocked inside the embedded preview iframe due to browser security policies. Please click the Open in New Tab icon or navigate directly to the app URL in a standard HTTPS browser tab to record voice notes.'
      );
      return;
    }

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setAudioError('Microphone recording (MediaDevices API) is not supported in this browser or environment.');
      return;
    }

    if (typeof MediaRecorder === 'undefined') {
      setAudioError('Voice-note recording (MediaRecorder API) is not supported in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });

      const mimeType = pickSupportedAudioMimeType();
      let recorder: MediaRecorder;
      try {
        recorder = mimeType
          ? new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 32000 })
          : new MediaRecorder(stream);
      } catch (err) {
        // Fallback to default constructor if specific codec options fail
        recorder = new MediaRecorder(stream);
      }

      recordingCancelledRef.current = false;
      recordingStreamRef.current = stream;
      mediaRecorderRef.current = recorder;
      audioChunksRef.current = [];
      audioRecordSecondsRef.current = 0;

      recorder.ondataavailable = (ev: BlobEvent) => {
        if (ev.data && ev.data.size > 0) {
          audioChunksRef.current.push(ev.data);
        }
      };

      recorder.onerror = (event: any) => {
        console.error('MediaRecorder error:', event);
        setAudioError('Voice recording failed due to an unexpected audio capture error.');
        cancelAudioRecording();
      };

      recorder.onstop = async () => {
        const wasCancelled = recordingCancelledRef.current;
        const durationSec = Math.max(1, audioRecordSecondsRef.current);
        const chunks = [...audioChunksRef.current];
        const recordedMime = recorder.mimeType || mimeType || 'audio/webm';

        cleanupAudioRecordingResources();
        audioChunksRef.current = [];
        setIsRecordingAudio(false);
        setAudioRecordTimer(0);

        if (wasCancelled || !activeGroupId) {
          return;
        }

        const audioBlob = new Blob(chunks, { type: recordedMime });
        if (audioBlob.size === 0) {
          setAudioError('Recorded voice note was empty. Please speak into your microphone and try again.');
          return;
        }

        const senderUid = firebaseUser?.uid || auth.currentUser?.uid;
        if (!senderUid) {
          setAudioError('Please sign in to send voice notes.');
          return;
        }

        const ext = recordedMime.includes('mp4') ? 'm4a' : recordedMime.includes('ogg') ? 'ogg' : 'webm';
        const audioFile = new File([audioBlob], `voice_note_${Date.now()}.${ext}`, { type: recordedMime });

        setUploadingAudio(true);
        setAudioError(null);
        try {
          const uploaded = await uploadFileToStorage(
            audioFile,
            `groups/${activeGroupId}/audio`
          );

          const nowMs = Date.now();
          await addDoc(collection(db, 'groups', activeGroupId, 'messages'), {
            sender: userName,
            senderUid,
            text: `Voice Note (${formatAudioDuration(durationSec)})`,
            timestamp: new Date(nowMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            createdAtMs: nowMs,
            type: 'audio',
            mediaUrl: uploaded.downloadUrl,
            fileName: uploaded.fileName,
            audioDuration: formatAudioDuration(durationSec),
            reactions: {},
            isStarred: false,
            isPinned: false,
            readBy: [senderUid],
          });
          triggerToast('Voice note sent!');
        } catch (err: any) {
          console.error('Voice note upload error:', err);
          setAudioError(err?.message || 'Failed to upload voice note.');
        } finally {
          setUploadingAudio(false);
        }
      };

      recorder.start(250);
      setIsRecordingAudio(true);
      setAudioRecordTimer(0);
      audioTimerRef.current = setInterval(() => {
        audioRecordSecondsRef.current += 1;
        setAudioRecordTimer(audioRecordSecondsRef.current);
        // Auto-stop at 60 seconds so voice notes stay compact and upload reliably
        if (audioRecordSecondsRef.current >= 60 && mediaRecorderRef.current?.state === 'recording') {
          stopAndSendAudioRecording();
        }
      }, 1000);
    } catch (err: any) {
      cleanupAudioRecordingResources();
      setIsRecordingAudio(false);
      setAudioRecordTimer(0);
      setAudioError(diagnoseMediaError(err, 'voice'));
    }
  };

  const stopAndSendAudioRecording = () => {
    if (audioTimerRef.current) {
      clearInterval(audioTimerRef.current);
      audioTimerRef.current = null;
    }
    recordingCancelledRef.current = false;
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch (err: any) {
        cleanupAudioRecordingResources();
        setIsRecordingAudio(false);
        setAudioError(err?.message || 'Could not finish audio recording.');
      }
    } else {
      cleanupAudioRecordingResources();
      setIsRecordingAudio(false);
    }
  };

  const handleTogglePlayAudio = async (msg: Message) => {
    if (!msg.mediaUrl) {
      setAudioError('This older voice note has no recorded audio attached.');
      return;
    }

    // Pause if currently playing this message
    if (playingAudioId === msg.id && audioPlayerRef.current) {
      audioPlayerRef.current.pause();
      setPlayingAudioId(null);
      return;
    }

    // Stop any previously playing voice note
    if (audioPlayerRef.current) {
      audioPlayerRef.current.pause();
      audioPlayerRef.current = null;
    }

    try {
      setAudioError(null);
      const audio = new Audio(msg.mediaUrl);
      audioPlayerRef.current = audio;

      audio.ontimeupdate = () => {
        if (audio.duration && Number.isFinite(audio.duration) && audio.duration > 0) {
          const pct = Math.min(100, Math.round((audio.currentTime / audio.duration) * 100));
          setAudioPlaybackProgress((prev) => ({ ...prev, [msg.id]: pct }));
        }
      };

      audio.onended = () => {
        setPlayingAudioId(null);
        setAudioPlaybackProgress((prev) => ({ ...prev, [msg.id]: 0 }));
        audioPlayerRef.current = null;
      };

      audio.onerror = () => {
        setPlayingAudioId(null);
        setAudioError('Could not play this voice note in your browser.');
        audioPlayerRef.current = null;
      };

      setPlayingAudioId(msg.id);
      await audio.play();
    } catch (err: any) {
      setPlayingAudioId(null);
      setAudioError(err?.message || 'Browser blocked audio playback. Tap again to play.');
    }
  };

  // ==================== POLLING SYSTEM ====================
  const handleCreatePollSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeGroupId || !pollQuestion.trim() || pollOptions.filter(o => o.trim()).length < 2) return;

    try {
      const nowMs = Date.now();
      const newPoll: Poll = {
        id: 'poll-' + nowMs,
        question: pollQuestion.trim(),
        options: pollOptions.filter(o => o.trim()).map((opt, idx) => ({
          id: 'opt-' + idx,
          text: opt.trim(),
          votes: []
        })),
        createdBy: userName,
        createdAt: 'Just now',
        isMultipleChoice: pollIsMultiple,
        isClosed: false
      };

      const senderUid = firebaseUser?.uid || auth.currentUser?.uid;
      if (!senderUid) return;
      await addDoc(collection(db, 'groups', activeGroupId, 'messages'), {
        sender: userName,
        senderUid,
        text: `📊 Group Poll: ${pollQuestion.trim()}`,
        timestamp: new Date(nowMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        createdAtMs: nowMs,
        type: 'poll',
        poll: newPoll,
        readBy: [senderUid],
      });

      await addDoc(collection(db, 'groups', activeGroupId, 'notifications'), {
        title: 'New Group Poll',
        description: pollQuestion.trim(),
        time: 'Just now',
        read: false,
        type: 'poll'
      });

      setShowCreatePollModal(false);
      setPollQuestion('');
      setPollOptions(['Yes', 'No', 'Not Sure']);
      triggerToast('Poll published to Firestore!');
    } catch (err: any) {
      console.error(err);
      setChatError('Failed to publish poll: ' + err.message);
      triggerToast('Failed to publish poll: ' + err.message);
    }
  };

  const handleVotePoll = async (msgId: string, optionId: string, poll: Poll) => {
    if (!activeGroupId || poll.isClosed) return;

    try {
      const updatedOptions = poll.options.map(opt => {
        const hasVoted = opt.votes.includes(userName);
        if (opt.id === optionId) {
          return { ...opt, votes: hasVoted ? opt.votes.filter(u => u !== userName) : [...opt.votes, userName] };
        } else if (!poll.isMultipleChoice) {
          return { ...opt, votes: opt.votes.filter(u => u !== userName) };
        }
        return opt;
      });

      await updateDoc(doc(db, 'groups', activeGroupId, 'messages', msgId), {
        poll: { ...poll, options: updatedOptions }
      });
      triggerToast('Vote recorded in Firestore!');
    } catch (err: any) {
      console.error(err);
    }
  };

  // ==================== REAL FIREBASE STORAGE FILE UPLOADS ====================
  const handleFileUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setUploadError(null);

    if (!activeGroupId) return;
    if (!uploadTitle.trim()) {
      setUploadError('Please enter a file title.');
      return;
    }
    if (!selectedUploadFile) {
      setUploadError('Please select a file from your device before uploading.');
      return;
    }

    try {
      setUploadProgress(1);
      const uploaded = await uploadFileToStorage(
        selectedUploadFile,
        `groups/${activeGroupId}/files`,
        (pct) => setUploadProgress(pct)
      );

      const uploaderUid = firebaseUser?.uid || auth.currentUser?.uid;
      if (!uploaderUid) {
        throw new Error('You must be signed in to upload files.');
      }

      await addDoc(collection(db, 'groups', activeGroupId, 'files'), {
        title: uploadTitle.trim(),
        subject: uploadSubject,
        description: uploadDesc.trim() || 'Shared study document.',
        fileName: uploaded.fileName,
        fileType: uploaded.fileType,
        fileSize: uploaded.fileSize,
        mimeType: uploaded.mimeType,
        storagePath: uploaded.storagePath,
        uploader: userName,
        uploaderUid,
        date: new Date().toLocaleDateString(),
        fileUrl: uploaded.downloadUrl,
      });

      await addDoc(collection(db, 'groups', activeGroupId, 'notifications'), {
        title: 'New Shared File',
        description: `${userName} uploaded ${uploadTitle.trim()} (${formatFileSize(uploaded.fileSize)})`,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        read: false,
        type: 'assignment',
      });

      setShowUploadFileModal(false);
      setUploadTitle('');
      setUploadDesc('');
      setUploadFileName('');
      setSelectedUploadFile(null);
      setUploadProgress(null);
      triggerToast(
        uploaded.storageMode === 'firebase-storage'
          ? 'File uploaded to Firebase Storage and saved!'
          : 'File uploaded and synced with your group!'
      );
    } catch (err: any) {
      console.error('Firebase Storage upload error:', err);
      setUploadProgress(null);
      setUploadError(err.message || 'Failed to upload file to Firebase Storage.');
    }
  };

  const handleTimetableFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activeGroupId) return;

    if (!file.type.startsWith('image/')) {
      setTimetableUploadError('Please select a valid image file (JPG, PNG, WebP) for the timetable.');
      return;
    }

    setTimetableUploadError(null);
    setTimetableUploadProgress(1);
    try {
      const uploaded = await uploadFileToStorage(
        file,
        `groups/${activeGroupId}/timetable`,
        (pct) => setTimetableUploadProgress(pct)
      );

      await updateDoc(doc(db, 'groups', activeGroupId), {
        timetablePhotoUrl: uploaded.downloadUrl,
        timetableUploader: userName,
        timetableDate: new Date().toLocaleDateString(),
      });

      await addDoc(collection(db, 'groups', activeGroupId, 'notifications'), {
        title: 'Timetable Updated',
        description: `${userName} uploaded a new timetable photo.`,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        read: false,
        type: 'timetable',
      });

      setTimetableUploadProgress(null);
      triggerToast(
        uploaded.storageMode === 'firebase-storage'
          ? 'Timetable photo uploaded to Firebase Storage!'
          : 'Timetable photo uploaded and synced with your group!'
      );
    } catch (err: any) {
      console.error('Timetable upload error:', err);
      setTimetableUploadProgress(null);
      setTimetableUploadError(err.message || 'Failed to upload timetable photo.');
    }
  };

  const handleChatAttachmentSelected = async (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: 'image' | 'document'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activeGroupId) return;

    setChatUploadError(null);
    setChatUploadProgress(1);
    try {
      const uploaded = await uploadFileToStorage(
        file,
        `groups/${activeGroupId}/chat`,
        (pct) => setChatUploadProgress(pct)
      );

      const isImg = uploaded.mimeType.startsWith('image/');
      const resolvedType = isImg ? 'image' : kind;

      const senderUid = firebaseUser?.uid || auth.currentUser?.uid;
      if (!senderUid) {
        throw new Error('You must be signed in to share attachments.');
      }

      const nowMs = Date.now();
      await addDoc(collection(db, 'groups', activeGroupId, 'messages'), {
        sender: userName,
        senderUid,
        text: isImg ? uploaded.fileName : `${uploaded.fileName} (${formatFileSize(uploaded.fileSize)})`,
        timestamp: new Date(nowMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        createdAtMs: nowMs,
        type: resolvedType,
        mediaUrl: uploaded.downloadUrl,
        fileName: uploaded.fileName,
        replyTo: replyingTo ? { id: replyingTo.id, sender: replyingTo.sender, text: replyingTo.text } : null,
        reactions: {},
        isStarred: false,
        isPinned: false,
        readBy: [senderUid],
      });

      setChatUploadProgress(null);
      setReplyingTo(null);
      triggerToast(`${isImg ? 'Photo' : 'Document'} shared in group chat!`);
    } catch (err: any) {
      console.error('Chat attachment upload error:', err);
      setChatUploadProgress(null);
      setChatUploadError(err.message || 'Failed to upload attachment.');
    }
  };

  const handleShareFileLink = async (title: string, url: string) => {
    if (!url || url === '#') {
      triggerToast('This file has no downloadable URL stored.');
      return;
    }
    try {
      if (navigator.share) {
        await navigator.share({ title, url });
      } else {
        await navigator.clipboard.writeText(url);
        triggerToast('Download link copied to clipboard!');
      }
    } catch {
      try {
        await navigator.clipboard.writeText(url);
        triggerToast('Download link copied to clipboard!');
      } catch {
        triggerToast('Could not copy link.');
      }
    }
  };

  // ==================== IN-APP WEBRTC CALLING + FIRESTORE SIGNALING ====================
  const [isCalling, setIsCalling] = useState(false);

  const cleanupCallUI = (playEndTone = true) => {
    stopIncomingRingtone();
    activeCallSessionRef.current = null;
    setLocalStream(null);
    setRemoteStream(null);
    setActiveCallType(null);
    setCallPhase('idle');
    setCallPeerName('');
    setCallPeerInfo('');
    setAudioAutoplayBlocked(false);
    setCanSwitchCamera(false);
    setSwitchingCamera(false);
    if (localVideoRef.current) localVideoRef.current.srcObject = null;
    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
    if (remoteAudioRef.current) remoteAudioRef.current.srcObject = null;
    if (playEndTone) {
      const cfg = soundConfigRef.current;
      if (cfg.notificationSoundsEnabled && !cfg.isGroupMuted && cfg.soundPreferences.callEnded) {
        playNotificationSound('callEnded', cfg.notificationToneStyle);
      }
    }
  };

  const handleUnlockCallAudio = () => {
    const targetEl = activeCallType === 'video' ? remoteVideoRef.current : remoteAudioRef.current;
    if (targetEl) {
      targetEl.muted = false;
      targetEl
        .play()
        .then(() => {
          setSpeakerOn(true);
          setAudioAutoplayBlocked(false);
        })
        .catch((err) => {
          setCallError(`Could not unlock audio playback: ${err?.message || 'Blocked by browser.'}`);
        });
    }
  };

  const handleSwitchCamera = async () => {
    const session = activeCallSessionRef.current;
    if (!session || switchingCamera || activeCallType !== 'video') return;
    setSwitchingCamera(true);
    try {
      const { nextStream } = await switchCallCamera(session);
      nextStream.getVideoTracks().forEach((t) => {
        t.enabled = !videoMuted;
      });
      nextStream.getAudioTracks().forEach((t) => {
        t.enabled = !callMuted;
      });
      setLocalStream(nextStream);
    } catch (err: any) {
      setCallError(err?.message || 'Unable to switch camera on this device.');
    } finally {
      setSwitchingCamera(false);
    }
  };

  const handleStartCall = async (type: CallType) => {
    if (isStartingCallRef.current || isCalling || activeCallType || !activeGroupId || !currentGroup) return;
    const activeUser = firebaseUser || auth.currentUser;
    const callerUid = activeUser?.uid;
    if (!callerUid) {
      setCallError('You must be signed in with your ZILLA CAMPUS account to start a call.');
      return;
    }

    // Prevent repeated getUserMedia calls inside restricted preview iframe
    if (isRestrictedPreviewIframe()) {
      setCallError(diagnoseMediaError({ name: 'PreviewIframeBlockedError' }, type));
      return;
    }

    isStartingCallRef.current = true;
    setIsCalling(true);
    setCallError(null);
    setCallMuted(false);
    setVideoMuted(false);
    setSpeakerOn(true);
    setAudioAutoplayBlocked(false);
    setCallPeerName(currentGroup.name);
    setCallPeerInfo(`${currentGroup.branch} • Waiting for group member to answer`);

    try {
      const idToken = await activeUser.getIdToken().catch(() => undefined);
      const iceConfig = await fetchIceServers(idToken);
      setTurnStatus(iceConfig);

      const session = await startOutgoingCall({
        groupId: activeGroupId,
        type,
        callerUid,
        callerName: userName,
        callerRollNumber: userRollNumber,
        callerBranch: userBranch,
        idToken,
        iceServers: iceConfig.iceServers,
        turnConfigured: iceConfig.turnConfigured,
        onRemoteStream: (stream) => setRemoteStream(stream),
        onPhaseChange: (phase) => {
          setCallPhase(phase);
          if (phase === 'failed') {
            setCallError(
              iceConfig.turnConfigured
                ? 'WebRTC peer connection failed. Please check both devices’ network connectivity and retry.'
                : 'WebRTC peer connection failed. TURN relay is not configured on the server; calls across different networks or strict firewalls require TURN.'
            );
          }
        },
        onCalleeJoined: (calleeName) => {
          setCallPeerName(calleeName);
          setCallPeerInfo(`${currentGroup.name} • In Call`);
        },
        onSignalingError: (message) => {
          setCallError(message);
        },
        onRemoteEnded: async (reason) => {
          const current = activeCallSessionRef.current;
          activeCallSessionRef.current = null;
          await terminateCallSession(current);
          cleanupCallUI(true);
          if (reason === 'missed') {
            triggerToast('Call timed out after 60s — no one answered.');
          } else if (reason === 'rejected') {
            triggerToast('Call was declined.');
          } else {
            triggerToast('Call ended by remote participant.');
          }
        },
      });

      activeCallSessionRef.current = session;
      setLocalStream(session.localStream);
      setActiveCallType(type);
    } catch (err: any) {
      console.warn('WebRTC call setup error:', err);
      const reason = diagnoseMediaError(err, type);
      setCallError(reason);
      cleanupCallUI(false);
    } finally {
      isStartingCallRef.current = false;
      setIsCalling(false);
    }
  };

  const handleAcceptIncomingCall = async () => {
    if (!incomingCall || isStartingCallRef.current || isCalling) return;
    const activeUser = firebaseUser || auth.currentUser;
    const calleeUid = activeUser?.uid;
    if (!calleeUid) return;

    const callToAccept = incomingCall;
    stopIncomingRingtone();

    if (isRestrictedPreviewIframe()) {
      setIncomingCall(null);
      dismissedCallIdsRef.current.add(callToAccept.id);
      setCallError(diagnoseMediaError({ name: 'PreviewIframeBlockedError' }, callToAccept.type));
      return;
    }

    isStartingCallRef.current = true;
    setIncomingCall(null);
    setIsCalling(true);
    setCallError(null);
    setCallMuted(false);
    setVideoMuted(false);
    setSpeakerOn(true);
    setAudioAutoplayBlocked(false);
    setCallPeerName(callToAccept.callerName);
    setCallPeerInfo(`${callToAccept.callerBranch}${callToAccept.callerRollNumber ? ` • ${callToAccept.callerRollNumber}` : ''}`);

    try {
      const idToken = await activeUser.getIdToken().catch(() => undefined);
      const iceConfig = await fetchIceServers(idToken);
      setTurnStatus(iceConfig);

      const session = await acceptIncomingCall({
        call: callToAccept,
        calleeUid,
        calleeName: userName,
        idToken,
        iceServers: iceConfig.iceServers,
        turnConfigured: iceConfig.turnConfigured,
        onRemoteStream: (stream) => setRemoteStream(stream),
        onPhaseChange: (phase) => {
          setCallPhase(phase);
          if (phase === 'failed') {
            setCallError(
              iceConfig.turnConfigured
                ? 'WebRTC connection failed. Please check both devices’ network connectivity.'
                : 'WebRTC connection failed. TURN relay is not configured on the server; calls across separate networks require a TURN server.'
            );
          }
        },
        onSignalingError: (message) => {
          setCallError(message);
        },
        onRemoteEnded: async (reason) => {
          const current = activeCallSessionRef.current;
          activeCallSessionRef.current = null;
          await terminateCallSession(current);
          cleanupCallUI(true);
          triggerToast(reason === 'missed' ? 'Call timed out.' : 'Call ended by caller.');
        },
      });

      activeCallSessionRef.current = session;
      setLocalStream(session.localStream);
      setActiveCallType(callToAccept.type);
    } catch (err: any) {
      console.warn('Failed to accept incoming call:', err);
      const reason =
        err?.message &&
        (err.message.includes('already') ||
          err.message.includes('no longer active') ||
          err.message.includes('expired'))
          ? err.message
          : diagnoseMediaError(err, callToAccept.type);
      setCallError(reason);
      cleanupCallUI(false);
    } finally {
      isStartingCallRef.current = false;
      setIsCalling(false);
    }
  };

  const handleRejectIncomingCall = async () => {
    if (!incomingCall) return;
    stopIncomingRingtone();
    const callToReject = incomingCall;
    const rejectorUid = firebaseUser?.uid || auth.currentUser?.uid || '';
    const memberCount = currentGroup?.membersCount || currentGroup?.members.length || 2;
    dismissedCallIdsRef.current.add(callToReject.id);
    setIncomingCall(null);

    try {
      const outcome = await rejectIncomingCall(
        callToReject.groupId,
        callToReject.id,
        rejectorUid,
        memberCount
      );
      triggerToast(
        outcome === 'rejected_for_all'
          ? 'Incoming call declined.'
          : 'Call dismissed for you (other group members can still answer).'
      );
    } catch (err: any) {
      console.warn('Error declining call:', err);
      setCallError(`Failed to decline call cleanly: ${err?.message || 'Network error.'}`);
    }
  };

  const handleEndCall = async () => {
    const session = activeCallSessionRef.current;
    // Clear ref synchronously before awaiting so duplicate clicks or remote callbacks cannot race
    activeCallSessionRef.current = null;
    try {
      await terminateCallSession(session);
    } catch (err: any) {
      setCallError(`Error while ending call: ${err?.message || 'Cleanup issue.'}`);
    } finally {
      cleanupCallUI(true);
      triggerToast('Call ended.');
    }
  };

  const handleSaveProfile = async () => {
    const cleanName = userName.trim();
    const cleanRoll = userRollNumber.trim().toUpperCase();
    if (!cleanName || !cleanRoll) {
      triggerToast('Full Name and Roll Number cannot be empty.');
      return;
    }

    setSavingProfile(true);
    try {
      setUserName(cleanName);
      setUserRollNumber(cleanRoll);
      const uid = firebaseUser?.uid || auth.currentUser?.uid;
      if (uid) {
        await setDoc(
          doc(db, 'users', uid),
          {
            fullName: cleanName,
            rollNumber: cleanRoll,
            branch: userBranch,
          },
          { merge: true }
        );
        if (activeGroupId) {
          const memberByUid = doc(db, 'groups', activeGroupId, 'members', uid);
          const snap = await getDoc(memberByUid);
          if (snap.exists()) {
            await updateDoc(memberByUid, {
              fullName: cleanName,
              rollNumber: cleanRoll,
              branch: userBranch,
            });
          } else {
            const existingByUid = await getDocs(
              query(collection(db, 'groups', activeGroupId, 'members'), where('uid', '==', uid))
            );
            if (!existingByUid.empty) {
              await updateDoc(existingByUid.docs[0].ref, {
                fullName: cleanName,
                rollNumber: cleanRoll,
                branch: userBranch,
              });
            }
          }
        }
      }
      triggerToast('Profile saved to Cloud Firestore!');
    } catch (err: any) {
      console.error('Error saving profile:', err);
      triggerToast('Failed to save profile: ' + err.message);
    } finally {
      setSavingProfile(false);
    }
  };

  // ==================== AI STUDY ASSISTANT ====================
  const handleSendAiPrompt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiPromptInput.trim()) return;

    const userQ = aiPromptInput.trim();
    if (userQ.length > 3500) {
      triggerToast('Question is too long. Please keep prompts under 3,500 characters.');
      return;
    }

    const currentUser = auth.currentUser;
    if (!currentUser) {
      triggerToast('Please sign in to use the AI Study Assistant.');
      return;
    }

    setAiPromptInput('');
    setAiChatMessages(prev => [...prev, { role: 'user', text: userQ, time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) }]);
    setAiLoading(true);

    try {
      const idToken = await currentUser.getIdToken();
      const langInstruction = aiLanguage === 'Telugu' 
        ? 'Respond thoroughly and clearly in Telugu (తెలుగులో వివరించండి).' 
        : 'Respond clearly in simple English.';

      const prompt = `You are Zilla Campus AI Study Assistant for ${currentGroup?.branch || 'Engineering'} college students. ${langInstruction}\n\nQuestion: ${userQ}`;

      const response = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ prompt }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Failed to generate AI response');
      }

      const reply = data.text || 'No response generated.';
      setAiChatMessages(prev => [...prev, { role: 'assistant', text: reply, time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) }]);
    } catch (err: any) {
      console.error(err);
      setAiChatMessages(prev => [...prev, { role: 'assistant', text: `Could not reach Gemini AI: ${err.message || 'Check server GEMINI_API_KEY configuration.'}`, time: 'Just now' }]);
    } finally {
      setAiLoading(false);
    }
  };

  const handleQuickAiPrompt = (promptType: string) => {
    let q = '';
    if (promptType === '2mark') q = 'Generate important 2-mark short questions and answers for semester exams.';
    if (promptType === '5mark') q = 'Generate 5-mark conceptual essay questions with structured answers.';
    if (promptType === '10mark') q = 'Generate 10-mark long answer derivations / architectural explanations.';
    if (promptType === 'mcq') q = 'Generate 5 practice MCQs with correct options and explanations.';
    if (promptType === 'summary') q = 'Summarize core unit concepts in easy revision bullet points.';
    if (q) setAiPromptInput(q);
  };

  // ==================== RENDER: 1. SPLASH SCREEN ====================
  if (authScreen === 'splash') {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col items-center justify-center p-4 font-sans selection:bg-indigo-500 selection:text-white">
        <div className="flex flex-col items-center space-y-6 animate-in fade-in zoom-in duration-500">
          <div className="h-24 w-24 rounded-3xl bg-gradient-to-tr from-indigo-600 via-purple-600 to-pink-500 flex items-center justify-center shadow-2xl shadow-indigo-600/50 animate-pulse">
            <GraduationCap className="h-14 w-14 text-white" />
          </div>
          <div className="text-center space-y-2">
            <h1 className="text-3xl font-extrabold tracking-tight bg-gradient-to-r from-white via-indigo-200 to-indigo-400 bg-clip-text text-transparent">
              ZILLA CAMPUS
            </h1>
            <p className="text-xs text-slate-400 font-medium tracking-wide">Your Campus. Your Community.</p>
          </div>
          <div className="flex items-center space-x-2 pt-4">
            <div className="w-2.5 h-2.5 rounded-full bg-indigo-500 animate-bounce"></div>
            <div className="w-2.5 h-2.5 rounded-full bg-purple-500 animate-bounce [animation-delay:0.2s]"></div>
            <div className="w-2.5 h-2.5 rounded-full bg-pink-500 animate-bounce [animation-delay:0.4s]"></div>
          </div>
        </div>
      </div>
    );
  }

  // ==================== RENDER: 2. WELCOME SCREEN ====================
  if (authScreen === 'welcome') {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col items-center justify-center p-4 font-sans selection:bg-indigo-500 selection:text-white">
        <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-8 shadow-2xl space-y-8 animate-in fade-in duration-300">
          <div className="text-center space-y-3">
            <div className="h-20 w-20 rounded-2xl bg-gradient-to-tr from-indigo-600 via-purple-600 to-pink-500 flex items-center justify-center mx-auto shadow-xl shadow-indigo-500/30">
              <GraduationCap className="h-11 w-11 text-white" />
            </div>
            <h1 className="text-3xl font-extrabold tracking-tight bg-gradient-to-r from-white via-indigo-200 to-indigo-400 bg-clip-text text-transparent">
              ZILLA CAMPUS
            </h1>
            <p className="text-sm font-semibold text-indigo-300">Your Campus. Your Community.</p>
            <p className="text-xs text-slate-400 pt-1">Connect with college peers, smart timetable, group chats, and AI study tutor.</p>
          </div>

          <div className="space-y-4 pt-4">
            <button
              onClick={() => setAuthScreen('login')}
              className="w-full py-4 rounded-2xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white font-bold shadow-lg shadow-indigo-600/30 transition-all flex items-center justify-center space-x-3 text-sm"
            >
              <LogIn className="h-5 w-5" />
              <span>Login</span>
            </button>

            <button
              onClick={() => setAuthScreen('signup')}
              className="w-full py-4 rounded-2xl bg-slate-800 hover:bg-slate-700 text-white font-bold border border-slate-700 shadow-lg shadow-slate-900/50 transition-all flex items-center justify-center space-x-3 text-sm"
            >
              <UserPlus className="h-5 w-5 text-indigo-400" />
              <span>Create Account</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ==================== RENDER: 3. SIGN UP SCREEN ====================
  if (authScreen === 'signup') {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col items-center justify-center p-4 font-sans">
        {successToast && (
          <div className="fixed bottom-6 right-6 z-50 bg-emerald-600 text-white px-6 py-3.5 rounded-2xl shadow-2xl flex items-center space-x-3 border border-emerald-400/40">
            <CheckCircle2 className="h-5 w-5 text-emerald-200" />
            <span className="text-sm font-semibold">{successToast}</span>
          </div>
        )}

        <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-8 shadow-2xl space-y-6 animate-in fade-in duration-300">
          <div className="flex items-center justify-between pb-2 border-b border-slate-800">
            <h3 className="text-lg font-extrabold text-white">Create Student Account</h3>
            <button onClick={() => setAuthScreen('welcome')} className="text-xs text-indigo-400 hover:underline">← Back</button>
          </div>

          <form onSubmit={handleSignUp} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">Full Name</label>
              <input
                type="text"
                placeholder="e.g. Alex Rivers"
                value={authFullName}
                onChange={(e) => setAuthFullName(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-sm text-slate-100 placeholder-slate-600 focus:outline-none focus:border-indigo-500"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">College Email</label>
              <input
                type="email"
                placeholder="e.g. alex@zillatech.edu"
                value={authEmail}
                onChange={(e) => setAuthEmail(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-sm text-slate-100 placeholder-slate-600 focus:outline-none focus:border-indigo-500"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">Password</label>
              <input
                type="password"
                placeholder="At least 6 characters"
                value={authPassword}
                onChange={(e) => setAuthPassword(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-sm text-slate-100 placeholder-slate-600 focus:outline-none focus:border-indigo-500"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">Confirm Password</label>
              <input
                type="password"
                placeholder="Re-enter password"
                value={authConfirmPassword}
                onChange={(e) => setAuthConfirmPassword(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-sm text-slate-100 placeholder-slate-600 focus:outline-none focus:border-indigo-500"
                required
              />
            </div>

            {authError && (
              <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 p-3 rounded-xl">{authError}</p>
            )}

            <div className="pt-2">
              <button
                type="submit"
                disabled={authLoading}
                className="w-full py-4 rounded-2xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white font-bold shadow-lg shadow-indigo-600/30 transition-all text-sm flex items-center justify-center space-x-2 disabled:opacity-50"
              >
                {authLoading ? <RefreshCw className="h-5 w-5 animate-spin" /> : <span>Create Account & Continue</span>}
              </button>
            </div>
          </form>

          <p className="text-xs text-center text-slate-400">
            Already have an account?{' '}
            <button onClick={() => setAuthScreen('login')} className="text-indigo-400 font-semibold hover:underline">
              Login here
            </button>
          </p>
        </div>
      </div>
    );
  }

  // ==================== RENDER: 4. LOGIN SCREEN ====================
  if (authScreen === 'login') {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col items-center justify-center p-4 font-sans">
        {successToast && (
          <div className="fixed bottom-6 right-6 z-50 bg-emerald-600 text-white px-6 py-3.5 rounded-2xl shadow-2xl flex items-center space-x-3 border border-emerald-400/40">
            <CheckCircle2 className="h-5 w-5 text-emerald-200" />
            <span className="text-sm font-semibold">{successToast}</span>
          </div>
        )}

        <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-8 shadow-2xl space-y-6 animate-in fade-in duration-300">
          <div className="flex items-center justify-between pb-2 border-b border-slate-800">
            <h3 className="text-lg font-extrabold text-white">Student Login</h3>
            <button onClick={() => setAuthScreen('welcome')} className="text-xs text-indigo-400 hover:underline">← Back</button>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">Email Address</label>
              <input
                type="email"
                placeholder="e.g. alex@zillatech.edu"
                value={authEmail}
                onChange={(e) => setAuthEmail(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-sm text-slate-100 placeholder-slate-600 focus:outline-none focus:border-indigo-500"
                required
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider">Password</label>
                <button type="button" onClick={() => setAuthScreen('forgot')} className="text-xs text-indigo-400 hover:underline">Forgot?</button>
              </div>
              <input
                type="password"
                placeholder="Your password"
                value={authPassword}
                onChange={(e) => setAuthPassword(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-sm text-slate-100 placeholder-slate-600 focus:outline-none focus:border-indigo-500"
                required
              />
            </div>

            {authError && (
              <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 p-3 rounded-xl">{authError}</p>
            )}

            <div className="pt-2">
              <button
                type="submit"
                disabled={authLoading}
                className="w-full py-4 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold shadow-lg shadow-indigo-600/30 transition-all text-sm flex items-center justify-center space-x-2 disabled:opacity-50"
              >
                {authLoading ? <RefreshCw className="h-5 w-5 animate-spin" /> : <span>Login to Zilla Campus</span>}
              </button>
            </div>
          </form>

          <p className="text-xs text-center text-slate-400">
            Don't have an account?{' '}
            <button onClick={() => setAuthScreen('signup')} className="text-indigo-400 font-semibold hover:underline">
              Create Account
            </button>
          </p>
        </div>
      </div>
    );
  }

  // ==================== RENDER: FORGOT PASSWORD SCREEN ====================
  if (authScreen === 'forgot') {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col items-center justify-center p-4 font-sans">
        <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-8 shadow-2xl space-y-6 animate-in fade-in duration-300">
          <div className="flex items-center justify-between pb-2 border-b border-slate-800">
            <h3 className="text-lg font-extrabold text-white">Reset Password</h3>
            <button onClick={() => setAuthScreen('login')} className="text-xs text-indigo-400 hover:underline">← Back to Login</button>
          </div>

          <form onSubmit={handleForgotPassword} className="space-y-4">
            <p className="text-xs text-slate-300">Enter your account email and we will send you a secure password reset link.</p>
            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">Email Address</label>
              <input
                type="email"
                placeholder="e.g. alex@zillatech.edu"
                value={authEmail}
                onChange={(e) => setAuthEmail(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-sm text-slate-100 placeholder-slate-600 focus:outline-none focus:border-indigo-500"
                required
              />
            </div>

            {authError && (
              <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 p-3 rounded-xl">{authError}</p>
            )}

            <div className="pt-2">
              <button
                type="submit"
                disabled={authLoading}
                className="w-full py-4 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold shadow-lg shadow-indigo-600/30 transition-all text-sm flex items-center justify-center space-x-2 disabled:opacity-50"
              >
                {authLoading ? <RefreshCw className="h-5 w-5 animate-spin" /> : <span>Send Reset Link</span>}
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  // ==================== RENDER: GROUP SETUP SCREEN (CREATE OR JOIN) ====================
  if (authScreen === 'group_setup') {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col items-center justify-center p-4 font-sans selection:bg-indigo-500 selection:text-white">
        {successToast && (
          <div className="fixed bottom-6 right-6 z-50 bg-emerald-600 text-white px-6 py-3.5 rounded-2xl shadow-2xl flex items-center space-x-3 border border-emerald-400/40">
            <CheckCircle2 className="h-5 w-5 text-emerald-200" />
            <span className="text-sm font-semibold">{successToast}</span>
          </div>
        )}

        <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-8 shadow-2xl space-y-8 animate-in fade-in duration-300">
          <div className="text-center space-y-2">
            <div className="h-14 w-14 rounded-2xl bg-gradient-to-tr from-indigo-600 to-purple-600 flex items-center justify-center mx-auto shadow-xl">
              <Users className="h-7 w-7 text-white" />
            </div>
            <h2 className="text-2xl font-extrabold text-white">Setup Your Study Group</h2>
            <p className="text-xs text-slate-400">Create a new group or join with a 6-digit code</p>
          </div>

          {groupSetupMode === 'choice' && (
            <div className="space-y-4">
              <button
                onClick={() => setGroupSetupMode('create')}
                className="w-full py-4 rounded-2xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white font-bold shadow-lg shadow-indigo-600/30 transition-all flex items-center justify-center space-x-3 text-sm"
              >
                <PlusCircle className="h-5 w-5" />
                <span>Create New Group</span>
              </button>

              <button
                onClick={() => setGroupSetupMode('join')}
                className="w-full py-4 rounded-2xl bg-slate-800 hover:bg-slate-700 text-white font-bold border border-slate-700 shadow-lg transition-all flex items-center justify-center space-x-3 text-sm"
              >
                <LogIn className="h-5 w-5 text-indigo-400" />
                <span>Join Group with Code</span>
              </button>

              <div className="pt-4 border-t border-slate-800 flex justify-between items-center">
                <span className="text-xs text-slate-400">{firebaseUser?.email}</span>
                <button onClick={handleLogout} className="text-xs text-red-400 hover:underline flex items-center space-x-1">
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Logout</span>
                </button>
              </div>
            </div>
          )}

          {groupSetupMode === 'create' && (
            <form onSubmit={handleCreateGroupSubmit} noValidate className="space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                <h3 className="text-sm font-bold text-white">Create Firestore Study Group</h3>
                <button type="button" onClick={() => { setJoinError(''); setGroupSetupMode('choice'); }} className="text-xs text-indigo-400 hover:underline">← Back</button>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">Student Full Name</label>
                <input
                  type="text"
                  placeholder="e.g. Alex Rivers"
                  value={createFullName}
                  onChange={(e) => { setCreateFullName(e.target.value); if (joinError) setJoinError(''); }}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-sm text-slate-100 placeholder-slate-600 focus:outline-none focus:border-indigo-500"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">Roll Number</label>
                <input
                  type="text"
                  placeholder="e.g. 22BCSE01"
                  value={createRollNumber}
                  onChange={(e) => { setCreateRollNumber(e.target.value); if (joinError) setJoinError(''); }}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-sm text-slate-100 placeholder-slate-600 focus:outline-none focus:border-indigo-500 uppercase"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">Branch</label>
                <select
                  value={createBranch}
                  onChange={(e) => setCreateBranch(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-sm text-slate-100 focus:outline-none focus:border-indigo-500"
                >
                  {BRANCH_OPTIONS.map(b => <option key={b} value={b}>{b}</option>)}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">Group Name</label>
                <input
                  type="text"
                  placeholder="e.g. Zilla CS AI Hub 2026"
                  value={createGroupName}
                  onChange={(e) => { setCreateGroupName(e.target.value); if (joinError) setJoinError(''); }}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-sm text-slate-100 placeholder-slate-600 focus:outline-none focus:border-indigo-500"
                  required
                />
              </div>

              {joinError && (
                <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 p-3 rounded-xl">{joinError}</p>
              )}

              <div className="pt-2">
                <button
                  type="submit"
                  className="w-full py-4 rounded-2xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white font-bold shadow-lg shadow-indigo-600/30 transition-all text-sm"
                >
                  Create & Save to Firestore
                </button>
              </div>
            </form>
          )}

          {groupSetupMode === 'join' && (
            <form onSubmit={handleJoinGroupSubmit} noValidate className="space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                <h3 className="text-sm font-bold text-white">Join Firestore Group</h3>
                <button type="button" onClick={() => { setJoinError(''); setGroupSetupMode('choice'); }} className="text-xs text-indigo-400 hover:underline">← Back</button>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">Full Name</label>
                <input
                  type="text"
                  placeholder="e.g. Sarah Chen"
                  value={joinFullName}
                  onChange={(e) => { setJoinFullName(e.target.value); if (joinError) setJoinError(''); }}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-sm text-slate-100 placeholder-slate-600 focus:outline-none focus:border-indigo-500"
                  required
                />
              </div>

              <div>
                <label htmlFor="join-roll-number" className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">Roll Number</label>
                <input
                  id="join-roll-number"
                  type="text"
                  placeholder="e.g. 22BCSE02"
                  value={joinRollNumber}
                  onChange={(e) => { setJoinRollNumber(e.target.value); if (joinError) setJoinError(''); }}
                  autoComplete="off"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-sm text-slate-100 placeholder-slate-600 focus:outline-none focus:border-indigo-500 uppercase"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">Branch</label>
                <select
                  value={joinBranch}
                  onChange={(e) => setJoinBranch(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-sm text-slate-100 focus:outline-none focus:border-indigo-500"
                >
                  {BRANCH_OPTIONS.map(b => <option key={b} value={b}>{b}</option>)}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">6-Digit Group Code</label>
                <input
                  type="text"
                  maxLength={6}
                  placeholder="e.g. 748291"
                  value={joinCodeInput}
                  onChange={(e) => { setJoinCodeInput(e.target.value); if (joinError) setJoinError(''); }}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3.5 text-lg font-mono text-indigo-300 placeholder-slate-600 focus:outline-none focus:border-indigo-500 tracking-widest text-center"
                  required
                />
              </div>

              {joinError && (
                <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 p-3 rounded-xl">{joinError}</p>
              )}

              <div className="pt-2">
                <button
                  type="submit"
                  className="w-full py-4 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold shadow-lg shadow-indigo-600/30 transition-all text-sm flex items-center justify-center space-x-2"
                >
                  <span>Join Firestore Group</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    );
  }

  // If loading group data
  if (loadingGroup || !currentGroup) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col items-center justify-center p-4 font-sans">
        <div className="flex flex-col items-center space-y-4">
          <RefreshCw className="h-10 w-10 text-indigo-500 animate-spin" />
          <p className="text-sm font-semibold text-slate-300">Synchronizing Zilla Campus with Cloud Firestore...</p>
        </div>
      </div>
    );
  }

  const isHost = currentGroup.host === userName || currentGroup.hostUid === firebaseUser?.uid;
  const unreadNotificationsCount = (currentGroup.notifications || []).filter(n => !n.read).length;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans pb-24 selection:bg-indigo-500 selection:text-white">
      {/* Toast Notification */}
      {successToast && (
        <div className="fixed bottom-20 right-6 z-50 bg-emerald-600 text-white px-6 py-3.5 rounded-2xl shadow-2xl flex items-center space-x-3 border border-emerald-400/40 animate-in slide-in-from-bottom-5 duration-300">
          <CheckCircle2 className="h-5 w-5 text-emerald-200" />
          <span className="text-sm font-semibold">{successToast}</span>
        </div>
      )}

      {/* ==================== FULL SCREEN TIMETABLE VIEWER MODAL ==================== */}
      {fullScreenImage && (
        <div className="fixed inset-0 z-50 bg-black/95 backdrop-blur-2xl flex flex-col items-center justify-between p-4 sm:p-8 animate-in fade-in duration-300">
          <div className="w-full max-w-4xl flex items-center justify-between bg-slate-900/80 px-6 py-3 rounded-2xl border border-slate-800">
            <div className="flex items-center space-x-3">
              <ImageIcon className="h-5 w-5 text-purple-400" />
              <div>
                <h4 className="text-sm font-bold text-white">Timetable Photo Viewer</h4>
                <p className="text-[11px] text-slate-400">Uploaded by {currentGroup.timetableUploader} ({currentGroup.timetableDate})</p>
              </div>
            </div>

            <div className="flex items-center space-x-2">
              <button
                onClick={() => setImageZoomLevel(prev => Math.min(prev + 0.25, 3))}
                className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white transition-colors"
                title="Zoom In"
              >
                <ZoomIn className="h-4 w-4" />
              </button>
              <button
                onClick={() => setImageZoomLevel(prev => Math.max(prev - 0.25, 0.5))}
                className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white transition-colors"
                title="Zoom Out"
              >
                <ZoomOut className="h-4 w-4" />
              </button>
              <button
                onClick={() => setImageRotation(prev => (prev + 90) % 360)}
                className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white transition-colors"
                title="Rotate"
              >
                <RotateCw className="h-4 w-4" />
              </button>
              <button
                onClick={() => {
                  const link = document.createElement('a');
                  link.href = fullScreenImage;
                  link.download = 'Zilla_Campus_Timetable.jpg';
                  link.click();
                  triggerToast('Timetable downloaded successfully!');
                }}
                className="p-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white transition-colors"
                title="Download"
              >
                <Download className="h-4 w-4" />
              </button>
              <button
                onClick={() => {
                  navigator.clipboard.writeText(fullScreenImage);
                  triggerToast('Timetable image link copied!');
                }}
                className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white transition-colors"
                title="Share"
              >
                <Share2 className="h-4 w-4" />
              </button>
              <button
                onClick={() => setFullScreenImage(null)}
                className="p-2 rounded-xl bg-red-600/20 text-red-400 hover:bg-red-600/30 transition-colors"
                title="Close Viewer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          <div className="flex-1 flex items-center justify-center overflow-hidden my-4 w-full">
            <div className="relative overflow-auto max-h-[80vh] max-w-[90vw] p-4 flex items-center justify-center">
              <img
                src={fullScreenImage}
                alt="Timetable Full View"
                style={{
                  transform: `scale(${imageZoomLevel}) rotate(${imageRotation}deg)`,
                  transition: 'transform 0.2s ease-in-out'
                }}
                className="object-contain max-h-[75vh] rounded-xl shadow-2xl cursor-grab"
              />
            </div>
          </div>

          <div className="text-center text-xs text-slate-400">
            Use zoom buttons or pinch to inspect timetable details clearly.
          </div>
        </div>
      )}

      {/* Hidden Remote Audio Player for WebRTC Voice Calls (muted & detached during Video Calls) */}
      <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />

      {/* Global Call Error Banner (visible across Home, Chats, Timetable whenever a call action fails) */}
      {callError && !activeCallType && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 w-[92%] max-w-lg bg-slate-900/95 border border-red-500/40 rounded-2xl p-4 shadow-2xl backdrop-blur-md flex items-start justify-between gap-3">
          <div className="flex items-start space-x-2.5">
            <AlertCircle className="h-4 w-4 text-red-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="text-xs font-bold text-red-300">Call Notice</p>
              <p className="text-xs text-slate-300 leading-relaxed">{callError}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setCallError(null)}
            className="text-slate-400 hover:text-white shrink-0"
            title="Dismiss"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* ==================== INCOMING CALL MODAL (IN-APP WEBRTC) ==================== */}
      {incomingCall && !activeCallType && privacySettings.allowIncomingCalls && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-xl flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-slate-900 border border-indigo-500/40 rounded-3xl max-w-sm w-full p-6 sm:p-8 shadow-2xl text-center space-y-6">
            <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-bold border border-emerald-500/30">
              <PhoneIncoming className="h-3.5 w-3.5 animate-bounce" />
              <span>Incoming {incomingCall.type === 'video' ? 'Video' : 'Voice'} Call</span>
            </div>

            <div className="flex flex-col items-center space-y-3">
              <div className="relative">
                <div className="absolute -inset-3 rounded-full bg-indigo-500/25 animate-ping"></div>
                <div className="h-24 w-24 rounded-full bg-gradient-to-tr from-indigo-600 via-purple-600 to-emerald-500 flex items-center justify-center text-white text-3xl font-bold shadow-2xl relative z-10">
                  {incomingCall.callerName.substring(0, 2).toUpperCase()}
                </div>
              </div>
              <div>
                <h3 className="text-xl font-bold text-white">{incomingCall.callerName}</h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  {incomingCall.callerBranch}
                  {incomingCall.callerRollNumber ? ` • ${incomingCall.callerRollNumber}` : ''}
                </p>
                <p className="text-[11px] text-indigo-300 mt-1">{currentGroup.name}</p>
              </div>
            </div>

            <div className="flex items-center justify-center space-x-4 pt-2">
              <button
                onClick={handleRejectIncomingCall}
                className="flex-1 py-3.5 px-4 rounded-2xl bg-red-600 hover:bg-red-500 text-white font-bold text-xs shadow-lg shadow-red-600/30 flex items-center justify-center space-x-2 transition-all"
              >
                <PhoneOff className="h-4 w-4" />
                <span>Reject</span>
              </button>
              <button
                onClick={handleAcceptIncomingCall}
                disabled={isCalling}
                className="flex-1 py-3.5 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-bold text-xs shadow-lg shadow-emerald-600/30 flex items-center justify-center space-x-2 transition-all"
              >
                {incomingCall.type === 'video' ? <Video className="h-4 w-4" /> : <PhoneCall className="h-4 w-4" />}
                <span>Accept</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== VOICE CALL OVERLAY ==================== */}
      {activeCallType === 'voice' && (
        <div className="fixed inset-0 z-50 bg-slate-950/95 backdrop-blur-xl flex flex-col items-center justify-between p-6 sm:p-12 animate-in fade-in duration-300">
          <div className="w-full max-w-xl flex items-center justify-between">
            <div className="flex items-center space-x-2 text-indigo-400 text-xs font-mono bg-indigo-500/10 px-3 py-1.5 rounded-full border border-indigo-500/20">
              <Radio className={`h-3.5 w-3.5 ${callConnected ? 'text-emerald-400 animate-pulse' : 'text-amber-400 animate-spin'}`} />
              <span>In-App WebRTC Voice Call</span>
            </div>
            <div className="text-sm font-mono text-slate-300 bg-slate-900 px-4 py-1.5 rounded-xl border border-slate-800">
              {callConnected ? formatCallTime(callDuration) : callPhase.toUpperCase()}
            </div>
          </div>

          <div className="flex flex-col items-center space-y-6 text-center my-auto max-w-md w-full">
            <div className="relative">
              {callConnected && <div className="absolute -inset-4 rounded-full bg-emerald-500/20 animate-ping"></div>}
              <div className="h-32 w-32 rounded-full bg-gradient-to-tr from-emerald-600 via-teal-600 to-indigo-600 flex items-center justify-center text-white text-4xl font-bold shadow-2xl relative z-10">
                {(callPeerName || currentGroup.name).substring(0, 2).toUpperCase()}
              </div>
            </div>

            <div className="space-y-1.5">
              <h2 className="text-2xl sm:text-3xl font-extrabold text-white">{callPeerName || currentGroup.name}</h2>
              <p className="text-xs text-slate-400">{callPeerInfo || `${currentGroup.branch} • ${userName}`}</p>
              <p className={`text-sm mt-1 flex items-center justify-center space-x-1.5 font-semibold ${
                callConnected ? 'text-emerald-400' : callPhase === 'failed' ? 'text-red-400' : 'text-amber-400'
              }`}>
                <span className={`w-2 h-2 rounded-full ${
                  callConnected ? 'bg-emerald-400 animate-pulse' : callPhase === 'failed' ? 'bg-red-400' : 'bg-amber-400 animate-pulse'
                }`}></span>
                <span>
                  {callPhase === 'requesting_media' && 'Requesting microphone access...'}
                  {callPhase === 'ringing' && 'Ringing group members via Firestore signaling...'}
                  {callPhase === 'connecting' && 'Establishing WebRTC peer connection...'}
                  {callPhase === 'connected' && 'Connected (Live WebRTC Audio)'}
                  {callPhase === 'disconnected' && 'Connection interrupted — attempting to reconnect...'}
                  {callPhase === 'failed' && 'Peer connection failed'}
                  {callPhase === 'ended' && 'Call ended'}
                </span>
              </p>
            </div>

            {audioAutoplayBlocked && (
              <button
                type="button"
                onClick={handleUnlockCallAudio}
                className="w-full py-2.5 px-4 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 text-xs font-bold transition-colors"
              >
                Tap to Enable Call Audio
              </button>
            )}

            {callError && (
              <div className="w-full text-xs text-red-300 bg-red-500/10 border border-red-500/30 rounded-2xl p-3.5 text-left">
                {callError}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 w-full pt-2">
              <div className="bg-slate-900/80 border border-slate-800 p-3.5 rounded-2xl flex flex-col items-center space-y-1">
                <div className="h-10 w-10 rounded-full bg-indigo-600/30 text-indigo-300 font-bold text-xs flex items-center justify-center border border-indigo-500/30">
                  {userName.substring(0, 2).toUpperCase()}
                </div>
                <span className="text-xs text-slate-200 truncate w-full text-center font-semibold">{userName} (You)</span>
                <span className="text-[10px] text-slate-400">{callMuted ? 'Mic Muted' : 'Mic Active'}</span>
              </div>
              <div className="bg-slate-900/80 border border-slate-800 p-3.5 rounded-2xl flex flex-col items-center space-y-1">
                <div className="h-10 w-10 rounded-full bg-emerald-600/30 text-emerald-300 font-bold text-xs flex items-center justify-center border border-emerald-500/30">
                  {(callPeerName || 'GP').substring(0, 2).toUpperCase()}
                </div>
                <span className="text-xs text-slate-200 truncate w-full text-center font-semibold">{callPeerName || 'Waiting for Peer'}</span>
                <span className="text-[10px] text-slate-400">{callConnected && remoteStream ? 'Audio Connected' : 'Waiting to answer'}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center space-x-6 bg-slate-900/90 border border-slate-800 px-8 py-5 rounded-3xl shadow-2xl">
            <button
              onClick={() => setCallMuted(!callMuted)}
              title={callMuted ? 'Unmute Microphone' : 'Mute Microphone'}
              className={`p-4 rounded-2xl transition-colors ${callMuted ? 'bg-red-600/20 text-red-400 border border-red-500/30' : 'bg-slate-800 hover:bg-slate-700 text-white'}`}
            >
              {callMuted ? <MicOff className="h-6 w-6" /> : <Mic className="h-6 w-6" />}
            </button>

            <button
              onClick={() => setSpeakerOn(!speakerOn)}
              title={speakerOn ? 'Mute Speaker' : 'Enable Speaker'}
              className={`p-4 rounded-2xl transition-colors ${!speakerOn ? 'bg-amber-600/20 text-amber-400 border border-amber-500/30' : 'bg-slate-800 hover:bg-slate-700 text-white'}`}
            >
              {speakerOn ? <Volume2 className="h-6 w-6" /> : <VolumeX className="h-6 w-6" />}
            </button>

            <button
              onClick={handleEndCall}
              title="End Call"
              className="p-4 rounded-2xl bg-red-600 hover:bg-red-500 text-white shadow-lg shadow-red-600/40 transition-all transform hover:scale-105"
            >
              <PhoneOff className="h-6 w-6" />
            </button>
          </div>
        </div>
      )}

      {/* ==================== VIDEO CALL OVERLAY ==================== */}
      {activeCallType === 'video' && (
        <div className="fixed inset-0 z-50 bg-slate-950 flex flex-col justify-between p-4 sm:p-8 animate-in fade-in duration-300">
          <div className="flex items-center justify-between bg-slate-900/80 backdrop-blur-md px-6 py-3.5 rounded-2xl border border-slate-800">
            <div className="flex items-center space-x-3">
              <div className="h-9 w-9 rounded-xl bg-purple-600/20 text-purple-400 flex items-center justify-center font-bold">
                <Video className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white">{callPeerName || currentGroup.name}</h3>
                <p className={`text-[11px] font-medium ${callConnected ? 'text-emerald-400' : callPhase === 'failed' ? 'text-red-400' : 'text-amber-400'}`}>
                  {callPhase === 'ringing' && 'Ringing via Firestore signaling...'}
                  {callPhase === 'connecting' && 'Connecting WebRTC video stream...'}
                  {callPhase === 'connected' && `Connected • ${callPeerInfo || currentGroup.name}`}
                  {callPhase === 'disconnected' && 'Connection interrupted...'}
                  {callPhase === 'failed' && 'WebRTC connection failed'}
                  {callPhase === 'requesting_media' && 'Requesting camera & microphone...'}
                </p>
              </div>
            </div>

            <span className="text-xs font-mono bg-slate-800 px-3 py-1.5 rounded-xl text-slate-200 border border-slate-700">
              {callConnected ? formatCallTime(callDuration) : callPhase.toUpperCase()}
            </span>
          </div>

          {audioAutoplayBlocked && (
            <button
              type="button"
              onClick={handleUnlockCallAudio}
              className="mt-3 mx-auto px-5 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 text-xs font-bold transition-colors"
            >
              Tap to Enable Call Audio
            </button>
          )}

          {callError && (
            <div className="mt-3 text-xs text-red-300 bg-red-500/10 border border-red-500/30 rounded-2xl p-3">
              {callError}
            </div>
          )}

          <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-4 my-4 overflow-y-auto">
            <div className="bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden relative flex items-center justify-center shadow-xl min-h-[240px]">
              <video 
                ref={localVideoRef} 
                autoPlay 
                playsInline 
                muted 
                className={`w-full h-full object-cover ${videoMuted ? 'hidden' : 'block'}`}
              />
              {videoMuted && (
                <div className="flex flex-col items-center space-y-2">
                  <div className="h-16 w-16 rounded-full bg-indigo-600 flex items-center justify-center text-white font-bold text-xl">
                    {userName.substring(0, 2).toUpperCase()}
                  </div>
                  <span className="text-xs text-slate-400">Camera Off</span>
                </div>
              )}
              <div className="absolute bottom-3 left-3 bg-black/60 backdrop-blur-md px-3 py-1 rounded-xl text-xs font-medium text-white flex items-center space-x-1.5">
                <span>{userName} (You)</span>
                {callMuted && <MicOff className="h-3.5 w-3.5 text-red-400" />}
              </div>
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden relative flex items-center justify-center shadow-xl min-h-[240px]">
              <video 
                ref={remoteVideoRef} 
                autoPlay 
                playsInline 
                className={`w-full h-full object-cover ${remoteStream && callConnected ? 'block' : 'hidden'}`}
              />
              {(!remoteStream || !callConnected) && (
                <div className="flex flex-col items-center space-y-3 p-6 text-center">
                  <div className="h-16 w-16 rounded-full bg-purple-600/20 border border-purple-500/30 flex items-center justify-center text-purple-300 font-bold text-xl">
                    {(callPeerName || currentGroup.name).substring(0, 2).toUpperCase()}
                  </div>
                  <p className="text-sm font-semibold text-white">{callPeerName || 'Waiting for Participant'}</p>
                  <p className="text-xs text-slate-400">
                    {callPhase === 'ringing' ? 'Waiting for a group member to accept this call inside ZILLA CAMPUS...' : 'Establishing peer-to-peer media tracks...'}
                  </p>
                </div>
              )}
              <div className="absolute bottom-3 left-3 bg-black/60 backdrop-blur-md px-3 py-1 rounded-xl text-xs font-medium text-white flex items-center space-x-1.5">
                <span>{callConnected && remoteStream ? callPeerName || 'Remote Peer' : 'Waiting for Peer'}</span>
                <span className={`w-2 h-2 rounded-full ${callConnected && remoteStream ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`}></span>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-center space-x-4 bg-slate-900/90 backdrop-blur-md border border-slate-800 px-6 py-4 rounded-3xl shadow-2xl max-w-md mx-auto w-full">
            <button
              onClick={() => setCallMuted(!callMuted)}
              title={callMuted ? 'Unmute Microphone' : 'Mute Microphone'}
              className={`p-3.5 rounded-2xl transition-colors ${callMuted ? 'bg-red-600/20 text-red-400 border border-red-500/30' : 'bg-slate-800 hover:bg-slate-700 text-white'}`}
            >
              {callMuted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
            </button>

            <button
              onClick={() => setVideoMuted(!videoMuted)}
              title={videoMuted ? 'Turn Camera On' : 'Turn Camera Off'}
              className={`p-3.5 rounded-2xl transition-colors ${videoMuted ? 'bg-red-600/20 text-red-400 border border-red-500/30' : 'bg-slate-800 hover:bg-slate-700 text-white'}`}
            >
              {videoMuted ? <VideoOff className="h-5 w-5" /> : <Video className="h-5 w-5" />}
            </button>

            {canSwitchCamera && (
              <button
                onClick={handleSwitchCamera}
                disabled={switchingCamera || videoMuted}
                title="Switch Camera"
                className="p-3.5 rounded-2xl transition-colors bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-white"
              >
                <RefreshCw className={`h-5 w-5 ${switchingCamera ? 'animate-spin' : ''}`} />
              </button>
            )}

            <button
              onClick={() => setSpeakerOn(!speakerOn)}
              title={speakerOn ? 'Mute Speaker' : 'Enable Speaker'}
              className={`p-3.5 rounded-2xl transition-colors ${!speakerOn ? 'bg-amber-600/20 text-amber-400 border border-amber-500/30' : 'bg-slate-800 hover:bg-slate-700 text-white'}`}
            >
              {speakerOn ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}
            </button>

            <button
              onClick={handleEndCall}
              title="End Call"
              className="p-3.5 rounded-2xl bg-red-600 hover:bg-red-500 text-white shadow-lg shadow-red-600/40 transition-all transform hover:scale-105"
            >
              <PhoneOff className="h-5 w-5" />
            </button>
          </div>
        </div>
      )}

      {/* ==================== TOP BAR ==================== */}
      <header className="border-b border-slate-800/80 bg-slate-900/60 backdrop-blur-md sticky top-0 z-30 px-4 lg:px-8 py-3.5 flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <div className="h-10 w-10 rounded-xl bg-gradient-to-tr from-indigo-600 via-purple-600 to-pink-500 flex items-center justify-center shadow-lg shadow-indigo-500/25">
            <GraduationCap className="h-6 w-6 text-white" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight bg-gradient-to-r from-white via-indigo-200 to-indigo-400 bg-clip-text text-transparent">
              ZILLA CAMPUS
            </h1>
            <p className="text-xs text-slate-400">{currentGroup.name} &bull; <strong className="text-indigo-300">{currentGroup.branch}</strong></p>
          </div>
        </div>

        <div className="flex items-center space-x-3">
          <button
            onClick={() => setShowNotificationsModal(true)}
            className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors relative"
            title="Notifications"
          >
            <Bell className="h-5 w-5 text-indigo-400" />
            {unreadNotificationsCount > 0 && (
              <span className="absolute -top-1 -right-1 bg-pink-600 text-white text-[10px] font-bold h-5 w-5 rounded-full flex items-center justify-center border-2 border-slate-900">
                {unreadNotificationsCount}
              </span>
            )}
          </button>

          <button
            onClick={() => setShowSettingsModal(true)}
            className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors flex items-center space-x-1.5"
            title="Settings"
          >
            <Settings className="h-5 w-5 text-indigo-400" />
            <span className="text-xs font-semibold hidden sm:inline">Settings</span>
          </button>
        </div>
      </header>

      {/* ==================== MAIN CONTENT AREA ==================== */}
      <main className="flex-1 flex flex-col max-w-6xl mx-auto w-full px-4 lg:px-8 py-6">
        
        {/* ==================== TAB 1: HOME (PERSONAL AI) ==================== */}
        {bottomNavTab === 'home' && (
          <div className="space-y-8 animate-in fade-in duration-200">
            {/* Welcome Banner */}
            <div className="bg-gradient-to-r from-indigo-950 via-purple-950 to-slate-900 border border-indigo-500/40 rounded-3xl p-6 sm:p-8 shadow-2xl flex flex-col md:flex-row items-center justify-between gap-6">
              <div className="space-y-2 text-center md:text-left">
                <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-indigo-500/20 text-indigo-300 text-xs font-semibold">
                  <Sparkle className="h-3.5 w-3.5" />
                  <span>Cloud Firestore Synchronized</span>
                </div>
                <h2 className="text-3xl font-extrabold text-white">Welcome back, {userName}!</h2>
                <p className="text-sm text-slate-300">
                  Group: <strong className="text-indigo-300">{currentGroup.name}</strong> &bull; Branch: <strong className="text-indigo-300">{currentGroup.branch}</strong>
                </p>
              </div>

              <div className="flex items-center space-x-3 bg-slate-900/80 p-4 rounded-2xl border border-slate-800">
                <div className="text-right">
                  <p className="text-xs text-slate-400">6-Digit Group Code</p>
                  <p className="text-lg font-mono font-bold text-indigo-300 tracking-wider">{currentGroup.joinCode}</p>
                </div>
                <button
                  onClick={() => { navigator.clipboard.writeText(currentGroup.joinCode); triggerToast('Code copied!'); }}
                  className="p-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white transition-colors"
                  title="Copy Code"
                >
                  <Copy className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Personal AI Chat & Quick Study Prep Interface */}
            <div className="bg-slate-900 border border-slate-800 rounded-3xl shadow-xl overflow-hidden flex flex-col">
              <div className="p-4 bg-slate-950 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center space-x-2">
                  <Bot className="h-5 w-5 text-indigo-400" />
                  <h3 className="text-sm font-bold text-white">Gemini AI Exam Preparation & Tutor</h3>
                </div>

                <div className="flex items-center space-x-3">
                  <select
                    value={aiLanguage}
                    onChange={(e: any) => setAiLanguage(e.target.value)}
                    className="bg-slate-900 border border-slate-700 text-xs font-bold text-indigo-300 rounded-xl px-3 py-2 focus:outline-none"
                  >
                    <option value="English">English</option>
                    <option value="Telugu">Telugu (తెలుగు)</option>
                  </select>
                </div>
              </div>

              {/* Quick Prompt Pills */}
              <div className="p-3 bg-slate-950/60 border-b border-slate-800/80 flex flex-wrap gap-2">
                <button onClick={() => handleQuickAiPrompt('2mark')} className="px-3 py-1.5 rounded-xl bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 text-xs font-medium border border-indigo-500/30 transition-colors">
                  📝 2-Mark Questions
                </button>
                <button onClick={() => handleQuickAiPrompt('5mark')} className="px-3 py-1.5 rounded-xl bg-purple-600/20 hover:bg-purple-600/30 text-purple-300 text-xs font-medium border border-purple-500/30 transition-colors">
                  📖 5-Mark Answers
                </button>
                <button onClick={() => handleQuickAiPrompt('10mark')} className="px-3 py-1.5 rounded-xl bg-pink-600/20 hover:bg-pink-600/30 text-pink-300 text-xs font-medium border border-pink-500/30 transition-colors">
                  🎓 10-Mark Derivations
                </button>
                <button onClick={() => handleQuickAiPrompt('mcq')} className="px-3 py-1.5 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 text-xs font-medium border border-emerald-500/30 transition-colors">
                  🎯 Generate MCQs
                </button>
                <button onClick={() => handleQuickAiPrompt('summary')} className="px-3 py-1.5 rounded-xl bg-amber-600/20 hover:bg-amber-600/30 text-amber-300 text-xs font-medium border border-amber-500/30 transition-colors">
                  ⚡ Semester Summary
                </button>
              </div>

              {/* Chat Messages */}
              <div className="p-6 h-[420px] overflow-y-auto space-y-4">
                {aiChatMessages.map((msg, idx) => (
                  <div key={idx} className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
                    <div className={`max-w-2xl px-5 py-3.5 rounded-2xl text-sm ${
                      msg.role === 'user'
                        ? 'bg-indigo-600 text-white rounded-tr-none shadow-md'
                        : 'bg-slate-800 text-slate-100 rounded-tl-none border border-slate-700 font-sans leading-relaxed whitespace-pre-wrap'
                    }`}>
                      {msg.text}
                    </div>
                    <span className="text-[10px] text-slate-500 mt-1">{msg.time}</span>
                  </div>
                ))}

                {aiLoading && (
                  <div className="flex items-center space-x-2 text-indigo-400 text-xs italic bg-slate-950 p-3 rounded-xl w-fit">
                    <Sparkles className="h-4 w-4 animate-spin" />
                    <span>Zilla AI is analyzing and generating exam notes ({aiLanguage})...</span>
                  </div>
                )}
              </div>

              {/* Input Form */}
              <form onSubmit={handleSendAiPrompt} className="p-4 bg-slate-950 border-t border-slate-800 flex items-center space-x-3">
                <input
                  type="text"
                  value={aiPromptInput}
                  onChange={(e) => setAiPromptInput(e.target.value)}
                  placeholder={`Ask Personal AI for semester exam prep (${aiLanguage})...`}
                  className="flex-1 bg-slate-900 border border-slate-800 rounded-xl px-4 py-3.5 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                />
                <button
                  type="submit"
                  disabled={aiLoading}
                  className="px-6 py-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-sm shadow-lg shadow-indigo-600/30 transition-colors flex items-center space-x-2 disabled:opacity-50"
                >
                  <span>Ask AI</span>
                  <Send className="h-4 w-4" />
                </button>
              </form>
            </div>
          </div>
        )}

        {/* ==================== TAB 2: CHATS ==================== */}
        {bottomNavTab === 'chats' && (
          <div className="flex-1 flex flex-col space-y-4 animate-in fade-in duration-200">
            {/* Chats Sub-navigation */}
            <div className="flex space-x-2 bg-slate-900 p-1.5 rounded-2xl border border-slate-800 max-w-md mx-auto w-full">
              <button
                onClick={() => setChatsSubTab('group')}
                className={`flex-1 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center space-x-2 ${
                  chatsSubTab === 'group' ? 'bg-indigo-600 text-white shadow-lg' : 'text-slate-400 hover:text-white'
                }`}
              >
                <MessageSquare className="h-4 w-4" />
                <span>Group Chat</span>
              </button>

              <button
                onClick={() => setChatsSubTab('voice')}
                className={`flex-1 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center space-x-2 ${
                  chatsSubTab === 'voice' ? 'bg-emerald-600 text-white shadow-lg' : 'text-slate-400 hover:text-white'
                }`}
              >
                <Phone className="h-4 w-4" />
                <span>Voice Call</span>
              </button>

              <button
                onClick={() => setChatsSubTab('video')}
                className={`flex-1 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center space-x-2 ${
                  chatsSubTab === 'video' ? 'bg-purple-600 text-white shadow-lg' : 'text-slate-400 hover:text-white'
                }`}
              >
                <Video className="h-4 w-4" />
                <span>Video Call</span>
              </button>
            </div>

            {/* Sub-tab 1: Firestore Synchronized Group Chat */}
            {chatsSubTab === 'group' && (
              <div className="flex-1 flex flex-col bg-[#0b141a] border border-slate-800 rounded-3xl shadow-2xl overflow-hidden h-[620px] relative w-full min-w-0 box-border">
                {/* Chat Header */}
                <div className="bg-[#202c33] px-4 py-3 flex items-center justify-between border-b border-slate-800/80 w-full min-w-0 box-border">
                  <div className="flex items-center space-x-3 min-w-0">
                    <div className="h-10 w-10 rounded-full bg-gradient-to-tr from-emerald-600 to-teal-500 flex items-center justify-center text-white font-bold text-sm shadow shrink-0">
                      {currentGroup.name.substring(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-slate-100 flex items-center space-x-2 truncate">
                        <span className="truncate">{currentGroup.name}</span>
                        {currentGroup.isMuted && <span className="text-[10px] bg-slate-800 text-slate-400 px-2 py-0.5 rounded shrink-0">Muted 🔕</span>}
                      </h3>
                      <p className="text-[11px] text-slate-400 truncate">
                        {currentGroup.membersCount} members &bull; <strong className="text-emerald-400">Firestore Real-time</strong>
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center space-x-1 text-slate-300 shrink-0">
                    <button
                      onClick={() => setShowCreatePollModal(true)}
                      className="px-3 py-1.5 rounded-xl bg-purple-600/20 hover:bg-purple-600/30 text-purple-300 text-xs font-bold border border-purple-500/30 transition-colors flex items-center space-x-1"
                      title="Create Poll"
                    >
                      <BarChart2 className="h-4 w-4" />
                      <span className="hidden sm:inline">New Poll</span>
                    </button>
                    <button onClick={() => setChatsSubTab('voice')} className="p-2 hover:bg-slate-800 rounded-full text-emerald-400" title="Voice Call">
                      <Phone className="h-5 w-5" />
                    </button>
                    <button onClick={() => setChatsSubTab('video')} className="p-2 hover:bg-slate-800 rounded-full text-purple-400" title="Video Call">
                      <Video className="h-5 w-5" />
                    </button>
                  </div>
                </div>

                {/* Search Bar */}
                <div className="bg-[#111b21] px-4 py-2 border-b border-slate-800 flex items-center space-x-2 w-full min-w-0 box-border">
                  <Search className="h-4 w-4 text-slate-400 shrink-0" />
                  <input
                    type="text"
                    placeholder="Search messages..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="flex-1 min-w-0 bg-transparent text-xs text-slate-200 placeholder-slate-500 focus:outline-none"
                  />
                  {searchQuery && (
                    <button onClick={() => setSearchQuery('')} className="text-xs text-slate-400 hover:text-white shrink-0">Clear</button>
                  )}
                </div>

                {/* Pinned Messages Summary Bar */}
                {(() => {
                  const pinnedMessages = currentGroup.messages.filter((m) => m.isPinned);
                  if (pinnedMessages.length === 0) return null;
                  const latestPinned = pinnedMessages[pinnedMessages.length - 1];
                  return (
                    <div className="bg-amber-500/10 border-b border-amber-500/20 px-4 py-2 flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center space-x-2 min-w-0">
                        <Pin className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                        <span className="font-semibold text-amber-300 shrink-0">
                          Pinned ({pinnedMessages.length}):
                        </span>
                        <span className="text-slate-200 truncate">
                          {latestPinned.sender}: {latestPinned.text}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleTogglePinMessage(latestPinned.id, true)}
                        className="text-[11px] text-amber-300 hover:text-amber-200 shrink-0"
                        title="Unpin latest message"
                      >
                        Unpin
                      </button>
                    </div>
                  );
                })()}

                {/* Chat / Voice Error Banner */}
                {(chatError || audioError) && (
                  <div className="bg-red-500/15 border-b border-red-500/30 px-4 py-2 flex items-center justify-between gap-2 text-xs text-red-200">
                    <div className="flex items-center space-x-2 min-w-0">
                      <AlertCircle className="h-4 w-4 text-red-400 shrink-0" />
                      <span className="break-words">{audioError || chatError}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => { setChatError(null); setAudioError(null); }}
                      className="text-red-300 hover:text-white shrink-0"
                      aria-label="Dismiss error"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                {/* Messages Container */}
                <div className="flex-1 p-4 sm:p-6 overflow-y-auto space-y-3 bg-[radial-gradient(#1f2c34_1px,transparent_1px)] [background-size:16px_16px] bg-[#0b141a] min-w-0">
                  {chatLoading && currentGroup.messages.length === 0 && (
                    <div className="flex flex-col items-center justify-center py-12 text-slate-400 space-y-2">
                      <Loader2 className="h-6 w-6 animate-spin text-emerald-400" />
                      <p className="text-xs">Loading group messages...</p>
                    </div>
                  )}

                  {!chatLoading && currentGroup.messages.filter(m => m.sender !== 'Zilla System' && !m.text.includes('created successfully')).length === 0 && (
                    <div className="flex flex-col items-center justify-center py-12 text-slate-500 space-y-1 text-center">
                      <MessageSquare className="h-7 w-7 text-slate-600" />
                      <p className="text-xs font-medium text-slate-400">No messages yet</p>
                      <p className="text-[11px]">Start the conversation with your study group.</p>
                    </div>
                  )}

                  {currentGroup.messages
                    .filter(m => m.sender !== 'Zilla System' && !m.text.includes('created successfully'))
                    .filter(m => searchQuery ? m.text.toLowerCase().includes(searchQuery.toLowerCase()) || m.sender.toLowerCase().includes(searchQuery.toLowerCase()) : true)
                    .map((msg) => {
                      const currentUid = firebaseUser?.uid || auth.currentUser?.uid;
                      const isMe = msg.senderUid ? msg.senderUid === currentUid : msg.sender === userName;
                      const allowEdit = canEditChatMessage(msg, currentUid);
                      const allowDelete = canDeleteChatMessage(msg, currentUid, isHost);
                      const isEditingThis = editingMessageId === msg.id;
                      const actionsOpen = activeMessageActionsId === msg.id;
                      const receiptInfo = isMe ? getMessageReadReceiptInfo(msg, currentUid) : null;
                      const isPlayingThisAudio = playingAudioId === msg.id;
                      const audioProgressPct = audioPlaybackProgress[msg.id] || 0;

                      return (
                        <div key={msg.id} className={`flex flex-col ${isMe ? 'items-end' : 'items-start'} mb-2 group min-w-0 w-full`}>
                          <div className={`max-w-[85%] sm:max-w-md rounded-2xl px-4 py-3 text-sm shadow relative box-border min-w-0 ${
                            isMe 
                              ? 'bg-[#005c4b] text-white rounded-tr-none' 
                              : 'bg-[#202c33] text-slate-100 rounded-tl-none border border-slate-800'
                          }`}>
                            {msg.isPinned && (
                              <div className="flex items-center space-x-1 text-[10px] text-amber-300 bg-amber-500/10 px-2 py-0.5 rounded mb-1.5 w-fit border border-amber-500/20">
                                <Pin className="h-3 w-3" />
                                <span>Pinned Message</span>
                              </div>
                            )}

                            {msg.isForwarded && (
                              <div className="flex items-center space-x-1 text-[10px] italic text-slate-300/80 mb-1">
                                <Share className="h-3 w-3" />
                                <span>Forwarded</span>
                              </div>
                            )}

                            {!isMe && (
                              <p className="text-[11px] font-bold text-emerald-400 mb-0.5">{msg.sender}</p>
                            )}

                            {msg.replyTo && (
                              <div className="bg-black/20 border-l-2 border-emerald-400 p-2 rounded mb-2 text-xs min-w-0">
                                <p className="font-bold text-emerald-300">{msg.replyTo.sender}</p>
                                <p className="text-slate-300 truncate">{msg.replyTo.text}</p>
                              </div>
                            )}

                            {msg.type === 'poll' && msg.poll && (
                              <div className="space-y-3 py-1 w-full min-w-0">
                                <div className="flex items-center justify-between">
                                  <span className="text-xs font-bold text-purple-300 bg-purple-500/20 px-2 py-0.5 rounded">Group Poll</span>
                                  <span className="text-[10px] text-slate-400">By {msg.poll.createdBy}</span>
                                </div>
                                <h4 className="text-sm font-bold text-white">{msg.poll.question}</h4>

                                <div className="space-y-2 pt-1">
                                  {msg.poll.options.map((opt) => {
                                    const totalVotes = msg.poll!.options.reduce((acc, o) => acc + o.votes.length, 0);
                                    const percentage = totalVotes > 0 ? Math.round((opt.votes.length / totalVotes) * 100) : 0;
                                    const hasVotedThis = opt.votes.includes(userName);

                                    return (
                                      <div
                                        key={opt.id}
                                        onClick={() => handleVotePoll(msg.id, opt.id, msg.poll!)}
                                        className={`p-3 rounded-xl border cursor-pointer transition-all relative overflow-hidden ${
                                          hasVotedThis ? 'bg-indigo-600/30 border-indigo-500' : 'bg-slate-900/60 border-slate-700 hover:bg-slate-800'
                                        }`}
                                      >
                                        <div
                                          className="absolute top-0 bottom-0 left-0 bg-indigo-500/20 transition-all"
                                          style={{ width: `${percentage}%` }}
                                        />
                                        <div className="relative flex items-center justify-between text-xs font-medium">
                                          <div className="flex items-center space-x-2 truncate">
                                            <div className={`h-4 w-4 rounded-full border flex items-center justify-center shrink-0 ${hasVotedThis ? 'bg-indigo-600 border-indigo-400 text-white' : 'border-slate-500'}`}>
                                              {hasVotedThis && <Check className="h-3 w-3" />}
                                            </div>
                                            <span className="text-white truncate">{opt.text}</span>
                                          </div>
                                          <span className="text-indigo-300 font-mono shrink-0 ml-2">{opt.votes.length} ({percentage}%)</span>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            )}

                            {msg.type === 'image' && msg.mediaUrl && (
                              <div className="space-y-2 py-1">
                                <img
                                  src={msg.mediaUrl}
                                  alt={msg.fileName || 'Shared Photo'}
                                  onClick={() => {
                                    setFullScreenImage(msg.mediaUrl!);
                                    setImageZoomLevel(1);
                                    setImageRotation(0);
                                  }}
                                  className="rounded-xl max-h-60 w-full object-cover cursor-zoom-in border border-white/10"
                                />
                                <div className="flex items-center justify-between text-[11px] gap-2">
                                  <span className="truncate opacity-85">{msg.fileName || msg.text}</span>
                                  <div className="flex items-center space-x-1.5 shrink-0">
                                    <a
                                      href={msg.mediaUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      download={msg.fileName || 'image'}
                                      className="p-1.5 rounded-lg bg-black/25 hover:bg-black/40 text-white"
                                      title="Download Image"
                                    >
                                      <Download className="h-3.5 w-3.5" />
                                    </a>
                                    <button
                                      type="button"
                                      onClick={() => handleShareFileLink(msg.fileName || 'Shared Image', msg.mediaUrl!)}
                                      className="p-1.5 rounded-lg bg-black/25 hover:bg-black/40 text-white"
                                      title="Share Link"
                                    >
                                      <Share2 className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                </div>
                              </div>
                            )}

                            {msg.type === 'document' && msg.mediaUrl && (
                              <div className="flex items-center justify-between space-x-3 bg-black/20 border border-white/10 rounded-xl p-3 my-1">
                                <div className="flex items-center space-x-2.5 min-w-0">
                                  <div className="p-2 rounded-lg bg-indigo-600/30 text-indigo-300 shrink-0">
                                    <FileText className="h-5 w-5" />
                                  </div>
                                  <div className="min-w-0">
                                    <p className="text-xs font-semibold truncate">{msg.fileName || msg.text}</p>
                                    <p className="text-[10px] opacity-75">Stored in Firebase Storage</p>
                                  </div>
                                </div>
                                <div className="flex items-center space-x-1.5 shrink-0">
                                  <a
                                    href={msg.mediaUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    download={msg.fileName || 'document'}
                                    className="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-semibold flex items-center space-x-1"
                                  >
                                    <Download className="h-3 w-3" />
                                    <span>Open</span>
                                  </a>
                                  <button
                                    type="button"
                                    onClick={() => handleShareFileLink(msg.fileName || 'Document', msg.mediaUrl!)}
                                    className="p-1.5 rounded-lg bg-black/30 hover:bg-black/50 text-white"
                                    title="Share Link"
                                  >
                                    <Share2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </div>
                            )}

                            {msg.type === 'audio' && (
                              <div className="flex items-center space-x-3 py-1 min-w-[200px]">
                                {msg.mediaUrl ? (
                                  <button
                                    type="button"
                                    onClick={() => handleTogglePlayAudio(msg)}
                                    className="p-2.5 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white shadow shrink-0 transition-colors"
                                    title={isPlayingThisAudio ? 'Pause Voice Note' : 'Play Voice Note'}
                                    aria-label={isPlayingThisAudio ? 'Pause Voice Note' : 'Play Voice Note'}
                                  >
                                    {isPlayingThisAudio ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                                  </button>
                                ) : (
                                  <div className="p-2.5 rounded-full bg-slate-700 text-slate-400 shrink-0" title="No audio attached">
                                    <Volume2 className="h-4 w-4" />
                                  </div>
                                )}
                                <div className="space-y-1 flex-1 min-w-0">
                                  <div className="h-2 bg-slate-700 rounded-full w-full overflow-hidden">
                                    <div
                                      className="h-full bg-emerald-400 transition-all duration-150"
                                      style={{ width: `${msg.mediaUrl ? audioProgressPct : 0}%` }}
                                    />
                                  </div>
                                  <div className="flex justify-between text-[10px] text-slate-300 font-mono">
                                    <span>{msg.mediaUrl ? (isPlayingThisAudio ? 'Playing...' : 'Voice Note') : 'Audio unavailable'}</span>
                                    <span>{msg.audioDuration || '0:00'}</span>
                                  </div>
                                </div>
                              </div>
                            )}

                            {msg.type !== 'poll' && msg.type !== 'audio' && !(msg.type === 'image' && msg.mediaUrl) && !(msg.type === 'document' && msg.mediaUrl) && (
                              isEditingThis ? (
                                <div className="space-y-2 min-w-[220px]">
                                  <textarea
                                    rows={2}
                                    value={editingMessageText}
                                    onChange={(e) => setEditingMessageText(e.target.value)}
                                    className="w-full bg-black/30 border border-emerald-400/50 rounded-xl px-3 py-2 text-xs text-white focus:outline-none resize-none"
                                    maxLength={4000}
                                    autoFocus
                                  />
                                  <div className="flex items-center justify-end space-x-2">
                                    <button
                                      type="button"
                                      disabled={savingMessageEdit}
                                      onClick={handleCancelEditMessage}
                                      className="px-2.5 py-1 rounded-lg bg-slate-800 text-slate-300 text-[11px] font-semibold"
                                    >
                                      Cancel
                                    </button>
                                    <button
                                      type="button"
                                      disabled={savingMessageEdit}
                                      onClick={() => handleSaveEditMessage(msg)}
                                      className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-[11px] font-semibold flex items-center space-x-1"
                                    >
                                      {savingMessageEdit && <Loader2 className="h-3 w-3 animate-spin" />}
                                      <span>Save</span>
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <p className="whitespace-pre-wrap break-words leading-relaxed">{msg.text}</p>
                              )
                            )}

                            {msg.reactions && Object.keys(msg.reactions).length > 0 && (
                              <div className="flex flex-wrap gap-1 mt-2">
                                {Object.entries(msg.reactions).map(([emoji, users]) => (
                                  <button
                                    key={emoji}
                                    type="button"
                                    onClick={() => handleAddReaction(msg.id, emoji)}
                                    className={`px-2 py-0.5 rounded-full text-xs flex items-center space-x-1 border ${
                                      users.includes(userName) ? 'bg-indigo-600/40 border-indigo-500 text-white' : 'bg-slate-800 border-slate-700 text-slate-300'
                                    }`}
                                  >
                                    <span>{emoji}</span>
                                    <span className="text-[10px]">{users.length}</span>
                                  </button>
                                ))}
                              </div>
                            )}

                            <div className={`flex items-center justify-end space-x-1.5 mt-1 text-[10px] ${isMe ? 'text-emerald-200/80' : 'text-slate-400'}`}>
                              {msg.isEdited && <span className="italic opacity-80">(edited)</span>}
                              {msg.isStarred && <Star className="h-3 w-3 text-pink-400 fill-pink-400 shrink-0" />}
                              <span>{msg.timestamp}</span>
                              {isMe && privacySettings.readReceipts && receiptInfo && (
                                receiptInfo.isSeenByAnyRecipient ? (
                                  <span title={`Seen by ${receiptInfo.seenByOthersCount}`} className="inline-flex items-center">
                                    <CheckCheck className="h-3.5 w-3.5 text-sky-400 shrink-0" />
                                  </span>
                                ) : (
                                  <span title="Delivered" className="inline-flex items-center">
                                    <Check className="h-3.5 w-3.5 text-emerald-200/70 shrink-0" />
                                  </span>
                                )
                              )}
                              <button
                                type="button"
                                onClick={() => setActiveMessageActionsId(actionsOpen ? null : msg.id)}
                                className="p-0.5 rounded hover:bg-black/25 text-current opacity-80 hover:opacity-100 ml-1"
                                title="Message actions"
                                aria-label="Message actions"
                              >
                                <MoreVertical className="h-3.5 w-3.5" />
                              </button>
                            </div>

                            {/* Desktop quick-hover action bar */}
                            <div className="absolute top-2 right-2 hidden sm:group-hover:flex items-center space-x-1 bg-slate-900/95 backdrop-blur-sm p-1 rounded-lg border border-slate-700 shadow-xl z-10">
                              <button type="button" onClick={() => setReplyingTo(msg)} className="p-1 hover:text-emerald-400 text-slate-300" title="Reply">
                                <CornerUpLeft className="h-3.5 w-3.5" />
                              </button>
                              {msg.type !== 'poll' && (
                                <button type="button" onClick={() => handleForwardMessage(msg)} className="p-1 hover:text-sky-400 text-slate-300" title="Forward">
                                  <Share className="h-3.5 w-3.5" />
                                </button>
                              )}
                              {allowEdit && (
                                <button type="button" onClick={() => handleStartEditMessage(msg)} className="p-1 hover:text-indigo-400 text-slate-300" title="Edit">
                                  <Edit2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                              <button type="button" onClick={() => handleTogglePinMessage(msg.id, msg.isPinned)} className="p-1 hover:text-amber-400 text-slate-300" title={msg.isPinned ? 'Unpin' : 'Pin'}>
                                <Pin className="h-3.5 w-3.5" />
                              </button>
                              <button type="button" onClick={() => handleToggleStarMessage(msg.id, msg.isStarred)} className="p-1 hover:text-pink-400 text-slate-300" title={msg.isStarred ? 'Unstar' : 'Star'}>
                                <Star className="h-3.5 w-3.5" />
                              </button>
                              {allowDelete && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteMessage(msg)}
                                  className="p-1 hover:text-red-400 text-slate-300"
                                  title={isHost && !isMe ? 'Delete (Host Moderation)' : 'Delete'}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </div>

                          {/* Touch-accessible & toggleable actions + quick reactions bar */}
                          {actionsOpen && (
                            <div className="flex flex-wrap items-center gap-1.5 mt-1.5 bg-[#202c33] px-2.5 py-1.5 rounded-2xl border border-slate-700 shadow-lg max-w-full">
                              <div className="flex items-center space-x-1 pr-1.5 border-r border-slate-700">
                                {['👍', '❤️', '🔥', '😂', '💡'].map(emoji => (
                                  <button
                                    key={emoji}
                                    type="button"
                                    onClick={() => handleAddReaction(msg.id, emoji)}
                                    className="p-1 hover:scale-125 transition-transform text-sm"
                                  >
                                    {emoji}
                                  </button>
                                ))}
                              </div>
                              <button
                                type="button"
                                onClick={() => { setReplyingTo(msg); setActiveMessageActionsId(null); }}
                                className="px-2 py-1 rounded-lg bg-slate-800 text-slate-200 text-[11px] flex items-center space-x-1"
                              >
                                <CornerUpLeft className="h-3 w-3 text-emerald-400" />
                                <span>Reply</span>
                              </button>
                              {msg.type !== 'poll' && (
                                <button
                                  type="button"
                                  onClick={() => handleForwardMessage(msg)}
                                  className="px-2 py-1 rounded-lg bg-slate-800 text-slate-200 text-[11px] flex items-center space-x-1"
                                >
                                  <Share className="h-3 w-3 text-sky-400" />
                                  <span>Forward</span>
                                </button>
                              )}
                              {allowEdit && (
                                <button
                                  type="button"
                                  onClick={() => handleStartEditMessage(msg)}
                                  className="px-2 py-1 rounded-lg bg-slate-800 text-slate-200 text-[11px] flex items-center space-x-1"
                                >
                                  <Edit2 className="h-3 w-3 text-indigo-400" />
                                  <span>Edit</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleTogglePinMessage(msg.id, msg.isPinned)}
                                className="px-2 py-1 rounded-lg bg-slate-800 text-slate-200 text-[11px] flex items-center space-x-1"
                              >
                                <Pin className="h-3 w-3 text-amber-400" />
                                <span>{msg.isPinned ? 'Unpin' : 'Pin'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleToggleStarMessage(msg.id, msg.isStarred)}
                                className="px-2 py-1 rounded-lg bg-slate-800 text-slate-200 text-[11px] flex items-center space-x-1"
                              >
                                <Star className="h-3 w-3 text-pink-400" />
                                <span>{msg.isStarred ? 'Unstar' : 'Star'}</span>
                              </button>
                              {allowDelete && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteMessage(msg)}
                                  className="px-2 py-1 rounded-lg bg-red-500/20 text-red-300 text-[11px] flex items-center space-x-1"
                                >
                                  <Trash2 className="h-3 w-3" />
                                  <span>{isHost && !isMe ? 'Moderate' : 'Delete'}</span>
                                </button>
                              )}
                            </div>
                          )}

                          {/* Desktop quick-hover reactions */}
                          {!actionsOpen && (
                            <div className="hidden sm:group-hover:flex items-center space-x-1 mt-1 bg-[#202c33] px-2 py-1 rounded-full border border-slate-800">
                              {['👍', '❤️', '🔥', '😂', '💡'].map(emoji => (
                                <button key={emoji} type="button" onClick={() => handleAddReaction(msg.id, emoji)} className="hover:scale-125 transition-transform text-xs">
                                  {emoji}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  <div ref={chatBottomRef} />
                </div>

                {/* Chat Upload Progress / Error Status */}
                {chatUploadProgress !== null && (
                  <div className="bg-[#202c33] px-4 py-2 border-t border-slate-800 space-y-1">
                    <div className="flex items-center justify-between text-xs text-indigo-300">
                      <span className="flex items-center space-x-1.5">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>Uploading attachment to Firebase Storage...</span>
                      </span>
                      <span className="font-mono font-bold">{chatUploadProgress}%</span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                      <div className="h-full bg-indigo-500 transition-all" style={{ width: `${chatUploadProgress}%` }} />
                    </div>
                  </div>
                )}

                {chatUploadError && (
                  <div className="bg-red-500/15 border-t border-red-500/30 px-4 py-2 flex items-center justify-between text-xs text-red-300">
                    <span>{chatUploadError}</span>
                    <button type="button" onClick={() => setChatUploadError(null)} className="ml-2 text-red-200 hover:text-white">
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                {/* Replying banner */}
                {replyingTo && (
                  <div className="bg-[#202c33] px-4 py-2 border-t border-slate-800 flex items-center justify-between text-xs w-full min-w-0 box-border">
                    <div className="flex items-center space-x-2 min-w-0">
                      <div className="w-1 h-8 bg-emerald-400 rounded shrink-0"></div>
                      <div className="min-w-0">
                        <p className="font-bold text-emerald-400 truncate">Replying to {replyingTo.sender}</p>
                        <p className="text-slate-300 truncate">{replyingTo.text}</p>
                      </div>
                    </div>
                    <button onClick={() => setReplyingTo(null)} className="text-slate-400 hover:text-white shrink-0">
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                )}

                {/* Emoji Picker Popup */}
                {showEmojiPicker && (
                  <div className="absolute bottom-20 left-4 bg-[#202c33] border border-slate-700 p-3 rounded-2xl shadow-2xl flex flex-wrap gap-2 z-20 max-w-xs">
                    <p className="w-full text-[11px] font-semibold text-slate-400 mb-1">Quick Emojis</p>
                    {QUICK_EMOJIS.map(emoji => (
                      <button
                        key={emoji}
                        onClick={() => { setChatInput(prev => prev + emoji); setShowEmojiPicker(false); }}
                        className="h-9 w-9 text-lg rounded-xl hover:bg-slate-700 flex items-center justify-center transition-colors"
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                )}

                {/* Hidden File Pickers (triggered only by explicit user selection) */}
                <input
                  ref={chatPhotoInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleChatAttachmentSelected(e, 'image')}
                  className="hidden"
                />
                <input
                  ref={chatDocInputRef}
                  type="file"
                  accept={SUPPORTED_DOCUMENT_ACCEPT}
                  onChange={(e) => handleChatAttachmentSelected(e, 'document')}
                  className="hidden"
                />

                {/* Attachment Menu Popup */}
                {showAttachmentMenu && (
                  <div className="absolute bottom-20 left-16 bg-[#202c33] border border-slate-700 p-2 rounded-2xl shadow-2xl flex flex-col space-y-1 z-20 w-52 animate-in fade-in duration-150">
                    <button
                      type="button"
                      onClick={() => { setShowAttachmentMenu(false); chatPhotoInputRef.current?.click(); }}
                      className="flex items-center space-x-2 px-3 py-2 rounded-xl text-xs text-slate-200 hover:bg-slate-700 transition-colors text-left"
                    >
                      <ImageIcon className="h-4 w-4 text-emerald-400" />
                      <span>Choose Photo from Device</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => { setShowAttachmentMenu(false); chatDocInputRef.current?.click(); }}
                      className="flex items-center space-x-2 px-3 py-2 rounded-xl text-xs text-slate-200 hover:bg-slate-700 transition-colors text-left"
                    >
                      <FileText className="h-4 w-4 text-indigo-400" />
                      <span>Document / PDF / Notes</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => { setShowAttachmentMenu(false); setUploadError(null); setShowUploadFileModal(true); }}
                      className="flex items-center space-x-2 px-3 py-2 rounded-xl text-xs text-slate-200 hover:bg-slate-700 transition-colors text-left"
                    >
                      <Upload className="h-4 w-4 text-purple-400" />
                      <span>Upload to Course Files</span>
                    </button>
                  </div>
                )}

                {/* Uploading Voice Note State */}
                {uploadingAudio && (
                  <div className="bg-[#202c33] px-4 py-2 border-t border-slate-800 flex items-center space-x-2 text-xs text-emerald-300">
                    <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                    <span>Uploading voice note...</span>
                  </div>
                )}

                {/* Recording Audio State */}
                {isRecordingAudio && (
                  <div className="bg-[#202c33] px-4 sm:px-6 py-3 border-t border-slate-800 flex items-center justify-between w-full min-w-0 box-border">
                    <div className="flex items-center space-x-3 min-w-0">
                      <div className="w-3 h-3 rounded-full bg-red-500 animate-ping shrink-0"></div>
                      <span className="text-xs font-mono text-red-400 font-bold truncate">
                        Recording Voice Note ({formatAudioDuration(audioRecordTimer)} / 1:00)...
                      </span>
                    </div>
                    <div className="flex items-center space-x-2 sm:space-x-3 shrink-0">
                      <button
                        type="button"
                        onClick={cancelAudioRecording}
                        className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={stopAndSendAudioRecording}
                        className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
                      >
                        Send Audio
                      </button>
                    </div>
                  </div>
                )}

                {/* WhatsApp-style Message Composer */}
                {!isRecordingAudio && (
                  <form onSubmit={handleSendChatMessage} className="bg-[#202c33] px-3 sm:px-4 py-3 flex items-center space-x-1.5 sm:space-x-3 border-t border-slate-800 w-full min-w-0 box-border">
                    <button
                      type="button"
                      onClick={() => { setShowEmojiPicker(!showEmojiPicker); setShowAttachmentMenu(false); }}
                      className="p-2 rounded-full hover:bg-slate-700 text-slate-400 hover:text-white transition-colors shrink-0"
                      title="Emoji"
                    >
                      <Smile className="h-5 w-5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => { setShowAttachmentMenu(!showAttachmentMenu); setShowEmojiPicker(false); }}
                      className="p-2 rounded-full hover:bg-slate-700 text-slate-400 hover:text-indigo-400 transition-colors shrink-0"
                      title="Attach File / Photo"
                    >
                      <Paperclip className="h-5 w-5" />
                    </button>

                    <button
                      type="button"
                      disabled={uploadingAudio}
                      onClick={startAudioRecording}
                      className="p-2 rounded-full hover:bg-slate-700 disabled:opacity-50 text-slate-400 hover:text-emerald-400 transition-colors shrink-0 flex"
                      title="Record Voice Note"
                    >
                      <Mic className="h-5 w-5" />
                    </button>

                    <textarea
                      rows={1}
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          handleSendChatMessage();
                        }
                      }}
                      placeholder="Type a message"
                      className="flex-1 min-w-0 bg-[#2a3942] text-slate-100 placeholder-slate-400 px-4 py-2.5 rounded-full text-sm focus:outline-none border border-slate-700/60 resize-none box-border max-h-24 overflow-hidden [&::-webkit-scrollbar]:hidden"
                    />

                    <button
                      type="submit"
                      disabled={sendingMessage || !chatInput.trim()}
                      className="h-11 w-11 rounded-full bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white flex items-center justify-center shadow-lg transition-colors shrink-0 cursor-pointer"
                      title="Send Message"
                    >
                      {sendingMessage ? <Loader2 className="h-5 w-5 animate-spin" /> : <Send className="h-5 w-5" />}
                    </button>
                  </form>
                )}
              </div>
            )}

            {/* Sub-tab 2: Voice Call */}
            {chatsSubTab === 'voice' && (
              <div className="flex-1 flex flex-col items-center justify-center bg-slate-900 border border-slate-800 rounded-3xl p-8 sm:p-12 text-center space-y-6 shadow-2xl">
                <div className="h-24 w-24 rounded-full bg-emerald-600/20 text-emerald-400 border border-emerald-500/30 flex items-center justify-center mx-auto shadow-xl">
                  <Phone className="h-10 w-10" />
                </div>
                <div className="space-y-2">
                  <h3 className="text-2xl font-bold text-white">In-App Voice Call</h3>
                  <p className="text-xs text-slate-400 max-w-md mx-auto">
                    Call group members directly inside ZILLA CAMPUS using your signed-in account ({userName}) with WebRTC audio and Firestore signaling.
                  </p>
                </div>
                {callError && (
                  <div className="w-full max-w-md bg-red-500/10 border border-red-500/30 rounded-2xl p-4 text-left space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center space-x-2 text-red-400 text-xs font-bold">
                        <AlertCircle className="h-4 w-4 shrink-0" />
                        <span>Voice Call Could Not Start</span>
                      </div>
                      <button type="button" onClick={() => setCallError(null)} className="text-red-300 hover:text-white">
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">{callError}</p>
                  </div>
                )}
                {turnStatus && !turnStatus.turnConfigured && (
                  <p className="text-[11px] text-amber-300/90 bg-amber-500/10 border border-amber-500/20 rounded-xl px-3.5 py-2 max-w-md mx-auto">
                    {turnStatus.message}
                  </p>
                )}
                <button
                  onClick={() => handleStartCall('voice')}
                  disabled={isCalling}
                  className="px-8 py-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-bold text-sm shadow-lg shadow-emerald-600/30 transition-all flex items-center space-x-2"
                >
                  {isCalling ? <Loader2 className="h-4 w-4 animate-spin" /> : <PhoneCall className="h-4 w-4" />}
                  <span>{isCalling ? 'Starting Voice Call...' : 'Start Group Voice Call'}</span>
                </button>
              </div>
            )}

            {/* Sub-tab 3: Video Call */}
            {chatsSubTab === 'video' && (
              <div className="flex-1 flex flex-col items-center justify-center bg-slate-900 border border-slate-800 rounded-3xl p-8 sm:p-12 text-center space-y-6 shadow-2xl">
                <div className="h-24 w-24 rounded-full bg-purple-600/20 text-purple-400 border border-purple-500/30 flex items-center justify-center mx-auto shadow-xl">
                  <Video className="h-10 w-10" />
                </div>
                <div className="space-y-2">
                  <h3 className="text-2xl font-bold text-white">In-App Video Call</h3>
                  <p className="text-xs text-slate-400 max-w-md mx-auto">
                    Start a real-time WebRTC video call inside ZILLA CAMPUS with your signed-in account ({userName}) and Firestore signaling.
                  </p>
                </div>
                {callError && (
                  <div className="w-full max-w-md bg-red-500/10 border border-red-500/30 rounded-2xl p-4 text-left space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center space-x-2 text-red-400 text-xs font-bold">
                        <AlertCircle className="h-4 w-4 shrink-0" />
                        <span>Video Call Could Not Start</span>
                      </div>
                      <button type="button" onClick={() => setCallError(null)} className="text-red-300 hover:text-white">
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">{callError}</p>
                  </div>
                )}
                {turnStatus && !turnStatus.turnConfigured && (
                  <p className="text-[11px] text-amber-300/90 bg-amber-500/10 border border-amber-500/20 rounded-xl px-3.5 py-2 max-w-md mx-auto">
                    {turnStatus.message}
                  </p>
                )}
                <button
                  onClick={() => handleStartCall('video')}
                  disabled={isCalling}
                  className="px-8 py-4 rounded-2xl bg-purple-600 hover:bg-purple-500 disabled:opacity-60 text-white font-bold text-sm shadow-lg shadow-purple-600/30 transition-all flex items-center space-x-2"
                >
                  {isCalling ? <Loader2 className="h-4 w-4 animate-spin" /> : <Video className="h-4 w-4" />}
                  <span>{isCalling ? 'Starting Video Call...' : 'Start Group Video Call'}</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* ==================== TAB 3: TIMETABLE ==================== */}
        {bottomNavTab === 'timetable' && (
          <div className="space-y-8 animate-in fade-in duration-200">
            {/* Timetable Sub-view Navigation */}
            <div className="flex space-x-2 bg-slate-900 p-1.5 rounded-2xl border border-slate-800 max-w-xl mx-auto w-full">
              <button
                onClick={() => setTimetableSubView('photo')}
                className={`flex-1 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center space-x-2 ${
                  timetableSubView === 'photo' ? 'bg-purple-600 text-white shadow-lg' : 'text-slate-400 hover:text-white'
                }`}
              >
                <ImageIcon className="h-4 w-4" />
                <span>Timetable Photo</span>
              </button>

              <button
                onClick={() => setTimetableSubView('files')}
                className={`flex-1 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center space-x-2 ${
                  timetableSubView === 'files' ? 'bg-indigo-600 text-white shadow-lg' : 'text-slate-400 hover:text-white'
                }`}
              >
                <FileText className="h-4 w-4" />
                <span>Assignments & Files</span>
              </button>

              <button
                onClick={() => setTimetableSubView('deadlines')}
                className={`flex-1 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center space-x-2 ${
                  timetableSubView === 'deadlines' ? 'bg-pink-600 text-white shadow-lg' : 'text-slate-400 hover:text-white'
                }`}
              >
                <Calendar className="h-4 w-4" />
                <span>Due Dates</span>
              </button>
            </div>

            {/* Card 1: TIMETABLE PHOTO WITH FULL SCREEN ZOOM VIEWER */}
            {timetableSubView === 'photo' && (
              <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-xl space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
                  <div>
                    <h3 className="text-xl font-bold text-white flex items-center space-x-2">
                      <ImageIcon className="h-5 w-5 text-purple-400" />
                      <span>Class Timetable Schedule (Firestore Synchronized)</span>
                    </h3>
                    <p className="text-xs text-slate-400">Uploaded by <strong className="text-slate-200">{currentGroup.timetableUploader}</strong> on {currentGroup.timetableDate}. Tap image to open full screen zoom.</p>
                  </div>

                  <input
                    ref={timetableFileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleTimetableFileSelected}
                    className="hidden"
                  />

                  <button
                    type="button"
                    disabled={timetableUploadProgress !== null}
                    onClick={() => timetableFileInputRef.current?.click()}
                    className="px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-60 text-white text-xs font-semibold shadow-lg transition-colors flex items-center space-x-2"
                  >
                    {timetableUploadProgress !== null ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                    <span>{timetableUploadProgress !== null ? `Uploading ${timetableUploadProgress}%` : 'Upload Timetable Photo'}</span>
                  </button>
                </div>

                {timetableUploadProgress !== null && (
                  <div className="space-y-1.5 bg-slate-950 border border-slate-800 rounded-2xl p-4">
                    <div className="flex items-center justify-between text-xs text-purple-300">
                      <span>Uploading timetable photo to Firebase Storage...</span>
                      <span className="font-mono font-bold">{timetableUploadProgress}%</span>
                    </div>
                    <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                      <div className="h-full bg-purple-500 transition-all" style={{ width: `${timetableUploadProgress}%` }} />
                    </div>
                  </div>
                )}

                {timetableUploadError && (
                  <div className="bg-red-500/10 border border-red-500/30 rounded-2xl p-4 flex items-start justify-between gap-3 text-xs text-red-300">
                    <span>{timetableUploadError}</span>
                    <button type="button" onClick={() => setTimetableUploadError(null)} className="text-red-200 hover:text-white shrink-0">
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                )}

                <div 
                  onClick={() => { setFullScreenImage(currentGroup.timetablePhotoUrl); setImageZoomLevel(1); setImageRotation(0); }}
                  className="rounded-2xl overflow-hidden border border-slate-800 shadow-2xl bg-slate-950 p-2 flex justify-center cursor-zoom-in group relative"
                >
                  <img src={currentGroup.timetablePhotoUrl} alt="Class Timetable" className="max-h-[500px] w-full object-cover rounded-xl group-hover:scale-102 transition-transform duration-300" />
                  <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                    <span className="bg-slate-900/90 text-white px-4 py-2 rounded-xl text-xs font-bold shadow-2xl flex items-center space-x-2">
                      <Maximize2 className="h-4 w-4 text-purple-400" />
                      <span>Click to Open Full-Screen Zoom & Rotate Viewer</span>
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Card 2: ASSIGNMENTS AND FILES */}
            {timetableSubView === 'files' && (
              <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-xl space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
                  <div>
                    <h3 className="text-xl font-bold text-white flex items-center space-x-2">
                      <FileText className="h-5 w-5 text-indigo-400" />
                      <span>Assignments & Study Files ({currentGroup.files.length})</span>
                    </h3>
                    <p className="text-xs text-slate-400">Upload photos, PDFs, DOC, DOCX, slides & class notes to Firebase Storage</p>
                  </div>

                  <button
                    onClick={() => { setUploadError(null); setShowUploadFileModal(true); }}
                    className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-lg transition-colors flex items-center space-x-2"
                  >
                    <Upload className="h-4 w-4" />
                    <span>Upload File</span>
                  </button>
                </div>

                {currentGroup.files.length === 0 ? (
                  <div className="bg-slate-950 border border-slate-800 rounded-2xl p-10 text-center space-y-2">
                    <FileText className="h-10 w-10 text-slate-600 mx-auto" />
                    <p className="text-sm font-semibold text-slate-300">No files uploaded in this group yet</p>
                    <p className="text-xs text-slate-500">Click "Upload File" to choose a photo, PDF, or study document from your device.</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {currentGroup.files.map((file) => {
                      const isImageFile = file.fileType === 'image' || file.mimeType?.startsWith('image/');
                      const hasValidUrl = Boolean(file.fileUrl && file.fileUrl !== '#');

                      return (
                        <div key={file.id} className="bg-slate-950 border border-slate-800 rounded-2xl p-5 flex flex-col justify-between shadow-lg space-y-4">
                          <div className="space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="px-2.5 py-1 rounded-md text-[10px] font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                                {file.subject}
                              </span>
                              <span className="text-[11px] text-slate-500">By {file.uploader} &bull; {file.date}</span>
                            </div>

                            {isImageFile && hasValidUrl && (
                              <div
                                onClick={() => {
                                  setFullScreenImage(file.fileUrl);
                                  setImageZoomLevel(1);
                                  setImageRotation(0);
                                }}
                                className="rounded-xl overflow-hidden border border-slate-800 cursor-zoom-in relative group"
                              >
                                <img src={file.fileUrl} alt={file.title} className="w-full h-40 object-cover" />
                                <div className="absolute inset-0 bg-black/35 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                                  <span className="text-xs font-bold text-white bg-slate-900/90 px-3 py-1.5 rounded-lg flex items-center space-x-1.5">
                                    <ZoomIn className="h-3.5 w-3.5" />
                                    <span>Preview & Zoom</span>
                                  </span>
                                </div>
                              </div>
                            )}

                            <h4 className="text-base font-bold text-white">{file.title}</h4>
                            <p className="text-xs text-slate-400">{file.description}</p>
                          </div>

                          <div className="pt-4 border-t border-slate-800 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-[11px] font-mono text-slate-400 truncate">{file.fileName}</p>
                              {file.fileSize ? (
                                <p className="text-[10px] text-slate-500">{formatFileSize(file.fileSize)}</p>
                              ) : null}
                            </div>

                            <div className="flex items-center space-x-2 shrink-0">
                              {hasValidUrl ? (
                                <a
                                  href={file.fileUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  download={file.fileName}
                                  className="flex items-center space-x-1 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition-colors"
                                >
                                  <Download className="h-3.5 w-3.5" />
                                  <span>Download</span>
                                </a>
                              ) : (
                                <span className="text-[11px] text-amber-400 px-2 py-1 rounded bg-amber-500/10 border border-amber-500/20">
                                  No file URL
                                </span>
                              )}

                              {hasValidUrl && (
                                <button
                                  type="button"
                                  onClick={() => handleShareFileLink(file.title, file.fileUrl)}
                                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors"
                                  title="Share File Link"
                                >
                                  <Share2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Card 3: ASSIGNMENT DUE DATES */}
            {timetableSubView === 'deadlines' && (
              <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-xl space-y-6">
                <div className="flex items-center justify-between border-b border-slate-800 pb-4">
                  <div>
                    <h3 className="text-xl font-bold text-white flex items-center space-x-2">
                      <Calendar className="h-5 w-5 text-pink-400" />
                      <span>Assignment Due Dates & Deadlines</span>
                    </h3>
                    <p className="text-xs text-slate-400">Synchronized semester submissions</p>
                  </div>

                  <button
                    onClick={async () => {
                      const t = prompt('Enter Assignment Title:');
                      const s = prompt('Enter Subject Name:');
                      const d = prompt('Enter Due Date (YYYY-MM-DD):');
                      if (t && s && d && activeGroupId) {
                        try {
                          await addDoc(collection(db, 'groups', activeGroupId, 'deadlines'), {
                            title: t,
                            subject: s,
                            dueDate: d,
                            status: 'pending'
                          });
                          triggerToast('Deadline added to Firestore!');
                        } catch (err: any) {
                          alert('Failed to add deadline: ' + err.message);
                        }
                      }
                    }}
                    className="px-4 py-2.5 rounded-xl bg-pink-600 hover:bg-pink-500 text-white text-xs font-semibold shadow-lg transition-colors"
                  >
                    Add Deadline
                  </button>
                </div>

                <div className="space-y-3">
                  {currentGroup.deadlines.map((item) => (
                    <div key={item.id} className="bg-slate-950 border border-slate-800 p-4 rounded-2xl flex items-center justify-between shadow-sm">
                      <div className="space-y-1">
                        <div className="flex items-center space-x-2">
                          <h4 className="text-sm font-bold text-white">{item.title}</h4>
                          <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                            item.status === 'completed' ? 'bg-emerald-500/20 text-emerald-300' : item.status === 'overdue' ? 'bg-red-500/20 text-red-300' : 'bg-amber-500/20 text-amber-300'
                          }`}>
                            {item.status.toUpperCase()}
                          </span>
                        </div>
                        <p className="text-xs text-slate-400">{item.subject} &bull; Due: <strong className="text-indigo-300">{item.dueDate}</strong></p>
                      </div>

                      <button
                        onClick={async () => {
                          if (!activeGroupId) return;
                          const nextStatus = item.status === 'completed' ? 'pending' : 'completed';
                          try {
                            await updateDoc(doc(db, 'groups', activeGroupId, 'deadlines', item.id), { status: nextStatus });
                            triggerToast('Status updated in Firestore!');
                          } catch (err: any) {
                            console.error(err);
                          }
                        }}
                        className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors ${
                          item.status === 'completed' ? 'bg-slate-800 text-slate-300' : 'bg-indigo-600 hover:bg-indigo-500 text-white'
                        }`}
                      >
                        {item.status === 'completed' ? 'Mark Pending' : 'Mark Completed'}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      {/* ==================== FIXED BOTTOM NAVIGATION ==================== */}
      <nav className="fixed bottom-0 left-0 right-0 z-40 bg-slate-900/90 backdrop-blur-md border-t border-slate-800 px-6 py-3 flex items-center justify-around max-w-lg mx-auto sm:rounded-t-3xl shadow-2xl">
        <button
          onClick={() => setBottomNavTab('home')}
          className={`flex flex-col items-center space-y-1 py-1 px-5 rounded-2xl transition-all ${
            bottomNavTab === 'home' ? 'text-indigo-400 bg-indigo-600/10' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <GraduationCap className="h-6 w-6" />
          <span className="text-[11px] font-bold">HOME</span>
        </button>

        <button
          onClick={() => setBottomNavTab('chats')}
          className={`flex flex-col items-center space-y-1 py-1 px-5 rounded-2xl transition-all ${
            bottomNavTab === 'chats' ? 'text-indigo-400 bg-indigo-600/10' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <MessageSquare className="h-6 w-6" />
          <span className="text-[11px] font-bold">CHATS</span>
        </button>

        <button
          onClick={() => setBottomNavTab('timetable')}
          className={`flex flex-col items-center space-y-1 py-1 px-5 rounded-2xl transition-all ${
            bottomNavTab === 'timetable' ? 'text-indigo-400 bg-indigo-600/10' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Calendar className="h-6 w-6" />
          <span className="text-[11px] font-bold">TIMETABLE</span>
        </button>
      </nav>

      {/* ==================== SETTINGS MODAL ==================== */}
      {showSettingsModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-2xl w-full p-6 sm:p-8 shadow-2xl relative animate-in fade-in zoom-in duration-200 max-h-[90vh] flex flex-col">
            <button
              onClick={() => setShowSettingsModal(false)}
              className="absolute top-6 right-6 text-slate-400 hover:text-white bg-slate-800 p-2 rounded-full transition-colors"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="flex items-center space-x-3 mb-5">
              <div className="h-10 w-10 rounded-xl bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
                <Settings className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-xl font-bold text-white">ZILLA CAMPUS Settings</h3>
                <p className="text-xs text-slate-400">Account, sounds, appearance, storage & privacy</p>
              </div>
            </div>

            {/* Settings Section Navigation */}
            <div className="flex flex-wrap gap-1.5 pb-4 mb-4 border-b border-slate-800">
              {([
                { id: 'account', label: 'Account', icon: User },
                { id: 'sounds', label: 'Sounds', icon: Volume2 },
                { id: 'appearance', label: 'Theme', icon: themeMode === 'light' ? Sun : Moon },
                { id: 'storage', label: 'Storage', icon: HardDrive },
                { id: 'privacy', label: 'Privacy', icon: Shield },
                { id: 'about', label: 'About', icon: Info },
              ] as const).map((tab) => {
                const IconComp = tab.icon;
                const active = settingsTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSettingsTab(tab.id)}
                    className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center space-x-1.5 transition-colors ${
                      active
                        ? 'bg-indigo-600 text-white shadow-md'
                        : 'bg-slate-950 text-slate-400 hover:text-white border border-slate-800'
                    }`}
                  >
                    <IconComp className="h-3.5 w-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex-1 overflow-y-auto space-y-5 pr-1">
              {/* 1. ACCOUNT SETTINGS */}
              {settingsTab === 'account' && (
                <>
                  <div className="space-y-3 bg-slate-950 p-5 rounded-2xl border border-slate-800">
                    <h4 className="text-xs font-bold text-indigo-400 uppercase tracking-wider flex items-center space-x-2">
                      <User className="h-4 w-4" />
                      <span>Account Settings</span>
                    </h4>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-300 uppercase mb-1">Email Address</label>
                      <input
                        type="text"
                        value={firebaseUser?.email || ''}
                        readOnly
                        className="w-full bg-slate-900/60 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-slate-400 focus:outline-none cursor-not-allowed"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-300 uppercase mb-1">Full Name</label>
                      <input
                        type="text"
                        value={userName}
                        onChange={(e) => setUserName(e.target.value)}
                        className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-300 uppercase mb-1">Roll Number</label>
                        <input
                          type="text"
                          value={userRollNumber}
                          onChange={(e) => setUserRollNumber(e.target.value)}
                          className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-slate-100 focus:outline-none focus:border-indigo-500 uppercase"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-300 uppercase mb-1">Branch</label>
                        <select
                          value={userBranch}
                          onChange={(e) => setUserBranch(e.target.value)}
                          className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                        >
                          {BRANCH_OPTIONS.map(b => <option key={b} value={b}>{b}</option>)}
                        </select>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={savingProfile}
                      onClick={handleSaveProfile}
                      className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-xs font-semibold transition-colors"
                    >
                      {savingProfile ? 'Saving Profile...' : 'Save Account Profile to Firestore'}
                    </button>
                  </div>

                  {/* Group Settings & Host Controls */}
                  <div className="space-y-3 bg-slate-950 p-5 rounded-2xl border border-slate-800">
                    <h4 className="text-xs font-bold text-purple-400 uppercase tracking-wider flex items-center space-x-2">
                      <Users className="h-4 w-4" />
                      <span>Active Study Group</span>
                    </h4>

                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-400">Group Name:</span>
                      <span className="font-bold text-white">{currentGroup.name}</span>
                    </div>

                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-400">6-Digit Code:</span>
                      <span className="font-mono font-bold text-indigo-300">{currentGroup.joinCode}</span>
                    </div>

                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-400">Your Role:</span>
                      <span className={`px-2 py-0.5 rounded-md font-bold ${isHost ? 'bg-indigo-500/20 text-indigo-300' : 'bg-slate-800 text-slate-300'}`}>
                        {isHost ? 'Group Host' : 'Group Member'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-800">
                      <span className="text-slate-400">Group Notifications:</span>
                      <button
                        type="button"
                        onClick={() => {
                          setCurrentGroup({ ...currentGroup, isMuted: !currentGroup.isMuted });
                          triggerToast(currentGroup.isMuted ? 'Group notifications unmuted' : 'Group muted');
                        }}
                        className={`px-3 py-1 rounded-lg text-xs font-bold ${currentGroup.isMuted ? 'bg-red-600/20 text-red-400' : 'bg-slate-800 text-slate-300'}`}
                      >
                        {currentGroup.isMuted ? 'Muted 🔕' : 'Active 🔔'}
                      </button>
                    </div>

                    {isHost && (
                      <button
                        type="button"
                        onClick={async () => {
                          const newName = prompt('Enter new Group Name:', currentGroup.name);
                          if (newName && newName.trim() && activeGroupId) {
                            try {
                              await updateDoc(doc(db, 'groups', activeGroupId), { name: newName.trim() });
                              if (/^\d{6}$/.test(currentGroup.joinCode)) {
                                updateDoc(doc(db, 'groupInvites', currentGroup.joinCode), { name: newName.trim() }).catch(() => {});
                              }
                              triggerToast('Group name updated in Firestore!');
                            } catch (err: any) {
                              triggerToast('Failed to update group name: ' + err.message);
                            }
                          }
                        }}
                        className="w-full py-2.5 rounded-xl bg-purple-600/20 hover:bg-purple-600/30 text-purple-300 text-xs font-semibold border border-purple-500/30 transition-colors"
                      >
                        Change Group Name (Host Only)
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setShowMembersModal(true)}
                      className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition-colors"
                    >
                      View Group Members ({currentGroup.members.length})
                    </button>
                  </div>
                </>
              )}

              {/* 2 & 3. NOTIFICATION SOUNDS & TOUCH SOUNDS */}
              {settingsTab === 'sounds' && (
                <>
                  <div className="space-y-4 bg-slate-950 p-5 rounded-2xl border border-slate-800">
                    <div className="flex items-center justify-between">
                      <div>
                        <h4 className="text-xs font-bold text-indigo-400 uppercase tracking-wider flex items-center space-x-2">
                          <Bell className="h-4 w-4" />
                          <span>Notification Sounds</span>
                        </h4>
                        <p className="text-[11px] text-slate-400 mt-0.5">Play real-time audio alerts for messages, calls, polls & deadlines</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const next = !notificationSoundsEnabled;
                          setNotificationSoundsEnabled(next);
                          persistPreferences({ notificationSoundsEnabled: next });
                          if (next) playNotificationSound('message', notificationToneStyle);
                        }}
                        className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                          notificationSoundsEnabled ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {notificationSoundsEnabled ? 'Enabled' : 'Disabled'}
                      </button>
                    </div>

                    <div className="pt-3 border-t border-slate-800 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-300">Notification Tone Style</span>
                        <button
                          type="button"
                          onClick={() => playNotificationSound('message', notificationToneStyle)}
                          className="text-[11px] text-indigo-400 hover:underline font-semibold"
                        >
                          Test Sound
                        </button>
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        {(['chime', 'bell', 'soft'] as NotificationToneStyle[]).map((style) => (
                          <button
                            key={style}
                            type="button"
                            onClick={() => {
                              setNotificationToneStyle(style);
                              persistPreferences({ notificationToneStyle: style });
                              playNotificationSound('message', style);
                            }}
                            className={`py-2 rounded-xl text-xs font-semibold capitalize border transition-colors ${
                              notificationToneStyle === style
                                ? 'bg-indigo-600 text-white border-indigo-500'
                                : 'bg-slate-900 text-slate-300 border-slate-800 hover:bg-slate-800'
                            }`}
                          >
                            {style}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-800 space-y-2.5">
                      {([
                        { key: 'message', label: 'Incoming Chat Messages', desc: 'Alert when another member posts in chat' },
                        { key: 'callRingtone', label: 'Incoming Voice / Video Call Ringtone', desc: 'Ring continuously until accepted or declined' },
                        { key: 'callEnded', label: 'Call Ended Sound', desc: 'Subtle tone when a call disconnects' },
                        { key: 'poll', label: 'New Group Poll Created', desc: 'Distinct alert for newly published polls' },
                        { key: 'deadline', label: 'Assignment & Deadline Reminders', desc: 'Alert on new deadlines or uploaded study files' },
                      ] as const).map((item) => {
                        const isOn = soundPreferences[item.key];
                        return (
                          <div key={item.key} className="flex items-center justify-between gap-3 py-1">
                            <div>
                              <p className="text-xs font-semibold text-slate-200">{item.label}</p>
                              <p className="text-[11px] text-slate-500">{item.desc}</p>
                            </div>
                            <button
                              type="button"
                              disabled={!notificationSoundsEnabled}
                              onClick={() => {
                                const updated = { ...soundPreferences, [item.key]: !isOn };
                                setSoundPreferences(updated);
                                persistPreferences({ soundPreferences: updated });
                                if (!isOn) playNotificationSound(item.key, notificationToneStyle);
                              }}
                              className={`px-3 py-1 rounded-lg text-[11px] font-bold shrink-0 transition-colors disabled:opacity-40 ${
                                isOn ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-400'
                              }`}
                            >
                              {isOn ? 'ON' : 'OFF'}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Touch Sounds */}
                  <div className="space-y-3 bg-slate-950 p-5 rounded-2xl border border-slate-800">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <h4 className="text-xs font-bold text-emerald-400 uppercase tracking-wider flex items-center space-x-2">
                          <Volume className="h-4 w-4" />
                          <span>Touch Sounds</span>
                        </h4>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          Subtle tap feedback on buttons and navigation clicks. Never plays while typing in text fields.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const next = !touchSoundsEnabled;
                          setTouchSoundsEnabled(next);
                          persistPreferences({ touchSoundsEnabled: next });
                          if (next) playTouchSound();
                        }}
                        className={`px-3.5 py-1.5 rounded-xl text-xs font-bold shrink-0 transition-colors ${
                          touchSoundsEnabled ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {touchSoundsEnabled ? 'Enabled' : 'Disabled'}
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => playTouchSound()}
                      className="text-xs text-indigo-400 hover:underline font-semibold"
                    >
                      Preview Touch Tap Sound
                    </button>
                  </div>
                </>
              )}

              {/* 4. DARK / LIGHT / SYSTEM THEME */}
              {settingsTab === 'appearance' && (
                <div className="space-y-4 bg-slate-950 p-5 rounded-2xl border border-slate-800">
                  <div>
                    <h4 className="text-xs font-bold text-indigo-400 uppercase tracking-wider flex items-center space-x-2">
                      {themeMode === 'light' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                      <span>Appearance & Theme</span>
                    </h4>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Choose Dark Theme, Light Theme (White Theme), or System Default. Persists across logout and login.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {([
                      { id: 'dark', title: 'Dark Theme', desc: 'Deep slate campus dark UI', icon: Moon },
                      { id: 'light', title: 'Light Theme', desc: 'Clean white high-contrast UI', icon: Sun },
                      { id: 'system', title: 'System Default', desc: 'Matches OS appearance', icon: Monitor },
                    ] as const).map((opt) => {
                      const IconComp = opt.icon;
                      const selected = themeMode === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setThemeMode(opt.id);
                            persistPreferences({ themeMode: opt.id });
                            triggerToast(`Switched to ${opt.title}`);
                          }}
                          className={`p-4 rounded-2xl border text-left space-y-2 transition-all ${
                            selected
                              ? 'bg-indigo-600 text-white border-indigo-400 shadow-lg'
                              : 'bg-slate-900 text-slate-200 border-slate-800 hover:border-indigo-500/50'
                          }`}
                        >
                          <IconComp className="h-5 w-5" />
                          <div>
                            <p className="text-xs font-bold">{opt.title}</p>
                            <p className={`text-[11px] ${selected ? 'text-indigo-100' : 'text-slate-400'}`}>{opt.desc}</p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 5. FILE & STORAGE INFORMATION */}
              {settingsTab === 'storage' && (
                <div className="space-y-4 bg-slate-950 p-5 rounded-2xl border border-slate-800">
                  <h4 className="text-xs font-bold text-indigo-400 uppercase tracking-wider flex items-center space-x-2">
                    <HardDrive className="h-4 w-4" />
                    <span>File & Storage Information</span>
                  </h4>

                  <div className="space-y-2.5 text-xs">
                    <div className="flex items-center justify-between py-1.5 border-b border-slate-800">
                      <span className="text-slate-400">Firebase Storage Bucket</span>
                      <span className="font-mono text-indigo-300">{firebaseConfig.storageBucket || 'Not configured'}</span>
                    </div>
                    <div className="flex items-center justify-between py-1.5 border-b border-slate-800">
                      <span className="text-slate-400">Uploaded Group Files</span>
                      <span className="font-bold text-white">{currentGroup.files.length} files</span>
                    </div>
                    <div className="flex items-center justify-between py-1.5 border-b border-slate-800">
                      <span className="text-slate-400">Tracked Group Storage Used</span>
                      <span className="font-mono font-bold text-emerald-400">
                        {formatFileSize(currentGroup.files.reduce((sum, f) => sum + (f.fileSize || 0), 0))}
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-1.5 border-b border-slate-800">
                      <span className="text-slate-400">Max File Upload Size</span>
                      <span className="font-semibold text-white">25 MB per file</span>
                    </div>
                    <div className="flex items-center justify-between py-1.5">
                      <span className="text-slate-400">Supported Formats</span>
                      <span className="text-slate-300 text-right">Images, PDF, DOC, DOCX, PPT, XLS, TXT</span>
                    </div>
                  </div>

                  <p className="text-[11px] text-slate-400 bg-slate-900 border border-slate-800 rounded-xl p-3">
                    ZILLA CAMPUS only accesses personal device files when you explicitly pick a file using the system file chooser.
                  </p>
                </div>
              )}

              {/* 6. PRIVACY SETTINGS */}
              {settingsTab === 'privacy' && (
                <div className="space-y-4 bg-slate-950 p-5 rounded-2xl border border-slate-800">
                  <h4 className="text-xs font-bold text-purple-400 uppercase tracking-wider flex items-center space-x-2">
                    <Shield className="h-4 w-4" />
                    <span>Privacy & Call Controls</span>
                  </h4>

                  <div className="space-y-3">
                    {([
                      { key: 'showOnlineStatus', label: 'Show Online Status', desc: 'Let group members see when you are active' },
                      { key: 'showRollNumber', label: 'Display Roll Number in Members List', desc: 'Show your verified college roll number alongside your name' },
                      { key: 'allowIncomingCalls', label: 'Allow Incoming Voice & Video Calls', desc: 'Receive live in-app call invitations from your study group' },
                      { key: 'readReceipts', label: 'Chat Delivery & Read Checkmarks', desc: 'Show checkmarks on your sent group messages' },
                    ] as const).map((item) => {
                      const val = privacySettings[item.key];
                      return (
                        <div key={item.key} className="flex items-center justify-between gap-3 py-1.5 border-b border-slate-800 last:border-0">
                          <div>
                            <p className="text-xs font-semibold text-slate-200">{item.label}</p>
                            <p className="text-[11px] text-slate-500">{item.desc}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              const updated = { ...privacySettings, [item.key]: !val };
                              setPrivacySettings(updated);
                              persistPreferences({ privacySettings: updated });
                            }}
                            className={`px-3 py-1 rounded-lg text-[11px] font-bold shrink-0 transition-colors ${
                              val ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-400'
                            }`}
                          >
                            {val ? 'ON' : 'OFF'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 7. ABOUT ZILLA CAMPUS */}
              {settingsTab === 'about' && (
                <div className="space-y-4 bg-slate-950 p-5 rounded-2xl border border-slate-800">
                  <div className="flex items-center space-x-3">
                    <div className="h-12 w-12 rounded-2xl bg-gradient-to-tr from-indigo-600 via-purple-600 to-pink-500 flex items-center justify-center text-white shadow-lg">
                      <GraduationCap className="h-6 w-6" />
                    </div>
                    <div>
                      <h4 className="text-base font-bold text-white">ZILLA CAMPUS</h4>
                      <p className="text-xs text-slate-400">Version 2.4 • Student Study Group Workspace</p>
                    </div>
                  </div>

                  <p className="text-xs text-slate-300 leading-relaxed">
                    ZILLA CAMPUS brings together real-time study group messaging, live polls, class timetable sharing, study file management, in-app WebRTC voice & video calling, and an AI Study Assistant inside one synchronized student platform.
                  </p>

                  <div className="grid grid-cols-2 gap-2.5 text-[11px]">
                    <div className="bg-slate-900 border border-slate-800 rounded-xl p-3">
                      <p className="text-slate-400">Authentication</p>
                      <p className="font-bold text-white mt-0.5">Firebase Auth</p>
                    </div>
                    <div className="bg-slate-900 border border-slate-800 rounded-xl p-3">
                      <p className="text-slate-400">Real-Time Database</p>
                      <p className="font-bold text-white mt-0.5">Cloud Firestore</p>
                    </div>
                    <div className="bg-slate-900 border border-slate-800 rounded-xl p-3">
                      <p className="text-slate-400">Media & Documents</p>
                      <p className="font-bold text-white mt-0.5">Firebase Storage</p>
                    </div>
                    <div className="bg-slate-900 border border-slate-800 rounded-xl p-3">
                      <p className="text-slate-400">Voice & Video Calls</p>
                      <p className="font-bold text-white mt-0.5">In-App WebRTC</p>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* 8. LOGOUT & FOOTER */}
            <div className="pt-4 mt-4 border-t border-slate-800 flex items-center justify-between">
              <button
                type="button"
                onClick={handleLogout}
                className="px-4 py-2.5 rounded-xl bg-red-600/20 hover:bg-red-600/30 text-red-400 text-xs font-semibold border border-red-500/30 transition-colors flex items-center space-x-1.5"
              >
                <LogOut className="h-4 w-4" />
                <span>Logout</span>
              </button>

              <button
                type="button"
                onClick={() => setShowSettingsModal(false)}
                className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-lg transition-colors"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== MEMBERS LIST MODAL ==================== */}
      {showMembersModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-md w-full p-6 sm:p-8 shadow-2xl relative animate-in fade-in zoom-in duration-200">
            <button
              onClick={() => setShowMembersModal(false)}
              className="absolute top-6 right-6 text-slate-400 hover:text-white bg-slate-800 p-2 rounded-full transition-colors"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="flex items-center space-x-3 mb-6">
              <div className="h-10 w-10 rounded-xl bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
                <Users className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-xl font-bold text-white">Group Members & Security</h3>
                <p className="text-xs text-slate-400">{currentGroup.name}</p>
              </div>
            </div>

            <div className="space-y-3 max-h-72 overflow-y-auto">
              {currentGroup.members.map((member, index) => {
                const profile = currentGroup.profiles?.[member];
                const isSelf = profile?.uid === firebaseUser?.uid || member === userName;
                const showRoll = !isSelf || privacySettings.showRollNumber;

                return (
                  <div key={profile?.docId || index} className="flex items-center justify-between p-3.5 bg-slate-950 rounded-2xl border border-slate-800 gap-2">
                    <div className="flex items-center space-x-3 min-w-0">
                      <div className="h-9 w-9 rounded-full bg-gradient-to-tr from-indigo-600 to-purple-600 text-white font-bold text-xs flex items-center justify-center shrink-0">
                        {member.substring(0, 2).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-100 truncate">
                          {member} {isSelf ? <span className="text-[10px] text-indigo-400">(You)</span> : null}
                        </p>
                        <p className="text-[11px] text-slate-400 truncate">
                          {showRoll && profile?.rollNumber ? (
                            <span className="font-mono text-indigo-300 font-semibold">{profile.rollNumber}</span>
                          ) : (
                            <span className="text-slate-500">Roll hidden</span>
                          )}
                          {profile?.branch ? ` • ${profile.branch}` : ''}
                        </p>
                      </div>
                    </div>
                    {member === currentGroup.host || profile?.uid === currentGroup.hostUid ? (
                      <span className="px-2 py-1 rounded-md text-[10px] font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 shrink-0">
                        Host
                      </span>
                    ) : isHost ? (
                      <button
                        onClick={async () => {
                          if (!activeGroupId) return;
                          try {
                            await deleteDoc(doc(db, 'groups', activeGroupId, 'members', profile?.docId || member));
                            triggerToast(`Removed ${member} from group.`);
                          } catch (err: any) {
                            triggerToast('Failed to remove member: ' + err.message);
                          }
                        }}
                        className="text-xs text-red-400 hover:underline shrink-0"
                      >
                        Remove
                      </button>
                    ) : null}
                  </div>
                );
              })}
            </div>

            <div className="mt-6 pt-4 border-t border-slate-800 flex justify-end">
              <button
                onClick={() => setShowMembersModal(false)}
                className="px-5 py-2.5 rounded-xl bg-slate-800 text-slate-200 text-xs font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== NOTIFICATIONS MODAL ==================== */}
      {showNotificationsModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-md w-full p-6 sm:p-8 shadow-2xl relative animate-in fade-in zoom-in duration-200">
            <button
              onClick={() => setShowNotificationsModal(false)}
              className="absolute top-6 right-6 text-slate-400 hover:text-white bg-slate-800 p-2 rounded-full transition-colors"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="flex items-center space-x-3 mb-6">
              <div className="h-10 w-10 rounded-xl bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
                <Bell className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-xl font-bold text-white">Notifications Center</h3>
                <p className="text-xs text-slate-400">Cloud Firestore synchronized alerts</p>
              </div>
            </div>

            <div className="space-y-3 max-h-72 overflow-y-auto">
              {(currentGroup.notifications || []).length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-6">No notifications yet.</p>
              ) : (
                (currentGroup.notifications || []).map((n) => (
                  <div key={n.id} className="p-3.5 bg-slate-950 rounded-2xl border border-slate-800 space-y-1">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold text-white">{n.title}</h4>
                      <span className="text-[10px] text-slate-500">{n.time}</span>
                    </div>
                    <p className="text-xs text-slate-300">{n.description}</p>
                  </div>
                ))
              )}
            </div>

            <div className="mt-6 pt-4 border-t border-slate-800 flex justify-between">
              <button
                onClick={() => {
                  triggerToast('All notifications read.');
                }}
                className="text-xs text-indigo-400 hover:underline"
              >
                Mark all read
              </button>
              <button
                onClick={() => setShowNotificationsModal(false)}
                className="px-5 py-2.5 rounded-xl bg-slate-800 text-slate-200 text-xs font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== CREATE POLL MODAL ==================== */}
      {showCreatePollModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-md w-full p-6 sm:p-8 shadow-2xl relative animate-in fade-in zoom-in duration-200">
            <button
              onClick={() => setShowCreatePollModal(false)}
              className="absolute top-6 right-6 text-slate-400 hover:text-white bg-slate-800 p-2 rounded-full transition-colors"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="flex items-center space-x-3 mb-6">
              <div className="h-10 w-10 rounded-xl bg-purple-600/20 border border-purple-500/30 flex items-center justify-center text-purple-400">
                <BarChart2 className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-xl font-bold text-white">Create Group Poll</h3>
                <p className="text-xs text-slate-400">Publish live poll to Cloud Firestore</p>
              </div>
            </div>

            <form onSubmit={handleCreatePollSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">Poll Question</label>
                <input
                  type="text"
                  placeholder="e.g. Are you coming to college tomorrow?"
                  value={pollQuestion}
                  onChange={(e) => setPollQuestion(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-sm text-slate-100 focus:outline-none focus:border-indigo-500"
                  required
                />
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider">Answer Options</label>
                {pollOptions.map((opt, idx) => (
                  <div key={idx} className="flex items-center space-x-2">
                    <input
                      type="text"
                      value={opt}
                      onChange={(e) => {
                        const newOpts = [...pollOptions];
                        newOpts[idx] = e.target.value;
                        setPollOptions(newOpts);
                      }}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-slate-100 focus:outline-none"
                      placeholder={`Option ${idx + 1}`}
                      required
                    />
                    {pollOptions.length > 2 && (
                      <button
                        type="button"
                        onClick={() => setPollOptions(pollOptions.filter((_, i) => i !== idx))}
                        className="p-2 text-red-400 hover:text-red-300"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                ))}
                {pollOptions.length < 5 && (
                  <button
                    type="button"
                    onClick={() => setPollOptions([...pollOptions, ''])}
                    className="text-xs text-indigo-400 hover:underline pt-1"
                  >
                    + Add Option
                  </button>
                )}
              </div>

              <div className="flex items-center space-x-2 pt-2">
                <input
                  type="checkbox"
                  id="multiChoice"
                  checked={pollIsMultiple}
                  onChange={(e) => setPollIsMultiple(e.target.checked)}
                  className="rounded border-slate-700 bg-slate-950 text-indigo-600 focus:ring-indigo-500"
                />
                <label htmlFor="multiChoice" className="text-xs text-slate-300">Allow multiple choice voting</label>
              </div>

              <div className="pt-4 flex justify-end space-x-3">
                <button
                  type="button"
                  onClick={() => setShowCreatePollModal(false)}
                  className="px-5 py-3 rounded-xl bg-slate-800 text-slate-300 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-6 py-3 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-semibold shadow-lg shadow-purple-600/30"
                >
                  Publish Poll
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== UPLOAD FILE MODAL ==================== */}
      {showUploadFileModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-md w-full p-6 sm:p-8 shadow-2xl relative animate-in fade-in zoom-in duration-200">
            <button
              onClick={() => {
                if (uploadProgress === null) {
                  setShowUploadFileModal(false);
                  setUploadError(null);
                }
              }}
              className="absolute top-6 right-6 text-slate-400 hover:text-white bg-slate-800 p-2 rounded-full transition-colors"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="flex items-center space-x-3 mb-6">
              <div className="h-10 w-10 rounded-xl bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
                <Upload className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-xl font-bold text-white">Upload Study File</h3>
                <p className="text-xs text-slate-400">Upload photos, PDFs, DOC/DOCX & notes to Firebase Storage</p>
              </div>
            </div>

            <form onSubmit={handleFileUploadSubmit} noValidate className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">File Title</label>
                <input
                  type="text"
                  placeholder="e.g. Chapter 4 Notes"
                  value={uploadTitle}
                  onChange={(e) => { setUploadTitle(e.target.value); if (uploadError) setUploadError(null); }}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-sm text-slate-100 focus:outline-none focus:border-indigo-500"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">Subject</label>
                <select
                  value={uploadSubject}
                  onChange={(e) => setUploadSubject(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-sm text-slate-100 focus:outline-none focus:border-indigo-500"
                >
                  <option value="Advanced Algorithms">Advanced Algorithms</option>
                  <option value="Artificial Intelligence">Artificial Intelligence</option>
                  <option value="Data Structures">Data Structures</option>
                  <option value="DBMS">DBMS</option>
                  <option value="Mathematics">Mathematics</option>
                  <option value="General">General</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">Description</label>
                <textarea
                  rows={2}
                  placeholder="Brief description of the file..."
                  value={uploadDesc}
                  onChange={(e) => setUploadDesc(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-sm text-slate-100 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">Select File from Device</label>
                <input
                  type="file"
                  accept={SUPPORTED_DOCUMENT_ACCEPT}
                  onChange={(e) => {
                    const file = e.target.files?.[0] || null;
                    setSelectedUploadFile(file);
                    setUploadFileName(file ? file.name : '');
                    if (file && !uploadTitle.trim()) {
                      setUploadTitle(file.name.replace(/\.[^.]+$/, ''));
                    }
                    if (uploadError) setUploadError(null);
                  }}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-xs text-slate-300 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-indigo-600 file:text-white hover:file:bg-indigo-500"
                />
                {selectedUploadFile && (
                  <p className="text-[11px] text-emerald-400 mt-1.5">
                    Selected: <span className="font-mono">{selectedUploadFile.name}</span> ({formatFileSize(selectedUploadFile.size)})
                  </p>
                )}
              </div>

              {uploadProgress !== null && (
                <div className="space-y-1.5 bg-slate-950 border border-slate-800 rounded-xl p-3">
                  <div className="flex items-center justify-between text-xs text-indigo-300">
                    <span>Uploading to Firebase Storage...</span>
                    <span className="font-mono font-bold">{uploadProgress}%</span>
                  </div>
                  <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                    <div className="h-full bg-indigo-500 transition-all" style={{ width: `${uploadProgress}%` }} />
                  </div>
                </div>
              )}

              {uploadError && (
                <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 p-3 rounded-xl">{uploadError}</p>
              )}

              <div className="pt-2 flex justify-end space-x-3">
                <button
                  type="button"
                  disabled={uploadProgress !== null}
                  onClick={() => { setShowUploadFileModal(false); setUploadError(null); }}
                  className="px-5 py-3 rounded-xl bg-slate-800 text-slate-300 text-xs font-semibold disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={uploadProgress !== null}
                  className="px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-xs font-semibold shadow-lg shadow-indigo-600/30 flex items-center space-x-2"
                >
                  {uploadProgress !== null && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>{uploadProgress !== null ? `Uploading ${uploadProgress}%` : 'Upload & Save'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
