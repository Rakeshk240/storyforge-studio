```react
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
  let apiKey = (overrideKey || '').trim(); // Prefer live React state key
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
    
        continue; // Try next compatible model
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
    title: `${niche} Story: ${premise.slice(0, 42)}${premise.length > 42 ? '...' : ''}`,
    hook: `At 2:00 AM, one choice turned "${premise.slice(0, 60)}" into a nightmare nobody expected.`,
    story: `In a quiet corner where fog swallowed the streetlights, the premise unfolded: ${premise}\n\nThe atmosphere grew heavy and ${tone.toLowerCase()}. Every clue pointed toward an impossible truth—something left behind years ago had just woken up.\n\nAs the clock ticked past midnight, the protagonist realized the warning signs were never meant for strangers. They were meant for him.\n\n[Fallback Demo Package: Connect/retry Gemini API for full bespoke generation.]`,
    duration,
    scenes: [
      {
        sceneNumber: 1,
        title: 'The Establishing Shot',
        narration: `It started with a silence that felt too heavy. ${premise.slice(0, 75)}`,
        cameraAngle: 'Wide slow drone push-in, 24mm lens',
        lighting: 'Cold moonlight blue with flickering amber streetlight',
        imagePrompt: `Cinematic 3D render, ultra-detailed ${niche.toLowerCase()} scene, moody fog, rain-slicked road, dramatic rim lighting, 8k, Unreal Engine 5 style, 16:9 aspect ratio`,
        videoPrompt: 'Slow dolly forward through thick mist, subtle rain particles drifting across lens, eerie shadows moving in background, 24fps film grain'
      },
      {
        sceneNumber: 2,
        title: 'The First Sign',
        narration: 'When he looked closer, nothing matched what the screen had shown him.',
        cameraAngle: 'Over-the-shoulder medium close-up, shallow depth of field',
        lighting: 'Low-key dashboard green glow reflecting off skin',
        imagePrompt: `Close-up cinematic 3D still, protagonist looking startled in mirror, dark ${niche.toLowerCase()} atmosphere, moody reflections, dramatic chiaroscuro, 16:9`,
        videoPrompt: 'Subtle handheld shake, rack focus from foreground face to empty reflection behind, faint flickering light'
      },
      {
        sceneNumber: 3,
        title: 'The Twist Reveal',
        narration: 'And that was the moment he understood he had never been the one in control.',
        cameraAngle: 'Low-angle Dutch tilt pull-back',
        lighting: 'Stark overhead beam cutting through darkness',
        imagePrompt: `Dramatic twist reveal shot, eerie cinematic ${niche.toLowerCase()} ending frame, stark contrast, volumetric fog, hyper-realistic 3D CGI, 16:9`,
        videoPrompt: 'Fast push-out revealing empty surroundings, light cuts to silhouette, slow fade to black'
      }
    ],
    voiceover: {
      language,
      pacingNotes: `Read at a measured, ${tone.toLowerCase()} pace. Leave a 1.5-second pause before Scene 3 reveal.`,
      script: `[00:00 - HOOK] ${premise.slice(0, 80)}...\n\n[00:10 - BUILD] Every streetlamp died one by one. The air turned cold.\n\n[00:45 - TWIST] When the truth finally appeared in the glass, it was already too late.`
    },
    seo: {
      titles: [
        `Don't Watch This at 2 AM: ${premise.slice(0, 35)}`,
        `The Unexplained ${niche} Story Nobody Talks About`,
        `${premise.slice(0, 40)} | 3D Cinematic ${niche}`
      ],
      description: `A cinematic ${niche.toLowerCase()} story crafted inside StoryForge Studio.\n\nPremise: ${premise}\n\nSubscribe for more weekly stories in ${language}.`,
      tags: [niche.toLowerCase(), '3d story', 'cinematic horror', 'youtube storytelling', 'short film', 'storyforge studio'],
      hashtags: [`#${niche.replace(/\s+/g, '')}`, '#Storytelling', '#Cinematic3D', '#YouTubeCreator'],
      keywords: [
        { keyword: `${niche.toLowerCase()} story 3d`, competition: 'Medium', intent: 'Discovery' },
        { keyword: `cinematic ${niche.toLowerCase()} script`, competition: 'Low', intent: 'Creator' },
        { keyword: 'late night mystery story', competition: 'High', intent: 'Trending' }
      ]
    },
    thumbnail: {
      concept: 'High-contrast split focus: terrified face on left, eerie empty reflection on right.',
      textOverlay: 'NOBODY WAS THERE',
      composition: 'Rule of thirds, bold white/crimson sans-serif text top-right, dark vignette edges.',
      imagePrompt: `YouTube thumbnail style, ultra-sharp 3D cinematic ${niche.toLowerCase()} close-up, glowing red accent lighting, dramatic contrast, horrified expression, clean space on right for bold text, 16:9`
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
  const [authMode, setAuthMode] = useState('login'); // 'login' | 'signup'
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  // Navigation & UI State
  const [activeTab, setActiveTab] = useState('dashboard'); // dashboard | studio | channels | projects | seo | pricing | admin | settings
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toast, setToast] = useState(null);
  const [copiedId, setCopiedId] = useState(null);
  const [billingCycle, setBillingCycle] = useState('monthly'); // monthly | yearly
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
        setUser({ uid: `local_${Date.now()}`, email: authEmail, isAnonymous: false });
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
        `Create a high-CTR YouTube thumbnail prompt for "${thumbTopic}".\nStyle: ${thumbStyle}\nAspect Ratio: ${thumbRatio}`,
        'You are a YouTube thumbnail strategist. Return strictly valid JSON with concept, 3 short textOverlays, and a detailed image prompt.',
        schema,
        customApiKey
      );
      setThumbResult(res);
      showToast('Thumbnail prompt generated!');
    } catch {
      setThumbResult({
        concept: `High-contrast dramatic focal point for "${thumbTopic}" in ${thumbStyle} style.`,
        textOverlays: ['DON’T LOOK', '2:00 AM', 'TRUE STORY'],
        prompt: `${thumbStyle} YouTube thumbnail for "${thumbTopic}", dramatic rim lighting, expressive close-up, high contrast, clean space for bold text --ar ${thumbRatio} --v 6.0`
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
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${keyToTest}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contents: [{ parts: [{ text: 'Reply with OK' }] }] })
        }
      );
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        const msg = errData?.error?.message || `HTTP ${res.status}`;
        showToast(`Key test failed: ${msg}`, 'error');
        return;
      }
      showToast('Key working! Live Gemini AI is connected.', 'success');
    } catch (err) {
      showToast(`Network/Preview error: ${err?.message || 'Blocked'}`, 'error');
    } finally {
      setTestingKey(false);
    }
  };

  // Story Engine state
  const [studioSubTab, setStudioSubTab] = useState('story');
  const [premise, setPremise] = useState('At 2 AM, a taxi driver picks up a passenger from an abandoned village.');
  const [storyNiche, setStoryNiche] = useState('Horror');
  const [storyTone, setStoryTone] = u
