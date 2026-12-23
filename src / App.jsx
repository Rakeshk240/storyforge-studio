import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Sparkles, Film, FolderKanban, Hash, Image as ImageIcon, Mic2,
  ShieldCheck, CreditCard, Settings, LogOut, Menu, X, Plus, Trash2,
  Edit3, Copy, Check, Download, ChevronRight, AlertCircle, Zap,
  Globe, Youtube, Clock, Layers, Users, BarChart3, Lock, Eye,
  ArrowUpRight, CheckCircle2, Info, Loader2, RefreshCw, Play,
  LayoutDashboard, Compass, Terminal, FileText, FileJson, Video,
  Scissors, Pause, Volume2, VolumeX, Upload, Subtitles, Type,
  SlidersHorizontal, Save, RotateCcw, ArrowLeft, ArrowRight,
  Smartphone, Monitor, Square, Music, Wand2
} from 'lucide-react';
import { initializeApp } from 'firebase/app';
import {
  getAuth, signInAnonymously, signInWithCustomToken, onAuthStateChanged,
  createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut
} from 'firebase/auth';
import {
  getFirestore, doc, setDoc, getDoc, updateDoc, deleteDoc,
  collection, onSnapshot, addDoc
} from 'firebase/firestore';

// ---------------------------------------------------------------------------
// Firebase Initialization (Strict Environment Globals)
// ---------------------------------------------------------------------------
let app, auth, db;
const appId = typeof __app_id !== 'undefined' ? __app_id : 'storyforge-studio-saas';

try {
  const firebaseConfig = typeof __firebase_config !== 'undefined'
    ? JSON.parse(__firebase_config)
    : null;
  if (firebaseConfig) {
    app = initializeApp(firebaseConfig);
    auth = getAuth(app);
    db = getFirestore(app);
  }
} catch (err) {
  console.warn('Firebase initialization skipped or running in local demo mode:', err);
}

// ---------------------------------------------------------------------------
// Constants & Default Configuration
// ---------------------------------------------------------------------------
const NICHES = [
  'Horror', 'Sci-Fi', 'True Crime', 'Mystery', 'History',
  'Motivation', 'Mythology', 'Tech Explained', 'Documentary', 'Finance'
];

const LANGUAGES = [
  { code: 'en', label: 'English', native: 'English' },
  { code: 'hi', label: 'Hindi', native: 'हिन्दी' },
  { code: 'hinglish', label: 'Hinglish', native: 'Hinglish' },
  { code: 'es', label: 'Spanish', native: 'Español' },
  { code: 'fr', label: 'French', native: 'Français' },
  { code: 'de', label: 'German', native: 'Deutsch' },
  { code: 'ja', label: 'Japanese', native: '日本語' },
  { code: 'pt', label: 'Portuguese', native: 'Português' },
];

const TONES = [
  'Cinematic & Dark', 'Suspenseful & Fast-Paced', 'Calm & Atmospheric',
  'Dramatic Storytelling', 'Educational & Crisp', 'Eerie & Minimalist'
];

const DURATIONS = [
  '60 seconds (Shorts/Reels)', '3-5 minutes (Mid-form)',
  '8-10 minutes (Standard YouTube)', '15+ minutes (Deep Dive)'
];

const PLANS = {
  free: {
    id: 'free',
    name: 'Creator Free',
    monthlyPrice: '$0',
    yearlyPrice: '$0',
    credits: 25,
    maxChannels: 2,
    features: [
      '25 AI Story Credits / month',
      'Up to 2 YouTube Channels',
      'Story & Script Generation (Gemini)',
      'Scene-by-Scene Visual Prompts',
      'Basic SEO Metadata & Tags',
      'Markdown (.md) & JSON Export'
    ],
    badge: 'Active Tier'
  },
  pro: {
    id: 'pro',
    name: 'Studio Pro',
    monthlyPrice: '$19',
    yearlyPrice: '$15',
    credits: 300,
    maxChannels: 15,
    features: [
      '300 AI Story Credits / month',
      'Up to 15 YouTube Channels',
      'Priority Multi-Language Voiceover Scripts',
      'Advanced YouTube SEO Lab & Keyword Clusters',
      'High-CTR Thumbnail Prompt Suite',
      'Full Upload Package Exports (.md / .json)',
      'Live Stripe Billing (Pending External Setup)'
    ],
    badge: 'Most Popular'
  }
};

const INTEGRATION_STATUS = [
  { id: 'ai', name: 'Gemini AI Story Engine', status: 'Live', detail: 'Story, scenes, voiceover scripts, SEO, thumbnails & video prompts via gemini-3-flash-preview' },
  { id: 'auth', name: 'User Auth & Isolation', status: 'Live', detail: 'Scoped under logged-in User ID via Firebase Auth / Firestore' },
  { id: 'video', name: 'Video Rendering API', status: 'Pending', detail: 'Live MP4 rendering requires connecting Veo/Runway/Kling API key — prompt & JSON payloads live now' },
  { id: 'billing', name: 'Stripe Live Billing', status: 'Pending', detail: 'Sandbox / Integration Pending — no live charges processed' },
  { id: 'youtube', name: 'Direct YouTube Upload API', status: 'Pending', detail: 'Planned external integration — export packages as .md/.json today' },
  { id: 'tts', name: 'Neural TTS Audio Export', status: 'Pending', detail: 'Script pacing & dialogue ready — MP3 audio rendering planned' }
];

const DEFAULT_CHANNELS = [
  {
    id: 'ch_default_horror',
    name: 'Midnight Corridor',
    niche: 'Horror',
    language: 'English',
    handle: '@MidnightCorridor',
    description: 'Cinematic 3D horror stories & late-night mysteries.',
    createdAt: new Date().toISOString()
  },
  {
    id: 'ch_default_hi',
    name: 'Kahaani Files Hindi',
    niche: 'Mystery',
    language: 'Hindi',
    handle: '@KahaaniFilesIN',
    description: 'Suspenseful Indian mysteries and untold history.',
    createdAt: new Date().toISOString()
  }
];

// ---------------------------------------------------------------------------
// Utility: Gemini API Call with Exponential Backoff
// ---------------------------------------------------------------------------
async function callGeminiJSON(prompt, systemInstruction, responseSchema, overrideKey = '') {
  let apiKey = (overrideKey || '').trim();
  if (!apiKey) {
    try {
      const savedKey = typeof window !== 'undefined' ? window.localStorage.getItem('storyforge_gemini_api_key') : '';
      if (savedKey) apiKey = savedKey.trim();
    } catch {
      // ignore storage errors
    }
  }
  const models = ['gemini-2.0-flash', 'gemini-1.5-flash', 'gemini-3-flash-preview'];

  const payload = {
    contents: [{ parts: [{ text: prompt }] }],
    systemInstruction: { parts: [{ text: systemInstruction }] },
    generationConfig: {
      responseMimeType: "application/json",
      responseSchema
    }
  };

  let lastError;
  for (const model of models) {
    const apiUrl = "https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent?key=" + apiKey;
    try {
      const response = await fetch(apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!response.ok) {
        let errDetail = '';
        try {
          const errJson = await response.json();
          errDetail = errJson?.error?.message || '';
        } catch {
          // ignore parse error
        }
        lastError = new Error("API HTTP " + response.status + (errDetail ? ": " + errDetail : ""));
        continue;
      }
      const result = await response.json();
      const rawText = result?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) throw new Error('Empty response from Gemini API');
      return JSON.parse(rawText);
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError;
}

// Structured Fallback Generator when API is unreachable
function buildFallbackPackage({ premise, niche, tone, language, duration }) {
  return {
    title: niche + " Story: " + premise.slice(0, 42) + (premise.length > 42 ? '...' : ''),
    hook: 'At 2:00 AM, one choice turned "' + premise.slice(0, 60) + '" into a nightmare nobody expected.',
    story: "In a quiet corner where fog swallowed the streetlights, the premise unfolded: " + premise + "\n\nThe atmosphere grew heavy and " + tone.toLowerCase() + ". Every clue pointed toward an impossible truth—something left behind years ago had just woken up.\n\nAs the clock ticked past midnight, the protagonist realized the warning signs were never meant for strangers. They were meant for him.\n\n[Fallback Demo Package: Connect/retry Gemini API for full bespoke generation.]",
    duration,
    scenes: [
      {
        sceneNumber: 1,
        title: 'The Establishing Shot',
        narration: "It started with a silence that felt too heavy. " + premise.slice(0, 75),
        cameraAngle: 'Wide slow drone push-in, 24mm lens',
        lighting: 'Cold moonlight blue with flickering amber streetlight',
        imagePrompt: "Cinematic 3D render, ultra-detailed " + niche.toLowerCase() + " scene, moody fog, rain-slicked road, dramatic rim lighting, 8k, Unreal Engine 5 style, 16:9 aspect ratio",
        videoPrompt: 'Slow dolly forward through thick mist, subtle rain particles drifting across lens, eerie shadows moving in background, 24fps film grain'
      },
      {
        sceneNumber: 2,
        title: 'The First Sign',
        narration: 'When he looked closer, nothing matched what the screen had shown him.',
        cameraAngle: 'Over-the-shoulder medium close-up, shallow depth of field',
        lighting: 'Low-key dashboard green glow reflecting off skin',
        imagePrompt: "Close-up cinematic 3D still, protagonist looking startled in mirror, dark " + niche.toLowerCase() + " atmosphere, moody reflections, dramatic chiaroscuro, 16:9",
        videoPrompt: 'Subtle handheld shake, rack focus from foreground face to empty reflection behind, faint flickering light'
      },
      {
        sceneNumber: 3,
        title: 'The Twist Reveal',
        narration: 'And that was the moment he understood he had never been the one in control.',
        cameraAngle: 'Low-angle Dutch tilt pull-back',
        lighting: 'Stark overhead beam cutting through darkness',
        imagePrompt: "Dramatic twist reveal shot, eerie cinematic " + niche.toLowerCase() + " ending frame, stark contrast, volumetric fog, hyper-realistic 3D CGI, 16:9",
        videoPrompt: 'Fast push-out revealing empty surroundings, light cuts to silhouette, slow fade to black'
      }
    ],
    voiceover: {
      language,
      pacingNotes: "Read at a measured, " + tone.toLowerCase() + " pace. Leave a 1.5-second pause before Scene 3 reveal.",
      script: "[00:00 - HOOK] " + premise.slice(0, 80) + "...\n\n[00:10 - BUILD] Every streetlamp died one by one. The air turned cold.\n\n[00:45 - TWIST] When the truth finally appeared in the glass, it was already too late."
    },
    seo: {
      titles: [
        "Don't Watch This at 2 AM: " + premise.slice(0, 35),
        "The Unexplained " + niche + " Story Nobody Talks About",
        premise.slice(0, 40) + " | 3D Cinematic " + niche
      ],
      description: "A cinematic " + niche.toLowerCase() + " story crafted inside StoryForge Studio.\n\nPremise: " + premise + "\n\nSubscribe for more weekly stories in " + language + ".",
      tags: [niche.toLowerCase(), '3d story', 'cinematic horror', 'youtube storytelling', 'short film', 'storyforge studio'],
      hashtags: ["#" + niche.replace(/\s+/g, ''), '#Storytelling', '#Cinematic3D', '#YouTubeCreator'],
      keywords: [
        { keyword: niche.toLowerCase() + " story 3d", competition: 'Medium', intent: 'Discovery' },
        { keyword: "cinematic " + niche.toLowerCase() + " script", competition: 'Low', intent: 'Creator' },
        { keyword: 'late night mystery story', competition: 'High', intent: 'Trending' }
      ]
    },
    thumbnail: {
      concept: 'High-contrast split focus: terrified face on left, eerie empty reflection on right.',
      textOverlay: 'NOBODY WAS THERE',
      composition: 'Rule of thirds, bold white/crimson sans-serif text top-right, dark vignette edges.',
      imagePrompt: "YouTube thumbnail style, ultra-sharp 3D cinematic " + niche.toLowerCase() + " close-up, glowing red accent lighting, dramatic contrast, horrified expression, clean space on right for bold text, 16:9"
    }
  };
}

// ---------------------------------------------------------------------------
// Main Application Component
// ---------------------------------------------------------------------------
export default function App() {
  // Auth & User Isolation State
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState('login');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  // Navigation & UI State
  const [activeTab, setActiveTab] = useState('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toast, setToast] = useState(null);
  const [copiedId, setCopiedId] = useState(null);
  const [billingCycle, setBillingCycle] = useState('monthly');
  const [isAdminViewEnabled, setIsAdminViewEnabled] = useState(false);
  const [customApiKey, setCustomApiKey] = useState(() => {
    try {
      return typeof window !== 'undefined' ? (window.localStorage.getItem('storyforge_gemini_api_key') || '') : '';
    } catch {
      return '';
    }
  });
  const [showApiKey, setShowApiKey] = useState(false);

  const [elevenLabsKey, setElevenLabsKey] = useState(() => {
    try {
      return typeof window !== 'undefined' ? (window.localStorage.getItem('storyforge_elevenlabs_api_key') || '') : '';
    } catch {
      return '';
    }
  });
  const [showElevenLabsKey, setShowElevenLabsKey] = useState(false);

  const handleSaveApiKey = () => {
    try {
      const trimmed = customApiKey.trim();
      if (trimmed) {
        window.localStorage.setItem('storyforge_gemini_api_key', trimmed);
        showToast('Gemini API key saved locally. Live AI enabled!');
      } else {
        window.localStorage.removeItem('storyforge_gemini_api_key');
        showToast('API key cleared. Using default runtime/fallback.', 'info');
      }
    } catch {
      showToast('Could not save API key in browser storage.', 'error');
    }
  };

  const handleSaveElevenLabsKey = () => {
    try {
      const trimmed = elevenLabsKey.trim();
      if (trimmed) {
        window.localStorage.setItem('storyforge_elevenlabs_api_key', trimmed);
        showToast('ElevenLabs API key saved! Neural MP3 Voiceover is now Live.');
      } else {
        window.localStorage.removeItem('storyforge_elevenlabs_api_key');
        showToast('ElevenLabs key cleared.', 'info');
      }
    } catch {
      showToast('Could not save ElevenLabs key in browser storage.', 'error');
    }
  };

  const [testingKey, setTestingKey] = useState(false);

  // User Profile, Channels & Projects State
  const [profile, setProfile] = useState({
    displayName: 'Creator Demo',
    email: 'demo@storyforge.studio',
    plan: 'free',
    creditsUsed: 0,
    creditsLimit: PLANS.free.credits
  });
  const [channels, setChannels] = useState(DEFAULT_CHANNELS);
  const [activeChannelId, setActiveChannelId] = useState(DEFAULT_CHANNELS[0].id);
  const [projects, setProjects] = useState([]);
  const [currentPackage, setCurrentPackage] = useState(null);

  // Channel Modal State
  const [channelModalOpen, setChannelModalOpen] = useState(false);
  const [editingChannel, setEditingChannel] = useState(null);
  const [chForm, setChForm] = useState({
    name: '',
    niche: 'Horror',
    language: 'English',
    handle: '',
    description: ''
  });

  // Derived Values
  const activeChannel = useMemo(
    () => channels.find(c => c.id === activeChannelId) || channels[0] || DEFAULT_CHANNELS[0],
    [channels, activeChannelId]
  );
  const remainingCredits = Math.max(0, (profile.creditsLimit || 25) - (profile.creditsUsed || 0));
  const creditPercent = Math.min(100, Math.round(((profile.creditsUsed || 0) / Math.max(1, profile.creditsLimit || 25)) * 100));

  // Shared Helpers
  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => {
      setToast(prev => (prev?.message === message ? null : prev));
    }, 3200);
  }, []);

  const copyText = useCallback((text, id) => {
    if (!text) return;
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedId(id);
    showToast('Copied to clipboard!', 'success');
    setTimeout(() => setCopiedId(prev => (prev === id ? null : prev)), 1800);
  }, [showToast]);

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    setAuthError('');
    setAuthLoading(true);
    try {
      if (auth) {
        if (authMode === 'login') {
          await signInWithEmailAndPassword(auth, authEmail, authPassword);
        } else {
          await createUserWithEmailAndPassword(auth, authEmail, authPassword);
        }
      } else {
        setUser({ uid: "local_" + Date.now(), email: authEmail, isAnonymous: false });
        setProfile(prev => ({
          ...prev,
          email: authEmail,
          displayName: authEmail.split('@')[0] || 'Creator'
        }));
      }
      setAuthModalOpen(false);
      showToast(authMode === 'login' ? 'Signed in successfully!' : 'Account created!');
    } catch (err) {
      setAuthError(err?.message || 'Authentication failed.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleGenerateThumbnail = async () => {
    if (!thumbTopic.trim()) {
      showToast('Enter a video concept or title first.', 'error');
      return;
    }
    setThumbLoading(true);
    const schema = {
      type: 'OBJECT',
      properties: {
        concept: { type: 'STRING' },
        textOverlays: { type: 'ARRAY', items: { type: 'STRING' } },
        prompt: { type: 'STRING' }
      }
    };
    try {
      const res = await callGeminiJSON(
        'Create a high-CTR YouTube thumbnail prompt for "' + thumbTopic + '".\nStyle: ' + thumbStyle + '\nAspect Ratio: ' + thumbRatio,
        'You are a YouTube thumbnail strategist. Return strictly valid JSON with concept, 3 short textOverlays, and a detailed image prompt.',
        schema,
        customApiKey
      );
      setThumbResult(res);
      showToast('Thumbnail prompt generated!');
    } catch {
      setThumbResult({
        concept: 'High-contrast dramatic focal point for "' + thumbTopic + '" in ' + thumbStyle + ' style.',
        textOverlays: ['DON’T LOOK', '2:00 AM', 'TRUE STORY'],
        prompt: thumbStyle + ' YouTube thumbnail for "' + thumbTopic + '", dramatic rim lighting, expressive close-up, high contrast, clean space for bold text --ar ' + thumbRatio + ' --v 6.0'
      });
      showToast('Generated via offline template (API unavailable).', 'info');
    } finally {
      setThumbLoading(false);
    }
  };

  const handleTestApiKey = async () => {
    const keyToTest = customApiKey.trim();
    if (!keyToTest) {
      showToast('Pehle Gemini API key paste karein.', 'error');
      return;
    }
    setTestingKey(true);
    try {
      const res = await fetch(
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=" + keyToTest,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contents: [{ parts: [{ text: 'Reply with OK' }] }] })
        }
      );
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        const msg = errData?.error?.message || ("HTTP " + res.status);
        showToast("Key test failed: " + msg, 'error');
        return;
      }
      showToast('Key working! Live Gemini AI is connected.', 'success');
    } catch (err) {
      showToast("Network/Preview error: " + (err?.message || 'Blocked'), 'error');
    } finally {
      setTestingKey(false);
    }
  };

  // Story Engine state
  const [studioSubTab, setStudioSubTab] = useState('story');
  const [premise, setPremise] = useState('At 2 AM, a taxi driver picks up a passenger from an abandoned village.');
  const [storyNiche, setStoryNiche] = useState('Horror');
  const [storyTone, setStoryTone] = useState('Cinematic & Dark');
  const [storyLang, setStoryLang] = useState('English');
  const [storyDuration, setStoryDuration] = useState(DURATIONS[0]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationStatus, setGenerationStatus] = useState('');

  // Video Studio state
  const [videoConcept, setVideoConcept] = useState('A night-shift taxi driver drives into a foggy abandoned village at 2 AM.');
  const [videoModel, setVideoModel] = useState('Veo');
  const [videoDurationPerScene, setVideoDurationPerScene] = useState('5s');
  const [videoRatio, setVideoRatio] = useState('16:9');
  const [videoStyle, setVideoStyle] = useState('3D Cinematic Horror');
  const [videoCameraMotion, setVideoCameraMotion] = useState('Slow Push-in');
  const [videoLoading, setVideoLoading] = useState(false);
  const [videoResult, setVideoResult] = useState({
    model: 'Veo',
    aspectRatio: '16:9',
    durationPerScene: '5s',
    style: '3D Cinematic Horror',
    cameraMotion: 'Slow Push-in',
    shots: [
      {
        sceneNumber: 1,
        title: 'Establishing Foggy Road',
        duration: '5s',
        cameraMotion: 'Slow Push-in',
        lighting: 'Cold moonlight blue with flickering amber streetlight',
        prompt: '3D Cinematic Horror, wide establishing shot of an abandoned village road at 2 AM, thick fog, rain-slicked asphalt, slow push-in, 16:9',
        negativePrompt: 'blurry, jittery, watermark, low-res'
      }
    ]
  });

  // Voiceover Studio state
  const [voLang, setVoLang] = useState('English');
  const [voTone, setVoTone] = useState('Horror');
  const [voInput, setVoInput] = useState('At 2 AM, a taxi driver picks up a passenger who vanished 20 years ago.');
  const [voLoading, setVoLoading] = useState(false);
  const [voSpeaking, setVoSpeaking] = useState(false);
  const [voAudioLoading, setVoAudioLoading] = useState(false);
  const [voAudioUrl, setVoAudioUrl] = useState('');
  const [voResult, setVoResult] = useState({
    language: 'English',
    tone: 'Horror',
    pacingNotes: 'Deliver at a calm, eerie pace with a 1.5-second pause before the final line.',
    script: '[00:00 | SFX: Rain on windshield]\nAt 2:00 AM, the app chimed with a ride request from a village that no longer exists.\n\n[00:12 | PAUSE: 1.5s]\nWhen he checked the rear-view mirror... nobody was sitting there.'
  });

  // Thumbnail Studio state
  const [thumbTopic, setThumbTopic] = useState('Abandoned Village Taxi Ghost at 2 AM');
  const [thumbStyle, setThumbStyle] = useState('3D Horror');
  const [thumbRatio, setThumbRatio] = useState('16:9');
  const [thumbLoading, setThumbLoading] = useState(false);
  const [thumbResult, setThumbResult] = useState({
    concept: 'High-contrast close-up of a terrified taxi driver checking an empty rear-view mirror.',
    textOverlays: ['NOBODY THERE', '2:00 AM', 'LAST FARE'],
    prompt: '3D Horror YouTube thumbnail, terrified driver looking in rear-view mirror, empty backseat, red rim lighting, clean space for bold text --ar 16:9 --v 6.0'
  });

  // Video Editor state
  const edCanvasRef = useRef(null);
  const edMediaCacheRef = useRef({});
  const [edProjectName, setEdProjectName] = useState('Midnight Fare Edit');
  const [edPreset, setEdPreset] = useState('youtube-long');
  const [edRatio, setEdRatio] = useState('16:9');
  const [edResolution, setEdResolution] = useState('720p');
  const [edClips, setEdClips] = useState([
    {
      id: 'clip_demo_1',
      name: 'Scene 1: Foggy Road',
      type: 'demo',
      src: '',
      duration: 5,
      trimStart: 0,
      trimEnd: 5,
      transition: 'fade',
      titleOverlay: '2:00 AM',
      subtitleEn: 'At 2 AM, the phone buzzed with an impossible ride request.',
      subtitleHi: 'रात 2 बजे एक ऐसे गांव से राइड आई जो नक्शे पर था ही नहीं।',
      color: '#1f1018'
    },
    {
      id: 'clip_demo_2',
      name: 'Scene 2: Empty Mirror',
      type: 'demo',
      src: '',
      duration: 5,
      trimStart: 0,
      trimEnd: 5,
      transition: 'zoom',
      titleOverlay: 'REAR-VIEW MIRROR',
      subtitleEn: 'He looked in the mirror. Nobody was sitting there.',
      subtitleHi: 'उसने शीशे में देखा... पीछे कोई नहीं बैठा था।',
      color: '#111622'
    }
  ]);
  const [edSelectedClipId, setEdSelectedClipId] = useState('clip_demo_1');
  const [edSavedProjects, setEdSavedProjects] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('storyforge_editor_projects_v1') || '[]');
    } catch {
      return [];
    }
  });
  const [edPlayhead, setEdPlayhead] = useState(0);
  const [edPlaying, setEdPlaying] = useState(false);
  const [edMuted, setEdMuted] = useState(false);
  const [edSubtitleLang, setEdSubtitleLang] = useState('both');
  const [edSubPanel, setEdSubPanel] = useState('clips');
  const [edShowTitles, setEdShowTitles] = useState(true);
  const [edAudioTracks, setEdAudioTracks] = useState([]);
  const [edAiLoading, setEdAiLoading] = useState(false);
  const [edAiTips, setEdAiTips] = useState([
    'Trim the first 0.5s silence to hook viewers immediately.',
    'Use Fade In for establishing shots and Zoom for the twist reveal.',
    'Keep Hindi & English subtitles concise (max 2 lines).'
  ]);
  const [edExporting, setEdExporting] = useState(false);
  const [edExportProgress, setEdExportProgress] = useState(0);

  const edTotalDuration = useMemo(
    () => Math.max(0.5, edClips.reduce((sum, c) => sum + Math.max(0.5, (c.trimEnd ?? c.duration) - (c.trimStart ?? 0)), 0)),
    [edClips]
  );

  const edSelectedClip = useMemo(
    () => edClips.find(c => c.id === edSelectedClipId) || edClips[0] || null,
    [edClips, edSelectedClipId]
  );

  const getCanvasDims = (ratio, res) => {
    const is1080 = res === '1080p';
    if (ratio === '9:16') return is1080 ? { w: 1080, h: 1920 } : { w: 720, h: 1280 };
    if (ratio === '1:1') return is1080 ? { w: 1080, h: 1080 } : { w: 720, h: 720 };
    return is1080 ? { w: 1920, h: 1080 } : { w: 1280, h: 720 };
  };

  const renderEditorFrame = useCallback((sec) => {
    const canvas = edCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { width: w, height: h } = canvas;
    ctx.fillStyle = '#09090d';
    ctx.fillRect(0, 0, w, h);

    let cursor = 0;
    let activeClip = edClips[0];
    let localTime = 0;
    let clipLen = 5;
    for (const c of edClips) {
      const len = Math.max(0.5, (c.trimEnd ?? c.duration) - (c.trimStart ?? 0));
      if (sec <= cursor + len || c === edClips[edClips.length - 1]) {
        activeClip = c;
        localTime = Math.max(0, sec - cursor);
        clipLen = len;
        break;
      }
      cursor += len;
    }

    if (!activeClip) return;

    const progress = Math.min(1, Math.max(0, localTime / Math.max(0.5, clipLen)));

    let scale = 1.0;
    let offsetX = 0;
    if (activeClip.transition === 'zoom') {
      scale = 1.0 + progress * 0.14;
    } else if (activeClip.transition === 'slide') {
      offsetX = (1 - Math.min(1, localTime / 0.6)) * (w * 0.08);
    }

    ctx.save();
    if (activeClip.transition === 'fade' && localTime < 0.45) {
      ctx.globalAlpha = Math.max(0, localTime / 0.45);
    }

    ctx.translate(w / 2 + offsetX, h / 2);
    ctx.scale(scale, scale);

    const mediaEl = activeClip.src ? edMediaCacheRef.current[activeClip.id] : null;
    const isImageReady = activeClip.type === 'image' && mediaEl && mediaEl.complete && mediaEl.naturalWidth > 0;
    const isVideoReady = activeClip.type === 'video' && mediaEl && mediaEl.readyState >= 2 && mediaEl.videoWidth > 0;

    if (isImageReady || isVideoReady) {
      if (isVideoReady && Math.abs(mediaEl.currentTime - (localTime + (activeClip.trimStart ?? 0))) > 0.25) {
        try {
          mediaEl.currentTime = Math.min(mediaEl.duration || localTime, localTime + (activeClip.trimStart ?? 0));
        } catch {
          // ignore seek errors while loading
        }
      }
      const mw = isImageReady ? mediaEl.naturalWidth : mediaEl.videoWidth;
      const mh = isImageReady ? mediaEl.naturalHeight : mediaEl.videoHeight;
      const coverScale = Math.max(w / mw, h / mh);
      const dw = mw * coverScale;
      const dh = mh * coverScale;
      ctx.drawImage(mediaEl, -dw / 2, -dh / 2, dw, dh);

      const vig = ctx.createRadialGradient(0, 0, w * 0.25, 0, 0, w * 0.75);
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, 'rgba(0,0,0,0.55)');
      ctx.fillStyle = vig;
      ctx.fillRect(-w / 2, -h / 2, w, h);
    } else {
      const grad = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
      grad.addColorStop(0, activeClip.color || '#18101c');
      grad.addColorStop(1, '#070709');
      ctx.fillStyle = grad;
      ctx.fillRect(-w / 2, -h / 2, w, h);

      const rad = ctx.createRadialGradient(0, -h * 0.1, w * 0.05, 0, 0, w * 0.65);
      rad.addColorStop(0, 'rgba(225, 29, 72, 0.18)');
      rad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = rad;
      ctx.fillRect(-w / 2, -h / 2, w, h);

      for (let i = 0; i < 6; i++) {
        const px = Math.sin(sec * 0.8 + i * 1.3) * (w * 0.35);
        const py = Math.cos(sec * 0.6 + i * 1.7) * (h * 0.25);
        const pr = w * (0.08 + (i % 3) * 0.04);
        const pGrad = ctx.createRadialGradient(px, py, 0, px, py, pr);
        pGrad.addColorStop(0, i % 2 === 0 ? 'rgba(244, 63, 94, 0.22)' : 'rgba(56, 189, 248, 0.14)');
        pGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = pGrad;
        ctx.beginPath();
        ctx.arc(px, py, pr, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();

    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(0, 0, w, Math.max(4, h * 0.01));
    ctx.fillStyle = '#e11d48';
    ctx.fillRect(0, 0, w * progress, Math.max(4, h * 0.01));

    ctx.fillStyle = 'rgba(225, 29, 72, 0.9)';
    ctx.font = "bold " + Math.max(18, Math.round(w * 0.024)) + "px sans-serif";
    ctx.textAlign = 'center';
    ctx.fillText(activeClip.name || 'Scene', w / 2, h * 0.16);

    if (edShowTitles && activeClip.titleOverlay) {
      ctx.fillStyle = '#ffffff';
      ctx.font = "800 " + Math.max(28, Math.round(w * 0.055)) + "px sans-serif";
      ctx.fillText(activeClip.titleOverlay, w / 2, h * 0.48);
    }

    if (edSubtitleLang !== 'off') {
      const lines = [];
      if ((edSubtitleLang === 'both' || edSubtitleLang === 'en') && activeClip.subtitleEn) lines.push(activeClip.subtitleEn);
      if ((edSubtitleLang === 'both' || edSubtitleLang === 'hi') && activeClip.subtitleHi) lines.push(activeClip.subtitleHi);
      if (lines.length) {
        const fontSize = Math.max(16, Math.round(w * 0.024));
        ctx.font = "600 " + fontSize + "px sans-serif";
        const boxH = lines.length * (fontSize * 1.6) + 20;
        ctx.fillStyle = 'rgba(0,0,0,0.68)';
        ctx.fillRect(w * 0.08, h - boxH - h * 0.06, w * 0.84, boxH);
        ctx.fillStyle = '#f8fafc';
        lines.forEach((line, idx) => {
          ctx.fillText(line, w / 2, h - boxH - h * 0.06 + (idx + 1) * (fontSize * 1.45), w * 0.8);
        });
      }
    }
  }, [edClips, edShowTitles, edSubtitleLang]);

  useEffect(() => {
    renderEditorFrame(edPlayhead);
  }, [edPlayhead, edRatio, edResolution, renderEditorFrame]);

  useEffect(() => {
    if (!edPlaying) return;
    let raf;
    let last = performance.now();
    const tick = (now) => {
      const dt = (now - last) / 1000;
      last = now;
      setEdPlayhead(prev => {
        const next = prev + dt;
        if (next >= edTotalDuration) {
          setEdPlaying(false);
          return edTotalDuration;
        }
        return next;
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [edPlaying, edTotalDuration]);

  const applyEditorPreset = (presetId) => {
    setEdPreset(presetId);
    if (presetId === 'youtube-shorts' || presetId === 'reels') setEdRatio('9:16');
    else if (presetId === 'square') setEdRatio('1:1');
    else setEdRatio('16:9');
  };

  const updateSelectedClip = (patch) => {
    if (!edSelectedClip) return;
    setEdClips(prev => prev.map(c => c.id === edSelectedClip.id ? { ...c, ...patch } : c));
  };

  const handleEdMediaUpload = (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    const added = files.map((file, i) => {
      const id = "clip_" + Date.now() + "_" + i;
      const isImage = file.type.startsWith('image');
      const src = URL.createObjectURL(file);

      if (isImage) {
        const img = new Image();
        img.src = src;
        img.onload = () => renderEditorFrame(edPlayhead);
        edMediaCacheRef.current[id] = img;
      } else {
        const vid = document.createElement('video');
        vid.src = src;
        vid.muted = true;
        vid.playsInline = true;
        vid.preload = 'auto';
        vid.onloadeddata = () => {
          setEdClips(prev => prev.map(c => c.id === id ? { ...c, duration: Number((vid.duration || 5).toFixed(1)), trimEnd: Number((vid.duration || 5).toFixed(1)) } : c));
          renderEditorFrame(edPlayhead);
        };
        edMediaCacheRef.current[id] = vid;
      }

      return {
        id,
        name: file.name,
        type: isImage ? 'image' : 'video',
        src,
        duration: 5,
        trimStart: 0,
        trimEnd: 5,
        transition: 'fade',
        titleOverlay: file.name.replace(/\.[^.]+$/, ''),
        subtitleEn: '',
        subtitleHi: '',
        color: '#171720'
      };
    });
    setEdClips(prev => [...prev, ...added]);
    setEdSelectedClipId(added[0].id);
    showToast("Added " + added.length + " media file(s) — ready on canvas!");
    e.target.value = '';
  };

  const handleEdAudioUpload = (e, role) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setEdAudioTracks(prev => [...prev, {
      id: "aud_" + Date.now(),
      name: file.name,
      role,
      src: URL.createObjectURL(file),
      volume: role === 'bgm' ? 0.4 : 1
    }]);
    showToast("Added " + role + ": " + file.name);
    e.target.value = '';
  };

  const splitClipAtPlayhead = () => {
    if (!edSelectedClip) return;
    const start = edSelectedClip.trimStart ?? 0;
    const end = edSelectedClip.trimEnd ?? edSelectedClip.duration;
    const mid = Number(((start + end) / 2).toFixed(1));
    if (end - start < 1.2) {
      showToast('Clip is too short to split.', 'error');
      return;
    }
    const first = { ...edSelectedClip, trimEnd: mid };
    const second = { ...edSelectedClip, id: "clip_" + Date.now(), name: edSelectedClip.name + " (Part 2)", trimStart: mid };
    setEdClips(prev => prev.flatMap(c => c.id === edSelectedClip.id ? [first, second] : [c]));
    setEdSelectedClipId(second.id);
    showToast('Clip split into two parts');
  };

  const moveClip = (idx, dir) => {
    const target = idx + dir;
    if (target < 0 || target >= edClips.length) return;
    const next = [...edClips];
    const [moved] = next.splice(idx, 1);
    next.splice(target, 0, moved);
    setEdClips(next);
  };

  const deleteClip = (id) => {
    if (edClips.length <= 1) {
      showToast('Keep at least one clip on the timeline.', 'error');
      return;
    }
    const next = edClips.filter(c => c.id !== id);
    setEdClips(next);
    if (edSelectedClipId === id) setEdSelectedClipId(next[0].id);
  };

  const handleEdAiAssist = async () => {
    setEdAiLoading(true);
    try {
      await new Promise(res => setTimeout(res, 600));
      setEdAiTips([
        'Add a 1.5s bass drop at the start of "' + (edClips[0]?.name || 'Scene 1') + '" for stronger retention.',
        'Keep animated titles under 3 words for mobile Reels/Shorts readability.',
        'Cross-fade BGM volume down to 25% during Hindi/English voiceover segments.'
      ]);
      showToast('AI editing tips updated!');
    } finally {
      setEdAiLoading(false);
    }
  };

  const handleImportStoryToEditor = (pkg) => {
    if (!pkg || !Array.isArray(pkg.scenes) || !pkg.scenes.length) {
      showToast('Generate a story with scenes first.', 'error');
      return;
    }
    const colors = ['#1f1018', '#111622', '#1a121b', '#0f1c1d', '#1c1610'];
    const imported = pkg.scenes.map((s, idx) => ({
      id: "clip_story_" + Date.now() + "_" + idx,
      name: "Scene " + (s.sceneNumber || idx + 1) + ": " + s.title,
      type: 'demo',
      src: '',
      duration: 5,
      trimStart: 0,
      trimEnd: 5,
      transition: idx === 0 ? 'fade' : idx % 2 === 0 ? 'slide' : 'zoom',
      titleOverlay: (s.title || ("SCENE " + (idx + 1))).toUpperCase(),
      subtitleEn: s.narration || '',
      subtitleHi: '',
      color: colors[idx % colors.length]
    }));
    setEdProjectName(pkg.title || 'StoryForge Auto Video');
    setEdClips(imported);
    setEdSelectedClipId(imported[0].id);
    setEdPlayhead(0);
    setEdPlaying(false);
    setActiveTab('editor');
    showToast("Imported " + imported.length + " scenes into Video Editor!");
  };

  const handleSaveEdProject = () => {
    const record = {
      id: "ed_" + Date.now(),
      name: edProjectName.trim() || 'Untitled Edit',
      ratio: edRatio,
      preset: edPreset,
      resolution: edResolution,
      clips: edClips,
      updatedAt: new Date().toISOString()
    };
    const next = [record, ...edSavedProjects.filter(p => p.name !== edProjectName)].slice(0, 12);
    setEdSavedProjects(next);
    try {
      localStorage.setItem('storyforge_editor_projects_v1', JSON.stringify(next));
      showToast('Saved "' + edProjectName + '"');
    } catch {
      showToast('Could not save project locally', 'error');
    }
  };

  const handleLoadEdProject = (proj) => {
    setEdProjectName(proj.name);
    setEdRatio(proj.ratio || '16:9');
    setEdPreset(proj.preset || 'youtube-long');
    setEdResolution(proj.resolution || '720p');
    if (Array.isArray(proj.clips) && proj.clips.length) {
      setEdClips(proj.clips);
      setEdSelectedClipId(proj.clips[0].id);
    }
    setEdPlayhead(0);
    setEdPlaying(false);
    showToast('Loaded "' + proj.name + '"');
  };

  const handleExportVideo = async () => {
    const canvas = edCanvasRef.current;
    if (!canvas || typeof MediaRecorder === 'undefined') {
      showToast('Browser video export is not supported on this device.', 'error');
      return;
    }
    setEdPlaying(false);
    setEdExporting(true);
    setEdExportProgress(0);

    try {
      const stream = canvas.captureStream(30);
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : 'video/webm';
      const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: edResolution === '1080p' ? 5000000 : 2500000 });
      const chunks = [];
      recorder.ondataavailable = (ev) => { if (ev.data && ev.data.size > 0) chunks.push(ev.data); };
      recorder.onstop = () => {
        const blob = new Blob(chunks, { type: 'video/webm' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = edProjectName.toLowerCase().replace(/[^a-z0-9]+/g, '-') + "-" + edResolution + ".webm";
        a.click();
        URL.revokeObjectURL(url);
        setEdExporting(false);
        setEdExportProgress(100);
        showToast("Exported " + edResolution + " video (.webm)!");
      };

      recorder.start();
      const totalMs = edTotalDuration * 1000;
      const start = performance.now();
      const step = (now) => {
        const elapsed = now - start;
        const sec = Math.min(edTotalDuration, elapsed / 1000);
        renderEditorFrame(sec);
        setEdExportProgress(Math.min(99, Math.round((elapsed / totalMs) * 100)));
        if (elapsed < totalMs) {
          requestAnimationFrame(step);
        } else {
          recorder.stop();
        }
      };
      requestAnimationFrame(step);
    } catch (err) {
      setEdExporting(false);
      showToast('Export failed — try a shorter clip or desktop browser.', 'error');
    }
  };

  const handleLogout = async () => {
    try {
      if (auth) {
        await signOut(auth);
        await signInAnonymously(auth);
      } else {
        setUser({ uid: 'local-demo-user', email: 'demo@storyforge.studio', isAnonymous: true });
      }
      showToast('Signed out. Switched to Guest Demo session.');
    } catch (err) {
      showToast('Could not sign out cleanly.', 'error');
    }
  };

  // Channel CRUD
  const openChannelModal = (channel = null) => {
    if (channel) {
      setEditingChannel(channel);
      setChForm({
        name: channel.name,
        niche: channel.niche,
        language: channel.language,
        handle: channel.handle || '',
        description: channel.description || ''
      });
    } else {
      const maxAllowed = PLANS[profile.plan]?.maxChannels || 2;
      if (channels.length >= maxAllowed) {
        showToast("Your " + PLANS[profile.plan].name + " plan allows up to " + maxAllowed + " channels.", 'error');
        setActiveTab('pricing');
        return;
      }
      setEditingChannel(null);
      setChForm({ name: '', niche: 'Horror', language: 'English', handle: '', description: '' });
    }
    setChannelModalOpen(true);
  };

  const handleSaveChannel = async (e) => {
    e.preventDefault();
    if (!chForm.name.trim()) return;

    const newChannel = {
      id: editingChannel ? editingChannel.id : ("ch_" + Date.now()),
      ...chForm,
      createdAt: editingChannel?.createdAt || new Date().toISOString()
    };

    if (user && db) {
      try {
        await setDoc(doc(db, 'artifacts', appId, 'users', user.uid, 'channels', newChannel.id), newChannel);
      } catch (err) {
        console.warn('Firestore channel save fallback:', err);
      }
    }

    setChannels(prev => {
      if (editingChannel) {
        return prev.map(c => c.id === editingChannel.id ? newChannel : c);
      }
      return [...prev, newChannel];
    });
    setActiveChannelId(newChannel.id);
    setChannelModalOpen(false);
    showToast(editingChannel ? 'Channel updated' : 'YouTube channel created');
  };

  const handleDeleteChannel = async (id) => {
    if (channels.length <= 1) {
      showToast('Keep at least one active YouTube channel.', 'error');
      return;
    }
    if (user && db) {
      try {
        await deleteDoc(doc(db, 'artifacts', appId, 'users', user.uid, 'channels', id));
      } catch (err) {
        console.warn('Delete channel fallback:', err);
      }
    }
    const next = channels.filter(c => c.id !== id);
    setChannels(next);
    if (activeChannelId === id) setActiveChannelId(next[0].id);
    showToast('Channel removed');
  };

  // AI Story Package Generation
  const handleGeneratePackage = async () => {
    if (!premise.trim()) {
      showToast('Enter a story premise first.', 'error');
      return;
    }
    if (remainingCredits <= 0) {
      showToast('AI credits exhausted. View plans or ask admin to top up.', 'error');
      setActiveTab('pricing');
      return;
    }

    setIsGenerating(true);
    setGenerationStatus('Crafting story, scenes, voiceover, SEO & thumbnail package...');
    setActiveTab('studio');

    const schema = {
      type: 'OBJECT',
      properties: {
        title: { type: 'STRING' },
        hook: { type: 'STRING' },
        story: { type: 'STRING' },
        duration: { type: 'STRING' },
        scenes: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              sceneNumber: { type: 'NUMBER' },
              title: { type: 'STRING' },
              narration: { type: 'STRING' },
              cameraAngle: { type: 'STRING' },
              lighting: { type: 'STRING' },
              imagePrompt: { type: 'STRING' },
              videoPrompt: { type: 'STRING' }
            }
          }
        },
        voiceover: {
          type: 'OBJECT',
          properties: {
            language: { type: 'STRING' },
            pacingNotes: { type: 'STRING' },
            script: { type: 'STRING' }
          }
        },
        seo: {
          type: 'OBJECT',
          properties: {
            titles: { type: 'ARRAY', items: { type: 'STRING' } },
            description: { type: 'STRING' },
            tags: { type: 'ARRAY', items: { type: 'STRING' } },
            hashtags: { type: 'ARRAY', items: { type: 'STRING' } },
            keywords: {
              type: 'ARRAY',
              items: {
                type: 'OBJECT',
                properties: {
                  keyword: { type: 'STRING' },
                  competition: { type: 'STRING' },
                  intent: { type: 'STRING' }
                }
              }
            }
          }
        },
        thumbnail: {
          type: 'OBJECT',
          properties: {
            concept: { type: 'STRING' },
            textOverlay: { type: 'STRING' },
            composition: { type: 'STRING' },
            imagePrompt: { type: 'STRING' }
          }
        }
      }
    };

    const systemInstruction = "You are StoryForge Studio's lead cinematic YouTube producer. Generate a complete, high-retention upload package strictly matching the JSON schema. Make scene prompts rich, 3D/cinematic, and ready for Midjourney/Runway/Veo. Write the voiceover script specifically in " + storyLang + ". Include at least 4 distinct scenes and 5 SEO keyword ideas.";
    const prompt = "Premise: " + premise + "\nChannel Niche/Lane: " + storyNiche + "\nTone: " + storyTone + "\nVoiceover Language: " + storyLang + "\nTarget Duration: " + storyDuration;

    let generated;
    let usedFallback = false;
    let fallbackError = '';
    try {
      generated = await callGeminiJSON(prompt, systemInstruction, schema, customApiKey);
    } catch (err) {
      console.warn('Gemini call failed, using graceful structured fallback:', err);
      fallbackError = err?.message || 'API unavailable';
      generated = buildFallbackPackage({ premise, niche: storyNiche, tone: storyTone, language: storyLang, duration: storyDuration });
      usedFallback = true;
    }

    const projectRecord = {
      id: "proj_" + Date.now(),
      channelId: activeChannel.id,
      channelName: activeChannel.name,
      premise,
      niche: storyNiche,
      tone: storyTone,
      language: storyLang,
      duration: storyDuration,
      isFallback: usedFallback,
      createdAt: new Date().toISOString(),
      ...generated
    };

    if (user && db) {
      try {
        await setDoc(doc(db, 'artifacts', appId, 'users', user.uid, 'projects', projectRecord.id), projectRecord);
        await setDoc(
          doc(db, 'artifacts', appId, 'users', user.uid, 'settings', 'profile'),
          { creditsUsed: profile.creditsUsed + 1 },
          { merge: true }
        );
      } catch (err) {
        console.warn('Firestore project save fallback:', err);
      }
    }

    setProjects(prev => [projectRecord, ...prev]);
    setCurrentPackage(projectRecord);
    setProfile(prev => ({ ...prev, creditsUsed: prev.creditsUsed + 1 }));
    setStudioSubTab('story');
    setIsGenerating(false);
    setGenerationStatus('');
    showToast(
      usedFallback
        ? ("Fallback used (" + fallbackError + ")")
        : 'Complete upload package generated & saved!',
      usedFallback ? 'info' : 'success'
    );
  };

  // Standalone Video Studio Prompt & Payload Generation
  const handleGenerateVideoPrompts = async () => {
    if (!videoConcept.trim()) {
      showToast('Enter a video concept or story premise first.', 'error');
      return;
    }
    setVideoLoading(true);
    const schema = {
      type: 'OBJECT',
      properties: {
        model: { type: 'STRING' },
        aspectRatio: { type: 'STRING' },
        durationPerScene: { type: 'STRING' },
        style: { type: 'STRING' },
        cameraMotion: { type: 'STRING' },
        shots: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              sceneNumber: { type: 'NUMBER' },
              title: { type: 'STRING' },
              duration: { type: 'STRING' },
              cameraMotion: { type: 'STRING' },
              lighting: { type: 'STRING' },
              prompt: { type: 'STRING' },
              negativePrompt: { type: 'STRING' }
            }
          }
        }
      }
    };
    try {
      const res = await callGeminiJSON(
        "Create a 4-shot AI video storyboard and generation prompt suite optimized for " + videoModel + ".\nConcept: " + videoConcept + "\nAspect Ratio: " + videoRatio + "\nDuration per scene: " + videoDurationPerScene + "\nVisual Style: " + videoStyle + "\nPrimary Camera Motion: " + videoCameraMotion,
        'You are a Hollywood AI video director specializing in Veo, Runway Gen-3, Kling, Pika, and Sora prompts. Return strictly valid JSON matching the schema.',
        schema,
        customApiKey
      );
      setVideoResult({
        ...res,
        model: videoModel,
        aspectRatio: videoRatio,
        durationPerScene: videoDurationPerScene,
        style: videoStyle,
        cameraMotion: videoCameraMotion
      });
      showToast("Video prompts & JSON payload ready for " + videoModel + "!");
    } catch {
      setVideoResult({
        model: videoModel,
        aspectRatio: videoRatio,
        durationPerScene: videoDurationPerScene,
        style: videoStyle,
        cameraMotion: videoCameraMotion,
        shots: [
          {
            sceneNumber: 1,
            title: 'Establishing Atmosphere',
            duration: videoDurationPerScene,
            cameraMotion: videoCameraMotion,
            lighting: 'Dramatic moody rim lighting with volumetric haze',
            prompt: videoStyle + ', cinematic wide establishing shot for "' + videoConcept + '", rich atmosphere, crisp textures, ' + videoCameraMotion + ' camera motion, ' + videoDurationPerScene + ' smooth pacing, ' + videoRatio,
            negativePrompt: 'blurry, jittery, watermark, low-res, distorted proportions'
          },
          {
            sceneNumber: 2,
            title: 'Tension Close-Up',
            duration: videoDurationPerScene,
            cameraMotion: 'Dolly Zoom',
            lighting: 'High-contrast chiaroscuro shadows',
            prompt: videoStyle + ', intense close-up capturing the turning point of "' + videoConcept + '", subtle motion particles, shallow depth of field, cinematic lens flare, ' + videoRatio,
            negativePrompt: 'flat lighting, deformed face, text, cartoon artifacts'
          },
          {
            sceneNumber: 3,
            title: 'Climax Reveal',
            duration: videoDurationPerScene,
            cameraMotion: 'Handheld',
            lighting: 'Stark directional backlight cutting through darkness',
            prompt: videoStyle + ', dramatic reveal shot concluding "' + videoConcept + '", cinematic motion blur, ultra-detailed rendering, ' + videoRatio,
            negativePrompt: 'oversaturated, static frame, low detail'
          }
        ]
      });
      showToast('Generated via offline template (API unavailable).', 'info');
    } finally {
      setVideoLoading(false);
    }
  };

  // Standalone Voiceover Script Generation
  const handleGenerateVoiceover = async () => {
    if (!voInput.trim()) {
      showToast('Paste a premise or script first.', 'error');
      return;
    }
    setVoLoading(true);
    const schema = {
      type: 'OBJECT',
      properties: {
        language: { type: 'STRING' },
        tone: { type: 'STRING' },
        pacingNotes: { type: 'STRING' },
        script: { type: 'STRING' }
      }
    };
    try {
      const res = await callGeminiJSON(
        "Write a formatted YouTube voiceover script with timestamps, [PAUSE] and [SFX] cues.\nLanguage: " + voLang + "\nTone/Pacing: " + voTone + "\nSource Premise/Script: " + voInput,
        "You are a master voiceover director. Write strictly in " + voLang + ". If Hinglish, use natural Roman Hindi mixed with English words. Return valid JSON.",
        schema,
        customApiKey
      );
      setVoResult(res);
      showToast('Voiceover script generated!');
    } catch {
      setVoResult({
        language: voLang,
        tone: voTone,
        pacingNotes: "Deliver in a " + voTone.toLowerCase() + " tone with natural pauses after every suspense beat.",
        script: "[00:00 | SFX: Low cinematic riser]\n" + voInput.slice(0, 110) + "...\n\n[00:10 | PAUSE: 1.5s]\nEvery detail felt wrong. The lights flickered once, twice, then vanished into darkness.\n\n[00:25 | SFX: Deep heartbeat thump]\nWhen the mirror finally revealed the truth, it was already too late."
      });
      showToast('Generated via offline template (API unavailable).', 'info');
    } finally {
      setVoLoading(false);
    }
  };

  const handlePlayVoiceover = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      showToast('Voice playback is not supported in this browser.', 'error');
      return;
    }

    if (voSpeaking) {
      window.speechSynthesis.cancel();
      setVoSpeaking(false);
      return;
    }

    const cleanText = (voResult.script || '')
      .replace(/\[[^\]]*\]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (!cleanText) {
      showToast('No script to read.', 'error');
      return;
    }

    try {
      window.speechSynthesis.cancel();
      window.speechSynthesis.resume();

      const utterance = new SpeechSynthesisUtterance(cleanText);
      const langMap = {
        English: 'en-US',
        Hindi: 'hi-IN',
        Hinglish: 'en-IN',
        Spanish: 'es-ES'
      };
      const targetLang = langMap[voResult.language || voLang] || 'en-US';
      utterance.lang = targetLang;
      utterance.volume = 1;
      utterance.rate = voTone === 'Horror' || voTone === 'Suspense' ? 0.9 : 1.0;
      utterance.pitch = voTone === 'Horror' ? 0.88 : 1.0;

      const voices = window.speechSynthesis.getVoices() || [];
      const exactVoice = voices.find(v => v.lang && v.lang.toLowerCase() === targetLang.toLowerCase());
      const prefixVoice = voices.find(v => v.lang && v.lang.toLowerCase().startsWith(targetLang.slice(0, 2).toLowerCase()));
      if (exactVoice || prefixVoice) {
        utterance.voice = exactVoice || prefixVoice;
      }

      utterance.onstart = () => setVoSpeaking(true);
      utterance.onend = () => setVoSpeaking(false);
      utterance.onerror = () => {
        setVoSpeaking(false);
        showToast('Audio blocked or unavailable on this device. Try opening in Chrome desktop or check media volume.', 'error');
      };

      setVoSpeaking(true);
      window.speechSynthesis.speak(utterance);
      showToast("Playing voiceover (" + targetLang + ")...", 'info');
    } catch {
      setVoSpeaking(false);
      showToast('Could not start voice playback.', 'error');
    }
  };

  const handleGenerateElevenLabsAudio = async () => {
    const key = elevenLabsKey.trim();
    if (!key) {
      showToast('Pehle Settings tab mein ElevenLabs API key save karein.', 'error');
      setActiveTab('settings');
      return;
    }

    const cleanText = (voResult.script || '')
      .replace(/\[[^\]]*\]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (!cleanText) {
      showToast('No script text to convert to audio.', 'error');
      return;
    }

    setVoAudioLoading(true);
    try {
      const voiceId = 'pNInz6obpgDQGcFmaJgB';
      const response = await fetch("https://api.elevenlabs.io/v1/text-to-speech/" + voiceId, {
        method: 'POST',
        headers: {
          'xi-api-key': key,
          'Content-Type': 'application/json',
          'Accept': 'audio/mpeg'
        },
        body: JSON.stringify({
          text: cleanText,
          model_id: 'eleven_multilingual_v2',
          voice_settings: {
            stability: voTone === 'Horror' || voTone === 'Suspense' ? 0.65 : 0.5,
            similarity_boost: 0.75
          }
        })
      });

      if (!response.ok) {
        let errMsg = "HTTP " + response.status;
        try {
          const errData = await response.json();
          errMsg = errData?.detail?.message || errData?.message || errMsg;
        } catch {
          // ignore json parse error
        }
        throw new Error(errMsg);
      }

      const blob = await response.blob();
      if (voAudioUrl) URL.revokeObjectURL(voAudioUrl);
      const url = URL.createObjectURL(blob);
      setVoAudioUrl(url);
      showToast('ElevenLabs MP3 audio generated! Play or download below.');
    } catch (err) {
      showToast("ElevenLabs error: " + (err?.message || 'Check API key & permissions'), 'error');
    } finally {
      setVoAudioLoading(false);
    }
  };

  const handleDeleteProject = async (projId) => {
    if (user && db) {
      try {
        await deleteDoc(doc(db, 'artifacts', appId, 'users', user.uid, 'projects', projId));
      } catch (err) {
        console.warn(err);
      }
    }
    setProjects(prev => prev.filter(p => p.id !== projId));
    if (currentPackage?.id === projId) setCurrentPackage(null);
    showToast('Project deleted');
  };

  const exportPackage = (pkg, format = 'md') => {
    if (!pkg) return;
    let content = '';
    let mime = 'text/markdown';
    let ext = 'md';

    if (format === 'json') {
      content = JSON.stringify(pkg, null, 2);
      mime = 'application/json';
      ext = 'json';
    } else {
      const scenesText = (pkg.scenes || []).map(function (s) {
        return "### Scene " + s.sceneNumber + ": " + s.title +
          "\n- **Narration:** " + s.narration +
          "\n- **Camera:** " + s.cameraAngle +
          "\n- **Lighting:** " + s.lighting +
          "\n- **Image Prompt:** " + s.imagePrompt +
          "\n- **Video Prompt:** " + s.videoPrompt + "\n";
      }).join('\n');
      const titlesText = (pkg.seo?.titles || []).map(function (t) { return "- " + t; }).join('\n');
      content = "# " + pkg.title +
        "\n\n**Channel:** " + pkg.channelName +
        "\n**Niche:** " + pkg.niche + " | **Tone:** " + pkg.tone + " | **Language:** " + pkg.language + " | **Duration:** " + pkg.duration +
        "\n\n---\n\n## Hook\n" + pkg.hook +
        "\n\n## Full Story / Script\n" + pkg.story +
        "\n\n---\n\n## Scene-by-Scene Image & Video Prompts\n" + scenesText +
        "\n---\n\n## Voiceover Script (" + (pkg.voiceover?.language || pkg.language) + ")" +
        "\n**Pacing:** " + (pkg.voiceover?.pacingNotes || '') +
        "\n\n" + (pkg.voiceover?.script || '') +
        "\n\n---\n\n## YouTube SEO Metadata\n**Titles:**\n" + titlesText +
        "\n\n**Description:**\n" + (pkg.seo?.description || '') +
        "\n\n**Tags:** " + (pkg.seo?.tags || []).join(', ') +
        "\n**Hashtags:** " + (pkg.seo?.hashtags || []).join(' ') +
        "\n\n---\n\n## Thumbnail Direction\n- **Concept:** " + (pkg.thumbnail?.concept || '') +
        "\n- **Text Overlay:** " + (pkg.thumbnail?.textOverlay || '') +
        "\n- **Composition:** " + (pkg.thumbnail?.composition || '') +
        "\n- **AI Image Prompt:** " + (pkg.thumbnail?.imagePrompt || '') + "\n";
    }

    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = (pkg.title || 'storyforge-package').toLowerCase().replace(/[^a-z0-9]+/g, '-') + "." + ext;
    a.click();
    URL.revokeObjectURL(url);
    showToast("Exported as ." + ext.toUpperCase());
  };

  const handleSelectPlan = (planId) => {
    setProfile(prev => ({
      ...prev,
      plan: planId,
      creditsLimit: PLANS[planId].credits
    }));
    showToast("Switched to " + PLANS[planId].name + " (Sandbox Demo — No real charge processed)", 'info');
  };

  const navItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'studio', label: 'Story Engine', icon: Sparkles },
    { id: 'editor', label: 'VIDEO EDITOR', icon: Scissors },
    { id: 'video', label: 'Video Studio', icon: Video },
    { id: 'voiceover', label: 'Voiceover', icon: Mic2 },
    { id: 'seo', label: 'SEO & Tags', icon: Hash },
    { id: 'thumbnail', label: 'Thumbnail', icon: ImageIcon },
    { id: 'projects', label: 'Projects', icon: FolderKanban },
    { id: 'channels', label: 'Channels', icon: Youtube },
    { id: 'pricing', label: 'Plans & Billing', icon: CreditCard },
    ...(isAdminViewEnabled ? [{ id: 'admin', label: 'Admin Panel', icon: ShieldCheck }] : []),
    { id: 'settings', label: 'Settings', icon: Settings }
  ];

  const StatusBadge = ({ status }) => {
    const isLive = status === 'Live';
    return (
      <span className={"inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border " + (
        isLive
          ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
          : 'bg-amber-500/10 text-amber-400 border-amber-500/30'
      )}>
        <span className={"w-1.5 h-1.5 rounded-full " + (isLive ? 'bg-emerald-400' : 'bg-amber-400')} />
        {isLive ? 'Live' : 'Integration Pending'}
      </span>
    );
  };

  return (
    <div className="min-h-screen bg-[#070709] text-zinc-100 flex flex-col md:flex-row font-sans selection:bg-rose-600/30 selection:text-rose-100">
      {toast && (
        <div className="fixed top-4 right-4 z-[100] animate-in fade-in slide-in-from-top-2 duration-200">
          <div className={"flex items-center gap-2.5 px-4 py-3 rounded-xl border shadow-2xl backdrop-blur-md text-sm font-medium " + (
            toast.type === 'error'
              ? 'bg-rose-950/90 border-rose-500/40 text-rose-100'
              : toast.type === 'info'
              ? 'bg-amber-950/90 border-amber-500/40 text-amber-100'
              : 'bg-zinc-900/95 border-emerald-500/40 text-emerald-100'
          )}>
            {toast.type === 'error' ? <AlertCircle className="w-4 h-4 text-rose-400" /> :
             toast.type === 'info' ? <Info className="w-4 h-4 text-amber-400" /> :
             <CheckCircle2 className="w-4 h-4 text-emerald-400" />}
            <span>{toast.message}</span>
          </div>
        </div>
      )}

      <aside className={"hidden md:flex flex-col border-r border-zinc-800/80 bg-[#0b0b0f] transition-all duration-300 sticky top-0 h-screen z-30 " + (
        sidebarCollapsed ? 'w-20' : 'w-64'
      )}>
        <div className="h-16 px-4 flex items-center justify-between border-b border-zinc-800/70">
          <div className="flex items-center gap-2.5 overflow-hidden">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-rose-600 to-red-800 flex items-center justify-center shrink-0 shadow-lg shadow-rose-900/30">
              <Film className="w-5 h-5 text-white" />
            </div>
            {!sidebarCollapsed && (
              <div className="truncate">
                <h1 className="font-bold text-sm tracking-tight text-white">StoryForge Studio</h1>
                <p className="text-[10px] text-zinc-400 uppercase tracking-widest">Creator SaaS</p>
              </div>
            )}
          </div>
          <button
            onClick={() => setSidebarCollapsed(v => !v)}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800/80 transition"
            aria-label="Toggle sidebar"
          >
            <Menu className="w-4 h-4" />
          </button>
        </div>

        {!sidebarCollapsed && (
          <div className="p-3 border-b border-zinc-800/60">
            <label className="text-[10px] uppercase tracking-wider text-zinc-500 font-semibold px-1 mb-1.5 block">
              Active Channel
            </label>
            <select
              value={activeChannelId}
              onChange={(e) => setActiveChannelId(e.target.value)}
              className="w-full bg-zinc-900 border border-zinc-700/70 rounded-lg px-2.5 py-2 text-xs text-zinc-100 focus:outline-none focus:border-rose-500 transition"
            >
              {channels.map(ch => (
                <option key={ch.id} value={ch.id}>{ch.name} ({ch.niche})</option>
              ))}
            </select>
          </div>
        )}

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {navItems.map(item => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={"w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition " + (
                  active
                    ? 'bg-rose-600/15 text-rose-400 border border-rose-500/30'
                    : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900 border border-transparent'
                )}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-zinc-800/70 space-y-3">
          {!sidebarCollapsed && (
            <div className="bg-zinc-900/80 border border-zinc-800 rounded-xl p-3">
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="text-zinc-400 flex items-center gap-1">
                  <Zap className="w-3.5 h-3.5 text-rose-400" /> AI Credits
                </span>
                <span className="font-semibold text-zinc-200">{remainingCredits} / {profile.creditsLimit}</span>
              </div>
              <div className="w-full h-1.5 bg-zinc-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-rose-600 to-red-400 transition-all duration-300"
                  style={{ width: (100 - creditPercent) + "%" }}
                />
              </div>
              <div className="flex items-center justify-between mt-2">
                <span className="text-[11px] uppercase tracking-wider text-zinc-500">{PLANS[profile.plan].name}</span>
                <button
                  onClick={() => setActiveTab('pricing')}
                  className="text-[11px] text-rose-400 hover:underline font-medium"
                >
                  Upgrade
                </button>
              </div>
            </div>
          )}

          <button
            onClick={() => setAuthModalOpen(true)}
            className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-zinc-900 transition text-left"
          >
            <div className="w-8 h-8 rounded-lg bg-zinc-800 border border-zinc-700 flex items-center justify-center text-xs font-bold text-rose-400 shrink-0">
              {(profile.displayName || 'C')[0].toUpperCase()}
            </div>
            {!sidebarCollapsed && (
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium text-zinc-200 truncate">{profile.displayName}</p>
                <p className="text-[11px] text-zinc-500 truncate">{user?.isAnonymous ? 'Guest Demo' : profile.email}</p>
              </div>
            )}
          </button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0 pb-20 md:pb-0">
        <header className="h-16 sticky top-0 z-20 border-b border-zinc-800/80 bg-[#070709]/90 backdrop-blur-md px-4 md:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="md:hidden p-2 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-300 hover:text-white"
              aria-label="Open menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="md:hidden w-8 h-8 rounded-lg bg-gradient-to-br from-rose-600 to-red-800 flex items-center justify-center shrink-0">
              <Film className="w-4 h-4 text-white" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm md:text-base font-semibold text-white truncate">
                {navItems.find(n => n.id === activeTab)?.label || 'StoryForge Studio'}
              </h2>
              <p className="text-[11px] text-zinc-400 truncate hidden sm:block">
                Active Channel: <span className="text-zinc-200 font-medium">{activeChannel?.name}</span> • {activeChannel?.niche} • {activeChannel?.language}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <button
              onClick={() => setActiveTab('pricing')}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-zinc-900 border border-zinc-800 hover:border-rose-500/40 text-xs text-zinc-300 transition"
            >
              <Zap className="w-3.5 h-3.5 text-rose-400" />
              <span>{remainingCredits} credits left</span>
            </button>

            <button
              onClick={() => {
                const next = !isAdminViewEnabled;
                setIsAdminViewEnabled(next);
                if (next) showToast('Admin Panel unlocked in sidebar', 'info');
                else if (activeTab === 'admin') setActiveTab('dashboard');
              }}
              className={"px-2.5 py-1.5 rounded-lg text-xs font-medium border transition " + (
                isAdminViewEnabled
                  ? 'bg-rose-600/20 border-rose-500/40 text-rose-300'
                  : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200'
              )}
              title="Toggle Admin Demo View"
            >
              {isAdminViewEnabled ? 'Admin On' : 'Admin Demo'}
            </button>

            {user?.isAnonymous ? (
              <button
                onClick={() => { setAuthMode('login'); setAuthModalOpen(true); }}
                className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold transition shadow-lg shadow-rose-900/30"
              >
                Sign In
              </button>
            ) : (
              <button
                onClick={handleLogout}
                className="p-2 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white transition"
                title="Sign Out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 md:p-6 max-w-7xl w-full mx-auto space-y-6">
          {profile.plan === 'free' && (
            <div className="rounded-xl bg-zinc-900/90 border border-dashed border-zinc-700/80 px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-[10px] font-bold uppercase tracking-wider text-amber-400 shrink-0">
                  Ad
                </span>
                <p className="text-xs text-zinc-300 truncate">
                  Upgrade to <strong className="text-white">Studio Pro</strong> for ad-free creation, 300 AI credits & 15 YouTube channels.
                </p>
              </div>
              <button
                onClick={() => setActiveTab('pricing')}
                className="text-[11px] font-semibold text-rose-400 hover:text-rose-300 whitespace-nowrap self-start sm:self-auto"
              >
                Remove Ads →
              </button>
            </div>
          )}

          {activeTab === 'dashboard' && (
            <div className="space-y-6">
              <div className="rounded-2xl bg-gradient-to-br from-rose-950/40 via-[#0e0e14] to-[#0e0e14] border border-rose-500/25 p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1.5">
                  <span className="text-[11px] uppercase tracking-widest text-rose-400 font-semibold">StoryForge Studio</span>
                  <h2 className="text-xl md:text-2xl font-bold text-white">Turn one idea into a complete upload package.</h2>
                  <p className="text-sm text-zinc-400 max-w-xl">
                    Create stories, scenes, multi-language voiceovers, SEO tags, thumbnails, and edit videos for <strong className="text-zinc-200">{activeChannel?.name}</strong>.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2.5">
                  <button
                    onClick={() => setActiveTab('studio')}
                    className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold inline-flex items-center gap-2 transition shadow-lg shadow-rose-900/30"
                  >
                    <Sparkles className="w-4 h-4" /> Open Story Engine
                  </button>
                  <button
                    onClick={() => setActiveTab('editor')}
                    className="px-4 py-2.5 rounded-xl bg-zinc-900 border border-zinc-700 hover:border-rose-500/40 text-zinc-200 text-xs font-semibold inline-flex items-center gap-2 transition"
                  >
                    <Scissors className="w-4 h-4 text-rose-400" /> Open Video Editor
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  { label: 'AI Credits Left', value: remainingCredits + " / " + profile.creditsLimit, sub: PLANS[profile.plan].name },
                  { label: 'Saved Projects', value: projects.length, sub: 'Isolated by User ID' },
                  { label: 'YouTube Channels', value: channels.length, sub: "Max " + PLANS[profile.plan].maxChannels + " on plan" },
                  { label: 'Editor Projects', value: edSavedProjects.length, sub: 'Saved locally' }
                ].map((stat, i) => (
                  <div key={i} className="rounded-2xl bg-[#0e0e14] border border-zinc-800/80 p-4">
                    <p className="text-xs text-zinc-400">{stat.label}</p>
                    <p className="text-2xl font-bold text-white mt-1">{stat.value}</p>
                    <p className="text-[11px] text-zinc-500 mt-1">{stat.sub}</p>
                  </div>
                ))}
              </div>

              <div className="rounded-2xl bg-[#0e0e14] border border-zinc-800/80 p-5 space-y-3">
                <h3 className="text-sm font-bold text-white">Platform Integration Status</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {INTEGRATION_STATUS.map(item => (
                    <div key={item.id} className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-white">{item.name}</p>
                        <p className="text-[11px] text-zinc-400 mt-0.5 leading-relaxed">{item.detail}</p>
                      </div>
                      <StatusBadge status={item.status} />
                    </div>
                  ))}
                </div>
              </div>

              {profile.plan === 'free' && (
                <div className="rounded-2xl bg-gradient-to-r from-zinc-950 via-[#12121a] to-zinc-950 border border-dashed border-zinc-700/80 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-[10px] font-bold uppercase text-amber-400">
                        Sponsored • Ad Unit
                      </span>
                      <span className="text-[11px] text-zinc-500">Google AdSense / Custom Banner Slot (728×90)</span>
                    </div>
                    <p className="text-sm font-semibold text-white">Grow your YouTube channel faster with AI Thumbnails & Voices.</p>
                    <p className="text-xs text-zinc-400">Paste your live AdSense script or partner sponsor creative here once deployed.</p>
                  </div>
                  <button
                    onClick={() => setActiveTab('pricing')}
                    className="px-4 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-xs font-semibold text-white shrink-0"
                  >
                    Go Ad-Free
                  </button>
                </div>
              )}
            </div>
          )}

          {activeTab === 'studio' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-5 rounded-2xl bg-[#0e0e14] border border-zinc-800/80 p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-lg font-bold text-white flex items-center gap-2">
                      <Sparkles className="w-5 h-5 text-rose-400" /> Story Engine
                    </h2>
                    <p className="text-xs text-zinc-400 mt-0.5">One premise → Full YouTube upload package.</p>
                  </div>
                  <StatusBadge status="Live" />
                </div>

                <div>
                  <label className="text-xs text-zinc-400 font-medium block mb-1.5">What should this story be about?</label>
                  <textarea
                    rows={4}
                    value={premise}
                    onChange={(e) => setPremise(e.target.value)}
                    placeholder="At 2 AM, a taxi driver picks up a passenger who vanished 20 years ago..."
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-rose-500 resize-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs text-zinc-400 font-medium block mb-1.5">Story Lane / Niche</label>
                    <select value={storyNiche} onChange={(e) => setStoryNiche(e.target.value)} className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-2.5 py-2 text-xs text-white">
                      {NICHES.map(n => <option key={n} value={n}>{n}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="text-xs text-zinc-400 font-medium block mb-1.5">Language</label>
                    <select value={storyLang} onChange={(e) => setStoryLang(e.target.value)} className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-2.5 py-2 text-xs text-white">
                      {LANGUAGES.map(l => <option key={l.code} value={l.label}>{l.label}</option>)}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs text-zinc-400 font-medium block mb-1.5">Tone</label>
                    <select value={storyTone} onChange={(e) => setStoryTone(e.target.value)} className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-2.5 py-2 text-xs text-white">
                      {TONES.map(t => <option key={t} value={t}>{t}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="text-xs text-zinc-400 font-medium block mb-1.5">Duration</label>
                    <select value={storyDuration} onChange={(e) => setStoryDuration(e.target.value)} className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-2.5 py-2 text-xs text-white">
                      {DURATIONS.map(d => <option key={d} value={d}>{d}</option>)}
                    </select>
                  </div>
                </div>

                <button
                  onClick={handleGeneratePackage}
                  disabled={isGenerating}
                  className="w-full py-3 rounded-xl bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-500 hover:to-red-500 text-white text-sm font-semibold flex items-center justify-center gap-2 transition disabled:opacity-60"
                >
                  {isGenerating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                  {isGenerating ? 'Generating Everything...' : 'Generate Everything'}
                </button>
                {generationStatus && <p className="text-[11px] text-zinc-400 text-center">{generationStatus}</p>}
              </div>

              <div className="lg:col-span-7 rounded-2xl bg-[#0e0e14] border border-zinc-800/80 overflow-hidden flex flex-col">
                {(() => {
                  const pkg = currentPackage || buildFallbackPackage({ premise, niche: storyNiche, tone: storyTone, language: storyLang, duration: storyDuration });
                  return (
                    <>
                      <div className="flex overflow-x-auto border-b border-zinc-800/80 bg-[#0b0b10] px-2">
                        {[
                          { id: 'story', label: 'Story & Script' },
                          { id: 'scenes', label: 'Scenes' },
                          { id: 'voiceover', label: 'Voiceover' },
                          { id: 'seo', label: 'SEO & Tags' },
                          { id: 'thumbnail', label: 'Thumbnail' },
                          { id: 'video', label: 'Video Prompts' }
                        ].map(t => (
                          <button
                            key={t.id}
                            onClick={() => setStudioSubTab(t.id)}
                            className={"px-3 py-3 text-xs font-medium border-b-2 whitespace-nowrap " + (
                              studioSubTab === t.id ? 'border-rose-500 text-white' : 'border-transparent text-zinc-400 hover:text-zinc-200'
                            )}
                          >
                            {t.label}
                          </button>
                        ))}
                      </div>

                      <div className="p-5 space-y-4 flex-1 overflow-y-auto max-h-[540px]">
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-zinc-800/70">
                          <h3 className="text-sm font-bold text-white truncate">{pkg.title}</h3>
                          <div className="flex gap-2">
                            <button
                              onClick={() => handleImportStoryToEditor(pkg)}
                              className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-[11px] font-semibold text-white inline-flex items-center gap-1"
                            >
                              <Scissors className="w-3.5 h-3.5" /> Send to Video Editor
                            </button>
                            <button onClick={() => exportPackage(pkg, 'md')} className="px-2.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-[11px] text-white inline-flex items-center gap-1">
                              <FileText className="w-3.5 h-3.5" /> .MD
                            </button>
                            <button onClick={() => exportPackage(pkg, 'json')} className="px-2.5 py-1.5 rounded-lg bg-zinc-900 border border-zinc-700 text-[11px] text-zinc-200 inline-flex items-center gap-1">
                              <FileJson className="w-3.5 h-3.5" /> .JSON
                            </button>
                          </div>
                        </div>

                        {studioSubTab === 'story' && (
                          <div className="space-y-3">
                            <div className="p-3.5 rounded-xl bg-rose-950/20 border border-rose-500/20 text-xs text-rose-200">
                              <strong>Hook:</strong> {pkg.hook}
                            </div>
                            <div className="p-4 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-zinc-200 whitespace-pre-line leading-relaxed">
                              {pkg.story}
                            </div>
                          </div>
                        )}

                        {studioSubTab === 'scenes' && (
                          <div className="space-y-3">
                            {(pkg.scenes || []).map((s, idx) => (
                              <div key={idx} className="p-4 rounded-xl bg-zinc-950 border border-zinc-800 space-y-2">
                                <div className="flex items-center justify-between">
                                  <h4 className="text-xs font-bold text-white">Scene {s.sceneNumber}: {s.title}</h4>
                                  <button onClick={() => copyText(s.imagePrompt, "sc-img-" + idx)} className="text-[11px] text-rose-400 hover:underline">
                                    {copiedId === ("sc-img-" + idx) ? 'Copied!' : 'Copy Image Prompt'}
                                  </button>
                                </div>
                                <p className="text-xs text-zinc-300">{s.narration}</p>
                                <p className="text-[11px] font-mono text-sky-200 bg-zinc-900 p-2.5 rounded-lg">{s.imagePrompt}</p>
                              </div>
                            ))}
                          </div>
                        )}

                        {studioSubTab === 'voiceover' && (
                          <div className="space-y-3">
                            <div className="flex items-center justify-between">
                              <p className="text-xs text-zinc-400">{pkg.voiceover?.pacingNotes}</p>
                              <button onClick={() => copyText(pkg.voiceover?.script || '', 'pkg-vo')} className="px-2.5 py-1 rounded bg-zinc-800 text-[11px] text-white">
                                {copiedId === 'pkg-vo' ? 'Copied!' : 'Copy Script'}
                              </button>
                            </div>
                            <div className="p-4 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-zinc-200 whitespace-pre-line">
                              {pkg.voiceover?.script}
                            </div>
                          </div>
                        )}

                        {studioSubTab === 'seo' && (
                          <div className="space-y-3">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-semibold text-zinc-300">Tags</span>
                              <button onClick={() => copyText((pkg.seo?.tags || []).join(', '), 'pkg-tags')} className="px-2.5 py-1 rounded bg-zinc-800 text-[11px] text-white">
                                {copiedId === 'pkg-tags' ? 'Copied!' : 'Copy All Tags'}
                              </button>
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {(pkg.seo?.tags || []).map((tag, i) => (
                                <span key={i} className="px-2.5 py-1 rounded-full bg-zinc-900 border border-zinc-800 text-[11px] text-zinc-300">#{tag}</span>
                              ))}
                            </div>
                            <div className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-zinc-300 whitespace-pre-line">
                              {pkg.seo?.description}
                            </div>
                          </div>
                        )}

                        {studioSubTab === 'thumbnail' && (
                          <div className="space-y-3">
                            <p className="text-xs text-zinc-300"><strong>Overlay:</strong> <span className="text-rose-400 font-bold">{pkg.thumbnail?.textOverlay}</span></p>
                            <p className="text-xs text-zinc-400">{pkg.thumbnail?.concept}</p>
                            <div className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 font-mono text-xs text-zinc-200">
                              {pkg.thumbnail?.imagePrompt}
                            </div>
                            <button onClick={() => copyText(pkg.thumbnail?.imagePrompt || '', 'pkg-thumb')} className="px-3 py-1.5 rounded-lg bg-rose-600 text-xs font-semibold text-white">
                              {copiedId === 'pkg-thumb' ? 'Copied!' : 'Copy Thumbnail Prompt'}
                            </button>
                          </div>
                        )}

                        {studioSubTab === 'video' && (
                          <div className="space-y-3">
                            <button
                              onClick={() => copyText((pkg.scenes || []).map(s => "Scene " + s.sceneNumber + ": " + s.videoPrompt).join('\n\n'), 'pkg-vid-all')}
                              className="px-3 py-1.5 rounded-lg bg-zinc-800 text-xs text-white"
                            >
                              {copiedId === 'pkg-vid-all' ? 'Copied!' : 'Copy All Video Prompts'}
                            </button>
                            {(pkg.scenes || []).map((s, idx) => (
                              <div key={idx} className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800 space-y-1.5">
                                <div className="flex items-center justify-between">
                                  <span className="text-xs font-semibold text-white">Scene {s.sceneNumber}: {s.title}</span>
                                  <button onClick={() => copyText(s.videoPrompt, "pkg-vid-" + idx)} className="text-[11px] text-rose-400">
                                    {copiedId === ("pkg-vid-" + idx) ? 'Copied!' : 'Copy'}
                                  </button>
                                </div>
                                <p className="text-xs font-mono text-sky-200">{s.videoPrompt}</p>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </>
                  );
                })()}
              </div>
            </div>
          )}

          {activeTab === 'seo' && (() => {
            const seoPkg = currentPackage || buildFallbackPackage({ premise, niche: storyNiche, tone: storyTone, language: storyLang, duration: storyDuration });
            return (
              <div className="space-y-5">
                <div className="rounded-2xl bg-[#0e0e14] border border-zinc-800/80 p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-lg font-bold text-white flex items-center gap-2"><Hash className="w-5 h-5 text-rose-400" /> YouTube SEO & Tags Lab</h2>
                    <button
                      onClick={() => copyText((seoPkg.seo?.tags || []).join(', '), 'seo-lab-tags')}
                      className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white inline-flex items-center gap-1.5"
                    >
                      <Copy className="w-3.5 h-3.5" /> {copiedId === 'seo-lab-tags' ? 'Copied!' : 'Copy All Tags'}
                    </button>
                  </div>
                  <div className="space-y-2">
                    <h3 className="text-xs font-semibold uppercase text-zinc-400">Title Ideas</h3>
                    {(seoPkg.seo?.titles || []).map((t, i) => (
                      <div key={i} className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-between gap-2 text-xs text-zinc-200">
                        <span>{t}</span>
                        <button onClick={() => copyText(t, "seo-t-" + i)} className="text-rose-400 hover:underline shrink-0">
                          {copiedId === ("seo-t-" + i) ? 'Copied' : 'Copy'}
                        </button>
                      </div>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {(seoPkg.seo?.tags || []).map((tag, i) => (
                      <span key={i} className="px-3 py-1 rounded-full bg-zinc-950 border border-zinc-800 text-xs text-zinc-300">{tag}</span>
                    ))}
                  </div>
                </div>
              </div>
            );
          })()}

          {activeTab === 'projects' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-white">Saved Projects ({projects.length})</h2>
                <button onClick={() => setActiveTab('studio')} className="px-3 py-1.5 rounded-lg bg-rose-600 text-xs font-semibold text-white">+ New Story</button>
              </div>
              {projects.length === 0 ? (
                <div className="rounded-2xl bg-[#0e0e14] border border-zinc-800 p-8 text-center text-sm text-zinc-400">
                  No saved projects yet. Generate your first upload package in the Story Engine.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {projects.map(p => (
                    <div key={p.id} className="rounded-2xl bg-[#0e0e14] border border-zinc-800 p-4 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-bold text-white">{p.title}</h3>
                          <p className="text-[11px] text-zinc-400">{p.channelName} • {p.niche} • {p.language}</p>
                        </div>
                        <button onClick={() => handleDeleteProject(p.id)} className="text-zinc-500 hover:text-rose-400"><Trash2 className="w-4 h-4" /></button>
                      </div>
                      <div className="flex gap-2">
                        <button onClick={() => { setCurrentPackage(p); setActiveTab('studio'); }} className="px-3 py-1.5 rounded-lg bg-zinc-800 text-xs text-white">Open</button>
                        <button onClick={() => exportPackage(p, 'md')} className="px-3 py-1.5 rounded-lg bg-zinc-900 border border-zinc-700 text-xs text-zinc-300">Export .MD</button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'channels' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-white">YouTube Channels ({channels.length}/{PLANS[profile.plan].maxChannels})</h2>
                <button onClick={() => openChannelModal()} className="px-3 py-1.5 rounded-lg bg-rose-600 text-xs font-semibold text-white inline-flex items-center gap-1">
                  <Plus className="w-3.5 h-3.5" /> Add Channel
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {channels.map(ch => (
                  <div key={ch.id} className={"rounded-2xl bg-[#0e0e14] border p-4 space-y-2 " + (ch.id === activeChannelId ? 'border-rose-500/60' : 'border-zinc-800')}>
                    <div className="flex items-start justify-between">
                      <div>
                        <h3 className="text-sm font-bold text-white">{ch.name}</h3>
                        <p className="text-xs text-zinc-400">{ch.handle} • {ch.niche} • {ch.language}</p>
                      </div>
                      <div className="flex gap-1.5">
                        <button onClick={() => openChannelModal(ch)} className="p-1.5 rounded-lg bg-zinc-900 text-zinc-400 hover:text-white"><Edit3 className="w-3.5 h-3.5" /></button>
                        <button onClick={() => handleDeleteChannel(ch.id)} className="p-1.5 rounded-lg bg-zinc-900 text-zinc-400 hover:text-rose-400"><Trash2 className="w-3.5 h-3.5" /></button>
                      </div>
                    </div>
                    <p className="text-xs text-zinc-400">{ch.description}</p>
                    <button onClick={() => setActiveChannelId(ch.id)} className="text-xs font-semibold text-rose-400 hover:underline">
                      {ch.id === activeChannelId ? 'Active Channel' : 'Set as Active'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'pricing' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-white">Plans & Billing</h2>
                  <p className="text-xs text-zinc-400">Sandbox demo mode — no real charges are processed.</p>
                </div>
                <div className="flex rounded-xl bg-zinc-950 border border-zinc-800 p-1">
                  {['monthly', 'yearly'].map(c => (
                    <button key={c} onClick={() => setBillingCycle(c)} className={"px-3 py-1 rounded-lg text-xs font-medium capitalize " + (billingCycle === c ? 'bg-rose-600 text-white' : 'text-zinc-400')}>
                      {c}
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {Object.values(PLANS).map(plan => (
                  <div key={plan.id} className={"rounded-2xl bg-[#0e0e14] border p-6 space-y-4 " + (profile.plan === plan.id ? 'border-rose-500' : 'border-zinc-800')}>
                    <div className="flex items-center justify-between">
                      <h3 className="text-lg font-bold text-white">{plan.name}</h3>
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-300">{plan.badge}</span>
                    </div>
                    <p className="text-3xl font-extrabold text-white">
                      {billingCycle === 'monthly' ? plan.monthlyPrice : plan.yearlyPrice}
                      <span className="text-xs font-normal text-zinc-400"> / month</span>
                    </p>
                    <ul className="space-y-2 text-xs text-zinc-300">
                      {plan.features.map((f, i) => (
                        <li key={i} className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" /> {f}</li>
                      ))}
                    </ul>
                    <button
                      onClick={() => handleSelectPlan(plan.id)}
                      className="w-full py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold"
                    >
                      {profile.plan === plan.id ? 'Current Plan' : ("Switch to " + plan.name + " (Sandbox)")}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'admin' && isAdminViewEnabled && (
            <div className="rounded-2xl bg-[#0e0e14] border border-zinc-800/80 p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-white flex items-center gap-2"><ShieldCheck className="w-5 h-5 text-rose-400" /> Admin Console (Demo)</h2>
                <StatusBadge status="Live" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                <div className="p-4 rounded-xl bg-zinc-950 border border-zinc-800"><p className="text-zinc-500">Active User ID</p><p className="font-mono text-zinc-200 mt-1 truncate">{user?.uid || 'local-demo-user'}</p></div>
                <div className="p-4 rounded-xl bg-zinc-950 border border-zinc-800"><p className="text-zinc-500">Current Tier</p><p className="text-white font-bold mt-1 uppercase">{profile.plan}</p></div>
                <div className="p-4 rounded-xl bg-zinc-950 border border-zinc-800"><p className="text-zinc-500">Credits Used</p><p className="text-white font-bold mt-1">{profile.creditsUsed} / {profile.creditsLimit}</p></div>
              </div>
            </div>
          )}

          {activeTab === 'editor' && (
            <div className="space-y-5">
              <div className="rounded-2xl bg-[#0e0e14] border border-zinc-800/80 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <input
                    value={edProjectName}
                    onChange={(e) => setEdProjectName(e.target.value)}
                    className="bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-1.5 text-sm font-semibold text-white focus:outline-none focus:border-rose-500 w-52"
                  />
                  <StatusBadge status="Live" />
                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-300">
                    Cloud MP4 / Whisper STT: Pending
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {[
                    { id: 'youtube-shorts', label: 'Shorts 9:16', icon: Smartphone },
                    { id: 'reels', label: 'Reels 9:16', icon: Smartphone },
                    { id: 'youtube-long', label: 'Long 16:9', icon: Monitor },
                    { id: 'square', label: '1:1', icon: Square }
                  ].map(p => {
                    const Icon = p.icon;
                    return (
                      <button
                        key={p.id}
                        onClick={() => applyEditorPreset(p.id)}
                        className={"px-2.5 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1 border transition " + (
                          edPreset === p.id
                            ? 'bg-rose-600/20 border-rose-500/50 text-rose-300'
                            : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-white'
                        )}
                      >
                        <Icon className="w-3.5 h-3.5" /> {p.label}
                      </button>
                    );
                  })}
                  <button
                    onClick={handleSaveEdProject}
                    className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-white inline-flex items-center gap-1.5"
                  >
                    <Save className="w-3.5 h-3.5" /> Save
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-7 rounded-2xl bg-[#0e0e14] border border-zinc-800/80 p-4 flex flex-col items-center gap-4">
                  <div className="w-full flex items-center justify-center bg-black rounded-xl border border-zinc-800 overflow-hidden p-2 min-h-[260px] max-h-[420px]">
                    <canvas
                      ref={edCanvasRef}
                      width={getCanvasDims(edRatio, edResolution).w}
                      height={getCanvasDims(edRatio, edResolution).h}
                      className="max-w-full max-h-[380px] rounded-lg shadow-2xl object-contain"
                    />
                  </div>

                  <div className="w-full flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => {
                          if (edPlayhead >= edTotalDuration) setEdPlayhead(0);
                          setEdPlaying(v => !v);
                        }}
                        className="w-10 h-10 rounded-full bg-rose-600 hover:bg-rose-500 text-white flex items-center justify-center shadow-lg transition"
                        aria-label="Play or pause"
                      >
                        {edPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
                      </button>
                      <button
                        onClick={() => { setEdPlaying(false); setEdPlayhead(0); }}
                        className="p-2.5 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-300 hover:text-white"
                        aria-label="Reset playhead"
                      >
                        <RotateCcw className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => setEdMuted(m => !m)}
                        className="p-2.5 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-300 hover:text-white"
                        aria-label="Mute toggle"
                      >
                        {edMuted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4" />}
                      </button>
                      <span className="text-xs font-mono text-zinc-300 ml-1">
                        {edPlayhead.toFixed(1)}s / {edTotalDuration.toFixed(1)}s
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={splitClipAtPlayhead}
                        className="px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 hover:border-rose-500/40 text-xs text-zinc-200 inline-flex items-center gap-1.5"
                      >
                        <Scissors className="w-3.5 h-3.5 text-rose-400" /> Split
                      </button>
                      <select
                        value={edSubtitleLang}
                        onChange={(e) => setEdSubtitleLang(e.target.value)}
                        className="bg-zinc-900 border border-zinc-800 rounded-lg px-2.5 py-2 text-xs text-zinc-200"
                      >
                        <option value="both">EN + HI Subs</option>
                        <option value="en">English Only</option>
                        <option value="hi">Hindi Only</option>
                        <option value="off">Subs Off</option>
                      </select>
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-5 rounded-2xl bg-[#0e0e14] border border-zinc-800/80 overflow-hidden flex flex-col">
                  <div className="flex overflow-x-auto border-b border-zinc-800/80 bg-[#0b0b10] px-1">
                    {[
                      { id: 'clips', label: 'Media & Trim', icon: Upload },
                      { id: 'text', label: 'Subs & Title', icon: Subtitles },
                      { id: 'audio', label: 'Audio', icon: Music },
                      { id: 'ai', label: 'AI Assist', icon: Wand2 },
                      { id: 'export', label: 'Export', icon: Download }
                    ].map(tab => {
                      const Icon = tab.icon;
                      return (
                        <button
                          key={tab.id}
                          onClick={() => setEdSubPanel(tab.id)}
                          className={"px-3 py-3 text-[11px] font-medium inline-flex items-center gap-1 border-b-2 whitespace-nowrap " + (
                            edSubPanel === tab.id ? 'border-rose-500 text-white' : 'border-transparent text-zinc-400 hover:text-zinc-200'
                          )}
                        >
                          <Icon className="w-3.5 h-3.5" /> {tab.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="p-4 space-y-4 flex-1 overflow-y-auto max-h-[400px]">
                    {edSubPanel === 'clips' && (
                      <>
                        <label className="w-full py-3 px-4 rounded-xl border border-dashed border-rose-500/40 bg-rose-950/10 hover:bg-rose-950/20 text-xs font-semibold text-rose-300 flex items-center justify-center gap-2 cursor-pointer transition">
                          <Upload className="w-4 h-4" /> Upload Videos / Images
                          <input type="file" accept="video/*,image/*" multiple onChange={handleEdMediaUpload} className="hidden" />
                        </label>

                        {edSelectedClip && (
                          <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800 space-y-3">
                            <p className="text-xs font-semibold text-white truncate">Editing: {edSelectedClip.name}</p>
                            <div className="grid grid-cols-2 gap-3">
                              <div>
                                <label className="text-[11px] text-zinc-400 block mb-1">Trim Start (s)</label>
                                <input
                                  type="number"
                                  min={0}
                                  step={0.5}
                                  max={Math.max(0, (edSelectedClip.trimEnd ?? edSelectedClip.duration) - 0.5)}
                                  value={edSelectedClip.trimStart ?? 0}
                                  onChange={(e) => updateSelectedClip({ trimStart: Math.max(0, Number(e.target.value)) })}
                                  className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-2.5 py-1.5 text-xs text-white"
                                />
                              </div>
                              <div>
                                <label className="text-[11px] text-zinc-400 block mb-1">Trim End (s)</label>
                                <input
                                  type="number"
                                  min={(edSelectedClip.trimStart ?? 0) + 0.5}
                                  step={0.5}
                                  max={edSelectedClip.type === 'image' ? 30 : edSelectedClip.duration}
                                  value={edSelectedClip.trimEnd ?? edSelectedClip.duration}
                                  onChange={(e) => updateSelectedClip({ trimEnd: Math.max((edSelectedClip.trimStart ?? 0) + 0.5, Number(e.target.value)) })}
                                  className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-2.5 py-1.5 text-xs text-white"
                                />
                              </div>
                            </div>
                            <div>
                              <label className="text-[11px] text-zinc-400 block mb-1">Scene Transition</label>
                              <select
                                value={edSelectedClip.transition || 'fade'}
                                onChange={(e) => updateSelectedClip({ transition: e.target.value })}
                                className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-2.5 py-1.5 text-xs text-white"
                              >
                                <option value="fade">Fade In</option>
                                <option value="zoom">Cinematic Zoom</option>
                                <option value="slide">Slide In</option>
                                <option value="none">Hard Cut</option>
                              </select>
                            </div>
                          </div>
                        )}
                      </>
                    )}

                    {edSubPanel === 'text' && edSelectedClip && (
                      <div className="space-y-3">
                        <label className="flex items-center justify-between text-xs text-zinc-300">
                          <span>Show Animated Titles</span>
                          <input type="checkbox" checked={edShowTitles} onChange={(e) => setEdShowTitles(e.target.checked)} className="accent-rose-600" />
                        </label>
                        <div>
                          <label className="text-[11px] text-zinc-400 block mb-1">Title Overlay</label>
                          <input
                            value={edSelectedClip.titleOverlay || ''}
                            onChange={(e) => updateSelectedClip({ titleOverlay: e.target.value })}
                            placeholder="e.g. CHAPTER 1"
                            className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-xs text-white"
                          />
                        </div>
                        <div>
                          <label className="text-[11px] text-zinc-400 block mb-1">English Subtitle</label>
                          <textarea
                            rows={2}
                            value={edSelectedClip.subtitleEn || ''}
                            onChange={(e) => updateSelectedClip({ subtitleEn: e.target.value })}
                            className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-xs text-white resize-none"
                          />
                        </div>
                        <div>
                          <label className="text-[11px] text-zinc-400 block mb-1">Hindi Subtitle (हिन्दी)</label>
                          <textarea
                            rows={2}
                            value={edSelectedClip.subtitleHi || ''}
                            onChange={(e) => updateSelectedClip({ subtitleHi: e.target.value })}
                            className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-xs text-white resize-none"
                          />
                        </div>
                      </div>
                    )}

                    {edSubPanel === 'audio' && (
                      <div className="space-y-3">
                        <div className="grid grid-cols-2 gap-2">
                          <label className="py-2.5 px-3 rounded-xl border border-dashed border-zinc-700 hover:border-rose-500/40 text-xs text-zinc-200 flex items-center justify-center gap-1.5 cursor-pointer">
                            <Mic2 className="w-3.5 h-3.5 text-rose-400" /> Voiceover
                            <input type="file" accept="audio/*" onChange={(e) => handleEdAudioUpload(e, 'voiceover')} className="hidden" />
                          </label>
                          <label className="py-2.5 px-3 rounded-xl border border-dashed border-zinc-700 hover:border-rose-500/40 text-xs text-zinc-200 flex items-center justify-center gap-1.5 cursor-pointer">
                            <Music className="w-3.5 h-3.5 text-emerald-400" /> BGM / SFX
                            <input type="file" accept="audio/*" onChange={(e) => handleEdAudioUpload(e, 'bgm')} className="hidden" />
                          </label>
                        </div>

                        {edAudioTracks.length === 0 ? (
                          <p className="text-xs text-zinc-500 text-center py-4">No audio tracks added yet. Upload MP3/WAV voiceover, music, or SFX to sync with video playback.</p>
                        ) : (
                          edAudioTracks.map(tr => (
                            <div key={tr.id} className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 space-y-2">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-medium text-white truncate">{tr.name}</span>
                                <button
                                  onClick={() => setEdAudioTracks(prev => prev.filter(x => x.id !== tr.id))}
                                  className="text-zinc-500 hover:text-rose-400"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                              <div className="flex items-center gap-2 text-[11px] text-zinc-400">
                                <span className="uppercase">{tr.role}</span>
                                <input
                                  type="range"
                                  min={0}
                                  max={1}
                                  step={0.05}
                                  value={tr.volume}
                                  onChange={(e) => setEdAudioTracks(prev => prev.map(x => x.id === tr.id ? { ...x, volume: Number(e.target.value) } : x))}
                                  className="flex-1 accent-rose-500"
                                />
                                <span>{Math.round(tr.volume * 100)}%</span>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    )}

                    {edSubPanel === 'ai' && (
                      <div className="space-y-3">
                        <button
                          onClick={handleEdAiAssist}
                          disabled={edAiLoading}
                          className="w-full py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
                        >
                          {edAiLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
                          Auto-Generate EN/HI Subs & Tips
                        </button>
                        <div className="space-y-2">
                          {edAiTips.map((tip, i) => (
                            <div key={i} className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-zinc-300 flex gap-2">
                              <Sparkles className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
                              <span>{tip}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {edSubPanel === 'export' && (
                      <div className="space-y-3">
                        <div>
                          <label className="text-[11px] text-zinc-400 block mb-1.5">Export Resolution</label>
                          <div className="grid grid-cols-2 gap-2">
                            {['720p', '1080p'].map(res => (
                              <button
                                key={res}
                                onClick={() => setEdResolution(res)}
                                className={"py-2 rounded-xl text-xs font-semibold border " + (
                                  edResolution === res ? 'bg-rose-600/20 border-rose-500/50 text-rose-300' : 'bg-zinc-950 border-zinc-800 text-zinc-400'
                                )}
                              >
                                {res} ({edRatio})
                              </button>
                            ))}
                          </div>
                        </div>

                        <button
                          onClick={handleExportVideo}
                          disabled={edExporting}
                          className="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-bold flex items-center justify-center gap-2 disabled:opacity-60"
                        >
                          {edExporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                          {edExporting ? ("Exporting... " + edExportProgress + "%") : ("Export " + edResolution + " Video (.WEBM)")}
                        </button>
                        <p className="text-[11px] text-zinc-500 leading-relaxed">
                          Exports directly in your browser using Canvas + MediaRecorder. Server-side H.264/MP4 transcoding requires an external FFmpeg cloud worker.
                        </p>

                        {edSavedProjects.length > 0 && (
                          <div className="pt-2 border-t border-zinc-800 space-y-1.5">
                            <p className="text-[11px] font-semibold text-zinc-400">Saved Editor Projects</p>
                            {edSavedProjects.map(p => (
                              <button
                                key={p.id}
                                onClick={() => handleLoadEdProject(p)}
                                className="w-full text-left px-3 py-2 rounded-lg bg-zinc-950 border border-zinc-800 hover:border-rose-500/40 text-xs text-zinc-200 flex items-center justify-between"
                              >
                                <span className="truncate">{p.name}</span>
                                <span className="text-[10px] text-zinc-500">{p.ratio}</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="rounded-2xl bg-[#0e0e14] border border-zinc-800/80 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-rose-400" /> Timeline ({edClips.length} scenes)
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={edTotalDuration}
                    step={0.1}
                    value={Math.min(edTotalDuration, edPlayhead)}
                    onChange={(e) => { setEdPlaying(false); setEdPlayhead(Number(e.target.value)); }}
                    className="w-40 sm:w-64 accent-rose-500"
                    aria-label="Timeline playhead"
                  />
                </div>

                <div className="flex gap-2 overflow-x-auto pb-2">
                  {edClips.map((clip, idx) => {
                    const len = Math.max(0.5, (clip.trimEnd ?? clip.duration) - (clip.trimStart ?? 0));
                    const isSelected = clip.id === edSelectedClip?.id;
                    return (
                      <div
                        key={clip.id}
                        onClick={() => setEdSelectedClipId(clip.id)}
                        className={"min-w-[160px] shrink-0 rounded-xl p-3 border cursor-pointer transition space-y-2 " + (
                          isSelected
                            ? 'bg-rose-950/30 border-rose-500'
                            : 'bg-zinc-950 border-zinc-800 hover:border-zinc-700'
                        )}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[11px] font-semibold text-white truncate">#{idx + 1} {clip.name}</span>
                          <span className="text-[10px] font-mono text-zinc-400">{len.toFixed(1)}s</span>
                        </div>
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-zinc-900 text-zinc-400 uppercase">{clip.transition || 'cut'}</span>
                          <div className="flex items-center gap-1">
                            <button onClick={(e) => { e.stopPropagation(); moveClip(idx, -1); }} className="p-1 rounded bg-zinc-900 hover:bg-zinc-800 text-zinc-400" title="Move left">
                              <ArrowLeft className="w-3 h-3" />
                            </button>
                            <button onClick={(e) => { e.stopPropagation(); moveClip(idx, 1); }} className="p-1 rounded bg-zinc-900 hover:bg-zinc-800 text-zinc-400" title="Move right">
                              <ArrowRight className="w-3 h-3" />
                            </button>
                            <button onClick={(e) => { e.stopPropagation(); deleteClip(clip.id); }} className="p-1 rounded bg-zinc-900 hover:bg-rose-900/50 text-zinc-400 hover:text-rose-300" title="Delete">
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'video' && (
            <div className="space-y-6">
              <div className="rounded-2xl bg-amber-950/20 border border-amber-500/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <p className="text-xs text-amber-200 leading-relaxed">
                    <strong>Honest Status:</strong> Live MP4 video rendering requires connecting an external video API key (Veo, Runway Gen-3, Kling, Pika, or Sora). Right now, Video Studio generates production-ready scene-by-scene video prompts, camera/motion JSON payloads, and storyboard shot lists using Gemini AI.
                  </p>
                </div>
                <StatusBadge status="Pending" />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-5 rounded-2xl bg-[#0e0e14] border border-zinc-800/80 p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="text-lg font-bold text-white flex items-center gap-2">
                        <Video className="w-5 h-5 text-rose-400" /> Video Studio
                      </h2>
                      <p className="text-xs text-zinc-400 mt-0.5">Configure AI video prompts & storyboard payloads.</p>
                    </div>
                    <StatusBadge status="Live" />
                  </div>

                  <div>
                    <label className="text-xs text-zinc-400 font-medium block mb-1.5">Video Concept / Premise</label>
                    <textarea
                      rows={4}
                      value={videoConcept}
                      onChange={(e) => setVideoConcept(e.target.value)}
                      placeholder="Describe the scene sequence you want to turn into video prompts..."
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-rose-500 resize-none"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs text-zinc-400 font-medium block mb-1.5">Target Model Preset</label>
                      <select
                        value={videoModel}
                        onChange={(e) => setVideoModel(e.target.value)}
                        className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-2.5 py-2 text-xs text-white focus:outline-none focus:border-rose-500"
                      >
                        {['Veo', 'Runway Gen-3', 'Kling', 'Pika', 'Sora'].map(m => (
                          <option key={m} value={m}>{m}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-xs text-zinc-400 font-medium block mb-1.5">Duration / Scene</label>
                      <select
                        value={videoDurationPerScene}
                        onChange={(e) => setVideoDurationPerScene(e.target.value)}
                        className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-2.5 py-2 text-xs text-white focus:outline-none focus:border-rose-500"
                      >
                        {['5s', '8s', '10s'].map(d => (
                          <option key={d} value={d}>{d}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="text-xs text-zinc-400 font-medium block mb-1.5">Aspect Ratio</label>
                    <div className="grid grid-cols-2 gap-2">
                      {['16:9', '9:16'].map(ratio => (
                        <button
                          key={ratio}
                          onClick={() => setVideoRatio(ratio)}
                          className={"py-2 px-3 rounded-xl text-xs font-medium border transition " + (
                            videoRatio === ratio
                              ? 'bg-rose-600/20 border-rose-500/50 text-rose-300'
                              : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-zinc-200'
                          )}
                        >
                          {ratio === '16:9' ? '16:9 (YouTube)' : '9:16 (Shorts)'}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs text-zinc-400 font-medium block mb-1.5">Visual Style</label>
                      <select
                        value={videoStyle}
                        onChange={(e) => setVideoStyle(e.target.value)}
                        className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-2.5 py-2 text-xs text-white focus:outline-none focus:border-rose-500"
                      >
                        {['3D Cinematic Horror', 'Photorealistic', 'Anime', 'Documentary'].map(s => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-xs text-zinc-400 font-medium block mb-1.5">Camera Motion</label>
                      <select
                        value={videoCameraMotion}
                        onChange={(e) => setVideoCameraMotion(e.target.value)}
                        className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-2.5 py-2 text-xs text-white focus:outline-none focus:border-rose-500"
                      >
                        {['Slow Push-in', 'Dolly Zoom', 'Handheld', 'Drone Orbit'].map(c => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <button
                    onClick={handleGenerateVideoPrompts}
                    disabled={videoLoading}
                    className="w-full py-3 rounded-xl bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-500 hover:to-red-500 text-white text-sm font-semibold flex items-center justify-center gap-2 transition disabled:opacity-60"
                  >
                    {videoLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Video className="w-4 h-4" />}
                    {videoLoading ? 'Generating Video Prompts...' : 'Generate Video Prompts & Payload'}
                  </button>
                </div>

                <div className="lg:col-span-7 space-y-4">
                  <div className="rounded-2xl bg-[#0e0e14] border border-zinc-800/80 p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800/70 pb-3">
                      <div>
                        <h3 className="text-sm font-bold text-white">Storyboard Shot List ({videoResult.model})</h3>
                        <p className="text-xs text-zinc-400">{videoResult.style} • {videoResult.aspectRatio} • {videoResult.durationPerScene}/scene • {videoResult.cameraMotion}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => {
                            const text = (videoResult.shots || [])
                              .map(s => "Scene " + s.sceneNumber + ": " + s.title + " (" + s.duration + " | " + s.cameraMotion + ")\nPrompt: " + s.prompt + "\nNegative: " + s.negativePrompt)
                              .join('\n\n');
                            copyText(text, 'vid-studio-all');
                          }}
                          className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-white inline-flex items-center gap-1.5"
                        >
                          {copiedId === 'vid-studio-all' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                          Copy All Prompts
                        </button>
                        <button
                          onClick={() => copyText(JSON.stringify(videoResult, null, 2), 'vid-studio-json')}
                          className="px-3 py-1.5 rounded-lg bg-zinc-900 border border-zinc-700 hover:border-rose-500/40 text-xs font-medium text-zinc-200 inline-flex items-center gap-1.5"
                        >
                          {copiedId === 'vid-studio-json' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <FileJson className="w-3.5 h-3.5" />}
                          Copy JSON Payload
                        </button>
                      </div>
                    </div>

                    <div className="space-y-3">
                      {(videoResult.shots || []).map((shot, idx) => (
                        <div key={idx} className="p-4 rounded-xl bg-zinc-950 border border-zinc-800 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="px-2 py-0.5 rounded bg-rose-500/15 text-rose-400 text-[10px] font-bold">
                                SHOT {shot.sceneNumber || idx + 1}
                              </span>
                              <h4 className="text-sm font-semibold text-white">{shot.title}</h4>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="text-[11px] text-zinc-500">{shot.duration} • {shot.cameraMotion}</span>
                              <button
                                onClick={() => copyText(shot.prompt, "vid-shot-" + idx)}
                                className="px-2 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-[11px] text-white inline-flex items-center gap-1"
                              >
                                {copiedId === ("vid-shot-" + idx) ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                                Copy
                              </button>
                            </div>
                          </div>
                          <p className="text-[11px] text-zinc-500">Lighting: <span className="text-zinc-300">{shot.lighting}</span></p>
                          <p className="text-xs text-sky-200 bg-zinc-900/80 border border-zinc-800 rounded-lg p-3 font-mono leading-relaxed">
                            {shot.prompt}
                          </p>
                          {shot.negativePrompt && (
                            <p className="text-[11px] text-zinc-500">
                              <span className="text-rose-400 font-medium">Negative:</span> {shot.negativePrompt}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'voiceover' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-5 rounded-2xl bg-[#0e0e14] border border-zinc-800/80 p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-lg font-bold text-white flex items-center gap-2">
                      <Mic2 className="w-5 h-5 text-rose-400" /> Voiceover Studio
                    </h2>
                    <p className="text-xs text-zinc-400 mt-0.5">Generate paced narration scripts with [PAUSE] & [SFX] cues.</p>
                  </div>
                  <StatusBadge status="Live" />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs text-zinc-400 font-medium block mb-1.5">Language</label>
                    <select
                      value={voLang}
                      onChange={(e) => setVoLang(e.target.value)}
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-rose-500"
                    >
                      {['English', 'Hindi', 'Hinglish', 'Spanish'].map(l => (
                        <option key={l} value={l}>{l}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-xs text-zinc-400 font-medium block mb-1.5">Tone / Pacing</label>
                    <select
                      value={voTone}
                      onChange={(e) => setVoTone(e.target.value)}
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-rose-500"
                    >
                      {['Horror', 'Dramatic', 'Suspense', 'Storytelling'].map(t => (
                        <option key={t} value={t}>{t}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="text-xs text-zinc-400 font-medium block mb-1.5">Paste Premise or Script</label>
                  <textarea
                    rows={6}
                    value={voInput}
                    onChange={(e) => setVoInput(e.target.value)}
                    placeholder="Paste your story premise or draft narration script here..."
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-rose-500 resize-none"
                  />
                </div>

                <button
                  onClick={handleGenerateVoiceover}
                  disabled={voLoading}
                  className="w-full py-3 rounded-xl bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-500 hover:to-red-500 text-white text-sm font-semibold flex items-center justify-center gap-2 transition disabled:opacity-60"
                >
                  {voLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Mic2 className="w-4 h-4" />}
                  {voLoading ? 'Generating Script...' : 'Generate Voiceover Script'}
                </button>
              </div>

              <div className="lg:col-span-7 rounded-2xl bg-[#0e0e14] border border-zinc-800/80 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-zinc-800/70">
                  <div>
                    <h3 className="text-sm font-bold text-white">Formatted Voiceover Output</h3>
                    <p className="text-xs text-zinc-400">{voResult.language || voLang} • {voResult.tone || voTone}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={handleGenerateElevenLabsAudio}
                      disabled={voAudioLoading}
                      className="px-3 py-1.5 rounded-lg bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition disabled:opacity-60"
                    >
                      {voAudioLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                      {voAudioLoading ? 'Generating MP3...' : 'Generate MP3 (ElevenLabs)'}
                    </button>
                    <button
                      onClick={handlePlayVoiceover}
                      className={"px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition " + (
                        voSpeaking
                          ? 'bg-rose-600 hover:bg-rose-500 text-white'
                          : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                      )}
                    >
                      {voSpeaking ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                      {voSpeaking ? 'Stop Audio' : 'Play Voiceover'}
                    </button>
                    <button
                      onClick={() => copyText(voResult.script || '', 'standalone-vo')}
                      className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-white inline-flex items-center gap-1.5"
                    >
                      {copiedId === 'standalone-vo' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedId === 'standalone-vo' ? 'Copied!' : 'Copy Script'}
                    </button>
                  </div>
                </div>

                {voAudioUrl && (
                  <div className="p-3.5 rounded-xl bg-violet-950/20 border border-violet-500/30 flex flex-col sm:flex-row sm:items-center gap-3">
                    <audio controls src={voAudioUrl} className="w-full h-9" />
                    <a
                      href={voAudioUrl}
                      download={"storyforge-voiceover-" + Date.now() + ".mp3"}
                      className="px-3 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0"
                    >
                      <Download className="w-3.5 h-3.5" /> Download .MP3
                    </a>
                  </div>
                )}

                {voResult.pacingNotes && (
                  <div className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-zinc-400">
                    <span className="text-rose-400 font-semibold">Pacing Notes:</span> {voResult.pacingNotes}
                  </div>
                )}

                <div className="p-4 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-zinc-200 whitespace-pre-line leading-relaxed max-h-[380px] overflow-y-auto">
                  {voResult.script}
                </div>

                <p className="text-[11px] text-amber-400/90 flex items-center gap-1.5">
                  <Info className="w-3.5 h-3.5" /> {elevenLabsKey.trim() ? 'ElevenLabs MP3 generation is LIVE. Click "Generate MP3 (ElevenLabs)" for studio audio.' : 'Add your ElevenLabs API key in Settings to unlock real Neural MP3 export.'}
                </p>
              </div>
            </div>
          )}

          {activeTab === 'thumbnail' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-5 rounded-2xl bg-[#0e0e14] border border-zinc-800/80 p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-lg font-bold text-white flex items-center gap-2">
                      <ImageIcon className="w-5 h-5 text-rose-400" /> Thumbnail Studio
                    </h2>
                    <p className="text-xs text-zinc-400 mt-0.5">Generate high-CTR YouTube thumbnail prompts & text overlays.</p>
                  </div>
                  <StatusBadge status="Live" />
                </div>

                <div>
                  <label className="text-xs text-zinc-400 font-medium block mb-1.5">Video Concept / Title</label>
                  <textarea
                    rows={4}
                    value={thumbTopic}
                    onChange={(e) => setThumbTopic(e.target.value)}
                    placeholder="e.g. Abandoned Village Taxi Ghost at 2 AM"
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-rose-500 resize-none"
                  />
                </div>

                <div>
                  <label className="text-xs text-zinc-400 font-medium block mb-1.5">Visual Style</label>
                  <select
                    value={thumbStyle}
                    onChange={(e) => setThumbStyle(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-rose-500"
                  >
                    {['3D Horror', 'Photorealistic', 'Anime', 'Minimalist', 'Documentary'].map(s => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-xs text-zinc-400 font-medium block mb-1.5">Aspect Ratio</label>
                  <div className="grid grid-cols-2 gap-2">
                    {['16:9', '9:16'].map(ratio => (
                      <button
                        key={ratio}
                        onClick={() => setThumbRatio(ratio)}
                        className={"py-2 px-3 rounded-xl text-xs font-medium border transition " + (
                          thumbRatio === ratio
                            ? 'bg-rose-600/20 border-rose-500/50 text-rose-300'
                            : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-zinc-200'
                        )}
                      >
                        {ratio === '16:9' ? '16:9 (YouTube)' : '9:16 (Shorts/Reels)'}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  onClick={handleGenerateThumbnail}
                  disabled={thumbLoading}
                  className="w-full py-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-sm font-semibold flex items-center justify-center gap-2 transition disabled:opacity-60"
                >
                  {thumbLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImageIcon className="w-4 h-4" />}
                  {thumbLoading ? 'Crafting Prompt...' : 'Generate Thumbnail Prompt'}
                </button>
              </div>

              <div className="lg:col-span-7 rounded-2xl bg-[#0e0e14] border border-zinc-800/80 p-5 space-y-5">
                <div className="p-4 rounded-xl bg-zinc-950 border border-zinc-800 space-y-1.5">
                  <span className="text-[10px] uppercase tracking-wider text-zinc-500 font-semibold">Visual Concept</span>
                  <p className="text-sm text-zinc-200">{thumbResult.concept}</p>
                </div>

                <div className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Text Overlay Ideas</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {(thumbResult.textOverlays || []).map((txt, i) => (
                      <button
                        key={i}
                        onClick={() => copyText(txt, "thumb-ov-" + i)}
                        className="p-3 rounded-xl bg-zinc-900 border border-zinc-800 hover:border-rose-500/40 text-center transition"
                      >
                        <p className="text-sm font-extrabold text-rose-400 tracking-tight">{txt}</p>
                        <span className="text-[10px] text-zinc-500">{copiedId === ("thumb-ov-" + i) ? 'Copied!' : 'Tap to copy'}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-zinc-900/90 border border-zinc-800 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase text-emerald-400">AI Image Prompt ({thumbStyle} • {thumbRatio})</span>
                    <button
                      onClick={() => copyText(thumbResult.prompt || '', 'standalone-thumb')}
                      className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs text-white inline-flex items-center gap-1.5"
                    >
                      {copiedId === 'standalone-thumb' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedId === 'standalone-thumb' ? 'Copied!' : 'Copy Prompt'}
                    </button>
                  </div>
                  <p className="text-xs text-zinc-200 leading-relaxed font-mono bg-zinc-950 p-3 rounded-lg border border-zinc-800">
                    {thumbResult.prompt}
                  </p>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'settings' && (
            <div className="max-w-2xl space-y-5">
              <div className="rounded-2xl bg-[#0e0e14] border border-zinc-800/80 p-6 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-bold text-white">Gemini API Key (Optional)</h2>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      Paste your own key to run live AI story, scene, voiceover, SEO & video prompt generation right here.
                    </p>
                  </div>
                  <StatusBadge status={customApiKey.trim() ? 'Live' : 'Pending'} />
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <div className="relative flex-1">
                    <input
                      type={showApiKey ? 'text' : 'password'}
                      value={customApiKey}
                      onChange={(e) => setCustomApiKey(e.target.value)}
                      placeholder="AIzaSy..."
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm text-white font-mono focus:outline-none focus:border-rose-500 pr-16"
                    />
                    <button
                      type="button"
                      onClick={() => setShowApiKey(v => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-zinc-400 hover:text-white"
                    >
                      {showApiKey ? 'Hide' : 'Show'}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={handleSaveApiKey}
                    className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold shrink-0"
                  >
                    Save Key
                  </button>
                  <button
                    type="button"
                    onClick={handleTestApiKey}
                    disabled={testingKey}
                    className="px-4 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-100 text-xs font-semibold shrink-0 disabled:opacity-60"
                  >
                    {testingKey ? 'Testing...' : 'Test Key'}
                  </button>
                </div>
              </div>

              <div className="rounded-2xl bg-[#0e0e14] border border-zinc-800/80 p-6 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-bold text-white">ElevenLabs API Key (Voiceover MP3)</h2>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      Paste your ElevenLabs key to generate & download realistic studio MP3 voiceovers.
                    </p>
                  </div>
                  <StatusBadge status={elevenLabsKey.trim() ? 'Live' : 'Pending'} />
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <div className="relative flex-1">
                    <input
                      type={showElevenLabsKey ? 'text' : 'password'}
                      value={elevenLabsKey}
                      onChange={(e) => setElevenLabsKey(e.target.value)}
                      placeholder="sk_..."
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm text-white font-mono focus:outline-none focus:border-rose-500 pr-16"
                    />
                    <button
                      type="button"
                      onClick={() => setShowElevenLabsKey(v => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-zinc-400 hover:text-white"
                    >
                      {showElevenLabsKey ? 'Hide' : 'Show'}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={handleSaveElevenLabsKey}
                    className="px-4 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold shrink-0"
                  >
                    Save ElevenLabs Key
                  </button>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {mobileMenuOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-sm"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-72 max-w-[82vw] h-full bg-[#0b0b0f] border-r border-zinc-800 flex flex-col z-10 shadow-2xl">
            <div className="h-16 px-4 flex items-center justify-between border-b border-zinc-800/80">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-rose-600 to-red-800 flex items-center justify-center">
                  <Film className="w-4 h-4 text-white" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-white">StoryForge Studio</h2>
                  <p className="text-[10px] text-zinc-400">All Tools & Settings</p>
                </div>
              </div>
              <button
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800"
                aria-label="Close menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 border-b border-zinc-800/60">
              <label className="text-[10px] uppercase tracking-wider text-zinc-500 font-semibold px-1 mb-1.5 block">
                Active Channel
              </label>
              <select
                value={activeChannelId}
                onChange={(e) => setActiveChannelId(e.target.value)}
                className="w-full bg-zinc-900 border border-zinc-700/70 rounded-lg px-2.5 py-2 text-xs text-zinc-100 focus:outline-none focus:border-rose-500"
              >
                {channels.map(ch => (
                  <option key={ch.id} value={ch.id}>{ch.name} ({ch.niche})</option>
                ))}
              </select>
            </div>

            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {navItems.map(item => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => { setActiveTab(item.id); setMobileMenuOpen(false); }}
                    className={"w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition " + (
                      active
                        ? 'bg-rose-600/15 text-rose-400 border border-rose-500/30'
                        : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900 border border-transparent'
                    )}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </nav>

            <div className="p-3 border-t border-zinc-800/70">
              <div className="bg-zinc-900/80 border border-zinc-800 rounded-xl p-3 flex items-center justify-between text-xs">
                <span className="text-zinc-400 flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 text-rose-400" /> AI Credits
                </span>
                <span className="font-semibold text-white">{remainingCredits} / {profile.creditsLimit}</span>
              </div>
            </div>
          </aside>
        </div>
      )}

      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 h-16 bg-[#0b0b0f]/95 backdrop-blur-md border-t border-zinc-800 grid grid-cols-4 px-2 gap-1">
        {[
          { id: 'dashboard', label: 'Home', icon: LayoutDashboard },
          { id: 'studio', label: 'Studio', icon: Sparkles },
          { id: 'editor', label: 'Editor', icon: Scissors },
          { id: 'more', label: 'More', icon: Menu, action: () => setMobileMenuOpen(true) }
        ].map(item => {
          const Icon = item.icon;
          const active = item.id !== 'more' && activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => (item.action ? item.action() : setActiveTab(item.id))}
              className={"flex flex-col items-center justify-center gap-1 py-1.5 px-2 rounded-lg text-[11px] font-medium transition " + (
                active ? 'text-rose-400 bg-rose-500/10' : 'text-zinc-400 hover:text-zinc-200'
              )}
            >
              <Icon className="w-4 h-4" />
              <span className="whitespace-nowrap">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {authModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#0e0e14] border border-zinc-800 p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-white">
                {authMode === 'login' ? 'Sign in to StoryForge' : 'Create Creator Account'}
              </h3>
              <button onClick={() => setAuthModalOpen(false)} className="text-zinc-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            {authError && (
              <div className="p-3 rounded-xl bg-rose-950/50 border border-rose-500/40 text-xs text-rose-200">
                {authError}
              </div>
            )}

            <form onSubmit={handleAuthSubmit} className="space-y-4">
              <div>
                <label className="text-xs text-zinc-400 block mb-1">Email</label>
                <input
                  type="email"
                  required
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-rose-500"
                  placeholder="you@studio.com"
                />
              </div>
              <div>
                <label className="text-xs text-zinc-400 block mb-1">Password</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-rose-500"
                  placeholder="••••••••"
                />
              </div>
              <button
                type="submit"
                disabled={authLoading}
                className="w-full py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-sm font-semibold transition flex items-center justify-center gap-2"
              >
                {authLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                {authMode === 'login' ? 'Sign In' : 'Create Account'}
              </button>
            </form>

            <div className="text-center text-xs text-zinc-400">
              {authMode === 'login' ? "Don't have an account? " : 'Already have an account? '}
              <button
                onClick={() => { setAuthMode(authMode === 'login' ? 'signup' : 'login'); setAuthError(''); }}
                className="text-rose-400 font-semibold hover:underline"
              >
                {authMode === 'login' ? 'Sign up' : 'Log in'}
              </button>
            </div>
          </div>
        </div>
      )}

      {channelModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#0e0e14] border border-zinc-800 p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">{editingChannel ? 'Edit Channel' : 'Add YouTube Channel'}</h3>
              <button onClick={() => setChannelModalOpen(false)} className="text-zinc-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveChannel} className="space-y-3.5">
              <div>
                <label className="text-xs text-zinc-400 block mb-1">Channel Name</label>
                <input
                  required
                  value={chForm.name}
                  onChange={(e) => setChForm({ ...chForm, name: e.target.value })}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-rose-500"
                  placeholder="e.g. Dark Chronicles"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-zinc-400 block mb-1">Niche / Lane</label>
                  <select
                    value={chForm.niche}
                    onChange={(e) => setChForm({ ...chForm, niche: e.target.value })}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-2.5 py-2 text-xs text-white"
                  >
                    {NICHES.map(n => <option key={n} value={n}>{n}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-xs text-zinc-400 block mb-1">Default Language</label>
                  <select
                    value={chForm.language}
                    onChange={(e) => setChForm({ ...chForm, language: e.target.value })}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-2.5 py-2 text-xs text-white"
                  >
                    {LANGUAGES.map(l => <option key={l.code} value={l.label}>{l.label}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="text-xs text-zinc-400 block mb-1">YouTube Handle</label>
                <input
                  value={chForm.handle}
                  onChange={(e) => setChForm({ ...chForm, handle: e.target.value })}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-sm text-white"
                  placeholder="@YourChannel"
                />
              </div>
              <div>
                <label className="text-xs text-zinc-400 block mb-1">Description</label>
                <textarea
                  rows={2}
                  value={chForm.description}
                  onChange={(e) => setChForm({ ...chForm, description: e.target.value })}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-sm text-white resize-none"
                  placeholder="Short channel focus..."
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setChannelModalOpen(false)} className="px-4 py-2 rounded-lg bg-zinc-900 text-zinc-300 text-xs">Cancel</button>
                <button type="submit" className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold">Save Channel</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
export default App;
