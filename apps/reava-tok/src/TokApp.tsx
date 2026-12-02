import React, { useEffect, useRef, useState } from 'react';
import {
  Heart, MessageCircle, Bookmark, Share2, Volume2, VolumeX, Play, Pause, PlusSquare,
  Music2, Search, UserPlus, Check, X, Send, Upload, Video, StopCircle, Compass, Flame, Users
} from 'lucide-react';
import { ReavaLogo, ReavaErrorBoundary, dbGet, dbSet } from '@reava/core';

interface TokComment {
  id: string;
  author: string;
  text: string;
  time: string;
}

interface TokPost {
  id: string;
  creator: string;
  handle: string;
  avatarBg: string;
  caption: string;
  hashtags: string[];
  sound: string;
  videoUrl?: string;
  blobKey?: string;
  gradientBg: string;
  likes: number;
  liked?: boolean;
  saved?: boolean;
  following?: boolean;
  comments: TokComment[];
}

const DEFAULT_POSTS: TokPost[] = [
  {
    id: 'tok-1',
    creator: 'REava Studio',
    handle: '@reava.official',
    avatarBg: 'from-indigo-500 to-cyan-400',
    caption: 'Présentation de la suite REava : bureautique, prise de notes, visioconférence et pitch investisseurs.',
    hashtags: ['#REava', '#Productivité', '#Tech', '#Startup'],
    sound: 'Son original : REava Studio',
    videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4',
    gradientBg: 'from-indigo-950 via-slate-900 to-cyan-950',
    likes: 12480,
    following: true,
    comments: [
      { id: 'c1', author: '@amina_dev', text: 'Très pratique de tout regrouper dans le même espace de travail.', time: '2m' },
      { id: 'c2', author: '@kevin_vc', text: 'Le module Pitch répond à un vrai besoin pour les fondateurs.', time: '8m' },
    ],
  },
  {
    id: 'tok-2',
    creator: 'Lina Founder',
    handle: '@lina.builds',
    avatarBg: 'from-rose-500 to-orange-400',
    caption: 'Préparer 30 questions investisseurs en 15 minutes avant un comité Seed.',
    hashtags: ['#Pitch', '#VC', '#LevéeDeFonds', '#Startup'],
    sound: 'Focus Beat : Founder Mode',
    videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4',
    gradientBg: 'from-rose-950 via-purple-950 to-slate-950',
    likes: 8940,
    following: false,
    comments: [
      { id: 'c3', author: '@thomas_saas', text: 'Le chronomètre 45s pour les Q&A aide à rester concis.', time: '14m' },
    ],
  },
  {
    id: 'tok-3',
    creator: 'Marc Tech',
    handle: '@marc.ai',
    avatarBg: 'from-emerald-500 to-teal-400',
    caption: 'Appel vidéo WebRTC avec transcription continue et synthèse structurée en fin de réunion.',
    hashtags: ['#Tech', '#WebRTC', '#Productivité'],
    sound: 'Deep Work Mix',
    videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerJoyrides.mp4',
    gradientBg: 'from-emerald-950 via-slate-900 to-teal-950',
    likes: 19320,
    following: true,
    comments: [
      { id: 'c4', author: '@sarah_pm', text: 'Gain de temps net sur les comptes-rendus hebdomadaires.', time: '1h' },
    ],
  },
];

function TokCard({
  post,
  muted,
  onToggleMute,
  onLike,
  onSave,
  onFollow,
  onOpenComments,
  onShare,
}: {
  post: TokPost;
  muted: boolean;
  onToggleMute: () => void;
  onLike: () => void;
  onSave: () => void;
  onFollow: () => void;
  onOpenComments: () => void;
  onShare: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState(false);
  const [heartBurst, setHeartBurst] = useState(false);
  const [resolvedUrl, setResolvedUrl] = useState<string | undefined>(post.videoUrl);
  const [videoError, setVideoError] = useState(false);
  const lastTapRef = useRef<number>(0);

  useEffect(() => {
    let revokedUrl: string | null = null;
    if (post.blobKey) {
      (async () => {
        const blob = await dbGet<Blob>('videos', post.blobKey!);
        if (blob) {
          revokedUrl = URL.createObjectURL(blob);
          setResolvedUrl(revokedUrl);
        }
      })();
    } else {
      setResolvedUrl(post.videoUrl);
    }
    return () => {
      if (revokedUrl) URL.revokeObjectURL(revokedUrl);
    };
  }, [post.blobKey, post.videoUrl]);

  useEffect(() => {
    const el = containerRef.current;
    const vid = videoRef.current;
    if (!el || !vid) return;

    const obs = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.75) {
            vid.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
          } else {
            vid.pause();
            setPlaying(false);
          }
        }
      },
      { threshold: [0.75] }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [resolvedUrl]);

  const handleTap = () => {
    const now = Date.now();
    if (now - lastTapRef.current < 260) {
      if (!post.liked) onLike();
      setHeartBurst(true);
      setTimeout(() => setHeartBurst(false), 700);
    } else {
      const vid = videoRef.current;
      if (vid) {
        if (vid.paused) {
          vid.play().then(() => setPlaying(true)).catch(() => {});
        } else {
          vid.pause();
          setPlaying(false);
        }
      }
    }
    lastTapRef.current = now;
  };

  return (
    <div
      ref={containerRef}
      className="relative h-full w-full snap-start shrink-0 flex items-center justify-center bg-black overflow-hidden"
    >
      {/* 9:16 Stage */}
      <div
        onClick={handleTap}
        className={`relative h-full w-full max-w-[460px] bg-gradient-to-br ${post.gradientBg} overflow-hidden cursor-pointer select-none sm:rounded-2xl sm:my-2 sm:h-[calc(100%-16px)] shadow-2xl`}
      >
        {resolvedUrl && !videoError ? (
          <video
            ref={videoRef}
            src={resolvedUrl}
            muted={muted}
            loop
            playsInline
            preload="metadata"
            onError={() => setVideoError(true)}
            className="w-full h-full object-cover will-change-transform"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center">
            <div className="w-24 h-24 rounded-full bg-white/10 backdrop-blur-md flex items-center justify-center animate-pulse mb-4">
              <Play className="w-10 h-10 text-white" />
            </div>
            <p className="text-lg font-extrabold text-white">{post.creator}</p>
            <p className="text-sm text-white/75 mt-2">{post.caption}</p>
          </div>
        )}

        {/* Gradient vignette */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-black/30" />

        {/* Pause / Heart burst indicators */}
        {!playing && !videoError && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="p-4 rounded-full bg-black/50 backdrop-blur-sm">
              <Play className="w-10 h-10 text-white fill-white" />
            </div>
          </div>
        )}
        {heartBurst && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center animate-ping">
            <Heart className="w-24 h-24 text-rose-500 fill-rose-500" />
          </div>
        )}

        {/* Mute Button */}
        <button
          onClick={(e) => {
            e.stopPropagation();
            onToggleMute();
          }}
          className="absolute top-4 right-4 p-2 rounded-full bg-black/50 backdrop-blur-md text-white hover:bg-black/70"
        >
          {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>

        {/* Right Action Rail */}
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute right-3 bottom-20 flex flex-col items-center gap-4 text-white"
        >
          <div className="relative">
            <div className={`w-11 h-11 rounded-full bg-gradient-to-br ${post.avatarBg} border-2 border-white flex items-center justify-center font-extrabold text-sm`}>
              {post.creator.slice(0, 2).toUpperCase()}
            </div>
            <button
              onClick={onFollow}
              className={`absolute -bottom-2 left-1/2 -translate-x-1/2 w-5 h-5 rounded-full flex items-center justify-center ${
                post.following ? 'bg-emerald-500' : 'bg-rose-500'
              }`}
            >
              {post.following ? <Check className="w-3 h-3 text-white" /> : <UserPlus className="w-3 h-3 text-white" />}
            </button>
          </div>

          <button onClick={onLike} className="flex flex-col items-center gap-0.5">
            <div className="p-2.5 rounded-full bg-black/40 backdrop-blur-sm hover:scale-110 transition">
              <Heart className={`w-6 h-6 ${post.liked ? 'text-rose-500 fill-rose-500' : 'text-white'}`} />
            </div>
            <span className="text-[11px] font-bold">{post.likes.toLocaleString('fr-FR')}</span>
          </button>

          <button onClick={onOpenComments} className="flex flex-col items-center gap-0.5">
            <div className="p-2.5 rounded-full bg-black/40 backdrop-blur-sm hover:scale-110 transition">
              <MessageCircle className="w-6 h-6 text-white" />
            </div>
            <span className="text-[11px] font-bold">{post.comments.length}</span>
          </button>

          <button onClick={onSave} className="flex flex-col items-center gap-0.5">
            <div className="p-2.5 rounded-full bg-black/40 backdrop-blur-sm hover:scale-110 transition">
              <Bookmark className={`w-6 h-6 ${post.saved ? 'text-amber-400 fill-amber-400' : 'text-white'}`} />
            </div>
            <span className="text-[11px] font-bold">Favori</span>
          </button>

          <button onClick={onShare} className="flex flex-col items-center gap-0.5">
            <div className="p-2.5 rounded-full bg-black/40 backdrop-blur-sm hover:scale-110 transition">
              <Share2 className="w-6 h-6 text-white" />
            </div>
            <span className="text-[11px] font-bold">Partager</span>
          </button>

          <div className="w-10 h-10 rounded-full bg-slate-900 border-4 border-slate-700 flex items-center justify-center animate-spin" style={{ animationDuration: '6s' }}>
            <Music2 className="w-4 h-4 text-cyan-400" />
          </div>
        </div>

        {/* Bottom Caption */}
        <div onClick={(e) => e.stopPropagation()} className="absolute left-4 right-20 bottom-5 text-white space-y-1.5">
          <div className="flex items-center gap-2">
            <span className="font-extrabold text-sm">{post.handle}</span>
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-white/15 backdrop-blur-sm">{post.creator}</span>
          </div>
          <p className="text-xs leading-relaxed text-white/95">{post.caption}</p>
          <div className="flex flex-wrap gap-1.5">
            {post.hashtags.map((h) => (
              <span key={h} className="text-xs font-bold text-cyan-300">{h}</span>
            ))}
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-white/80 pt-1">
            <Music2 className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{post.sound}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function TokApp({ embedded = false }: { embedded?: boolean }) {
  const [posts, setPosts] = useState<TokPost[]>(DEFAULT_POSTS);
  const [feedTab, setFeedTab] = useState<'foryou' | 'following' | 'explore'>('foryou');
  const [muted, setMuted] = useState(true);
  const [search, setSearch] = useState('');
  const [commentsPostId, setCommentsPostId] = useState<string | null>(null);
  const [newComment, setNewComment] = useState('');
  const [studioOpen, setStudioOpen] = useState(false);
  const [toast, setToast] = useState('');

  // Create Studio state
  const [caption, setCaption] = useState('');
  const [hashtagsText, setHashtagsText] = useState('#REavaTok #Création');
  const [pendingBlob, setPendingBlob] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const camVideoRef = useRef<HTMLVideoElement>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    (async () => {
      const saved = await dbGet<TokPost[]>('videos', 'tok_posts_meta');
      if (saved?.length) setPosts(saved);
    })();
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, []);

  const persistPosts = (next: TokPost[]) => {
    setPosts(next);
    void dbSet('videos', 'tok_posts_meta', next);
  };

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2000);
  };

  const visiblePosts = posts
    .filter((p) => (feedTab === 'following' ? p.following : true))
    .filter((p) =>
      search.trim()
        ? `${p.creator} ${p.handle} ${p.caption} ${p.hashtags.join(' ')}`.toLowerCase().includes(search.toLowerCase())
        : true
    );

  const activeCommentsPost = posts.find((p) => p.id === commentsPostId) || null;

  const startWebcamRecord = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      streamRef.current = stream;
      if (camVideoRef.current) camVideoRef.current.srcObject = stream;

      const candidates = ['video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'];
      const mimeType = candidates.find((c) => MediaRecorder.isTypeSupported(c)) || '';
      const rec = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      chunksRef.current = [];
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      rec.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: mimeType || 'video/webm' });
        setPendingBlob(blob);
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        setPreviewUrl(URL.createObjectURL(blob));
        stream.getTracks().forEach((t) => t.stop());
      };
      rec.start();
      recorderRef.current = rec;
      setRecording(true);
    } catch {
      alert('Caméra ou microphone indisponible — importez un fichier vidéo à la place.');
    }
  };

  const stopWebcamRecord = () => {
    recorderRef.current?.stop();
    setRecording(false);
  };

  const publishVideo = async () => {
    if (!pendingBlob) return;
    const blobKey = `vid-${Date.now()}`;
    await dbSet('videos', blobKey, pendingBlob);
    const newPost: TokPost = {
      id: `tok-${Date.now()}`,
      creator: 'Vous',
      handle: '@createur.reava',
      avatarBg: 'from-fuchsia-500 to-indigo-500',
      caption: caption.trim() || 'Nouvelle vidéo publiée sur REavaTok !',
      hashtags: hashtagsText.split(/\s+/).filter((h) => h.startsWith('#')),
      sound: 'Son original — @createur.reava',
      blobKey,
      gradientBg: 'from-fuchsia-950 via-slate-900 to-indigo-950',
      likes: 1,
      liked: true,
      following: true,
      comments: [],
    };
    persistPosts([newPost, ...posts]);
    setStudioOpen(false);
    setPendingBlob(null);
    setCaption('');
    showToast('Vidéo publiée sur REavaTok !');
  };

  return (
    <div className="flex h-full w-full bg-black text-white overflow-hidden">
      {/* Left Navigation Sidebar (Desktop) */}
      <aside className="hidden md:flex w-60 flex-col border-r border-slate-800/80 bg-slate-950 p-4 justify-between">
        <div className="space-y-5">
          {!embedded && <ReavaLogo size={28} subtitle="Tok" />}
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher #tags..."
              className="w-full pl-8 pr-3 py-2 text-xs rounded-xl bg-slate-900 border border-slate-800 text-white outline-none focus:border-cyan-500"
            />
          </div>
          <nav className="space-y-1">
            {[
              { id: 'foryou', label: 'Pour toi', icon: <Flame className="w-4 h-4" /> },
              { id: 'following', label: 'Abonnements', icon: <Users className="w-4 h-4" /> },
              { id: 'explore', label: 'Explorer', icon: <Compass className="w-4 h-4" /> },
            ].map((item) => (
              <button
                key={item.id}
                onClick={() => setFeedTab(item.id as 'foryou' | 'following' | 'explore')}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-bold transition ${
                  feedTab === item.id ? 'bg-rose-600 text-white' : 'text-slate-300 hover:bg-slate-900'
                }`}
              >
                {item.icon}
                {item.label}
              </button>
            ))}
          </nav>

          <button
            onClick={() => setStudioOpen(true)}
            className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-rose-500 via-fuchsia-500 to-cyan-500 text-white font-extrabold text-xs flex items-center justify-center gap-2 shadow-lg hover:opacity-95"
          >
            <PlusSquare className="w-4 h-4" /> Créer / Publier Vidéo
          </button>
        </div>

        <div className="text-[11px] text-slate-500 border-t border-slate-800 pt-3">
          REavaTok
        </div>
      </aside>

      {/* Main Content: Discovery Grid (Explorer) or Vertical Scroll-Snap Feed */}
      <main className="relative flex-1 h-full overflow-hidden">
        {/* Mobile Top Tabs */}
        <div className="md:hidden absolute top-3 left-0 right-0 z-20 flex items-center justify-center gap-4 text-xs font-extrabold">
          <button onClick={() => setFeedTab('following')} className={feedTab === 'following' ? 'text-white border-b-2 border-white pb-1' : 'text-white/60'}>
            Abonnements
          </button>
          <button onClick={() => setFeedTab('foryou')} className={feedTab === 'foryou' ? 'text-white border-b-2 border-white pb-1' : 'text-white/60'}>
            Pour toi
          </button>
          <button onClick={() => setFeedTab('explore')} className={feedTab === 'explore' ? 'text-white border-b-2 border-white pb-1' : 'text-white/60'}>
            Explorer
          </button>
          <button onClick={() => setStudioOpen(true)} className="px-2.5 py-1 rounded-full bg-rose-600 text-white">
            + Publier
          </button>
        </div>

        <ReavaErrorBoundary moduleName="REavaTok">
          {feedTab === 'explore' ? (
            <div className="h-full overflow-y-auto p-6 pt-14 md:pt-6 space-y-5 bg-slate-950">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-bold text-white">Explorer les vidéos</h2>
                <div className="flex flex-wrap gap-1.5">
                  {['', '#REava', '#Productivité', '#Pitch', '#Tech', '#Startup'].map((tag) => (
                    <button
                      key={tag || 'all'}
                      onClick={() => setSearch(tag)}
                      className={`px-3 py-1 rounded-full text-xs font-semibold transition ${
                        search === tag ? 'bg-rose-600 text-white' : 'bg-slate-900 border border-slate-800 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      {tag || 'Tout'}
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {visiblePosts.map((post) => (
                  <button
                    key={post.id}
                    onClick={() => {
                      setPosts((prev) => [post, ...prev.filter((p) => p.id !== post.id)]);
                      setFeedTab('foryou');
                    }}
                    className={`group text-left rounded-2xl overflow-hidden bg-gradient-to-br ${post.gradientBg} border border-slate-800 hover:border-rose-500/60 transition flex flex-col justify-between p-4 aspect-[9/12]`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-black/50 text-white">{post.handle}</span>
                      <span className="text-xs font-semibold text-white/80 flex items-center gap-1">
                        <Heart className="w-3.5 h-3.5 text-rose-400" /> {post.likes.toLocaleString('fr-FR')}
                      </span>
                    </div>
                    <div className="flex items-center justify-center">
                      <div className="p-3.5 rounded-full bg-black/45 group-hover:scale-110 transition">
                        <Play className="w-7 h-7 text-white fill-white" />
                      </div>
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs text-white line-clamp-2 font-medium">{post.caption}</p>
                      <div className="text-[11px] text-cyan-300 truncate">{post.hashtags.join(' ')}</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ) : visiblePosts.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center p-8 text-center space-y-3">
              <p className="text-sm font-semibold text-slate-300">Aucune vidéo dans cette vue.</p>
              <button
                onClick={() => {
                  setSearch('');
                  setFeedTab('foryou');
                }}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-bold text-white"
              >
                Afficher le flux Pour toi
              </button>
            </div>
          ) : (
            <div className="h-full w-full overflow-y-scroll snap-y snap-mandatory overscroll-y-contain">
              {visiblePosts.map((post) => (
                <TokCard
                  key={post.id}
                  post={post}
                  muted={muted}
                  onToggleMute={() => setMuted((m) => !m)}
                  onLike={() => {
                    persistPosts(
                      posts.map((p) =>
                        p.id === post.id ? { ...p, liked: !p.liked, likes: p.liked ? p.likes - 1 : p.likes + 1 } : p
                      )
                    );
                  }}
                  onSave={() => {
                    persistPosts(posts.map((p) => (p.id === post.id ? { ...p, saved: !p.saved } : p)));
                    showToast(post.saved ? 'Retiré des favoris' : 'Ajouté aux favoris');
                  }}
                  onFollow={() => {
                    persistPosts(posts.map((p) => (p.id === post.id ? { ...p, following: !p.following } : p)));
                    showToast(post.following ? `Désabonné de ${post.handle}` : `Abonné à ${post.handle}`);
                  }}
                  onOpenComments={() => setCommentsPostId(post.id)}
                  onShare={() => {
                    navigator.clipboard?.writeText(`${window.location.href}#${post.id}`);
                    showToast('Lien copié');
                  }}
                />
              ))}
            </div>
          )}
        </ReavaErrorBoundary>

        {toast && (
          <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-white text-slate-900 text-xs font-bold shadow-xl">
            {toast}
          </div>
        )}
      </main>

      {/* Comments Drawer */}
      {activeCommentsPost && (
        <div className="fixed inset-0 z-40 bg-black/60 flex justify-end" onClick={() => setCommentsPostId(null)}>
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-slate-900 border-l border-slate-800 h-full flex flex-col"
          >
            <div className="p-4 border-b border-slate-800 flex items-center justify-between">
              <span className="font-bold text-sm">{activeCommentsPost.comments.length} commentaires</span>
              <button onClick={() => setCommentsPostId(null)} className="p-1 rounded-lg hover:bg-slate-800">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {activeCommentsPost.comments.map((c) => (
                <div key={c.id} className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                  <div className="flex justify-between text-xs">
                    <span className="font-bold text-cyan-400">{c.author}</span>
                    <span className="text-slate-500">{c.time}</span>
                  </div>
                  <p className="text-xs text-slate-200 mt-1">{c.text}</p>
                </div>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newComment.trim()) return;
                persistPosts(
                  posts.map((p) =>
                    p.id === activeCommentsPost.id
                      ? {
                          ...p,
                          comments: [
                            ...p.comments,
                            { id: `c-${Date.now()}`, author: '@vous', text: newComment.trim(), time: 'À l’instant' },
                          ],
                        }
                      : p
                  )
                );
                setNewComment('');
              }}
              className="p-3 border-t border-slate-800 flex gap-2"
            >
              <input
                value={newComment}
                onChange={(e) => setNewComment(e.target.value)}
                placeholder="Ajouter un commentaire..."
                className="flex-1 px-3 py-2 text-xs rounded-xl bg-slate-950 border border-slate-700 text-white outline-none"
              />
              <button type="submit" className="p-2.5 rounded-xl bg-rose-600 hover:bg-rose-500">
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Create / Upload Video Studio Modal */}
      {studioOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden shadow-2xl">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <h3 className="font-extrabold text-sm">REavaTok Studio — Publier une Vidéo</h3>
              <button onClick={() => setStudioOpen(false)} className="p-1 rounded hover:bg-slate-800">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div className="grid grid-cols-2 gap-2">
                <label className="cursor-pointer py-2.5 px-3 rounded-xl border border-slate-700 bg-slate-950 hover:border-cyan-500 text-xs font-bold flex items-center justify-center gap-2">
                  <Upload className="w-4 h-4 text-cyan-400" /> Importer MP4/WebM
                  <input
                    type="file"
                    accept="video/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) {
                        setPendingBlob(f);
                        if (previewUrl) URL.revokeObjectURL(previewUrl);
                        setPreviewUrl(URL.createObjectURL(f));
                      }
                    }}
                  />
                </label>
                {!recording ? (
                  <button
                    onClick={startWebcamRecord}
                    className="py-2.5 px-3 rounded-xl border border-rose-500/50 bg-rose-950/40 hover:bg-rose-900/50 text-xs font-bold flex items-center justify-center gap-2 text-rose-300"
                  >
                    <Video className="w-4 h-4" /> Filmer (Caméra)
                  </button>
                ) : (
                  <button
                    onClick={stopWebcamRecord}
                    className="py-2.5 px-3 rounded-xl bg-rose-600 text-white text-xs font-bold flex items-center justify-center gap-2 animate-pulse"
                  >
                    <StopCircle className="w-4 h-4" /> Arrêter
                  </button>
                )}
              </div>

              {recording && <video ref={camVideoRef} autoPlay muted playsInline className="w-full h-48 rounded-xl object-cover bg-black" />}
              {previewUrl && !recording && <video src={previewUrl} controls className="w-full h-48 rounded-xl object-cover bg-black" />}

              <textarea
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                rows={2}
                placeholder="Décrivez votre vidéo..."
                className="w-full p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white outline-none focus:border-cyan-500"
              />
              <input
                value={hashtagsText}
                onChange={(e) => setHashtagsText(e.target.value)}
                placeholder="#REavaTok #Innovation"
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-cyan-300 outline-none"
              />

              <button
                onClick={publishVideo}
                disabled={!pendingBlob}
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-rose-500 to-cyan-500 text-white font-extrabold text-xs disabled:opacity-40"
              >
                Publier dans le flux REavaTok
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default TokApp;
